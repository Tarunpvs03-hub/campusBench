import { Router } from 'express';
import { authenticate } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/validate.js';
import { createAuthController } from './auth.controller.js';
import { loginSchema, registerSchema, updateProfileSchema } from './auth.schema.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(service?: AuthService): Router {
  const router = Router();
  const controller = createAuthController(service);

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', authenticate, controller.logout);
  router.get('/me', authenticate, controller.me);
  router.patch('/profile', authenticate, validateBody(updateProfileSchema), controller.updateProfile);

  return router;
}
