import type { PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/errors.js';
import { evaluateEligibility } from '../drives/eligibility.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computePercentile(value: number, allValues: number[]): number {
  if (allValues.length === 0) return 0;
  if (allValues.length === 1) return 100;
  const belowOrEqual = allValues.filter((v) => v <= value).length;
  return round2((belowOrEqual / allValues.length) * 100);
}

export class AnalyticsService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async getStudentAnalytics(studentId: string) {
    const [profile, attempts, openDrives, registrations] = await Promise.all([
      this.db.studentProfile.findUnique({ where: { userId: studentId } }),
      this.db.attempt.findMany({
        where: {
          studentId,
          status: { in: ['SUBMITTED', 'TIMED_OUT'] },
        },
        include: {
          assessment: {
            select: {
              id: true,
              title: true,
              isMock: true,
              sections: {
                include: {
                  questions: {
                    select: { id: true, topic: true, type: true, marks: true },
                  },
                },
              },
            },
          },
          submissions: true,
        },
        orderBy: { submittedAt: 'asc' },
      }),
      this.db.placementDrive.findMany({ where: { status: 'OPEN' } }),
      this.db.driveRegistration.findMany({ where: { studentId } }),
    ]);

    const assessmentIds = Array.from(new Set(attempts.map((a) => a.assessmentId)));
    const cohortAttempts =
      assessmentIds.length > 0
        ? await this.db.attempt.findMany({
            where: {
              assessmentId: { in: assessmentIds },
              status: { in: ['SUBMITTED', 'TIMED_OUT'] },
            },
            select: { assessmentId: true, totalScore: true, maxScore: true },
          })
        : [];

    const cohortPctsByAssessment = new Map<string, number[]>();
    for (const ca of cohortAttempts) {
      const pct = ca.maxScore > 0 ? (ca.totalScore / ca.maxScore) * 100 : 0;
      const list = cohortPctsByAssessment.get(ca.assessmentId) ?? [];
      list.push(pct);
      cohortPctsByAssessment.set(ca.assessmentId, list);
    }

    const topicAgg = new Map<string, { earned: number; possible: number; questionsCount: number }>();
    let mcqEarned = 0;
    let mcqPossible = 0;
    let codingEarned = 0;
    let codingPossible = 0;
    let totalTabSwitches = 0;

    const recentTrend = attempts.map((attempt) => {
      totalTabSwitches += attempt.tabSwitchCount;
      const questions = attempt.assessment.sections.flatMap((s) => s.questions);
      const subMap = new Map(attempt.submissions.map((s) => [s.questionId, s]));

      for (const q of questions) {
        const sub = subMap.get(q.id);
        const earned = sub ? Math.max(0, sub.score) : 0;

        const tEntry = topicAgg.get(q.topic) ?? { earned: 0, possible: 0, questionsCount: 0 };
        tEntry.earned += earned;
        tEntry.possible += q.marks;
        tEntry.questionsCount += 1;
        topicAgg.set(q.topic, tEntry);

        if (q.type === 'MCQ') {
          mcqEarned += earned;
          mcqPossible += q.marks;
        } else {
          codingEarned += earned;
          codingPossible += q.marks;
        }
      }

      const percentage =
        attempt.maxScore > 0 ? round2((attempt.totalScore / attempt.maxScore) * 100) : 0;
      const cohortList = cohortPctsByAssessment.get(attempt.assessmentId) ?? [percentage];

      return {
        attemptId: attempt.id,
        assessmentId: attempt.assessmentId,
        assessmentTitle: attempt.assessment.title,
        isMock: attempt.assessment.isMock,
        score: attempt.totalScore,
        maxScore: attempt.maxScore,
        percentage,
        cohortPercentile: computePercentile(percentage, cohortList),
        tabSwitchCount: attempt.tabSwitchCount,
        submittedAt: attempt.submittedAt ?? attempt.startedAt,
      };
    });

    const percentages = recentTrend.map((r) => r.percentage);
    const averagePercentage =
      percentages.length > 0
        ? round2(percentages.reduce((a, b) => a + b, 0) / percentages.length)
        : 0;
    const bestPercentage = percentages.length > 0 ? round2(Math.max(...percentages)) : 0;

    const topicMastery = Array.from(topicAgg.entries())
      .map(([topic, stats]) => {
        const accuracyPct =
          stats.possible > 0 ? round2((stats.earned / stats.possible) * 100) : 0;
        const status: 'STRONG' | 'MODERATE' | 'WEAK' =
          accuracyPct >= 75 ? 'STRONG' : accuracyPct >= 50 ? 'MODERATE' : 'WEAK';
        return {
          topic,
          earned: round2(stats.earned),
          possible: round2(stats.possible),
          questionsCount: stats.questionsCount,
          accuracyPct,
          status,
        };
      })
      .sort((a, b) => a.accuracyPct - b.accuracyPct);

    const weakTopics = topicMastery.filter((t) => t.status !== 'STRONG').slice(0, 5);

    const eligibleDrivesCount = profile
      ? openDrives.filter((d) => evaluateEligibility(profile, d).eligible).length
      : 0;

