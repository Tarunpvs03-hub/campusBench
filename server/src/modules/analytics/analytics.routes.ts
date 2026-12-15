import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { createAnalyticsController } from './analytics.controller.js';
import type { AnalyticsService } from './analytics.service.js';

export function createAnalyticsRouter(service?: AnalyticsService): Router {
  const router = Router();
  const controller = createAnalyticsController(service);

  router.use(authenticate);

  router.get('/student', requireRole('STUDENT'), controller.studentAnalytics);
  router.get(
    '/assessments/:assessmentId',
    requireRole('COORDINATOR', 'RECRUITER'),
    controller.assessmentAnalytics
  );
  router.get('/overview', requireRole('COORDINATOR', 'RECRUITER'), controller.campusOverview);

  return router;
}
