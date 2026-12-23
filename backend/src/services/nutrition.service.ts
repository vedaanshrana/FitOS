import type {
  MealSlot,
  MineralsPayload,
  NutritionLogRow,
  NutritionTotals,
  RequestAuthContext,
  SavedFoodInput,
  SavedFoodRow,
  UserGoalRow,
  VitaminsPayload,
} from '../types/domain.types';
import { AppError } from '../utils/errorHandler';
import {
  aggregateNutritionLogs,
  scaleRecordValues,
} from '../utils/nutritionMath';
import {
  calculateNutritionForGrams,
  getFoodMetaByCodes,
  getIndianFoodByCode,
} from './foodDatabank.service';
import { getActiveGoalForDate } from './goals.service';
import {
  getSupabaseForUser,
  signStoragePathsMap,
} from './supabase.service';

export interface CreateNutritionLogInput {
  log_date: string;
  meal_name?: string;
  meal_slot?: MealSlot;
  saved_food_id?: string | null;
  food_code?: string | null;
  quantity_grams?: number | null;
  servings?: number;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fats_g?: number;
  fiber_g?: number;
  water_ml?: number;
  omega3_mg?: number;
  vitamins_json?: VitaminsPayload;
  minerals_json?: MineralsPayload;
  photo_path?: string | null;
  notes?: string | null;
}

async function attachPhotoUrls(
  rows: readonly NutritionLogRow[],
  accessToken: string,
): Promise<NutritionLogRow[]> {
  const paths = rows
    .map((r) => r.photo_path)
    .filter((p): p is string => Boolean(p));
  const signedMap = await signStoragePathsMap(paths, accessToken);
  return rows.map((row) => ({
    ...row,
    photo_url: row.photo_path ? (signedMap.get(row.photo_path) ?? null) : null,
  }));
}

