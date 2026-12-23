import { Router } from 'express';
import { z } from 'zod';
import { fetchGoals, saveGoals } from '../controllers/goals.controller';
import { asyncHandler } from '../utils/asyncHandler';
import { getTodayIsoDate, isoDateSchema } from '../utils/date';
import { mineralsSchema, vitaminsSchema } from '../utils/schemas';
import { validateRequest } from '../utils/validate';

export const goalsRouter = Router();

const goalsQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

const saveGoalsBodySchema = z.object({
  effective_from_date: isoDateSchema.default(() => getTodayIsoDate()),
  weekly_workouts: z.number().int().min(0).max(21).optional(),
  activity_factor: z.number().min(1.0).max(2.5).optional(),
  activity_mode: z.enum(['auto', 'manual']).default('auto'),
  calorie_deficit: z.number().int().min(-2000).max(3000).default(400),
  calories: z.number().int().positive().max(15000).optional(),
  protein_g: z.number().min(0).max(1000),
  carbs_g: z.number().min(0).max(2000),
  fats_g: z.number().min(0).max(500),
  fiber_g: z.number().min(0).max(300).nullable().optional(),
  water_ml: z.number().int().min(0).max(15000),
  omega3_mg: z.number().min(0).max(20000).default(1000),
  vitamins_json: vitaminsSchema
    .transform((v) => ({
      vitamin_a_mcg: v.vitamin_a_mcg ?? 900,
      vitamin_b_complex_mg: v.vitamin_b_complex_mg ?? 50,
      vitamin_c_mg: v.vitamin_c_mg ?? 90,
      vitamin_d_iu: v.vitamin_d_iu ?? 600,
      vitamin_k_mcg: v.vitamin_k_mcg ?? 120,
    }))
    .default({
      vitamin_a_mcg: 900,
      vitamin_b_complex_mg: 50,
      vitamin_c_mg: 90,
      vitamin_d_iu: 600,
      vitamin_k_mcg: 120,
    }),
  minerals_json: mineralsSchema
    .transform((m) => ({
      iron_mg: m.iron_mg ?? 8,
      magnesium_mg: m.magnesium_mg ?? 400,
      zinc_mg: m.zinc_mg ?? 11,
      calcium_mg: m.calcium_mg ?? 1000,
      potassium_mg: m.potassium_mg ?? 3400,
    }))
    .default({
      iron_mg: 8,
      magnesium_mg: 400,
      zinc_mg: 11,
      calcium_mg: 1000,
      potassium_mg: 3400,
    }),
  daily_steps_target: z.number().int().min(0).max(100000).default(6000),
  daily_sleep_target_hours: z.number().min(0).max(24).default(8),
  notes: z.string().max(500).nullable().optional(),
});

goalsRouter.get(
  '/',
  validateRequest({ query: goalsQuerySchema }),
  asyncHandler(fetchGoals),
);

goalsRouter.post(
  '/',
  validateRequest({ body: saveGoalsBodySchema }),
  asyncHandler(saveGoals),
);
