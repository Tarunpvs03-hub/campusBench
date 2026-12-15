import { z } from 'zod';

export const supportedLanguageSchema = z.enum(['javascript', 'python']);

export const saveAnswerSchema = z.object({
  questionId: z.string().uuid(),
  selectedOption: z.string().trim().min(1).max(16).nullable().optional(),
  submittedCode: z.string().max(100000).nullable().optional(),
  language: supportedLanguageSchema.optional(),
  runEvaluation: z.boolean().default(true),
});

export const runSampleCodeSchema = z.object({
  questionId: z.string().uuid(),
  code: z.string().min(1, 'Code cannot be empty').max(100000),
  language: supportedLanguageSchema.default('javascript'),
});

export type SaveAnswerInput = z.infer<typeof saveAnswerSchema>;
export type RunSampleCodeInput = z.infer<typeof runSampleCodeSchema>;