export async function logNutritionEntry(
  auth: RequestAuthContext,
  input: CreateNutritionLogInput,
): Promise<NutritionLogRow> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const round2 = (n: number) => Math.round(n * 100) / 100;

  if (input.food_code) {
    const databankFood = await getIndianFoodByCode(input.food_code, auth.accessToken);
    const defaultGrams = databankFood.default_serving_grams;
    const resolvedGrams =
      input.quantity_grams ??
      (input.servings ? round2(input.servings * defaultGrams) : defaultGrams);

    const scaled = calculateNutritionForGrams(databankFood, resolvedGrams);
    const mealName = input.meal_name?.trim() || databankFood.food_name;

    const databankPayload = {
      user_id: auth.userId,
      log_date: input.log_date,
      meal_name: mealName,
      meal_slot: input.meal_slot ?? 'meal',
      saved_food_id: null,
      food_code: databankFood.food_code,
      quantity_grams: scaled.quantity_grams,
      serving_unit_label: scaled.serving_unit_label,
      servings: scaled.servings_equivalent,
      calories: input.calories ?? scaled.calories,
      protein_g: input.protein_g ?? scaled.protein_g,
      carbs_g: input.carbs_g ?? scaled.carbs_g,
      fats_g: input.fats_g ?? scaled.fats_g,
      fiber_g: input.fiber_g ?? scaled.fibre_g,
      water_ml: input.water_ml ?? 0,
      omega3_mg: input.omega3_mg ?? scaled.omega3_mg,
      vitamins_json: input.vitamins_json ?? scaled.vitamins_json,
      minerals_json: input.minerals_json ?? scaled.minerals_json,
      photo_path: input.photo_path ?? null,
      notes: input.notes ?? null,
    };

    let { data, error } = await supabase
      .from('gym_nutrition_logs')
      .insert(databankPayload)
      .select('*')
      .single<NutritionLogRow>();

    if (
      error &&
      (error.code === 'PGRST204' ||
        error.code === '42703' ||
        error.message.includes('fiber_g'))
    ) {
      const { fiber_g: _ignoredFiber, ...legacyPayload } = databankPayload;
      const retry = await supabase
        .from('gym_nutrition_logs')
        .insert(legacyPayload)
        .select('*')
        .single<NutritionLogRow>();
      data = retry.data;
      error = retry.error;
    }

    if (error || !data) {
      throw new AppError(
        error?.message ?? 'Failed to log databank food entry',
        500,
        'NUTRITION_LOG_FAILED',
      );
    }

    const hydratedRow: NutritionLogRow = {
      ...data,
      fiber_g: data.fiber_g ?? (input.fiber_g ?? scaled.fibre_g),
    };
    const [hydrated] = await attachPhotoUrls([hydratedRow], auth.accessToken);
    return hydrated ?? hydratedRow;
  }

  const servings = input.servings ?? 1;
  let template: SavedFoodRow | null = null;
  if (input.saved_food_id) {
    const { data: food, error: foodError } = await supabase
      .from('gym_saved_foods')
      .select('*')
      .eq('id', input.saved_food_id)
      .maybeSingle<SavedFoodRow>();

    if (foodError) {
      throw new AppError(foodError.message, 500, 'SAVED_FOOD_FETCH_FAILED');
    }
    if (!food) {
      throw new AppError(
        'Saved food template not found',
        404,
        'SAVED_FOOD_NOT_FOUND',
      );
    }
    template = food;
  }

  const mealName = input.meal_name?.trim() || template?.name;
  if (!mealName) {
    throw new AppError(
      'meal_name is required when saved_food_id or food_code is not provided',
      400,
      'MEAL_NAME_REQUIRED',
    );
  }

  const insertPayload = {
    user_id: auth.userId,
    log_date: input.log_date,
    meal_name: mealName,
    meal_slot: input.meal_slot ?? 'meal',
    saved_food_id: template ? template.id : null,
    food_code: null,
    quantity_grams: input.quantity_grams ?? null,
    serving_unit_label: template ? template.serving_label : null,
    servings,
    calories:
      input.calories ??
      (template ? round2(Number(template.calories) * servings) : 0),
    protein_g:
      input.protein_g ??
      (template ? round2(Number(template.protein_g) * servings) : 0),
    carbs_g:
      input.carbs_g ??
      (template ? round2(Number(template.carbs_g) * servings) : 0),
    fats_g:
      input.fats_g ??
      (template ? round2(Number(template.fats_g) * servings) : 0),
    fiber_g:
      input.fiber_g ??
      (template ? round2(Number(template.fiber_g ?? 0) * servings) : 0),
    water_ml:
      input.water_ml ??
      (template ? Math.round(Number(template.water_ml) * servings) : 0),
    omega3_mg:
      input.omega3_mg ??
      (template ? round2(Number(template.omega3_mg) * servings) : 0),
    vitamins_json:
      input.vitamins_json ??
      (template ? scaleRecordValues(template.vitamins_json, servings) : {}),
    minerals_json:
      input.minerals_json ??
      (template ? scaleRecordValues(template.minerals_json, servings) : {}),
    photo_path: input.photo_path ?? null,
    notes: input.notes ?? null,
  };

  let { data, error } = await supabase
    .from('gym_nutrition_logs')
    .insert(insertPayload)
    .select('*')
    .single<NutritionLogRow>();

  if (
    error &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      error.message.includes('fiber_g'))
  ) {
    const { fiber_g: _ignoredFiber, ...legacyPayload } = insertPayload;
    const retry = await supabase
      .from('gym_nutrition_logs')
      .insert(legacyPayload)
      .select('*')
      .single<NutritionLogRow>();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to log nutrition entry',
      500,
      'NUTRITION_LOG_FAILED',
    );
  }

  const [hydrated] = await attachPhotoUrls([data], auth.accessToken);
  return hydrated ?? data;
}

