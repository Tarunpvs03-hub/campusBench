import type {
  Assessment,
  Difficulty,
  Prisma,
  PrismaClient,
  Question,
  QuestionType,
  Role,
  Section,
} from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/errors.js';
import type {
  AttachQuestionInput,
  CreateAssessmentInput,
  CreateSectionInput,
  QuestionPayloadInput,
  UpdateAssessmentInput,
  UpdateQuestionInput,
  UpdateSectionInput,
} from './assessments.schema.js';

export interface TestCaseSpec {
  input: string;
  expectedOutput: string;
  isHidden?: boolean;
}

export interface McqOptionSpec {
  id: string;
  text: string;
}

export type SafeQuestion = Omit<Question, 'correctOption' | 'testCases'> & {
  testCases: Array<{ input: string; expectedOutput: string; isHidden: false }> | null;
  hiddenTestCaseCount: number;
};

export function sanitizeQuestionForStudent(q: Question): SafeQuestion {
  const rawCases = Array.isArray(q.testCases) ? (q.testCases as unknown as TestCaseSpec[]) : null;
  const sampleCases = rawCases
    ? rawCases
        .filter((tc) => !tc.isHidden)
        .map((tc) => ({
          input: tc.input,
          expectedOutput: tc.expectedOutput,
          isHidden: false as const,
        }))
    : null;
  const hiddenCount = rawCases ? rawCases.filter((tc) => tc.isHidden).length : 0;

  const { correctOption: _omitted, testCases: _rawTc, ...rest } = q;
  return {
    ...rest,
    testCases: sampleCases,
    hiddenTestCaseCount: hiddenCount,
  };
}

export type AssessmentWithSections = Assessment & {
  drive?: { id: string; companyName: string; roleTitle: string; status: string } | null;
  sections: Array<Section & { questions: Array<Question | SafeQuestion> }>;
};

