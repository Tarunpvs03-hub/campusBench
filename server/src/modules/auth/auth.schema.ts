import { z } from 'zod';

export const studentProfileInputSchema = z.object({
  rollNumber: z.string().trim().min(2).max(32).optional(),
  branch: z.string().trim().min(2).max(40),
  cgpa: z.coerce.number().min(0).max(10),
  activeBacklogs: z.coerce.number().int().min(0).max(20).default(0),
  graduationYear: z.coerce.number().int().min(2020).max(2035),
  skills: z.array(z.string().trim().min(1).max(40)).max(25).default([]),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  role: z.enum(['STUDENT', 'COORDINATOR', 'RECRUITER']).default('STUDENT'),
  studentProfile: studentProfileInputSchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateProfileSchema = studentProfileInputSchema.partial().extend({
  name: z.string().trim().min(2).max(80).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