export async function getDailyNutrition(
  auth: RequestAuthContext,
  date: string,
): Promise<{
  date: string;
  goals: UserGoalRow | null;
  totals: NutritionTotals;
  logs: NutritionLogRow[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [logsRes, goals] = await Promise.all([
    supabase
      .from('gym_nutrition_logs')
      .select('*')
      .eq('user_id', auth.userId)
      .eq('log_date', date)
      .order('created_at', { ascending: true })
      .returns<NutritionLogRow[]>(),
    getActiveGoalForDate(auth, date),
  ]);

  if (logsRes.error) {
    throw new AppError(logsRes.error.message, 500, 'NUTRITION_FETCH_FAILED');
  }

  const rawLogs = logsRes.data ?? [];
  const foodCodes = Array.from(
    new Set(
      rawLogs
        .map((row) => row.food_code)
        .filter((code): code is string => Boolean(code)),
    ),
  );
  const [logsWithPhotos, metaMap] = await Promise.all([
    attachPhotoUrls(rawLogs, auth.accessToken),
    getFoodMetaByCodes(foodCodes, auth.accessToken),
  ]);
  const round2 = (n: number) => Math.round(n * 100) / 100;
  const logs = logsWithPhotos.map((row) => {
    if (!row.food_code) return row;
    const meta = metaMap.get(row.food_code);
    const computedFiber =
      meta && row.quantity_grams != null
        ? round2((Number(row.quantity_grams) / 100) * meta.fibre_per_100g)
        : 0;
    const resolvedFiber =
      row.fiber_g != null && Number(row.fiber_g) > 0
        ? Number(row.fiber_g)
        : row.fiber_g == null
          ? computedFiber
          : Number(row.fiber_g) === 0 && computedFiber > 0
            ? computedFiber
            : Number(row.fiber_g);

    return {
      ...row,
      fiber_g: resolvedFiber,
      default_serving_grams: meta?.default_serving_grams ?? null,
    };
  });
  const totals = aggregateNutritionLogs(logs);

  return {
    date,
    goals,
    totals,
    logs,
  };
}

export async function updateNutritionLog(
  auth: RequestAuthContext,
  id: string,
  input: Partial<CreateNutritionLogInput>,
): Promise<NutritionLogRow> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const { data: existing, error: findErr } = await supabase
    .from('gym_nutrition_logs')
    .select('*')
    .eq('id', id)
    .eq('user_id', auth.userId)
    .maybeSingle<NutritionLogRow>();

  if (findErr) {
    throw new AppError(findErr.message, 500, 'NUTRITION_FETCH_FAILED');
  }
  if (!existing) {
    throw new AppError('Nutrition log entry not found', 404, 'LOG_NOT_FOUND');
  }

  const patch: Record<string, unknown> = {};
  if (input.meal_name !== undefined) patch.meal_name = input.meal_name.trim();
  if (input.meal_slot !== undefined) patch.meal_slot = input.meal_slot;
  if (input.servings !== undefined) patch.servings = input.servings;
  if (input.quantity_grams !== undefined) patch.quantity_grams = input.quantity_grams;
  if (input.calories !== undefined) patch.calories = input.calories;
  if (input.protein_g !== undefined) patch.protein_g = input.protein_g;
  if (input.carbs_g !== undefined) patch.carbs_g = input.carbs_g;
  if (input.fats_g !== undefined) patch.fats_g = input.fats_g;
  if (input.fiber_g !== undefined) patch.fiber_g = input.fiber_g;
  if (input.water_ml !== undefined) patch.water_ml = input.water_ml;
  if (input.omega3_mg !== undefined) patch.omega3_mg = input.omega3_mg;
  if (input.vitamins_json !== undefined) patch.vitamins_json = input.vitamins_json;
  if (input.minerals_json !== undefined) patch.minerals_json = input.minerals_json;
  if (input.photo_path !== undefined) patch.photo_path = input.photo_path;
  if (input.notes !== undefined) patch.notes = input.notes;

  if (
    existing.food_code &&
    input.quantity_grams != null &&
    input.calories === undefined
  ) {
    const databankFood = await getIndianFoodByCode(existing.food_code, auth.accessToken);
    const scaled = calculateNutritionForGrams(databankFood, input.quantity_grams);
    patch.quantity_grams = scaled.quantity_grams;
    patch.serving_unit_label = scaled.serving_unit_label;
    patch.servings = scaled.servings_equivalent;
    patch.calories = scaled.calories;
    patch.protein_g = scaled.protein_g;
    patch.carbs_g = scaled.carbs_g;
    patch.fats_g = scaled.fats_g;
    patch.fiber_g = scaled.fibre_g;
    patch.omega3_mg = scaled.omega3_mg;
    patch.vitamins_json = scaled.vitamins_json;
    patch.minerals_json = scaled.minerals_json;
  }

  let { data, error } = await supabase
    .from('gym_nutrition_logs')
    .update(patch)
    .eq('id', id)
    .eq('user_id', auth.userId)
    .select('*')
    .single<NutritionLogRow>();

  if (
    error &&
    'fiber_g' in patch &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      error.message.includes('fiber_g'))
  ) {
    const { fiber_g: _ignoredFiber, ...legacyPatch } = patch;
    const retry = await supabase
      .from('gym_nutrition_logs')
      .update(legacyPatch)
      .eq('id', id)
      .eq('user_id', auth.userId)
      .select('*')
      .single<NutritionLogRow>();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to update nutrition log',
      500,
      'NUTRITION_UPDATE_FAILED',
    );
  }

  const [hydrated] = await attachPhotoUrls([data], auth.accessToken);
  return hydrated ?? data;
}

