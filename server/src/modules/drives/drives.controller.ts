import type { NextFunction, Response } from 'express';
import type { DriveRegistration, DriveStatus } from '@prisma/client';
import type { AuthenticatedRequest } from '../../middleware/auth.js';
import { drivesService, type DrivesService } from './drives.service.js';
import type {
  CreateDriveInput,
  UpdateDriveInput,
  UpdateRegistrationStatusInput,
} from './drives.schema.js';

export function createDrivesController(service: DrivesService = drivesService) {
  return {
    list: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const status = req.query.status as DriveStatus | undefined;
        const graduationYear = req.query.graduationYear
          ? Number(req.query.graduationYear)
          : undefined;
        const search = req.query.search ? String(req.query.search) : undefined;
        const eligibleOnly = req.query.eligibleOnly === 'true';

        const drives = await service.listDrives(
          { userId: req.user!.sub, role: req.user!.role },
          {
            status,
            graduationYear: Number.isFinite(graduationYear) ? graduationYear : undefined,
            search,
            eligibleOnly,
          }
        );
        res.status(200).json({ drives });
      } catch (err) {
        next(err);
      }
    },

    getById: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const drive = await service.getDriveById(String(req.params.id), {
          userId: req.user!.sub,
          role: req.user!.role,
        });
        res.status(200).json({ drive });
      } catch (err) {
        next(err);
      }
    },

    create: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const drive = await service.createDrive(req.user!.sub, req.body as CreateDriveInput);
        res.status(201).json({ drive });
      } catch (err) {
        next(err);
      }
    },

    update: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const drive = await service.updateDrive(
          String(req.params.id),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as UpdateDriveInput
        );
        res.status(200).json({ drive });
      } catch (err) {
        next(err);
      }
    },

    register: async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
      try {
        const registration = await service.registerForDrive(String(req.params.id), req.user!.sub);
        res.status(201).json({ registration });
      } catch (err) {
        next(err);
      }
    },

    listRegistrations: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const status = req.query.status as DriveRegistration['status'] | undefined;
        const branch = req.query.branch ? String(req.query.branch) : undefined;
        const registrations = await service.listRegistrations(
          String(req.params.id),
          { userId: req.user!.sub, role: req.user!.role },
          { status, branch }
        );
        res.status(200).json({ registrations });
      } catch (err) {
        next(err);
      }
    },

    updateRegistrationStatus: async (
      req: AuthenticatedRequest,
      res: Response,
      next: NextFunction
    ): Promise<void> => {
      try {
        const registration = await service.updateRegistrationStatus(
          String(req.params.id),
          String(req.params.registrationId),
          { userId: req.user!.sub, role: req.user!.role },
          req.body as UpdateRegistrationStatusInput
        );
        res.status(200).json({ registration });
      } catch (err) {
        next(err);
      }
    },
  };
}
