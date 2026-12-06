import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { authenticate, requireRole } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import type { AuthService } from './modules/auth/auth.service.js';

export interface AppDependencies {
  authService?: AuthService;
}

export function createApp(deps: AppDependencies = {}): Express {
  const app = express();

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

  app.use('/api/auth', createAuthRouter(deps.authService));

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
