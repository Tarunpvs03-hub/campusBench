import type { NextFunction, Response } from 'express';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { attemptsService, type AttemptsService } from './attempts.service.js';
import type { RunSampleCodeInput, SaveAnswerInput } from './attempts.schema.js';

export function createAttemptsController(service: AttemptsService = attemptsService) {
  return {
    listMine: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const attempts = await service.listMyAttempts(req.user!.sub);
        res.status(200).json({ attempts });
      } catch (err) {
        next(err);
      }
    },

    start: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.startAttempt(String(req.params.assessmentId), req.user!.sub);
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.getAttemptById(String(req.params.attemptId), {
          userId: req.user!.sub,
          role: req.user!.role,
        });
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    saveAnswer: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const result = await service.saveAnswer(
          String(req.params.attemptId),
          req.user!.sub,
          req.body as SaveAnswerInput
        );
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    runSampleCode: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const evaluation = await service.runSampleCode(
          String(req.params.attemptId),
          req.user!.sub,
          req.body as RunSampleCodeInput
        );
        res.status(200).json({ evaluation });
      } catch (err) {
        next(err);
      }
    },

    submit: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const result = await service.submitAttempt(String(req.params.attemptId), req.user!.sub);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
