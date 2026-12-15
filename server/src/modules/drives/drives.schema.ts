import { z } from 'zod';

export const driveStatusSchema = z.enum(['DRAFT', 'OPEN', 'CLOSED', 'COMPLETED']);
export const registrationStatusSchema = z.enum(['REGISTERED', 'SHORTLISTED', 'REJECTED']);

export const createDriveSchema = z.object({
  companyName: z.string().trim().min(2).max(120),
  roleTitle: z.string().trim().min(2).max(120),
  description: z.string().trim().min(10).max(5000),
  packageLpa: z.coerce.number().min(0).max(500).nullable().optional(),
  minCgpa: z.coerce.number().min(0).max(10).default(0),
  allowedBranches: z
    .array(z.string().trim().min(2).max(40))
    .max(30)
    .default([])
    .transform((arr) => Array.from(new Set(arr.map((b) => b.toUpperCase())))),
  maxBacklogs: z.coerce.number().int().min(0).max(20).default(0),
  graduationYear: z.coerce.number().int().min(2020).max(2035),
  registrationDeadline: z.coerce.date(),
  status: driveStatusSchema.default('DRAFT'),
});

export const updateDriveSchema = z.object({
  companyName: z.string().trim().min(2).max(120).optional(),
  roleTitle: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(10).max(5000).optional(),
  packageLpa: z.coerce.number().min(0).max(500).nullable().optional(),
  minCgpa: z.coerce.number().min(0).max(10).optional(),
  allowedBranches: z
    .array(z.string().trim().min(2).max(40))
    .max(30)
    .transform((arr) => Array.from(new Set(arr.map((b) => b.toUpperCase()))))
    .optional(),
  maxBacklogs: z.coerce.number().int().min(0).max(20).optional(),
  graduationYear: z.coerce.number().int().min(2020).max(2035).optional(),
  registrationDeadline: z.coerce.date().optional(),
  status: driveStatusSchema.optional(),
});

export const updateRegistrationStatusSchema = z.object({
  status: registrationStatusSchema,
});

export type CreateDriveInput = z.infer<typeof createDriveSchema>;
export type UpdateDriveInput = z.infer<typeof updateDriveSchema>;
export type UpdateRegistrationStatusInput = z.infer<typeof updateRegistrationStatusSchema>;