export async function deleteNutritionLog(
  auth: RequestAuthContext,
  id: string,
): Promise<{ id: string }> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data, error } = await supabase
    .from('gym_nutrition_logs')
    .delete()
    .eq('id', id)
    .eq('user_id', auth.userId)
    .select('id')
    .maybeSingle<{ id: string }>();

  if (error) {
    throw new AppError(error.message, 500, 'NUTRITION_DELETE_FAILED');
  }

  if (!data) {
    throw new AppError('Nutrition log entry not found', 404, 'LOG_NOT_FOUND');
  }

  return data;
}

export async function getSavedFoods(
  auth: RequestAuthContext,
  filters?: {
    category?: string;
    vegetarian?: boolean;
  },
): Promise<SavedFoodRow[]> {
  const supabase = getSupabaseForUser(auth.accessToken);

  let query = supabase
    .from('gym_saved_foods')
    .select('*')
    .order('category', { ascending: true })
    .order('name', { ascending: true });

  if (filters?.category) {
    query = query.eq('category', filters.category);
  }
  if (filters?.vegetarian === true) {
    query = query.eq('is_vegetarian', true);
  }

  const { data, error } = await query.returns<SavedFoodRow[]>();

  if (error) {
    throw new AppError(error.message, 500, 'SAVED_FOODS_FETCH_FAILED');
  }

  const rows = data ?? [];
  const byName = new Map<string, SavedFoodRow>();
  for (const row of rows) {
    const key = row.name.trim().toLowerCase();
    const existing = byName.get(key);
    if (!existing || (existing.user_id !== auth.userId && row.user_id === auth.userId)) {
      byName.set(key, row);
    }
  }

  return Array.from(byName.values());
}

export async function createSavedFood(
  auth: RequestAuthContext,
  input: SavedFoodInput,
): Promise<SavedFoodRow> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data, error } = await supabase
    .from('gym_saved_foods')
    .upsert(
      {
        ...input,
        user_id: auth.userId,
      },
      { onConflict: 'user_id,name' },
    )
    .select('*')
    .single<SavedFoodRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save food template',
      500,
      'SAVED_FOOD_SAVE_FAILED',
    );
  }

  return data;
}

export interface QuickAddMealItem {
  key: string;
  meal_name: string;
  meal_slot: MealSlot;
  food_code: string | null;
  saved_food_id: string | null;
  quantity_grams: number | null;
  quantity_label: string;
  servings: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g: number;
  water_ml: number;
  omega3_mg: number;
  vitamins_json: VitaminsPayload;
  minerals_json: MineralsPayload;
  frequency: number;
}

/**
 * Returns the top `limit` most frequently logged meals (with their most frequent
 * quantity/portion) for the authenticated user within the specified `meal_slot`.
 */
