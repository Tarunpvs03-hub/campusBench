import type { Attempt, PrismaClient, Question, Role, Submission } from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/errors.js';
import {
  sanitizeQuestionForStudent,
  type SafeQuestion,
  type TestCaseSpec,
} from '../assessments/assessments.service.js';
import { evaluateCode, type CodeEvaluationSummary, type SupportedLanguage } from './evaluator.js';
import type { RunSampleCodeInput, SaveAnswerInput } from './attempts.schema.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface AttemptDetailView {
  attempt: Attempt;
  serverNow: Date;
  assessment: {
    id: string;
    title: string;
    description: string;
    isMock: boolean;
    durationMinutes: number;
    totalMarks: number;
    drive?: { id: string; companyName: string; roleTitle: string } | null;
    sections: Array<{
      id: string;
      title: string;
      type: string;
      orderIndex: number;
      durationMinutes: number | null;
      questions: Array<Question | SafeQuestion>;
    }>;
  };
  submissions: Submission[];
  topicBreakdown?: Array<{
    topic: string;
    earned: number;
    possible: number;
    accuracyPct: number;
  }>;
}

export class AttemptsService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async listMyAttempts(studentId: string) {
    return this.db.attempt.findMany({
      where: { studentId },
      include: {
        assessment: {
          select: {
            id: true,
            title: true,
            isMock: true,
            durationMinutes: true,
            totalMarks: true,
            drive: { select: { id: true, companyName: true, roleTitle: true } },
          },
        },
      },
      orderBy: { startedAt: 'desc' },
    });
  }

  async startAttempt(assessmentId: string, studentId: string): Promise<AttemptDetailView> {
    const assessment = await this.db.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        drive: { select: { id: true, companyName: true, roleTitle: true, status: true } },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: { questions: { orderBy: { orderIndex: 'asc' } } },
        },
      },
    });

    if (!assessment || !assessment.isPublished) {
      throw new AppError('Published assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }

    const now = new Date();
    if (assessment.startsAt && now < new Date(assessment.startsAt)) {
      throw new AppError('Assessment window has not started yet', 400, 'ASSESSMENT_NOT_STARTED');
    }
    if (assessment.endsAt && now > new Date(assessment.endsAt)) {
      throw new AppError('Assessment window has ended', 400, 'ASSESSMENT_ENDED');
    }

    if (assessment.driveId && !assessment.isMock) {
      const registration = await this.db.driveRegistration.findUnique({
        where: { driveId_studentId: { driveId: assessment.driveId, studentId } },
      });
      if (!registration || registration.status === 'REJECTED') {
        throw new AppError(
          'You must be registered (and not rejected) for the placement drive to take this OA',
          403,
          'NOT_REGISTERED_FOR_DRIVE'
        );
      }
    }

    const existingAttempts = await this.db.attempt.findMany({
      where: { assessmentId, studentId },
      orderBy: { startedAt: 'desc' },
    });

    const inProgress = existingAttempts.find((a) => a.status === 'IN_PROGRESS');
    if (inProgress) {
      if (now > new Date(inProgress.expiresAt)) {
        await this.submitAttempt(inProgress.id, studentId, true);
        if (!assessment.isMock) {
          throw new AppError('Your previous attempt has expired', 400, 'ATTEMPT_EXPIRED');
        }
      } else {
        return this.getAttemptById(inProgress.id, { userId: studentId, role: 'STUDENT' });
      }
    }

    if (!assessment.isMock && existingAttempts.length > 0) {
      throw new AppError(
        'You have already completed this official assessment',
        409,
        'ALREADY_SUBMITTED'
      );
    }

    const allQuestions = assessment.sections.flatMap((s) => s.questions);
    const maxScore = allQuestions.reduce((sum, q) => sum + q.marks, 0);

    const durationDeadline = new Date(now.getTime() + assessment.durationMinutes * 60_000);
    const expiresAt =
      assessment.endsAt && new Date(assessment.endsAt) < durationDeadline
        ? new Date(assessment.endsAt)
        : durationDeadline;

    const created = await this.db.attempt.create({
      data: {
        assessmentId,
        studentId,
        status: 'IN_PROGRESS',
        startedAt: now,
        expiresAt,
        maxScore,
        totalScore: 0,
        tabSwitchCount: 0,
      },
    });

    return {
      attempt: created,
      serverNow: new Date(),
      assessment: {
        id: assessment.id,
        title: assessment.title,
        description: assessment.description,
        isMock: assessment.isMock,
        durationMinutes: assessment.durationMinutes,
        totalMarks: assessment.totalMarks,
        drive: assessment.drive
          ? {
              id: assessment.drive.id,
              companyName: assessment.drive.companyName,
              roleTitle: assessment.drive.roleTitle,
            }
          : null,
        sections: assessment.sections.map((s) => ({
          id: s.id,
          title: s.title,
          type: s.type,
          orderIndex: s.orderIndex,
          durationMinutes: s.durationMinutes,
          questions: s.questions.map(sanitizeQuestionForStudent),
        })),
      },
      submissions: [],
    };
  }

  async getAttemptById(
    attemptId: string,
    actor: { userId: string; role: Role }
  ): Promise<AttemptDetailView> {
    let attempt = await this.db.attempt.findUnique({
      where: { id: attemptId },
    });

    if (!attempt) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }

    if (actor.role === 'STUDENT' && attempt.studentId !== actor.userId) {
      throw new AppError('You do not have access to this attempt', 403, 'FORBIDDEN');
    }

    const now = new Date();
    if (attempt.status === 'IN_PROGRESS' && now > new Date(attempt.expiresAt)) {
      const finalized = await this.submitAttempt(attempt.id, attempt.studentId, true);
      return finalized;
    }

    const [assessment, submissions] = await Promise.all([
      this.db.assessment.findUnique({
        where: { id: attempt.assessmentId },
        include: {
          drive: { select: { id: true, companyName: true, roleTitle: true } },
          sections: {
            orderBy: { orderIndex: 'asc' },
            include: { questions: { orderBy: { orderIndex: 'asc' } } },
          },
        },
      }),
      this.db.submission.findMany({
        where: { attemptId: attempt.id },
      }),
    ]);

    if (!assessment) {
      throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }

    const hideAnswers = actor.role === 'STUDENT' && attempt.status === 'IN_PROGRESS';

    const sections = assessment.sections.map((s) => ({
      id: s.id,
      title: s.title,
      type: s.type,
      orderIndex: s.orderIndex,
      durationMinutes: s.durationMinutes,
      questions: hideAnswers ? s.questions.map(sanitizeQuestionForStudent) : s.questions,
    }));

    const topicBreakdown =
      attempt.status !== 'IN_PROGRESS'
        ? this.computeTopicBreakdown(
            assessment.sections.flatMap((s) => s.questions),
            submissions
          )
        : undefined;

    return {
      attempt,
      serverNow: now,
      assessment: {
        id: assessment.id,
        title: assessment.title,
        description: assessment.description,
        isMock: assessment.isMock,
        durationMinutes: assessment.durationMinutes,
        totalMarks: assessment.totalMarks,
        drive: assessment.drive,
        sections,
      },
      submissions,
      topicBreakdown,
    };
  }

  async saveAnswer(
    attemptId: string,
    studentId: string,
    input: SaveAnswerInput
  ): Promise<{ submission: Submission; evaluation?: CodeEvaluationSummary }> {
    const attempt = await this.db.attempt.findUnique({ where: { id: attemptId } });
    if (!attempt) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.studentId !== studentId) {
      throw new AppError('You do not own this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('Attempt is already finalized', 400, 'ATTEMPT_CLOSED');
    }

    const now = new Date();
    if (now > new Date(attempt.expiresAt)) {
      await this.submitAttempt(attemptId, studentId, true);
      throw new AppError('Attempt time has expired and was auto-submitted', 400, 'ATTEMPT_EXPIRED');
    }

    const question = await this.db.question.findUnique({
      where: { id: input.questionId },
      include: { section: true },
    });

    if (!question || !question.section || question.section.assessmentId !== attempt.assessmentId) {
      throw new AppError('Question does not belong to this assessment', 400, 'INVALID_QUESTION');
    }

    if (question.type === 'MCQ') {
      const submission = await this.db.submission.upsert({
        where: {
          attemptId_questionId: { attemptId, questionId: question.id },
        },
        update: {
          selectedOption: input.selectedOption ?? null,
        },
        create: {
          attemptId,
          questionId: question.id,
          selectedOption: input.selectedOption ?? null,
        },
      });
      return { submission };
    }

    // CODING question
    const code = input.submittedCode ?? '';
    const language: SupportedLanguage = input.language ?? 'javascript';

    let evaluation: CodeEvaluationSummary | undefined;
    let passedCases = 0;
    let totalCases = 0;
    let score = 0;
    let isCorrect = false;

    if (input.runEvaluation && code.trim().length > 0) {
      const testCases = Array.isArray(question.testCases)
        ? (question.testCases as unknown as TestCaseSpec[])
        : [];
      evaluation = await evaluateCode(code, language, testCases, {
        timeLimitMs: question.timeLimitMs,
        includeHiddenDetails: false,
        onlyPublic: false,
      });
      passedCases = evaluation.passedCases;
      totalCases = evaluation.totalCases;
      score = totalCases > 0 ? round2((passedCases / totalCases) * question.marks) : 0;
      isCorrect = evaluation.allPassed;
    }

    const submission = await this.db.submission.upsert({
      where: {
        attemptId_questionId: { attemptId, questionId: question.id },
      },
      update: {
        submittedCode: code,
        language,
        ...(input.runEvaluation ? { passedCases, totalCases, score, isCorrect } : {}),
      },
      create: {
        attemptId,
        questionId: question.id,
        submittedCode: code,
        language,
        passedCases,
        totalCases,
        score,
        isCorrect,
      },
    });

    return { submission, evaluation };
  }

  async runSampleCode(
    attemptId: string,
    studentId: string,
    input: RunSampleCodeInput
  ): Promise<CodeEvaluationSummary> {
    const attempt = await this.db.attempt.findUnique({ where: { id: attemptId } });
    if (!attempt) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.studentId !== studentId) {
      throw new AppError('You do not own this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('Attempt is already finalized', 400, 'ATTEMPT_CLOSED');
    }

    if (new Date() > new Date(attempt.expiresAt)) {
      await this.submitAttempt(attemptId, studentId, true);
      throw new AppError('Attempt time has expired and was auto-submitted', 400, 'ATTEMPT_EXPIRED');
    }

    const question = await this.db.question.findUnique({
      where: { id: input.questionId },
      include: { section: true },
    });

    if (
      !question ||
      question.type !== 'CODING' ||
      !question.section ||
      question.section.assessmentId !== attempt.assessmentId
    ) {
      throw new AppError('Coding question not found in this assessment', 400, 'INVALID_QUESTION');
    }

    const testCases = Array.isArray(question.testCases)
      ? (question.testCases as unknown as TestCaseSpec[])
      : [];

    return evaluateCode(input.code, input.language, testCases, {
      timeLimitMs: question.timeLimitMs,
      onlyPublic: true,
      includeHiddenDetails: false,
    });
  }

  async submitAttempt(
    attemptId: string,
    studentId: string,
    forcedTimeout = false
  ): Promise<AttemptDetailView> {
    const finalizedAttemptId = await this.db.$transaction(async (tx) => {
      const attempt = await tx.attempt.findUnique({ where: { id: attemptId } });
      if (!attempt) {
        throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
      }
      if (attempt.studentId !== studentId) {
        throw new AppError('You do not own this attempt', 403, 'FORBIDDEN');
      }

      if (attempt.status !== 'IN_PROGRESS') {
        return attempt.id;
      }

      const [assessment, submissions] = await Promise.all([
        tx.assessment.findUnique({
          where: { id: attempt.assessmentId },
          include: {
            sections: {
              include: { questions: true },
            },
          },
        }),
        tx.submission.findMany({ where: { attemptId: attempt.id } }),
      ]);

      if (!assessment) {
        throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
      }

      const questions = assessment.sections.flatMap((s) => s.questions);
      const submissionByQ = new Map(submissions.map((s) => [s.questionId, s]));

      let totalScore = 0;
      const maxScore = questions.reduce((sum, q) => sum + q.marks, 0);

      for (const question of questions) {
        const sub = submissionByQ.get(question.id);
        if (!sub) continue;

        if (question.type === 'MCQ') {
          let qScore = 0;
          let isCorrect = false;
          if (sub.selectedOption) {
            if (sub.selectedOption === question.correctOption) {
              qScore = question.marks;
              isCorrect = true;
            } else {
              qScore = -question.negativeMarks;
            }
          }
          totalScore += qScore;
          await tx.submission.update({
            where: { id: sub.id },
            data: { score: qScore, isCorrect, passedCases: isCorrect ? 1 : 0, totalCases: 1 },
          });
        } else {
          // CODING score was evaluated at code submission time
          totalScore += sub.score;
        }
      }

      const now = new Date();
      const timedOut = forcedTimeout || now > new Date(attempt.expiresAt);
      const clampedScore = Math.max(0, round2(totalScore));

      await tx.attempt.update({
        where: { id: attempt.id },
        data: {
          status: timedOut ? 'TIMED_OUT' : 'SUBMITTED',
          submittedAt: now,
          totalScore: clampedScore,
          maxScore,
        },
      });

      return attempt.id;
    });

    return this.getAttemptById(finalizedAttemptId, { userId: studentId, role: 'STUDENT' });
  }

  private computeTopicBreakdown(questions: Question[], submissions: Submission[]) {
    const subMap = new Map(submissions.map((s) => [s.questionId, s]));
    const byTopic = new Map<string, { earned: number; possible: number }>();

    for (const q of questions) {
      const current = byTopic.get(q.topic) ?? { earned: 0, possible: 0 };
      current.possible += q.marks;
      const sub = subMap.get(q.id);
      if (sub) {
        current.earned += sub.score;
      }
      byTopic.set(q.topic, current);
    }

    return Array.from(byTopic.entries()).map(([topic, stats]) => ({
      topic,
      earned: round2(stats.earned),
      possible: round2(stats.possible),
      accuracyPct: stats.possible > 0 ? round2(Math.max(0, (stats.earned / stats.possible) * 100)) : 0,
    }));
  }
}

export const attemptsService = new AttemptsService();
