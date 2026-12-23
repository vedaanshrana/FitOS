import { Router } from 'express';
import { z } from 'zod';
import {
  addCustomDatabankFood,
  createNutritionLog,
  fetchDailyNutrition,
  fetchDatabankFoodByCode,
  fetchQuickAddMeals,
  listSavedFoods,
  patchNutritionLog,
  removeNutritionLog,
  searchDatabankFoods,
  upsertSavedFood,
} from '../controllers/nutrition.controller';
import {
  requireAuth,
  requireReadOnlyLibraryOrAuth,
} from '../middleware/auth.middleware';
import { asyncHandler } from '../utils/asyncHandler';
import { getTodayIsoDate, isoDateSchema } from '../utils/date';
import { mineralsSchema, vitaminsSchema } from '../utils/schemas';
import { validateRequest } from '../utils/validate';

export const nutritionRouter = Router();

const mealSlotSchema = z.enum([
  'breakfast',
  'lunch',
  'snack',
  'dinner',
  'hydration',
  'meal',
]);

const createLogBodySchema = z
  .object({
    log_date: isoDateSchema.default(() => getTodayIsoDate()),
    meal_name: z.string().trim().min(1).max(160).optional(),
    meal_slot: mealSlotSchema.default('meal'),
    saved_food_id: z.string().uuid().nullable().optional(),
    food_code: z.string().trim().min(1).max(40).nullable().optional(),
    quantity_grams: z.number().positive().max(10000).nullable().optional(),
    servings: z.number().positive().max(50).default(1),
    calories: z.number().min(0).optional(),
    protein_g: z.number().min(0).optional(),
    carbs_g: z.number().min(0).optional(),
    fats_g: z.number().min(0).optional(),
    fiber_g: z.number().min(0).optional(),
    water_ml: z.number().int().min(0).optional(),
    omega3_mg: z.number().min(0).optional(),
    vitamins_json: vitaminsSchema.optional(),
    minerals_json: mineralsSchema.optional(),
    photo_path: z.string().trim().max(260).nullable().optional(),
    notes: z.string().max(500).nullable().optional(),
  })
  .refine(
    (data) => Boolean(data.food_code || data.saved_food_id || data.meal_name),
    {
      message: 'Either food_code, saved_food_id, or meal_name must be provided',
      path: ['meal_name'],
    },
  );

const databankQuerySchema = z.object({
  q: z.string().max(120).optional(),
  source: z
    .enum([
      'indian_databank',
      'food_group_1',
      'food_group_2',
      'food_group_3',
      'food_group_4',
      'food_group_5',
      'custom',
    ])
    .optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

const foodCodeParamSchema = z.object({
  foodCode: z.string().trim().min(1).max(40),
});

const dailyQuerySchema = z.object({
  date: isoDateSchema.optional(),
});

const idParamSchema = z.object({
  id: z.string().uuid(),
});

const savedFoodsQuerySchema = z.object({
  category: z.enum(['home', 'hostel', 'supplement', 'general']).optional(),
  vegetarian: z.enum(['true', 'false']).optional(),
});

const quickAddQuerySchema = z.object({
  slot: mealSlotSchema.default('meal'),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

const createSavedFoodSchema = z.object({
  name: z.string().trim().min(1).max(160),
  serving_label: z.string().trim().min(1).max(80),
  category: z.enum(['home', 'hostel', 'supplement', 'general']).default('general'),
  is_vegetarian: z.boolean().default(false),
  calories: z.number().min(0).default(0),
  protein_g: z.number().min(0).default(0),
  carbs_g: z.number().min(0).default(0),
  fats_g: z.number().min(0).default(0),
  fiber_g: z.number().min(0).default(0),
  water_ml: z.number().int().min(0).default(0),
  omega3_mg: z.number().min(0).default(0),
  vitamins_json: vitaminsSchema.default({}),
  minerals_json: mineralsSchema.default({}),
});

nutritionRouter.post(
  '/log',
  requireAuth,
  validateRequest({ body: createLogBodySchema }),
  asyncHandler(createNutritionLog),
);

nutritionRouter.get(
  '/daily',
  requireAuth,
  validateRequest({ query: dailyQuerySchema }),
  asyncHandler(fetchDailyNutrition),
);

const updateLogBodySchema = z.object({
  meal_slot: mealSlotSchema.optional(),
  quantity_grams: z.number().positive().max(10000).nullable().optional(),
  servings: z.number().positive().max(50).optional(),
  calories: z.number().min(0).optional(),
  protein_g: z.number().min(0).optional(),
  carbs_g: z.number().min(0).optional(),
  fats_g: z.number().min(0).optional(),
  fiber_g: z.number().min(0).optional(),
  water_ml: z.number().int().min(0).optional(),
  omega3_mg: z.number().min(0).optional(),
  vitamins_json: vitaminsSchema.optional(),
  minerals_json: mineralsSchema.optional(),
  photo_path: z.string().trim().max(260).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
});

nutritionRouter.patch(
  '/log/:id',
  requireAuth,
  validateRequest({ params: idParamSchema, body: updateLogBodySchema }),
  asyncHandler(patchNutritionLog),
);

nutritionRouter.delete(
  '/log/:id',
  requireAuth,
  validateRequest({ params: idParamSchema }),
  asyncHandler(removeNutritionLog),
);

nutritionRouter.get(
  '/saved-foods',
  requireAuth,
  validateRequest({ query: savedFoodsQuerySchema }),
  asyncHandler(listSavedFoods),
);

nutritionRouter.get(
  '/quick-add',
  requireAuth,
  validateRequest({ query: quickAddQuerySchema }),
  asyncHandler(fetchQuickAddMeals),
);

nutritionRouter.post(
  '/saved-foods',
  requireAuth,
  validateRequest({ body: createSavedFoodSchema }),
  asyncHandler(upsertSavedFood),
);

const createCustomMasterFoodSchema = z.object({
  food_name: z.string().trim().min(1).max(160),
  default_serving_grams: z.number().positive().max(10000),
  calories: z.number().min(0).default(0),
  protein_g: z.number().min(0).default(0),
  carbs_g: z.number().min(0).default(0),
  fats_g: z.number().min(0).default(0),
  fiber_g: z.number().min(0).default(0),
  omega3_mg: z.number().min(0).default(0),
  vitamins_json: vitaminsSchema.default({}),
  minerals_json: mineralsSchema.default({}),
});

nutritionRouter.get(
  '/databank',
  requireReadOnlyLibraryOrAuth,
  validateRequest({ query: databankQuerySchema }),
  asyncHandler(searchDatabankFoods),
);

nutritionRouter.post(
  '/databank/custom',
  requireAuth,
  validateRequest({ body: createCustomMasterFoodSchema }),
  asyncHandler(addCustomDatabankFood),
);

nutritionRouter.get(
  '/databank/:foodCode',
  requireReadOnlyLibraryOrAuth,
  validateRequest({ params: foodCodeParamSchema }),
  asyncHandler(fetchDatabankFoodByCode),
);
