import { Router } from 'express';
import { z } from 'zod';
import {
  fetchExerciseHistory,
  fetchSplits,
  removeSplit,
  saveExerciseSets,
  saveOrActivateSplit,
} from '../controllers/workout.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { getTodayIsoDate, isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const workoutRouter = Router();

const logSetsBodySchema = z.object({
  date: isoDateSchema.default(() => getTodayIsoDate()),
  template_id: z.string().uuid().optional(),
  exercise_name: z.string().trim().min(1).max(120),
  sets: z
    .array(
      z.object({
        set_number: z.number().int().positive(),
        weight_kg: z.number().min(0),
        reps_completed: z.number().int().min(0),
        rir: z.number().min(0).max(10).nullable().optional(),
        notes: z.string().max(300).nullable().optional(),
      }),
    )
    .min(1),
});

const historyParamsSchema = z.object({
  exerciseName: z.string().trim().min(1).max(120),
});

const historyQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(50).optional(),
});

const templateExerciseSchema = z.object({
  exercise_name: z.string().trim().min(1).max(120),
  target_sets: z.number().int().positive().max(20),
  target_reps_min: z.number().int().positive().max(300),
  target_reps_max: z.number().int().positive().max(300),
  rest_seconds: z.number().int().min(0).max(600).default(90),
  notes: z.string().max(300).default(''),
});

const splitBodySchema = z
  .object({
    split_id: z.string().uuid().optional(),
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(500).nullable().optional(),
    days_per_week: z.number().int().min(1).max(7).optional(),
    activate: z.boolean().default(true),
    templates: z
      .array(
        z.object({
          sequence_order: z.number().int().positive(),
          day_name: z.string().trim().min(1).max(80),
          focus: z.string().max(200).default(''),
          exercises: z.array(templateExerciseSchema).min(1),
        }),
      )
      .min(1)
      .optional(),
  })
  .refine(
    (data) => Boolean(data.split_id || (data.name && data.templates?.length)),
    {
      message:
        'Provide split_id to activate an existing split, or name and templates to create a new split.',
    },
  );

workoutRouter.post(
  '/log-sets',
  validateRequest({ body: logSetsBodySchema }),
  asyncHandler(saveExerciseSets),
);

workoutRouter.get(
  '/history/:exerciseName',
  validateRequest({ params: historyParamsSchema, query: historyQuerySchema }),
  asyncHandler(fetchExerciseHistory),
);

workoutRouter.get('/splits', asyncHandler(fetchSplits));

workoutRouter.post(
  '/splits',
  validateRequest({ body: splitBodySchema }),
  asyncHandler(saveOrActivateSplit),
);

const splitIdParamsSchema = z.object({
  splitId: z.string().uuid(),
});

workoutRouter.delete(
  '/splits/:splitId',
  validateRequest({ params: splitIdParamsSchema }),
  asyncHandler(removeSplit),
);
