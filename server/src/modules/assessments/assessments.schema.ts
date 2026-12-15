import { z } from 'zod';

export const sectionTypeSchema = z.enum(['APTITUDE', 'CS_CORE', 'CODING']);
export const questionTypeSchema = z.enum(['MCQ', 'CODING']);
export const difficultySchema = z.enum(['EASY', 'MEDIUM', 'HARD']);

export const mcqOptionSchema = z.object({
  id: z.string().trim().min(1).max(16),
  text: z.string().trim().min(1).max(1000),
});

export const testCaseSchema = z.object({
  input: z.string().max(10000),
  expectedOutput: z.string().max(10000),
  isHidden: z.boolean().default(false),
});

export const questionPayloadSchema = z
  .object({
    topic: z.string().trim().min(2).max(80),
    difficulty: difficultySchema.default('MEDIUM'),
    type: questionTypeSchema,
    title: z.string().trim().min(2).max(200),
    prompt: z.string().trim().min(5).max(15000),
    marks: z.coerce.number().int().min(1).max(100).default(1),
    negativeMarks: z.coerce.number().min(0).max(50).default(0),
    options: z.array(mcqOptionSchema).min(2).max(8).optional(),
    correctOption: z.string().trim().min(1).max(16).optional(),
    starterCode: z.record(z.string(), z.string()).optional(),
    testCases: z.array(testCaseSchema).min(1).max(50).optional(),
    timeLimitMs: z.coerce.number().int().min(200).max(10000).default(2000),
    orderIndex: z.coerce.number().int().min(0).default(0),
  })
  .superRefine((val, ctx) => {
    if (val.type === 'MCQ') {
      if (!val.options || val.options.length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['options'],
          message: 'MCQ questions require at least 2 options',
        });
      }
      if (!val.correctOption) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctOption'],
          message: 'MCQ questions require a correctOption',
        });
      } else if (val.options && !val.options.some((o) => o.id === val.correctOption)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['correctOption'],
          message: 'correctOption must match one of the option IDs',
        });
      }
    }

    if (val.type === 'CODING') {
      if (!val.testCases || val.testCases.length < 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['testCases'],
          message: 'Coding questions require at least 1 test case',
        });
      }
    }
  });

export const updateQuestionSchema = z.object({
  topic: z.string().trim().min(2).max(80).optional(),
  difficulty: difficultySchema.optional(),
  title: z.string().trim().min(2).max(200).optional(),
  prompt: z.string().trim().min(5).max(15000).optional(),
  marks: z.coerce.number().int().min(1).max(100).optional(),
  negativeMarks: z.coerce.number().min(0).max(50).optional(),
  options: z.array(mcqOptionSchema).min(2).max(8).optional(),
  correctOption: z.string().trim().min(1).max(16).optional(),
  starterCode: z.record(z.string(), z.string()).optional(),
  testCases: z.array(testCaseSchema).min(1).max(50).optional(),
  timeLimitMs: z.coerce.number().int().min(200).max(10000).optional(),
  orderIndex: z.coerce.number().int().min(0).optional(),
});

export const createSectionSchema = z.object({
  title: z.string().trim().min(2).max(120),
  type: sectionTypeSchema,
  orderIndex: z.coerce.number().int().min(0).default(0),
  durationMinutes: z.coerce.number().int().min(1).max(300).nullable().optional(),
});

export const updateSectionSchema = createSectionSchema.partial();

export const createAssessmentSchema = z.object({
  driveId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(5).max(5000),
  isMock: z.boolean().default(false),
  durationMinutes: z.coerce.number().int().min(5).max(360),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  sections: z
    .array(
      createSectionSchema.extend({
        questions: z.array(questionPayloadSchema).default([]),
      })
    )
    .default([]),
});

export const updateAssessmentSchema = z.object({
  driveId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(160).optional(),
  description: z.string().trim().min(5).max(5000).optional(),
  isMock: z.boolean().optional(),
  durationMinutes: z.coerce.number().int().min(5).max(360).optional(),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
  isPublished: z.boolean().optional(),
});

export const attachQuestionToSectionSchema = z.union([
  z.object({
    questionId: z.string().uuid(),
    orderIndex: z.coerce.number().int().min(0).optional(),
  }),
  questionPayloadSchema,
]);

export type QuestionPayloadInput = z.infer<typeof questionPayloadSchema>;
export type UpdateQuestionInput = z.infer<typeof updateQuestionSchema>;
export type CreateSectionInput = z.infer<typeof createSectionSchema>;
export type UpdateSectionInput = z.infer<typeof updateSectionSchema>;
export type CreateAssessmentInput = z.infer<typeof createAssessmentSchema>;
export type UpdateAssessmentInput = z.infer<typeof updateAssessmentSchema>;
export type AttachQuestionInput = z.infer<typeof attachQuestionToSectionSchema>;
