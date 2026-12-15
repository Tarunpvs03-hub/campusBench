import type { Prisma, PrismaClient } from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { emitProctoringEvent } from '../../realtime/socket.js';
import { AppError } from '../../utils/errors.js';
import type { RecordProctoringEventInput } from './proctoring.schema.js';

export class ProctoringService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async recordEvent(
    attemptId: string,
    studentId: string,
    input: RecordProctoringEventInput
  ) {
    const attempt = await this.db.attempt.findUnique({
      where: { id: attemptId },
      include: {
        student: { select: { id: true, name: true, email: true } },
      },
    });

    if (!attempt) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }
    if (attempt.studentId !== studentId) {
      throw new AppError('You do not own this attempt', 403, 'FORBIDDEN');
    }
    if (attempt.status !== 'IN_PROGRESS') {
      throw new AppError('Cannot record proctoring event on finalized attempt', 400, 'ATTEMPT_CLOSED');
    }

    const [event, updatedAttempt] = await this.db.$transaction(async (tx) => {
      const createdEvent = await tx.proctoringEvent.create({
        data: {
          attemptId,
          eventType: input.eventType,
          metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });

      const nextAttempt =
        input.eventType === 'TAB_SWITCH'
          ? await tx.attempt.update({
              where: { id: attemptId },
              data: { tabSwitchCount: { increment: 1 } },
            })
          : attempt;

      return [createdEvent, nextAttempt] as const;
    });

    emitProctoringEvent({
      id: event.id,
      attemptId: attempt.id,
      assessmentId: attempt.assessmentId,
      studentId: attempt.studentId,
      studentName: attempt.student.name,
      eventType: event.eventType,
      tabSwitchCount: updatedAttempt.tabSwitchCount,
      metadata: event.metadata,
      createdAt: event.createdAt.toISOString(),
    });

    return {
      event,
      tabSwitchCount: updatedAttempt.tabSwitchCount,
    };
  }

  async getAttemptEvents(attemptId: string) {
    const attempt = await this.db.attempt.findUnique({
      where: { id: attemptId },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            studentProfile: { select: { rollNumber: true, branch: true } },
          },
        },
        assessment: { select: { id: true, title: true } },
      },
    });

    if (!attempt) {
      throw new AppError('Attempt not found', 404, 'ATTEMPT_NOT_FOUND');
    }

    const events = await this.db.proctoringEvent.findMany({
      where: { attemptId },
      orderBy: { createdAt: 'desc' },
    });

    return { attempt, events };
  }

  async getLiveTelemetry(filters: { assessmentId?: string; minTabSwitches?: number } = {}) {
    const attempts = await this.db.attempt.findMany({
      where: {
        ...(filters.assessmentId ? { assessmentId: filters.assessmentId } : {}),
        ...(filters.minTabSwitches !== undefined
          ? { tabSwitchCount: { gte: filters.minTabSwitches } }
          : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            studentProfile: { select: { rollNumber: true, branch: true } },
          },
        },
        assessment: { select: { id: true, title: true } },
        proctoringEvents: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
      orderBy: [{ tabSwitchCount: 'desc' }, { startedAt: 'desc' }],
      take: 50,
    });

    const recentEvents = attempts
      .flatMap((a) =>
        a.proctoringEvents.map((ev) => ({
          ...ev,
          assessmentId: a.assessmentId,
          assessmentTitle: a.assessment.title,
          studentName: a.student.name,
          studentRollNumber: a.student.studentProfile?.rollNumber ?? null,
          tabSwitchCount: a.tabSwitchCount,
        }))
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 100);

    const flaggedAttempts = attempts
      .filter((a) => a.tabSwitchCount >= 3 || a.proctoringEvents.length >= 5)
      .map((a) => ({
        attemptId: a.id,
        assessmentId: a.assessmentId,
        assessmentTitle: a.assessment.title,
        studentId: a.studentId,
        studentName: a.student.name,
        rollNumber: a.student.studentProfile?.rollNumber ?? null,
        branch: a.student.studentProfile?.branch ?? null,
        status: a.status,
        tabSwitchCount: a.tabSwitchCount,
        totalEvents: a.proctoringEvents.length,
        startedAt: a.startedAt,
      }));

    return {
      activeCount: attempts.filter((a) => a.status === 'IN_PROGRESS').length,
      flaggedAttempts,
      recentEvents,
    };
  }
}

export const proctoringService = new ProctoringService();
