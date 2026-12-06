import type { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env.js';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { AppError } from '../../utils/errors.js';
import { authService, type AuthService } from './auth.service.js';
import type { LoginInput, RegisterInput, UpdateProfileInput } from './auth.schema.js';

const REFRESH_COOKIE_NAME = 'cb_refresh_token';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: SEVEN_DAYS_MS,
    path: '/api/auth',
  });
}

export function createAuthController(service: AuthService = authService) {
  return {
    register: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.register(req.body as RegisterInput);
        setRefreshCookie(res, result.refreshToken);
        res.status(201).json({
          user: result.user,
          accessToken: result.accessToken,
        });
      } catch (err) {
        next(err);
      }
    },

    login: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.login(req.body as LoginInput);
        setRefreshCookie(res, result.refreshToken);
        res.status(200).json({
          user: result.user,
          accessToken: result.accessToken,
        });
      } catch (err) {
        next(err);
      }
    },

    refresh: async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const rawToken =
          (req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined) ??
          (req.body?.refreshToken as string | undefined);

        if (!rawToken) {
          throw new AppError('Refresh token is missing', 401, 'MISSING_REFRESH_TOKEN');
        }

        const result = await service.refresh(rawToken);
        setRefreshCookie(res, result.refreshToken);
        res.status(200).json({
          user: result.user,
          accessToken: result.accessToken,
        });
      } catch (err) {
        next(err);
      }
    },

    logout: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (req.user) {
          await service.logout(req.user.sub);
        }
        res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
        res.status(200).json({ message: 'Logged out successfully' });
      } catch (err) {
        next(err);
      }
    },

    me: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const user = await service.getMe(req.user!.sub);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },

    updateProfile: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const user = await service.updateProfile(req.user!.sub, req.body as UpdateProfileInput);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
