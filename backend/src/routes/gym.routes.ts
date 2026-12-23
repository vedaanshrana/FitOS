import { Router } from 'express';
import { z } from 'zod';
import { gymCheckin, gymResetCheckin } from '../controllers/gym.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const gymRouter = Router();

const checkinBodySchema = z.object({
  date: isoDateSchema,
  visited_gym: z.boolean(),
  notes: z.string().max(500).optional(),
  missed_status: z.enum(['missed_shifted', 'rest_day']).optional(),
});

const resetQuerySchema = z.object({
  date: isoDateSchema,
});

gymRouter.post(
  '/checkin',
  validateRequest({ body: checkinBodySchema }),
  asyncHandler(gymCheckin),
);

gymRouter.delete(
  '/checkin',
  validateRequest({ query: resetQuerySchema }),
  asyncHandler(gymResetCheckin),
);
