import { randomUUID } from 'node:crypto';
import type { PrismaClient, Role, StudentProfile, User } from '@prisma/client';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { AuthService } from '../src/modules/auth/auth.service.js';

interface StoredUser extends User {
  studentProfile: StudentProfile | null;
}

function createInMemoryPrisma(): PrismaClient {
  const users = new Map<string, StoredUser>();

  const db = {
    user: {
      findUnique: async ({
        where,
        include,
      }: {
        where: { id?: string; email?: string };
        include?: { studentProfile?: boolean };
      }) => {
        const found = Array.from(users.values()).find((u) =>
          where.id ? u.id === where.id : u.email === where.email
        );
        if (!found) return null;
        return include?.studentProfile ? { ...found } : { ...found, studentProfile: undefined };
      },
      create: async ({
        data,
      }: {
        data: {
          name: string;
          email: string;
          passwordHash: string;
          role: Role;
          studentProfile?: {
            create: {
              rollNumber?: string;
              branch: string;
              cgpa: number;
              activeBacklogs: number;
              graduationYear: number;
              skills: string[];
            };
          };
        };
      }) => {
        const id = randomUUID();
        const now = new Date();
        const profileData = data.studentProfile?.create;
        const studentProfile: StudentProfile | null = profileData
          ? {
              id: randomUUID(),
              userId: id,
              rollNumber: profileData.rollNumber ?? null,
              branch: profileData.branch,
              cgpa: profileData.cgpa,
              activeBacklogs: profileData.activeBacklogs,
              graduationYear: profileData.graduationYear,
              skills: profileData.skills,
              createdAt: now,
              updatedAt: now,
            }
          : null;

        const created: StoredUser = {
          id,
          email: data.email,
          name: data.name,
          passwordHash: data.passwordHash,
          role: data.role,
          refreshTokenHash: null,
          createdAt: now,
          updatedAt: now,
          studentProfile,
        };
        users.set(id, created);
        return { ...created };
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          name?: string;
          refreshTokenHash?: string | null;
          studentProfile?: { update: Partial<StudentProfile> };
        };
      }) => {
        const existing = users.get(where.id);
        if (!existing) throw new Error('User not found');

        if (data.name !== undefined) existing.name = data.name;
        if (data.refreshTokenHash !== undefined) existing.refreshTokenHash = data.refreshTokenHash;
        if (data.studentProfile?.update && existing.studentProfile) {
          existing.studentProfile = {
            ...existing.studentProfile,
            ...data.studentProfile.update,
            updatedAt: new Date(),
          };
        }
        existing.updatedAt = new Date();
        users.set(existing.id, existing);
        return { ...existing };
      },
    },
  };

  return db as unknown as PrismaClient;
}

describe('CampusBench Auth & RBAC API', () => {
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    const db = createInMemoryPrisma();
    const authService = new AuthService(db);
    app = createApp({ authService });
  });

  const sampleStudent = {
    name: 'Tarun Kumar',
    email: 'tarun@campus.edu',
    password: 'Password123!',
    role: 'STUDENT' as const,
    studentProfile: {
      rollNumber: '22CSE042',
      branch: 'cse',
      cgpa: 8.6,
      activeBacklogs: 0,
      graduationYear: 2027,
      skills: ['TypeScript', 'PostgreSQL'],
    },
  };

  it('responds ok on GET /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('campusbench-api');
  });

  it('rejects student registration without academic profile', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Tarun',
      email: 'tarun@campus.edu',
      password: 'Password123!',
      role: 'STUDENT',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('PROFILE_REQUIRED');
  });

  it('registers a student, normalizes branch, sets refresh cookie, and hides sensitive hashes', async () => {
    const res = await request(app).post('/api/auth/register').send(sampleStudent);

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toBeTypeOf('string');
    expect(res.body.user.email).toBe('tarun@campus.edu');
    expect(res.body.user.studentProfile.branch).toBe('CSE');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.refreshTokenHash).toBeUndefined();
    expect(res.headers['set-cookie']?.[0]).toContain('cb_refresh_token=');
  });

  it('prevents duplicate email registration', async () => {
    await request(app).post('/api/auth/register').send(sampleStudent);
    const dup = await request(app).post('/api/auth/register').send(sampleStudent);

    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('EMAIL_EXISTS');
  });

  it('logs in with valid credentials and rejects wrong password', async () => {
    await request(app).post('/api/auth/register').send(sampleStudent);

    const bad = await request(app).post('/api/auth/login').send({
      email: 'tarun@campus.edu',
      password: 'WrongPassword!',
    });
    expect(bad.status).toBe(401);

    const ok = await request(app).post('/api/auth/login').send({
      email: 'tarun@campus.edu',
      password: 'Password123!',
    });
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeTypeOf('string');
  });

  it('rotates refresh tokens and revokes session on token reuse', async () => {
    const reg = await request(app).post('/api/auth/register').send(sampleStudent);
    const cookie1 = reg.headers['set-cookie'][0];

    const refreshed = await request(app).post('/api/auth/refresh').set('Cookie', cookie1);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.accessToken).toBeTypeOf('string');

    // Reusing old token should fail and revoke active session
    const reuse = await request(app).post('/api/auth/refresh').set('Cookie', cookie1);
    expect(reuse.status).toBe(401);
    expect(reuse.body.error.code).toBe('SESSION_REVOKED');
  });

  it('enforces RBAC on coordinator-only endpoints', async () => {
    const studentRes = await request(app).post('/api/auth/register').send(sampleStudent);
    const studentToken = studentRes.body.accessToken as string;

    const unauth = await request(app).get('/api/coordinator/ping');
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .get('/api/coordinator/ping')
      .set('Authorization', `Bearer ${studentToken}`);
    expect(forbidden.status).toBe(403);

    const coordRes = await request(app).post('/api/auth/register').send({
      name: 'TPO Lead',
      email: 'tpo@campus.edu',
      password: 'Password123!',
      role: 'COORDINATOR',
    });
    const coordToken = coordRes.body.accessToken as string;

    const allowed = await request(app)
      .get('/api/coordinator/ping')
      .set('Authorization', `Bearer ${coordToken}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.scope).toBe('COORDINATOR');
  });

  it('allows authenticated students to fetch and update their profile', async () => {
    const reg = await request(app).post('/api/auth/register').send(sampleStudent);
    const token = reg.body.accessToken as string;

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('tarun@campus.edu');

    const patch = await request(app)
      .patch('/api/auth/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ cgpa: 8.95, skills: ['TypeScript', 'PostgreSQL', 'DSA'] });

    expect(patch.status).toBe(200);
    expect(patch.body.user.studentProfile.cgpa).toBe(8.95);
    expect(patch.body.user.studentProfile.skills).toContain('DSA');
  });
});
