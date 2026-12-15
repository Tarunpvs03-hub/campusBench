import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createProctoringController } from './proctoring.controller.js';
import { recordProctoringEventSchema } from './proctoring.schema.js';
import type { ProctoringService } from './proctoring.service.js';

export function createProctoringRouter(service?: ProctoringService): Router {
  const router = Router();
  const controller = createProctoringController(service);

  router.use(authenticate);

  router.post(
    '/attempts/:attemptId/events',
    requireRole('STUDENT'),
    validateBody(recordProctoringEventSchema),
    controller.recordEvent
  );
  router.get(
    '/attempts/:attemptId/events',
    requireRole('COORDINATOR', 'RECRUITER'),
    controller.getAttemptEvents
  );
  router.get(
    '/live',
    requireRole('COORDINATOR', 'RECRUITER'),
    controller.getLiveTelemetry
  );

  return router;
}
