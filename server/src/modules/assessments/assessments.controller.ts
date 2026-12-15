import type { NextFunction, Response } from 'express';
import type { Difficulty, QuestionType } from '@prisma/client';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { assessmentsService, type AssessmentsService } from './assessments.service.js';
import type {
  AttachQuestionInput,
  CreateAssessmentInput,
  CreateSectionInput,
  QuestionPayloadInput,
  UpdateAssessmentInput,
  UpdateQuestionInput,
  UpdateSectionInput,
} from './assessments.schema.js';

export function createAssessmentsController(service: AssessmentsService = assessmentsService) {
  return {
    listAssessments: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const isMock =
          req.query.isMock === 'true' ? true : req.query.isMock === 'false' ? false : undefined;
        const driveId = req.query.driveId ? String(req.query.driveId) : undefined;
        const includeUnpublished = req.query.includeUnpublished !== 'false';

        const assessments = await service.listAssessments(
          { userId: req.user!.sub, role: req.user!.role },
          { isMock, driveId, includeUnpublished }
        );
        res.status(200).json({ assessments });
      } catch (err) {
        next(err);
      }
    },

    getAssessment: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const assessment = await service.getAssessmentById(String(req.params.id), {
          userId: req.user!.sub,
          role: req.user!.role,
        });
        res.status(200).json({ assessment });
      } catch (err) {
        next(err);
      }
    },

    createAssessment: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const assessment = await service.createAssessment(
          { userId: req.user!.sub, role: req.user!.role },
          req.body as CreateAssessmentInput
        );
        res.status(201).json({ assessment });
      } catch (err) {
        next(err);
      }
    },

    updateAssessment: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const assessment = await service.updateAssessment(
          String(req.params.id),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as UpdateAssessmentInput
        );
        res.status(200).json({ assessment });
      } catch (err) {
        next(err);
      }
    },

    addSection: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const section = await service.addSection(
          String(req.params.id),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as CreateSectionInput
        );
        res.status(201).json({ section });
      } catch (err) {
        next(err);
      }
    },

    updateSection: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const section = await service.updateSection(
          String(req.params.id),
          String(req.params.sectionId),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as UpdateSectionInput
        );
        res.status(200).json({ section });
      } catch (err) {
        next(err);
      }
    },

    deleteSection: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        await service.deleteSection(String(req.params.id), String(req.params.sectionId), {
          userId: req.user!.sub,
          role: req.user!.role,
        });
        res.status(200).json({ message: 'Section removed' });
      } catch (err) {
        next(err);
      }
    },

    addQuestionToSection: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const question = await service.addQuestionToSection(
          String(req.params.id),
          String(req.params.sectionId),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as AttachQuestionInput
        );
        res.status(201).json({ question });
      } catch (err) {
        next(err);
      }
    },

    removeQuestionFromAssessment: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        await service.removeQuestionFromAssessment(
          String(req.params.id),
          String(req.params.questionId),
          { userId: req.user!.sub, role: req.user!.role }
        );
        res.status(200).json({ message: 'Question removed from assessment' });
      } catch (err) {
        next(err);
      }
    },

    listQuestionBank: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const topic = req.query.topic ? String(req.query.topic) : undefined;
        const difficulty = req.query.difficulty as Difficulty | undefined;
        const type = req.query.type as QuestionType | undefined;
        const search = req.query.search ? String(req.query.search) : undefined;
        const bankOnly = req.query.bankOnly !== 'false';

        const questions = await service.listQuestionBank({
          topic,
          difficulty,
          type,
          search,
          bankOnly,
        });
        res.status(200).json({ questions });
      } catch (err) {
        next(err);
      }
    },

    createBankQuestion: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const question = await service.createBankQuestion(req.body as QuestionPayloadInput);
        res.status(201).json({ question });
      } catch (err) {
        next(err);
      }
    },

    updateQuestion: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const question = await service.updateQuestion(
          String(req.params.id),
          req.body as UpdateQuestionInput
        );
        res.status(200).json({ question });
      } catch (err) {
        next(err);
      }
    },

    deleteQuestion: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        await service.deleteQuestion(String(req.params.id));
        res.status(200).json({ message: 'Question deleted' });
      } catch (err) {
        next(err);
      }
    },
  };
}
