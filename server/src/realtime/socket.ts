import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';
import { verifyAccessToken, type AccessTokenPayload } from '../utils/jwt.js';

export interface ProctoringBroadcastPayload {
  id: string;
  attemptId: string;
  assessmentId: string;
  studentId: string;
  studentName: string;
  eventType: string;
  tabSwitchCount: number;
  metadata: unknown;
  createdAt: string;
}

let ioInstance: SocketIOServer | null = null;

export function getIO(): SocketIOServer | null {
  return ioInstance;
}

export function emitProctoringEvent(payload: ProctoringBroadcastPayload): void {
  if (!ioInstance) return;
  ioInstance.to('proctor:global').emit('proctoring:event', payload);
  ioInstance.to(`proctor:assessment:${payload.assessmentId}`).emit('proctoring:event', payload);
}

export function initSocketServer(httpServer: HttpServer): SocketIOServer {
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');

    if (!token) {
      next(new Error('Unauthorized'));
      return;
    }

    try {
      const user = verifyAccessToken(token);
      (socket.data as { user?: AccessTokenPayload }).user = user;
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    const user = (socket.data as { user?: AccessTokenPayload }).user;
    if (!user) {
      socket.disconnect();
      return;
    }

    socket.on('attempt:join', async (attemptId: string) => {
      if (typeof attemptId !== 'string' || !attemptId) return;

      const attempt = await prisma.attempt.findUnique({ where: { id: attemptId } });
      if (!attempt) return;
      if (user.role === 'STUDENT' && attempt.studentId !== user.sub) return;

      await socket.join(`attempt:${attemptId}`);
      const now = Date.now();
      const remainingMs = Math.max(0, new Date(attempt.expiresAt).getTime() - now);

      socket.emit('attempt:timer_sync', {
        attemptId: attempt.id,
        serverNow: new Date(now).toISOString(),
        expiresAt: attempt.expiresAt.toISOString(),
        remainingMs,
        status: attempt.status,
      });
    });

    socket.on('attempt:ping', async (attemptId: string) => {
      if (typeof attemptId !== 'string' || !attemptId) return;
      const attempt = await prisma.attempt.findUnique({ where: { id: attemptId } });
      if (!attempt) return;
      if (user.role === 'STUDENT' && attempt.studentId !== user.sub) return;

      const now = Date.now();
      const remainingMs = Math.max(0, new Date(attempt.expiresAt).getTime() - now);
      socket.emit('attempt:timer_sync', {
        attemptId: attempt.id,
        serverNow: new Date(now).toISOString(),
        expiresAt: attempt.expiresAt.toISOString(),
        remainingMs,
        status: attempt.status,
      });
    });

    socket.on('proctor:join', async (assessmentId?: string) => {
      if (user.role !== 'COORDINATOR' && user.role !== 'RECRUITER') return;
      await socket.join('proctor:global');
      if (typeof assessmentId === 'string' && assessmentId) {
        await socket.join(`proctor:assessment:${assessmentId}`);
      }
    });
  });

  ioInstance = io;
  return io;
}
