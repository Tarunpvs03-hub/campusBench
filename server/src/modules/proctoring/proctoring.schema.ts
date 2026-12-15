import { z } from 'zod';

export const proctoringEventTypeSchema = z.enum([
  'TAB_SWITCH',
  'FULLSCREEN_EXIT',
  'WINDOW_BLUR',
  'PASTE_ATTEMPT',
]);

export const recordProctoringEventSchema = z.object({
  eventType: proctoringEventTypeSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type RecordProctoringEventInput = z.infer<typeof recordProctoringEventSchema>;
