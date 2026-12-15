import { Router } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createDrivesController } from './drives.controller.js';
import {
  createDriveSchema,
  updateDriveSchema,
  updateRegistrationStatusSchema,
} from './drives.schema.js';
import type { DrivesService } from './drives.service.js';

export function createDrivesRouter(service?: DrivesService): Router {
  const router = Router();
  const controller = createDrivesController(service);

  router.use(authenticate);

  router.get('/', controller.list);
  router.get('/:id', controller.getById);
  router.post('/', requireRole('COORDINATOR', 'RECRUITER'), validateBody(createDriveSchema), controller.create);
  router.patch('/:id', requireRole('COORDINATOR', 'RECRUITER'), validateBody(updateDriveSchema), controller.update);
  router.post('/:id/register', requireRole('STUDENT'), controller.register);
  router.get('/:id/registrations', requireRole('COORDINATOR', 'RECRUITER'), controller.listRegistrations);
  router.patch(
    '/:id/registrations/:registrationId',
    requireRole('COORDINATOR', 'RECRUITER'),
    validateBody(updateRegistrationStatusSchema),
    controller.updateRegistrationStatus
  );

  return router;
}