export class AssessmentsService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async listAssessments(
    actor: { userId: string; role: Role },
    filters: { isMock?: boolean; driveId?: string; includeUnpublished?: boolean } = {}
  ) {
    const isStaff = actor.role === 'COORDINATOR' || actor.role === 'RECRUITER';

    const assessments = await this.db.assessment.findMany({
      where: {
        ...(isStaff && filters.includeUnpublished !== false ? {} : { isPublished: true }),
        ...(filters.isMock !== undefined ? { isMock: filters.isMock } : {}),
        ...(filters.driveId ? { driveId: filters.driveId } : {}),
      },
      include: {
        drive: {
          select: { id: true, companyName: true, roleTitle: true, status: true },
        },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            questions: {
              select: { id: true, marks: true, type: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return assessments.map((a) => {
      const questionCount = a.sections.reduce((acc, s) => acc + s.questions.length, 0);
      return {
        ...a,
        questionCount,
        sectionCount: a.sections.length,
      };
    });
  }

  async getAssessmentById(
    id: string,
    actor: { userId: string; role: Role }
  ): Promise<AssessmentWithSections> {
    const assessment = await this.db.assessment.findUnique({
      where: { id },
      include: {
        drive: {
          select: { id: true, companyName: true, roleTitle: true, status: true },
        },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            questions: {
              orderBy: { orderIndex: 'asc' },
            },
          },
        },
      },
    });

    if (!assessment) {
      throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }

    if (actor.role === 'STUDENT' && !assessment.isPublished) {
      throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }

    if (actor.role === 'STUDENT') {
      return {
        ...assessment,
        sections: assessment.sections.map((section) => ({
          ...section,
          questions: section.questions.map(sanitizeQuestionForStudent),
        })),
      };
    }

    return assessment;
  }

  async createAssessment(
    actor: { userId: string; role: Role },
    input: CreateAssessmentInput
  ): Promise<AssessmentWithSections> {
    if (input.driveId) {
      const drive = await this.db.placementDrive.findUnique({ where: { id: input.driveId } });
      if (!drive) {
        throw new AppError('Linked placement drive not found', 404, 'DRIVE_NOT_FOUND');
      }
      if (actor.role === 'RECRUITER' && drive.createdById !== actor.userId) {
        throw new AppError('Recruiters can only attach assessments to their own drives', 403, 'FORBIDDEN');
      }
    }

    const totalMarks = input.sections.reduce(
      (sum, section) => sum + section.questions.reduce((qSum, q) => qSum + q.marks, 0),
      0
    );

    const created = await this.db.assessment.create({
      data: {
        driveId: input.driveId ?? null,
        title: input.title,
        description: input.description,
        isMock: input.isMock,
        durationMinutes: input.durationMinutes,
        startsAt: input.startsAt ?? null,
        endsAt: input.endsAt ?? null,
        totalMarks,
        isPublished: false,
        createdById: actor.userId,
        sections: {
          create: input.sections.map((s, sIdx) => ({
            title: s.title,
            type: s.type,
            orderIndex: s.orderIndex ?? sIdx,
            durationMinutes: s.durationMinutes ?? null,
            questions: {
              create: s.questions.map((q, qIdx) => this.toQuestionCreateInput(q, qIdx)),
            },
          })),
        },
      },
      include: {
        drive: {
          select: { id: true, companyName: true, roleTitle: true, status: true },
        },
        sections: {
          orderBy: { orderIndex: 'asc' },
          include: {
            questions: {
              orderBy: { orderIndex: 'asc' },
            },
          },
        },
      },
    });

    return created;
  }

  async updateAssessment(
    id: string,
    actor: { userId: string; role: Role },
    input: UpdateAssessmentInput
  ): Promise<Assessment> {
    const existing = await this.assertAssessmentWritable(id, actor);

    if (input.isPublished === true) {
      const full = await this.db.assessment.findUnique({
        where: { id },
        include: {
          sections: {
            include: { questions: { select: { id: true } } },
          },
        },
      });
      const totalQuestions = full?.sections.reduce((acc, s) => acc + s.questions.length, 0) ?? 0;
      if (totalQuestions === 0) {
        throw new AppError(
          'Cannot publish an assessment with zero questions',
          400,
          'EMPTY_ASSESSMENT'
        );
      }
    }

    if (input.driveId && input.driveId !== existing.driveId) {
      const drive = await this.db.placementDrive.findUnique({ where: { id: input.driveId } });
      if (!drive) {
        throw new AppError('Linked placement drive not found', 404, 'DRIVE_NOT_FOUND');
      }
    }

    return this.db.assessment.update({
      where: { id },
      data: input,
    });
  }

  async addSection(
    assessmentId: string,
    actor: { userId: string; role: Role },
    input: CreateSectionInput
  ): Promise<Section> {
    await this.assertAssessmentWritable(assessmentId, actor);

    return this.db.section.create({
      data: {
        assessmentId,
        title: input.title,
        type: input.type,
        orderIndex: input.orderIndex,
        durationMinutes: input.durationMinutes ?? null,
      },
    });
  }

  async updateSection(
    assessmentId: string,
    sectionId: string,
    actor: { userId: string; role: Role },
    input: UpdateSectionInput
  ): Promise<Section> {
    await this.assertAssessmentWritable(assessmentId, actor);

    const section = await this.db.section.findUnique({ where: { id: sectionId } });
    if (!section || section.assessmentId !== assessmentId) {
      throw new AppError('Section not found in this assessment', 404, 'SECTION_NOT_FOUND');
    }

    return this.db.section.update({
      where: { id: sectionId },
      data: input,
    });
  }

  async deleteSection(
    assessmentId: string,
    sectionId: string,
    actor: { userId: string; role: Role }
  ): Promise<void> {
    await this.assertAssessmentWritable(assessmentId, actor);

    const section = await this.db.section.findUnique({ where: { id: sectionId } });
    if (!section || section.assessmentId !== assessmentId) {
      throw new AppError('Section not found in this assessment', 404, 'SECTION_NOT_FOUND');
    }

    await this.db.question.deleteMany({ where: { sectionId } });
    await this.db.section.delete({ where: { id: sectionId } });
    await this.recalculateTotalMarks(assessmentId);
  }

  async addQuestionToSection(
    assessmentId: string,
    sectionId: string,
    actor: { userId: string; role: Role },
    input: AttachQuestionInput
  ): Promise<Question> {
    await this.assertAssessmentWritable(assessmentId, actor);

    const section = await this.db.section.findUnique({
      where: { id: sectionId },
      include: { questions: { select: { id: true } } },
    });
    if (!section || section.assessmentId !== assessmentId) {
      throw new AppError('Section not found in this assessment', 404, 'SECTION_NOT_FOUND');
    }

    let created: Question;
    if ('questionId' in input) {
      const source = await this.db.question.findUnique({ where: { id: input.questionId } });
      if (!source) {
        throw new AppError('Question bank item not found', 404, 'QUESTION_NOT_FOUND');
      }

      created = await this.db.question.create({
        data: {
          sectionId,
          topic: source.topic,
          difficulty: source.difficulty,
          type: source.type,
          title: source.title,
          prompt: source.prompt,
          marks: source.marks,
          negativeMarks: source.negativeMarks,
          options: source.options ?? undefined,
          correctOption: source.correctOption,
          starterCode: source.starterCode ?? undefined,
          testCases: source.testCases ?? undefined,
          timeLimitMs: source.timeLimitMs,
          orderIndex: input.orderIndex ?? section.questions.length,
        },
      });
    } else {
      created = await this.db.question.create({
        data: {
          sectionId,
          ...this.toQuestionCreateInput(input, input.orderIndex ?? section.questions.length),
        },
      });
    }

    await this.recalculateTotalMarks(assessmentId);
    return created;
  }

  async removeQuestionFromAssessment(
    assessmentId: string,
    questionId: string,
    actor: { userId: string; role: Role }
  ): Promise<void> {
    await this.assertAssessmentWritable(assessmentId, actor);

    const question = await this.db.question.findUnique({
      where: { id: questionId },
      include: { section: true },
    });

    if (!question || !question.section || question.section.assessmentId !== assessmentId) {
      throw new AppError('Question not found in this assessment', 404, 'QUESTION_NOT_FOUND');
    }

    await this.db.question.delete({ where: { id: questionId } });
    await this.recalculateTotalMarks(assessmentId);
  }

  async listQuestionBank(filters: {
    topic?: string;
    difficulty?: Difficulty;
    type?: QuestionType;
    search?: string;
    bankOnly?: boolean;
  } = {}): Promise<Question[]> {
    return this.db.question.findMany({
      where: {
        ...(filters.bankOnly !== false ? { sectionId: null } : {}),
        ...(filters.topic ? { topic: { equals: filters.topic, mode: 'insensitive' } } : {}),
        ...(filters.difficulty ? { difficulty: filters.difficulty } : {}),
        ...(filters.type ? { type: filters.type } : {}),
        ...(filters.search
          ? {
              OR: [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { topic: { contains: filters.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createBankQuestion(input: QuestionPayloadInput): Promise<Question> {
    return this.db.question.create({
      data: {
        sectionId: null,
        ...this.toQuestionCreateInput(input, input.orderIndex),
      },
    });
  }

  async updateQuestion(questionId: string, input: UpdateQuestionInput): Promise<Question> {
    const existing = await this.db.question.findUnique({
      where: { id: questionId },
      include: { section: true },
    });
    if (!existing) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }

    const updated = await this.db.question.update({
      where: { id: questionId },
      data: {
        ...(input.topic !== undefined ? { topic: input.topic } : {}),
        ...(input.difficulty !== undefined ? { difficulty: input.difficulty } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.prompt !== undefined ? { prompt: input.prompt } : {}),
        ...(input.marks !== undefined ? { marks: input.marks } : {}),
        ...(input.negativeMarks !== undefined ? { negativeMarks: input.negativeMarks } : {}),
        ...(input.options !== undefined
          ? { options: input.options as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.correctOption !== undefined ? { correctOption: input.correctOption } : {}),
        ...(input.starterCode !== undefined
          ? { starterCode: input.starterCode as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.testCases !== undefined
          ? { testCases: input.testCases as unknown as Prisma.InputJsonValue }
          : {}),
        ...(input.timeLimitMs !== undefined ? { timeLimitMs: input.timeLimitMs } : {}),
        ...(input.orderIndex !== undefined ? { orderIndex: input.orderIndex } : {}),
      },
    });

    if (existing.section) {
      await this.recalculateTotalMarks(existing.section.assessmentId);
    }

    return updated;
  }

  async deleteQuestion(questionId: string): Promise<void> {
    const existing = await this.db.question.findUnique({
      where: { id: questionId },
      include: { section: true },
    });
    if (!existing) {
      throw new AppError('Question not found', 404, 'QUESTION_NOT_FOUND');
    }

    await this.db.question.delete({ where: { id: questionId } });
    if (existing.section) {
      await this.recalculateTotalMarks(existing.section.assessmentId);
    }
  }

  private async assertAssessmentWritable(
    assessmentId: string,
    actor: { userId: string; role: Role }
  ): Promise<Assessment> {
    const assessment = await this.db.assessment.findUnique({ where: { id: assessmentId } });
    if (!assessment) {
      throw new AppError('Assessment not found', 404, 'ASSESSMENT_NOT_FOUND');
    }
    if (actor.role === 'RECRUITER' && assessment.createdById !== actor.userId) {
      throw new AppError('Recruiters can only modify assessments they created', 403, 'FORBIDDEN');
    }
    return assessment;
  }

  private async recalculateTotalMarks(assessmentId: string): Promise<number> {
    const sections = await this.db.section.findMany({
      where: { assessmentId },
      include: { questions: { select: { marks: true } } },
    });
    const totalMarks = sections.reduce(
      (sum, s) => sum + s.questions.reduce((qs, q) => qs + q.marks, 0),
      0
    );
    await this.db.assessment.update({
      where: { id: assessmentId },
      data: { totalMarks },
    });
    return totalMarks;
  }

  private toQuestionCreateInput(q: QuestionPayloadInput, fallbackOrder: number) {
    return {
      topic: q.topic,
      difficulty: q.difficulty,
      type: q.type,
      title: q.title,
      prompt: q.prompt,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
      options: q.options ? (q.options as unknown as Prisma.InputJsonValue) : undefined,
      correctOption: q.correctOption ?? null,
      starterCode: q.starterCode ? (q.starterCode as unknown as Prisma.InputJsonValue) : undefined,
      testCases: q.testCases ? (q.testCases as unknown as Prisma.InputJsonValue) : undefined,
      timeLimitMs: q.timeLimitMs,
      orderIndex: q.orderIndex ?? fallbackOrder,
    };
  }
}

export const assessmentsService = new AssessmentsService();