    return {
      summary: {
        totalAttempts: attempts.length,
        averagePercentage,
        bestPercentage,
        mcqAccuracyPct: mcqPossible > 0 ? round2((mcqEarned / mcqPossible) * 100) : 0,
        codingAccuracyPct: codingPossible > 0 ? round2((codingEarned / codingPossible) * 100) : 0,
        totalTabSwitches,
        eligibleDrivesCount,
        registeredDrivesCount: registrations.length,
      },
      topicMastery,
      weakTopics,
      recentTrend,
    };
  }

  async getAssessmentAnalytics(assessmentId: string) {
    const assessment = await this.db.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        drive: { select: { id: true, companyName: true, roleTitle: true } },
        sections: {
          include: {
            questions: { select: { id: true, topic: true, difficulty: true, marks: true } },
          },
        },
      },
    });

    if (!assessment) {
      throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }

    const attempts = await this.db.attempt.findMany({
      where: { assessmentId },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            studentProfile: {
              select: { rollNumber: true, branch: true, cgpa: true, graduationYear: true },
            },
          },
        },
        submissions: true,
      },
      orderBy: [{ totalScore: 'desc' }, { submittedAt: 'asc' }],
    });

    const finalized = attempts.filter((a) => a.status !== 'IN_PROGRESS');
    const percentages = finalized.map((a) =>
      a.maxScore > 0 ? round2((a.totalScore / a.maxScore) * 100) : 0
    );

    const sortedPcts = [...percentages].sort((a, b) => a - b);
    const medianPercentage =
      sortedPcts.length === 0
        ? 0
        : sortedPcts.length % 2 === 1
          ? sortedPcts[Math.floor(sortedPcts.length / 2)]
          : round2(
              (sortedPcts[sortedPcts.length / 2 - 1] + sortedPcts[sortedPcts.length / 2]) / 2
            );

    const leaderboard = finalized.map((a, idx) => {
      const pct = a.maxScore > 0 ? round2((a.totalScore / a.maxScore) * 100) : 0;
      return {
        rank: idx + 1,
        attemptId: a.id,
        studentId: a.studentId,
        name: a.student.name,
        email: a.student.email,
        rollNumber: a.student.studentProfile?.rollNumber ?? null,
        branch: a.student.studentProfile?.branch ?? 'N/A',
        cgpa: a.student.studentProfile?.cgpa ?? null,
        score: a.totalScore,
        maxScore: a.maxScore,
        percentage: pct,
        percentile: computePercentile(pct, percentages),
        tabSwitchCount: a.tabSwitchCount,
        status: a.status,
        submittedAt: a.submittedAt,
      };
    });

    const branchMap = new Map<string, { count: number; totalPct: number }>();
    for (const row of leaderboard) {
      const entry = branchMap.get(row.branch) ?? { count: 0, totalPct: 0 };
      entry.count += 1;
      entry.totalPct += row.percentage;
      branchMap.set(row.branch, entry);
    }

    const branchBreakdown = Array.from(branchMap.entries()).map(([branch, stats]) => ({
      branch,
      participants: stats.count,
      averagePercentage: round2(stats.totalPct / stats.count),
    }));

    const questions = assessment.sections.flatMap((s) => s.questions);
    const topicMap = new Map<string, { earned: number; possible: number }>();
    for (const attempt of finalized) {
      const subByQ = new Map(attempt.submissions.map((s) => [s.questionId, s]));
      for (const q of questions) {
        const current = topicMap.get(q.topic) ?? { earned: 0, possible: 0 };
        current.possible += q.marks;
        const sub = subByQ.get(q.id);
        if (sub) current.earned += Math.max(0, sub.score);
        topicMap.set(q.topic, current);
      }
    }

    const topicStats = Array.from(topicMap.entries()).map(([topic, stats]) => ({
      topic,
      averageAccuracyPct: stats.possible > 0 ? round2((stats.earned / stats.possible) * 100) : 0,
    }));

    return {
      assessment: {
        id: assessment.id,
        title: assessment.title,
        isMock: assessment.isMock,
        totalMarks: assessment.totalMarks,
        drive: assessment.drive,
      },
      summary: {
        participantCount: attempts.length,
        submittedCount: finalized.length,
        inProgressCount: attempts.length - finalized.length,
        averagePercentage:
          percentages.length > 0
            ? round2(percentages.reduce((a, b) => a + b, 0) / percentages.length)
            : 0,
        highestPercentage: percentages.length > 0 ? Math.max(...percentages) : 0,
        medianPercentage,
        passRatePct:
          percentages.length > 0
            ? round2((percentages.filter((p) => p >= 50).length / percentages.length) * 100)
            : 0,
        flaggedAttemptsCount: attempts.filter((a) => a.tabSwitchCount >= 3).length,
      },
      leaderboard,
      branchBreakdown,
      topicStats,
    };
  }

  async getCampusOverview() {
    const [studentsCount, drives, assessments, attempts] = await Promise.all([
      this.db.user.count({ where: { role: 'STUDENT' } }),
      this.db.placementDrive.findMany({
        select: { id: true, status: true },
      }),
      this.db.assessment.findMany({
        select: { id: true, isPublished: true, isMock: true },
      }),
      this.db.attempt.findMany({
        where: { status: { in: ['SUBMITTED', 'TIMED_OUT'] } },
        select: { totalScore: true, maxScore: true, tabSwitchCount: true },
      }),
    ]);

    const avgReadinessPct =
      attempts.length > 0
        ? round2(
            attempts.reduce(
              (acc, a) => acc + (a.maxScore > 0 ? (a.totalScore / a.maxScore) * 100 : 0),
              0
            ) / attempts.length
          )
        : 0;

    return {
      studentsCount,
      totalDrives: drives.length,
      openDrives: drives.filter((d) => d.status === 'OPEN').length,
      totalAssessments: assessments.length,
      publishedAssessments: assessments.filter((a) => a.isPublished).length,
      completedAttempts: attempts.length,
      flaggedAttempts: attempts.filter((a) => a.tabSwitchCount >= 3).length,
      averageReadinessPct: avgReadinessPct,
    };
  }
}

export const analyticsService = new AnalyticsService();
