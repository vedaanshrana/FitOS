import { Router } from 'express';
import { z } from 'zod';
import {
  fetchMuscleStatus,
  listExercises,
  resolveExercise,
} from '../controllers/exercise.controller';
import {
  requireAuth,
  requireReadOnlyLibraryOrAuth,
} from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const exerciseRouter = Router();

const listExercisesQuerySchema = z.object({
  q: z.string().max(120).optional(),
  body_part: z.string().max(60).optional(),
  target: z.string().max(60).optional(),
  equipment: z.string().max(80).optional(),
  mechanics: z.string().max(40).optional(),
  force: z.string().max(40).optional(),
  animated_only: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const resolveQuerySchema = z.object({
  name: z.string().trim().min(1).max(160),
});

const muscleStatusQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

exerciseRouter.get(
  '/',
  requireReadOnlyLibraryOrAuth,
  validateRequest({ query: listExercisesQuerySchema }),
  asyncHandler(listExercises),
);

exerciseRouter.get(
  '/resolve',
  requireReadOnlyLibraryOrAuth,
  validateRequest({ query: resolveQuerySchema }),
  asyncHandler(resolveExercise),
);

exerciseRouter.get(
  '/muscle-status',
  requireAuth,
  validateRequest({ query: muscleStatusQuerySchema }),
  asyncHandler(fetchMuscleStatus),
);