export async function getQuickAddMealsForSlot(
  auth: RequestAuthContext,
  slot: MealSlot,
  limit = 5,
): Promise<QuickAddMealItem[]> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data, error } = await supabase
    .from('gym_nutrition_logs')
    .select('*')
    .eq('user_id', auth.userId)
    .eq('meal_slot', slot)
    .order('created_at', { ascending: false })
    .limit(500)
    .returns<NutritionLogRow[]>();

  if (error) {
    throw new AppError(error.message, 500, 'QUICK_ADD_FETCH_FAILED');
  }

  interface VariantBucket {
    count: number;
    latestCreatedAt: string;
    sample: NutritionLogRow;
  }

  interface MealBucket {
    key: string;
    totalCount: number;
    latestCreatedAt: string;
    variants: Map<string, VariantBucket>;
  }

  const meals = new Map<string, MealBucket>();

  for (const row of data ?? []) {
    if (row.meal_name === 'Water' && Number(row.calories) === 0) {
      continue;
    }

    const mealKey = row.food_code
      ? `food:${row.food_code}`
      : row.saved_food_id
        ? `saved:${row.saved_food_id}`
        : `custom:${row.meal_name.trim().toLowerCase()}`;

    const variantKey = row.food_code
      ? row.quantity_grams != null
        ? `g:${Math.round(Number(row.quantity_grams) * 10) / 10}`
        : `s:${Math.round(Number(row.servings ?? 1) * 100) / 100}`
      : row.saved_food_id
        ? `s:${Math.round(Number(row.servings ?? 1) * 100) / 100}:c:${Math.round(Number(row.calories))}`
        : `c:${Math.round(Number(row.calories))}:p:${Math.round(Number(row.protein_g))}:${row.serving_unit_label ?? ''}`;

    let meal = meals.get(mealKey);
    if (!meal) {
      meal = {
        key: mealKey,
        totalCount: 0,
        latestCreatedAt: row.created_at,
        variants: new Map(),
      };
      meals.set(mealKey, meal);
    }

    meal.totalCount += 1;
    if (row.created_at > meal.latestCreatedAt) {
      meal.latestCreatedAt = row.created_at;
    }

    const existingVariant = meal.variants.get(variantKey);
    if (!existingVariant) {
      meal.variants.set(variantKey, {
        count: 1,
        latestCreatedAt: row.created_at,
        sample: row,
      });
    } else {
      existingVariant.count += 1;
      if (row.created_at > existingVariant.latestCreatedAt) {
        existingVariant.latestCreatedAt = row.created_at;
        existingVariant.sample = row;
      }
    }
  }

  const ranked = Array.from(meals.values())
    .sort((a, b) => {
      if (b.totalCount !== a.totalCount) return b.totalCount - a.totalCount;
      return b.latestCreatedAt.localeCompare(a.latestCreatedAt);
    })
    .slice(0, limit);

  return ranked.flatMap((bucket) => {
    const topVariant = Array.from(bucket.variants.values()).sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      return b.latestCreatedAt.localeCompare(a.latestCreatedAt);
    })[0];

    if (!topVariant) {
      return [];
    }

    const s = topVariant.sample;
    const quantityLabel =
      s.serving_unit_label?.trim() ||
      (s.quantity_grams != null
        ? `${Math.round(Number(s.quantity_grams) * 10) / 10} g`
        : s.servings && Number(s.servings) !== 1
          ? `${Number(s.servings)} servings`
          : '1 serving');

    return {
      key: bucket.key,
      meal_name: s.meal_name,
      meal_slot: s.meal_slot,
      food_code: s.food_code,
      saved_food_id: s.saved_food_id,
      quantity_grams: s.quantity_grams != null ? Number(s.quantity_grams) : null,
      quantity_label: quantityLabel,
      servings: Number(s.servings ?? 1),
      calories: Number(s.calories ?? 0),
      protein_g: Number(s.protein_g ?? 0),
      carbs_g: Number(s.carbs_g ?? 0),
      fats_g: Number(s.fats_g ?? 0),
      fiber_g: Number(s.fiber_g ?? 0),
      water_ml: Number(s.water_ml ?? 0),
      omega3_mg: Number(s.omega3_mg ?? 0),
      vitamins_json: s.vitamins_json ?? {},
      minerals_json: s.minerals_json ?? {},
      frequency: bucket.totalCount,
    };
  });
}
