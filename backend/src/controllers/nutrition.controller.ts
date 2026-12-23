import type { Request, Response } from 'express';
import {
  createCustomMasterFood,
  getIndianFoodByCode,
  searchIndianFoodDatabank,
  type CreateCustomMasterFoodInput,
} from '../services/foodDatabank.service';
import {
  createSavedFood,
  deleteNutritionLog,
  getDailyNutrition,
  getQuickAddMealsForSlot,
  getSavedFoods,
  logNutritionEntry,
  updateNutritionLog,
  type CreateNutritionLogInput,
} from '../services/nutrition.service';
import type { MealSlot, SavedFoodInput } from '../types/domain.types';
import { getTodayIsoDate } from '../utils/date';
import { sendSuccess } from '../utils/response';

export async function createNutritionLog(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as CreateNutritionLogInput;
  const entry = await logNutritionEntry(req.auth!, body);
  sendSuccess(res, entry, 201);
}

export async function fetchDailyNutrition(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { date?: string };
  const date = query.date ?? getTodayIsoDate();
  const data = await getDailyNutrition(req.auth!, date);
  sendSuccess(res, data, 200);
}

export async function patchNutritionLog(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.params as { id: string };
  const body = req.body as Partial<CreateNutritionLogInput>;
  const updated = await updateNutritionLog(req.auth!, id, body);
  sendSuccess(res, updated, 200);
}

export async function removeNutritionLog(
  req: Request,
  res: Response,
): Promise<void> {
  const { id } = req.params as { id: string };
  const deleted = await deleteNutritionLog(req.auth!, id);
  sendSuccess(res, deleted, 200);
}

export async function listSavedFoods(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { category?: string; vegetarian?: string };
  const foods = await getSavedFoods(req.auth!, {
    category: query.category,
    vegetarian: query.vegetarian === 'true',
  });
  sendSuccess(res, foods, 200);
}

export async function fetchQuickAddMeals(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as { slot?: MealSlot; limit?: number };
  const items = await getQuickAddMealsForSlot(
    req.auth!,
    query.slot ?? 'meal',
    query.limit ?? 5,
  );
  sendSuccess(res, items, 200);
}

export async function upsertSavedFood(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as SavedFoodInput;
  const food = await createSavedFood(req.auth!, body);
  sendSuccess(res, food, 201);
}

export async function searchDatabankFoods(
  req: Request,
  res: Response,
): Promise<void> {
  const query = req.query as {
    q?: string;
    source?: string;
    limit?: number;
    offset?: number;
  };
  const result = await searchIndianFoodDatabank({
    ...query,
    accessToken: req.auth?.accessToken,
  });
  sendSuccess(res, result, 200);
}

export async function fetchDatabankFoodByCode(
  req: Request,
  res: Response,
): Promise<void> {
  const { foodCode } = req.params as { foodCode: string };
  const food = await getIndianFoodByCode(foodCode, req.auth?.accessToken);
  sendSuccess(res, food, 200);
}

export async function addCustomDatabankFood(
  req: Request,
  res: Response,
): Promise<void> {
  const body = req.body as CreateCustomMasterFoodInput;
  const created = await createCustomMasterFood(req.auth!.accessToken, body);
  sendSuccess(res, created, 201);
}
