import { Router } from 'express';
import { z } from 'zod';
import { getDashboard } from '../controllers/dashboard.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { isoDateSchema } from '../utils/date';
import { validateRequest } from '../utils/validate';

export const dashboardRouter = Router();

const dashboardQuerySchema = z.object({
  date: isoDateSchema.optional(),
  heatmap_end_date: isoDateSchema.optional(),
});

dashboardRouter.get(
  '/',
  validateRequest({ query: dashboardQuerySchema }),
  asyncHandler(getDashboard),
);
