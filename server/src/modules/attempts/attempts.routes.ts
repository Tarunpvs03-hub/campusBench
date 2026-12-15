import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createAttemptsController } from './attempts.controller.js';
import { runSampleCodeSchema, saveAnswerSchema } from './attempts.schema.js';
import type { AttemptsService } from './attempts.service.js';

export function createAttemptsRouter(service?: AttemptsService): Router {
  const router = Router();
  const controller = createAttemptsController(service);

  router.use(authenticate);

  router.get('/mine', requireRole('STUDENT'), controller.listMine);
  router.post('/assessments/:assessmentId/start', requireRole('STUDENT'), controller.start);
  router.get('/:attemptId', controller.getById);
  router.put(
    '/:attemptId/answers',
    requireRole('STUDENT'),
    validateBody(saveAnswerSchema),
    controller.saveAnswer
  );
  router.post(
    '/:attemptId/run',
    requireRole('STUDENT'),
    validateBody(runSampleCodeSchema),
    controller.runSampleCode
  );
  router.post('/:attemptId/submit', requireRole('STUDENT'), controller.submit);

  return router;
}
