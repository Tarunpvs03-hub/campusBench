import type { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAnalyticsRouter } from './modules/analytics/analytics.routes.js';
import { AnalyticsService } from './modules/analytics/analytics.service.js';
import {
  createAssessmentsRouter,
  createQuestionsRouter,
} from './modules/assessments/assessments.routes.js';
import { AssessmentsService } from './modules/assessments/assessments.service.js';
import { createAttemptsRouter } from './modules/attempts/attempts.routes.js';
import { AttemptsService } from './modules/attempts/attempts.service.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createDrivesRouter } from './modules/drives/drives.routes.js';
import { DrivesService } from './modules/drives/drives.service.js';
import { createProctoringRouter } from './modules/proctoring/proctoring.routes.js';
import { ProctoringService } from './modules/proctoring/proctoring.service.js';

export interface AppDependencies {
  db?: PrismaClient;
  authService?: AuthService;
  drivesService?: DrivesService;
  assessmentsService?: AssessmentsService;
  attemptsService?: AttemptsService;
  proctoringService?: ProctoringService;
  analyticsService?: AnalyticsService;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

  const authSvc = deps.authService ?? (deps.db ? new AuthService(deps.db) : undefined);
  const drivesSvc = deps.drivesService ?? (deps.db ? new DrivesService(deps.db) : undefined);
  const assessmentsSvc =
    deps.assessmentsService ?? (deps.db ? new AssessmentsService(deps.db) : undefined);
  const attemptsSvc = deps.attemptsService ?? (deps.db ? new AttemptsService(deps.db) : undefined);
  const proctoringSvc =
    deps.proctoringService ?? (deps.db ? new ProctoringService(deps.db) : undefined);
  const analyticsSvc =
    deps.analyticsService ?? (deps.db ? new AnalyticsService(deps.db) : undefined);

  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
  }

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'campusbench-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(authSvc));
  app.use('/api/drives', createDrivesRouter(drivesSvc));
  app.use('/api/assessments', createAssessmentsRouter(assessmentsSvc));
  app.use('/api/questions', createQuestionsRouter(assessmentsSvc));
  app.use('/api/attempts', createAttemptsRouter(attemptsSvc));
  app.use('/api/proctoring', createProctoringRouter(proctoringSvc));
  app.use('/api/analytics', createAnalyticsRouter(analyticsSvc));

  // Role-verified route example for RBAC smoke checks
  app.get('/api/coordinator/ping', authenticate, requireRole('COORDINATOR'), (_req, res) => {
    res.status(200).json({ ok: true, scope: 'COORDINATOR' });
  });

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
