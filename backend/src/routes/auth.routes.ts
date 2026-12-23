import { Router } from 'express';
import { z } from 'zod';
import {
  getAuthSessionProfile,
  patchAuthProfile,
} from '../controllers/auth.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { validateRequest } from '../utils/validate';

export const authRouter = Router();

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  sex: z.enum(['male', 'female']).optional(),
  birth_year: z.number().int().min(1920).max(2020).optional(),
  birth_month: z.number().int().min(1).max(12).optional(),
  avatar_path: z.string().trim().max(260).nullable().optional(),
});

authRouter.get('/me', asyncHandler(getAuthSessionProfile));

authRouter.patch(
  '/profile',
  validateRequest({ body: updateProfileSchema }),
  asyncHandler(patchAuthProfile),
);
