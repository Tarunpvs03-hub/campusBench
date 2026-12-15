import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createAssessmentsController } from './assessments.controller.js';
import {
  attachQuestionToSectionSchema,
  createAssessmentSchema,
  createSectionSchema,
  questionPayloadSchema,
  updateAssessmentSchema,
  updateQuestionSchema,
  updateSectionSchema,
} from './assessments.schema.js';
import type { AssessmentsService } from './assessments.service.js';

export function createAssessmentsRouter(service?: AssessmentsService): Router {
  const router = Router();
  const controller = createAssessmentsController(service);

  router.use(authenticate);

  router.get('/', controller.listAssessments);
  router.get('/:id', controller.getAssessment);

  router.post(
    '/',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(createAssessmentSchema),
    controller.createAssessment
  );
  router.patch(
    '/:id',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(updateAssessmentSchema),
    controller.updateAssessment
  );
  router.post(
    '/:id/sections',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(createSectionSchema),
    controller.addSection
  );
  router.patch(
    '/:id/sections/:sectionId',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(updateSectionSchema),
    controller.updateSection
  );
  router.delete(
    '/:id/sections/:sectionId',
    requireRole('COORDINATOR', 'RECRUITER'),
    controller.deleteSection
  );
  router.post(
    '/:id/sections/:sectionId/questions',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(attachQuestionToSectionSchema),
    controller.addQuestionToSection
  );
  router.delete(
    '/:id/questions/:questionId',
    requireRole('COORDINATOR', 'RECRUITER'),
    controller.removeQuestionFromAssessment
  );

  return router;
}

export function createQuestionsRouter(service?: AssessmentsService): Router {
  const router = Router();
  const controller = createAssessmentsController(service);

  router.use(authenticate, requireRole('COORDINATOR', 'RECRUITER'));

  router.get('/', controller.listQuestionBank);
  router.post('/', validateBody(questionPayloadSchema), controller.createBankQuestion);
  router.patch('/:id', validateBody(updateQuestionSchema), controller.updateQuestion);
  router.delete('/:id', controller.deleteQuestion);

  return router;
}
