import { randomUUID } from 'node:crypto';
import type {
  Assessment,
  Attempt,
  DriveRegistration,
  PlacementDrive,
  PrismaClient,
  ProctoringEvent,
  Question,
  Section,
  StudentProfile,
  Submission,
  User,
} from '@prisma/client';

/**
 * Lightweight in-memory PrismaClient double supporting CampusBench integration tests
 * without requiring a live PostgreSQL instance in CI or local dev sandboxes.
 */
export function createInMemoryPrisma(): PrismaClient {
  const users = new Map<string, User>();
  const studentProfiles = new Map<string, StudentProfile>();
  const drives = new Map<string, PlacementDrive>();
  const registrations = new Map<string, DriveRegistration>();
  const assessments = new Map<string, Assessment>();
  const sections = new Map<string, Section>();
  const questions = new Map<string, Question>();
  const attempts = new Map<string, Attempt>();
  const submissions = new Map<string, Submission>();
  const proctoringEvents = new Map<string, ProctoringEvent>();

  function getProfileForUser(userId: string): StudentProfile | null {
    return Array.from(studentProfiles.values()).find((p) => p.userId === userId) ?? null;
  }

  function matchStringFilter(value: string | null | undefined, filter: unknown): boolean {
    if (filter === undefined) return true;
    if (typeof filter === 'string') return value === filter;
    if (filter && typeof filter === 'object') {
      const f = filter as { contains?: string; equals?: string; mode?: string };
      const v = value ?? '';
      if (f.contains !== undefined) {
        return f.mode === 'insensitive'
          ? v.toLowerCase().includes(f.contains.toLowerCase())
          : v.includes(f.contains);
      }
      if (f.equals !== undefined) {
        return f.mode === 'insensitive'
          ? v.toLowerCase() === f.equals.toLowerCase()
          : v === f.equals;
      }
    }
    return true;
  }

  function matchWhereStatus<T extends string>(val: T, filter: unknown): boolean {
    if (filter === undefined) return true;
    if (typeof filter === 'string') return val === filter;
    if (filter && typeof filter === 'object' && 'in' in filter) {
      return ((filter as { in: T[] }).in ?? []).includes(val);
    }
    return true;
  }

  const db = {
    $transaction: async <T>(fn: (tx: PrismaClient) => Promise<T>): Promise<T> => {
      return fn(db as unknown as PrismaClient);
    },

    user: {
      findUnique: async ({ where, include }: any) => {
        const found = Array.from(users.values()).find((u) =>
          where.id ? u.id === where.id : u.email === where.email
        );
        if (!found) return null;
        return include?.studentProfile
          ? { ...found, studentProfile: getProfileForUser(found.id) }
          : { ...found };
      },
      create: async ({ data, include }: any) => {
        const id = randomUUID();
        const now = new Date();
        const created: User = {
          id,
          email: data.email,
          name: data.name,
          passwordHash: data.passwordHash,
          role: data.role,
          refreshTokenHash: null,
          createdAt: now,
          updatedAt: now,
        };
        users.set(id, created);

        let profile: StudentProfile | null = null;
        if (data.studentProfile?.create) {
          const p = data.studentProfile.create;
          profile = {
            id: randomUUID(),
            userId: id,
            rollNumber: p.rollNumber ?? null,
            branch: p.branch,
            cgpa: p.cgpa,
            activeBacklogs: p.activeBacklogs ?? 0,
            graduationYear: p.graduationYear,
            skills: p.skills ?? [],
            createdAt: now,
            updatedAt: now,
          };
          studentProfiles.set(profile.id, profile);
        }

        return include?.studentProfile ? { ...created, studentProfile: profile } : { ...created };
      },
      update: async ({ where, data, include }: any) => {
        const existing = users.get(where.id);
        if (!existing) throw new Error('User not found');
        if (data.name !== undefined) existing.name = data.name;
        if (data.refreshTokenHash !== undefined) existing.refreshTokenHash = data.refreshTokenHash;
        existing.updatedAt = new Date();
        users.set(existing.id, existing);

        const existingProfile = getProfileForUser(existing.id);
        if (data.studentProfile?.update && existingProfile) {
          const updatedProfile = {
            ...existingProfile,
            ...data.studentProfile.update,
            updatedAt: new Date(),
          };
          studentProfiles.set(existingProfile.id, updatedProfile);
        }

        return include?.studentProfile
          ? { ...existing, studentProfile: getProfileForUser(existing.id) }
          : { ...existing };
      },
      count: async ({ where }: any = {}) => {
        return Array.from(users.values()).filter((u) => !where?.role || u.role === where.role)
          .length;
      },
    },

    studentProfile: {
      findUnique: async ({ where }: any) => {
        if (where.userId) return getProfileForUser(where.userId);
        if (where.id) return studentProfiles.get(where.id) ?? null;
        return null;
      },
    },

    placementDrive: {
      findMany: async ({ where, include }: any = {}) => {
        let list = Array.from(drives.values()).filter((d) => {
          if (where?.status && !matchWhereStatus(d.status, where.status)) return false;
          if (where?.graduationYear && d.graduationYear !== where.graduationYear) return false;
          if (where?.OR) {
            const anyMatch = where.OR.some(
              (cond: any) =>
                (cond.companyName && matchStringFilter(d.companyName, cond.companyName)) ||
                (cond.roleTitle && matchStringFilter(d.roleTitle, cond.roleTitle))
            );
            if (!anyMatch) return false;
          }
          return true;
        });

        list = list.sort(
          (a, b) => a.registrationDeadline.getTime() - b.registrationDeadline.getTime()
        );

        return list.map((d) => {
          const driveRegs = Array.from(registrations.values()).filter((r) => r.driveId === d.id);
          const out: any = { ...d };
          if (include?._count) {
            out._count = { registrations: driveRegs.length };
          }
          if (include?.registrations) {
            const studentId = include.registrations.where?.studentId;
            out.registrations = studentId
              ? driveRegs.filter((r) => r.studentId === studentId)
              : driveRegs;
          }
          return out;
        });
      },
      findUnique: async ({ where, include }: any) => {
        const d = drives.get(where.id);
        if (!d) return null;
        const out: any = { ...d };
        const driveRegs = Array.from(registrations.values()).filter((r) => r.driveId === d.id);
        if (include?._count) out._count = { registrations: driveRegs.length };
        if (include?.registrations) {
          const studentId = include.registrations.where?.studentId;
          out.registrations = studentId
            ? driveRegs.filter((r) => r.studentId === studentId)
            : driveRegs;
        }
        if (include?.assessments) {
          const onlyPublished = include.assessments.where?.isPublished;
          out.assessments = Array.from(assessments.values()).filter(
            (a) => a.driveId === d.id && (onlyPublished === undefined || a.isPublished === onlyPublished)
          );
        }
        return out;
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const created: PlacementDrive = {
          id: randomUUID(),
          companyName: data.companyName,
          roleTitle: data.roleTitle,
          description: data.description,
          packageLpa: data.packageLpa ?? null,
          minCgpa: data.minCgpa ?? 0,
          allowedBranches: data.allowedBranches ?? [],
          maxBacklogs: data.maxBacklogs ?? 0,
          graduationYear: data.graduationYear,
          registrationDeadline: new Date(data.registrationDeadline),
          status: data.status ?? 'DRAFT',
          createdById: data.createdById,
          createdAt: now,
          updatedAt: now,
        };
        drives.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = drives.get(where.id);
        if (!existing) throw new Error('Drive not found');
        const updated: PlacementDrive = { ...existing, ...data, updatedAt: new Date() };
        drives.set(updated.id, updated);
        return { ...updated };
      },
    },

    driveRegistration: {
      findUnique: async ({ where }: any) => {
        if (where.id) return registrations.get(where.id) ?? null;
        if (where.driveId_studentId) {
          const { driveId, studentId } = where.driveId_studentId;
          return (
            Array.from(registrations.values()).find(
              (r) => r.driveId === driveId && r.studentId === studentId
            ) ?? null
          );
        }
        return null;
      },
      findMany: async ({ where, include }: any = {}) => {
        const list = Array.from(registrations.values()).filter((r) => {
          if (where?.driveId && r.driveId !== where.driveId) return false;
          if (where?.studentId && r.studentId !== where.studentId) return false;
          if (where?.status && r.status !== where.status) return false;
          return true;
        });

        return list.map((r) => {
          const out: any = { ...r };
          if (include?.student) {
            const u = users.get(r.studentId)!;
            out.student = {
              id: u.id,
              name: u.name,
              email: u.email,
              studentProfile: getProfileForUser(u.id),
            };
          }
          return out;
        });
      },
      create: async ({ data }: any) => {
        const created: DriveRegistration = {
          id: randomUUID(),
          driveId: data.driveId,
          studentId: data.studentId,
          status: data.status ?? 'REGISTERED',
          registeredAt: new Date(),
        };
        registrations.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = registrations.get(where.id);
        if (!existing) throw new Error('Registration not found');
        const updated = { ...existing, ...data };
        registrations.set(updated.id, updated);
        return { ...updated };
      },
    },

    assessment: {
      findMany: async ({ where, include }: any = {}) => {
        const list = Array.from(assessments.values()).filter((a) => {
          if (where?.isPublished !== undefined && a.isPublished !== where.isPublished) return false;
          if (where?.isMock !== undefined && a.isMock !== where.isMock) return false;
          if (where?.driveId && a.driveId !== where.driveId) return false;
          return true;
        });

        return list.map((a) => {
          const out: any = { ...a };
          if (include?.drive) {
            out.drive = a.driveId ? (drives.get(a.driveId) ?? null) : null;
          }
          if (include?.sections) {
            out.sections = Array.from(sections.values())
              .filter((s) => s.assessmentId === a.id)
              .sort((x, y) => x.orderIndex - y.orderIndex)
              .map((s) => ({
                ...s,
                questions: Array.from(questions.values())
                  .filter((q) => q.sectionId === s.id)
                  .sort((x, y) => x.orderIndex - y.orderIndex),
              }));
          }
          return out;
        });
      },
      findUnique: async ({ where, include }: any) => {
        const a = assessments.get(where.id);
        if (!a) return null;
        const out: any = { ...a };
        if (include?.drive) {
          out.drive = a.driveId ? (drives.get(a.driveId) ?? null) : null;
        }
        if (include?.sections) {
          out.sections = Array.from(sections.values())
            .filter((s) => s.assessmentId === a.id)
            .sort((x, y) => x.orderIndex - y.orderIndex)
            .map((s) => ({
              ...s,
              questions: Array.from(questions.values())
                .filter((q) => q.sectionId === s.id)
                .sort((x, y) => x.orderIndex - y.orderIndex),
            }));
        }
        return out;
      },
      create: async ({ data, include }: any) => {
        const now = new Date();
        const assessmentId = randomUUID();
        const created: Assessment = {
          id: assessmentId,
          driveId: data.driveId ?? null,
          title: data.title,
          description: data.description,
          isMock: data.isMock ?? false,
          durationMinutes: data.durationMinutes,
          startsAt: data.startsAt ?? null,
          endsAt: data.endsAt ?? null,
          totalMarks: data.totalMarks ?? 0,
          isPublished: data.isPublished ?? false,
          createdById: data.createdById,
          createdAt: now,
          updatedAt: now,
        };
        assessments.set(assessmentId, created);

        if (data.sections?.create) {
          for (const secInput of data.sections.create) {
            const secId = randomUUID();
            const sec: Section = {
              id: secId,
              assessmentId,
              title: secInput.title,
              type: secInput.type,
              orderIndex: secInput.orderIndex ?? 0,
              durationMinutes: secInput.durationMinutes ?? null,
            };
            sections.set(secId, sec);

            if (secInput.questions?.create) {
              for (const qInput of secInput.questions.create) {
                const qId = randomUUID();
                questions.set(qId, {
                  id: qId,
                  sectionId: secId,
                  topic: qInput.topic,
                  difficulty: qInput.difficulty ?? 'MEDIUM',
                  type: qInput.type,
                  title: qInput.title,
                  prompt: qInput.prompt,
                  marks: qInput.marks ?? 1,
                  negativeMarks: qInput.negativeMarks ?? 0,
                  options: qInput.options ?? null,
                  correctOption: qInput.correctOption ?? null,
                  starterCode: qInput.starterCode ?? null,
                  testCases: qInput.testCases ?? null,
                  timeLimitMs: qInput.timeLimitMs ?? 2000,
                  orderIndex: qInput.orderIndex ?? 0,
                  createdAt: now,
                  updatedAt: now,
                });
              }
            }
          }
        }

        return db.assessment.findUnique({ where: { id: assessmentId }, include });
      },
      update: async ({ where, data }: any) => {
        const existing = assessments.get(where.id);
        if (!existing) throw new Error('Assessment not found');
        const updated = { ...existing, ...data, updatedAt: new Date() };
        assessments.set(updated.id, updated);
        return { ...updated };
      },
    },

    section: {
      findMany: async ({ where, include }: any = {}) => {
        const list = Array.from(sections.values()).filter(
          (s) => !where?.assessmentId || s.assessmentId === where.assessmentId
        );
        return list.map((s) => ({
          ...s,
          ...(include?.questions
            ? {
                questions: Array.from(questions.values()).filter((q) => q.sectionId === s.id),
              }
            : {}),
        }));
      },
      findUnique: async ({ where, include }: any) => {
        const s = sections.get(where.id);
        if (!s) return null;
        return {
          ...s,
          ...(include?.questions
            ? {
                questions: Array.from(questions.values()).filter((q) => q.sectionId === s.id),
              }
            : {}),
        };
      },
      create: async ({ data }: any) => {
        const created: Section = {
          id: randomUUID(),
          assessmentId: data.assessmentId,
          title: data.title,
          type: data.type,
          orderIndex: data.orderIndex ?? 0,
          durationMinutes: data.durationMinutes ?? null,
        };
        sections.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = sections.get(where.id);
        if (!existing) throw new Error('Section not found');
        const updated = { ...existing, ...data };
        sections.set(updated.id, updated);
        return { ...updated };
      },
      delete: async ({ where }: any) => {
        sections.delete(where.id);
      },
    },

    question: {
      findMany: async ({ where }: any = {}) => {
        return Array.from(questions.values()).filter((q) => {
          if (where?.sectionId === null && q.sectionId !== null) return false;
          if (where?.sectionId && q.sectionId !== where.sectionId) return false;
          if (where?.difficulty && q.difficulty !== where.difficulty) return false;
          if (where?.type && q.type !== where.type) return false;
          if (where?.topic && !matchStringFilter(q.topic, where.topic)) return false;
          if (where?.OR) {
            const anyMatch = where.OR.some(
              (cond: any) =>
                (cond.title && matchStringFilter(q.title, cond.title)) ||
                (cond.topic && matchStringFilter(q.topic, cond.topic))
            );
            if (!anyMatch) return false;
          }
          return true;
        });
      },
      findUnique: async ({ where, include }: any) => {
        const q = questions.get(where.id);
        if (!q) return null;
        return {
          ...q,
          ...(include?.section
            ? { section: q.sectionId ? (sections.get(q.sectionId) ?? null) : null }
            : {}),
        };
      },
      create: async ({ data }: any) => {
        const now = new Date();
        const created: Question = {
          id: randomUUID(),
          sectionId: data.sectionId ?? null,
          topic: data.topic,
          difficulty: data.difficulty ?? 'MEDIUM',
          type: data.type,
          title: data.title,
          prompt: data.prompt,
          marks: data.marks ?? 1,
          negativeMarks: data.negativeMarks ?? 0,
          options: data.options ?? null,
          correctOption: data.correctOption ?? null,
          starterCode: data.starterCode ?? null,
          testCases: data.testCases ?? null,
          timeLimitMs: data.timeLimitMs ?? 2000,
          orderIndex: data.orderIndex ?? 0,
          createdAt: now,
          updatedAt: now,
        };
        questions.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = questions.get(where.id);
        if (!existing) throw new Error('Question not found');
        const updated = { ...existing, ...data, updatedAt: new Date() };
        questions.set(updated.id, updated);
        return { ...updated };
      },
      delete: async ({ where }: any) => {
        questions.delete(where.id);
      },
      deleteMany: async ({ where }: any) => {
        for (const [id, q] of questions.entries()) {
          if (where?.sectionId && q.sectionId === where.sectionId) {
            questions.delete(id);
          }
        }
      },
    },

    attempt: {
      findMany: async ({ where, include }: any = {}) => {
        const list = Array.from(attempts.values()).filter((a) => {
          if (where?.studentId && a.studentId !== where.studentId) return false;
          if (where?.assessmentId) {
            if (typeof where.assessmentId === 'string' && a.assessmentId !== where.assessmentId) {
              return false;
            }
            if (where.assessmentId.in && !where.assessmentId.in.includes(a.assessmentId)) {
              return false;
            }
          }
          if (where?.status && !matchWhereStatus(a.status, where.status)) return false;
          if (where?.tabSwitchCount?.gte !== undefined && a.tabSwitchCount < where.tabSwitchCount.gte) {
            return false;
          }
          return true;
        });

        return list.map((a) => {
          const out: any = { ...a };
          if (include?.assessment) {
            const ass = assessments.get(a.assessmentId)!;
            out.assessment = {
              ...ass,
              drive: ass.driveId ? (drives.get(ass.driveId) ?? null) : null,
              sections: Array.from(sections.values())
                .filter((s) => s.assessmentId === ass.id)
                .map((s) => ({
                  ...s,
                  questions: Array.from(questions.values()).filter((q) => q.sectionId === s.id),
                })),
            };
          }
          if (include?.student) {
            const u = users.get(a.studentId)!;
            out.student = {
              id: u.id,
              name: u.name,
              email: u.email,
              studentProfile: getProfileForUser(u.id),
            };
          }
          if (include?.submissions) {
            out.submissions = Array.from(submissions.values()).filter((s) => s.attemptId === a.id);
          }
          if (include?.proctoringEvents) {
            out.proctoringEvents = Array.from(proctoringEvents.values())
              .filter((e) => e.attemptId === a.id)
              .sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
          }
          return out;
        });
      },
      findUnique: async ({ where, include }: any) => {
        const a = attempts.get(where.id);
        if (!a) return null;
        const out: any = { ...a };
        if (include?.student) {
          const u = users.get(a.studentId)!;
          out.student = {
            id: u.id,
            name: u.name,
            email: u.email,
            studentProfile: getProfileForUser(u.id),
          };
        }
        if (include?.assessment) {
          out.assessment = assessments.get(a.assessmentId) ?? null;
        }
        return out;
      },
      create: async ({ data }: any) => {
        const created: Attempt = {
          id: randomUUID(),
          assessmentId: data.assessmentId,
          studentId: data.studentId,
          status: data.status ?? 'IN_PROGRESS',
          startedAt: data.startedAt ?? new Date(),
          expiresAt: new Date(data.expiresAt),
          submittedAt: data.submittedAt ?? null,
          totalScore: data.totalScore ?? 0,
          maxScore: data.maxScore ?? 0,
          tabSwitchCount: data.tabSwitchCount ?? 0,
        };
        attempts.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = attempts.get(where.id);
        if (!existing) throw new Error('Attempt not found');
        const updated = { ...existing };
        if (data.status !== undefined) updated.status = data.status;
        if (data.submittedAt !== undefined) updated.submittedAt = data.submittedAt;
        if (data.totalScore !== undefined) updated.totalScore = data.totalScore;
        if (data.maxScore !== undefined) updated.maxScore = data.maxScore;
        if (data.tabSwitchCount?.increment !== undefined) {
          updated.tabSwitchCount += data.tabSwitchCount.increment;
        }
        attempts.set(updated.id, updated);
        return { ...updated };
      },
    },

    submission: {
      findMany: async ({ where }: any = {}) => {
        return Array.from(submissions.values()).filter(
          (s) => !where?.attemptId || s.attemptId === where.attemptId
        );
      },
      upsert: async ({ where, update, create }: any) => {
        const { attemptId, questionId } = where.attemptId_questionId;
        const existing = Array.from(submissions.values()).find(
          (s) => s.attemptId === attemptId && s.questionId === questionId
        );
        if (existing) {
          const updated: Submission = {
            ...existing,
            ...update,
            updatedAt: new Date(),
          };
          submissions.set(existing.id, updated);
          return { ...updated };
        }
        const created: Submission = {
          id: randomUUID(),
          attemptId: create.attemptId,
          questionId: create.questionId,
          selectedOption: create.selectedOption ?? null,
          submittedCode: create.submittedCode ?? null,
          language: create.language ?? null,
          passedCases: create.passedCases ?? 0,
          totalCases: create.totalCases ?? 0,
          score: create.score ?? 0,
          isCorrect: create.isCorrect ?? false,
          updatedAt: new Date(),
        };
        submissions.set(created.id, created);
        return { ...created };
      },
      update: async ({ where, data }: any) => {
        const existing = submissions.get(where.id);
        if (!existing) throw new Error('Submission not found');
        const updated = { ...existing, ...data, updatedAt: new Date() };
        submissions.set(updated.id, updated);
        return { ...updated };
      },
    },

    proctoringEvent: {
      findMany: async ({ where }: any = {}) => {
        return Array.from(proctoringEvents.values())
          .filter((e) => !where?.attemptId || e.attemptId === where.attemptId)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      },
      create: async ({ data }: any) => {
        const created: ProctoringEvent = {
          id: randomUUID(),
          attemptId: data.attemptId,
          eventType: data.eventType,
          metadata: data.metadata ?? null,
          createdAt: new Date(),
        };
        proctoringEvents.set(created.id, created);
        return { ...created };
      },
    },
  };

  return db as unknown as PrismaClient;
}
