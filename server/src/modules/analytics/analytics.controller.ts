import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { analyticsService, type AnalyticsService } from './analytics.service.js';

export function createAnalyticsController(service: AnalyticsService = analyticsService) {
  return {
    studentAnalytics: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const analytics = await service.getStudentAnalytics(req.user!.sub);
        res.status(200).json(analytics);
      } catch (err) {
        next(err);
      }
    },

    assessmentAnalytics: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const analytics = await service.getAssessmentAnalytics(String(req.params.assessmentId));
        res.status(200).json(analytics);
      } catch (err) {
        next(err);
      }
    },

    campusOverview: async (
      _req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const overview = await service.getCampusOverview();
        res.status(200).json(overview);
      } catch (err) {
        next(err);
      }
    },
  };
}
