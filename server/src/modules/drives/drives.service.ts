import type {
  DriveRegistration,
  DriveStatus,
  PlacementDrive,
  PrismaClient,
  Role,
  StudentProfile,
} from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/errors.js';
import { evaluateEligibility, type EligibilityResult } from './eligibility.js';
import type {
  CreateDriveInput,
  UpdateDriveInput,
  UpdateRegistrationStatusInput,
} from './drives.schema.js';

export interface ListDrivesQuery {
  status?: DriveStatus;
  graduationYear?: number;
  search?: string;
  eligibleOnly?: boolean;
}

export interface DriveWithStudentContext extends PlacementDrive {
  registrationCount: number;
  eligibility?: EligibilityResult;
  myRegistration?: DriveRegistration | null;
}

export interface DriveRegistrationView {
  id: string;
  driveId: string;
  studentId: string;
  status: DriveRegistration['status'];
  registeredAt: Date;
  student: {
    id: string;
    name: string;
    email: string;
    studentProfile: StudentProfile | null;
  };
}

export class DrivesService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async listDrives(
    actor: { userId: string; role: Role },
    query: ListDrivesQuery = {}
  ): Promise<DriveWithStudentContext[]> {
    const isStaff = actor.role === 'COORDINATOR' || actor.role === 'RECRUITER';

    const drives = await this.db.placementDrive.findMany({
      where: {
        ...(query.status
          ? { status: query.status }
          : isStaff
            ? {}
            : { status: { in: ['OPEN', 'CLOSED', 'COMPLETED'] } }),
        ...(query.graduationYear ? { graduationYear: query.graduationYear } : {}),
        ...(query.search
          ? {
              OR: [
                { companyName: { contains: query.search, mode: 'insensitive' } },
                { roleTitle: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        _count: { select: { registrations: true } },
        ...(actor.role === 'STUDENT'
          ? {
              registrations: {
                where: { studentId: actor.userId },
                take: 1,
              },
            }
          : {}),
      },
      orderBy: [{ registrationDeadline: 'asc' }, { createdAt: 'desc' }],
    });

    let studentProfile: StudentProfile | null = null;
    if (actor.role === 'STUDENT') {
      studentProfile = await this.db.studentProfile.findUnique({
        where: { userId: actor.userId },
      });
    }

    const mapped = drives.map((drive) => {
      const { _count, registrations, ...baseDrive } = drive as typeof drive & {
        registrations?: DriveRegistration[];
      };

      const item: DriveWithStudentContext = {
        ...baseDrive,
        registrationCount: _count.registrations,
      };

      if (actor.role === 'STUDENT') {
        item.myRegistration = registrations?.[0] ?? null;
        if (studentProfile) {
          item.eligibility = evaluateEligibility(studentProfile, baseDrive);
        }
      }

      return item;
    });

    if (actor.role === 'STUDENT' && query.eligibleOnly) {
      return mapped.filter((d) => d.eligibility?.eligible);
    }

    return mapped;
  }

  async getDriveById(
    driveId: string,
    actor: { userId: string; role: Role }
  ): Promise<
    DriveWithStudentContext & {
      assessments: Array<{
        id: string;
        title: string;
        durationMinutes: number;
        totalMarks: number;
        isPublished: boolean;
        startsAt: Date | null;
        endsAt: Date | null;
      }>;
    }
  > {
    const drive = await this.db.placementDrive.findUnique({
      where: { id: driveId },
      include: {
        _count: { select: { registrations: true } },
        assessments: {
          where: actor.role === 'STUDENT' ? { isPublished: true } : {},
          select: {
            id: true,
            title: true,
            durationMinutes: true,
            totalMarks: true,
            isPublished: true,
            startsAt: true,
            endsAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        ...(actor.role === 'STUDENT'
          ? {
              registrations: {
                where: { studentId: actor.userId },
                take: 1,
              },
            }
          : {}),
      },
    });

    if (!drive) {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    if (actor.role === 'STUDENT' && drive.status === 'DRAFT') {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    const { _count, registrations, assessments, ...baseDrive } = drive as typeof drive & {
      registrations?: DriveRegistration[];
    };

    const result: DriveWithStudentContext & { assessments: typeof assessments } = {
      ...baseDrive,
      registrationCount: _count.registrations,
      assessments,
    };

    if (actor.role === 'STUDENT') {
      result.myRegistration = registrations?.[0] ?? null;
      const profile = await this.db.studentProfile.findUnique({
        where: { userId: actor.userId },
      });
      if (profile) {
        result.eligibility = evaluateEligibility(profile, baseDrive);
      }
    }

    return result;
  }

  async createDrive(createdById: string, input: CreateDriveInput): Promise<PlacementDrive> {
    return this.db.placementDrive.create({
      data: {
        companyName: input.companyName,
        roleTitle: input.roleTitle,
        description: input.description,
        packageLpa: input.packageLpa ?? null,
        minCgpa: input.minCgpa,
        allowedBranches: input.allowedBranches,
        maxBacklogs: input.maxBacklogs,
        graduationYear: input.graduationYear,
        registrationDeadline: input.registrationDeadline,
        status: input.status,
        createdById,
      },
    });
  }

  async updateDrive(
    driveId: string,
    actor: { userId: string; role: Role },
    input: UpdateDriveInput
  ): Promise<PlacementDrive> {
    const existing = await this.db.placementDrive.findUnique({ where: { id: driveId } });
    if (!existing) {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    if (actor.role === 'RECRUITER' && existing.createdById !== actor.userId) {
      throw new AppError('Recruiters can only edit drives they created', 403, 'FORBIDDEN');
    }

    return this.db.placementDrive.update({
      where: { id: driveId },
      data: {
        ...input,
      },
    });
  }

  async registerForDrive(driveId: string, studentId: string): Promise<DriveRegistration> {
    const [drive, profile, existingReg] = await Promise.all([
      this.db.placementDrive.findUnique({ where: { id: driveId } }),
      this.db.studentProfile.findUnique({ where: { userId: studentId } }),
      this.db.driveRegistration.findUnique({
        where: { driveId_studentId: { driveId, studentId } },
      }),
    ]);

    if (!drive || drive.status === 'DRAFT') {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    if (!profile) {
      throw new AppError('Student academic profile is required to register', 400, 'PROFILE_REQUIRED');
    }

    if (existingReg) {
      throw new AppError('You are already registered for this drive', 409, 'ALREADY_REGISTERED');
    }

    const eligibility = evaluateEligibility(profile, drive);
    if (!eligibility.checks.driveOpen) {
      throw new AppError(
        `Drive is not open for registration (status: ${drive.status})`,
        400,
        'DRIVE_NOT_OPEN',
        { reasons: eligibility.reasons }
      );
    }

    if (!eligibility.checks.beforeDeadline) {
      throw new AppError('Registration deadline has passed', 400, 'DEADLINE_PASSED', {
        reasons: eligibility.reasons,
      });
    }

    if (!eligibility.academicallyEligible) {
      throw new AppError('You do not meet the eligibility criteria for this drive', 403, 'NOT_ELIGIBLE', {
        reasons: eligibility.reasons,
        checks: eligibility.checks,
      });
    }

    return this.db.driveRegistration.create({
      data: {
        driveId,
        studentId,
        status: 'REGISTERED',
      },
    });
  }

  async listRegistrations(
    driveId: string,
    actor: { userId: string; role: Role },
    filters: { status?: DriveRegistration['status']; branch?: string } = {}
  ): Promise<DriveRegistrationView[]> {
    const drive = await this.db.placementDrive.findUnique({ where: { id: driveId } });
    if (!drive) {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    if (actor.role === 'RECRUITER' && drive.createdById !== actor.userId) {
      throw new AppError('Recruiters can only view registrations for their own drives', 403, 'FORBIDDEN');
    }

    const registrations = await this.db.driveRegistration.findMany({
      where: {
        driveId,
        ...(filters.status ? { status: filters.status } : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            email: true,
            studentProfile: true,
          },
        },
      },
      orderBy: { registeredAt: 'desc' },
    });

    if (filters.branch) {
      const targetBranch = filters.branch.trim().toUpperCase();
      return registrations.filter(
        (r) => r.student.studentProfile?.branch.toUpperCase() === targetBranch
      );
    }

    return registrations;
  }

  async updateRegistrationStatus(
    driveId: string,
    registrationId: string,
    actor: { userId: string; role: Role },
    input: UpdateRegistrationStatusInput
  ): Promise<DriveRegistration> {
    const drive = await this.db.placementDrive.findUnique({ where: { id: driveId } });
    if (!drive) {
      throw new AppError('Placement drive not found', 404, 'DRIVE_NOT_FOUND');
    }

    if (actor.role === 'RECRUITER' && drive.createdById !== actor.userId) {
      throw new AppError('Recruiters can only update registrations for their own drives', 403, 'FORBIDDEN');
    }

    const registration = await this.db.driveRegistration.findUnique({
      where: { id: registrationId },
    });

    if (!registration || registration.driveId !== driveId) {
      throw new AppError('Registration not found for this drive', 404, 'REGISTRATION_NOT_FOUND');
    }

    return this.db.driveRegistration.update({
      where: { id: registrationId },
      data: { status: input.status },
    });
  }
}

export const drivesService = new DrivesService();
