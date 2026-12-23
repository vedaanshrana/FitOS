import { Router } from 'express';
import { z } from 'zod';
import { saveSleepLog, saveStepsLog } from '../controllers/wellness.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { getTodayIsoDate, isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const wellnessRouter = Router();

const stepsBodySchema = z.object({
  date: isoDateSchema.default(() => getTodayIsoDate()),
  steps_count: z.number().int().min(0).max(200000),
});

const sleepBodySchema = z.object({
  date: isoDateSchema.default(() => getTodayIsoDate()),
  sleep_hours: z.number().min(0).max(24),
});

wellnessRouter.post(
  '/steps',
  validateRequest({ body: stepsBodySchema }),
  asyncHandler(saveStepsLog),
);

wellnessRouter.post(
  '/sleep',
  validateRequest({ body: sleepBodySchema }),
  asyncHandler(saveSleepLog),
);
