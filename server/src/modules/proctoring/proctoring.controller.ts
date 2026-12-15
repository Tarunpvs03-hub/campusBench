import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { proctoringService, type ProctoringService } from './proctoring.service.js';
import type { RecordProctoringEventInput } from './proctoring.schema.js';

export function createProctoringController(service: ProctoringService = proctoringService) {
  return {
    recordEvent: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const result = await service.recordEvent(
          String(req.params.attemptId),
          req.user!.sub,
          req.body as RecordProctoringEventInput
        );
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },

    getAttemptEvents: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const result = await service.getAttemptEvents(String(req.params.attemptId));
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    getLiveTelemetry: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const assessmentId = req.query.assessmentId ? String(req.query.assessmentId) : undefined;
        const minTabSwitches = req.query.minTabSwitches
          ? Number(req.query.minTabSwitches)
          : undefined;
        const result = await service.getLiveTelemetry({
          assessmentId,
          minTabSwitches: Number.isFinite(minTabSwitches) ? minTabSwitches : undefined,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
