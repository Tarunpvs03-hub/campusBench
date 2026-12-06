import type { PrismaClient, Role, StudentProfile, User } from '@prisma/client';
import { prisma as defaultPrisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/errors.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../../utils/jwt.js';
import { hashSecret, hashToken, verifySecret, verifyTokenHash } from '../../utils/password.js';
import type { LoginInput, RegisterInput, UpdateProfileInput } from './auth.schema.js';

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: Date;
  studentProfile: StudentProfile | null;
}

export interface AuthResult {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
}

type UserWithProfile = User & { studentProfile: StudentProfile | null };

function toSafeUser(user: UserWithProfile): SafeUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    studentProfile: user.studentProfile,
  };
}

export class AuthService {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const existing = await this.db.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_EXISTS');
    }

    if (input.role === 'STUDENT' && !input.studentProfile) {
      throw new AppError(
        'Student registration requires academic profile details (branch, cgpa, graduationYear)',
        400,
        'PROFILE_REQUIRED'
      );
    }

    const passwordHash = await hashSecret(input.password);

    const createdUser = await this.db.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
        ...(input.role === 'STUDENT' && input.studentProfile
          ? {
              studentProfile: {
                create: {
                  rollNumber: input.studentProfile.rollNumber,
                  branch: input.studentProfile.branch.toUpperCase(),
                  cgpa: input.studentProfile.cgpa,
                  activeBacklogs: input.studentProfile.activeBacklogs,
                  graduationYear: input.studentProfile.graduationYear,
                  skills: input.studentProfile.skills,
                },
              },
            }
          : {}),
      },
      include: { studentProfile: true },
    });

    return this.issueTokens(createdUser);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.db.user.findUnique({
      where: { email: input.email },
      include: { studentProfile: true },
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await verifySecret(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    return this.issueTokens(user);
  }

  async refresh(rawToken: string): Promise<AuthResult> {
    let payload: ReturnType<typeof verifyRefreshToken>;
    try {
      payload = verifyRefreshToken(rawToken);
    } catch {
      throw new AppError('Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
    }

    const user = await this.db.user.findUnique({
      where: { id: payload.sub },
      include: { studentProfile: true },
    });

    if (!user || !user.refreshTokenHash) {
      throw new AppError('Session no longer active', 401, 'SESSION_REVOKED');
    }

    const matches = verifyTokenHash(rawToken, user.refreshTokenHash);
    if (!matches) {
      // Reuse or stolen token defense: revoke stored token hash
      await this.db.user.update({
        where: { id: user.id },
        data: { refreshTokenHash: null },
      });
      throw new AppError('Refresh token mismatch; session revoked', 401, 'SESSION_REVOKED');
    }

    return this.issueTokens(user);
  }

  async logout(userId: string): Promise<void> {
    await this.db.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
  }

  async getMe(userId: string): Promise<SafeUser> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      include: { studentProfile: true },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    return toSafeUser(user);
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<SafeUser> {
    const user = await this.db.user.findUnique({
      where: { id: userId },
      include: { studentProfile: true },
    });

    if (!user) {
      throw new AppError('User not found', 404, 'USER_NOT_FOUND');
    }

    const { name, ...profileFields } = input;
    const hasProfileUpdates = Object.keys(profileFields).length > 0;

    if (hasProfileUpdates && user.role !== 'STUDENT') {
      throw new AppError('Only student accounts have academic profiles', 400, 'NOT_A_STUDENT');
    }

    const updated = await this.db.user.update({
      where: { id: userId },
      data: {
        ...(name ? { name } : {}),
        ...(hasProfileUpdates && user.studentProfile
          ? {
              studentProfile: {
                update: {
                  ...profileFields,
                  ...(profileFields.branch ? { branch: profileFields.branch.toUpperCase() } : {}),
                },
              },
            }
          : {}),
      },
      include: { studentProfile: true },
    });

    return toSafeUser(updated);
  }

  private async issueTokens(user: UserWithProfile): Promise<AuthResult> {
    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    const refreshToken = signRefreshToken({
      sub: user.id,
      role: user.role,
    });

    const refreshTokenHash = hashToken(refreshToken);

    await this.db.user.update({
      where: { id: user.id },
      data: { refreshTokenHash },
    });

    return {
      user: toSafeUser(user),
      accessToken,
      refreshToken,
    };
  }
}

export const authService = new AuthService();
