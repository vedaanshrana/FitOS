import masterFoodDatabank from '../data/master_food_databank.json';
import type {
  MasterFoodDatabankItem,
  MineralsPayload,
  VitaminsPayload,
} from '../types/domain.types';
import { AppError } from '../utils/errorHandler';
import { scaleRecordValues } from '../utils/nutritionMath';
import {
  getSupabaseAdmin,
  getSupabaseForUser,
  isSupabaseConfigured,
} from './supabase.service';

export interface ScaledFoodNutrition {
  quantity_grams: number;
  serving_unit_label: string;
  servings_equivalent: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fibre_g: number;
  omega3_mg: number;
  vitamins_json: VitaminsPayload;
  minerals_json: MineralsPayload;
}

export interface MasterFoodDatabankResult extends MasterFoodDatabankItem {
  default_serving_nutrition: ScaledFoodNutrition;
}

const LOCAL_CATALOG = masterFoodDatabank as MasterFoodDatabankItem[];
const LOCAL_META_BY_CODE = new Map<
  string,
  { default_serving_grams: number; fibre_per_100g: number }
>(
  LOCAL_CATALOG.map((item) => [
    item.food_code.toLowerCase(),
    {
      default_serving_grams: Number(item.default_serving_grams),
      fibre_per_100g: Number(item.fibre_per_100g) || 0,
    },
  ]),
);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function formatServingLabel(
  food: MasterFoodDatabankItem,
  quantityGrams: number,
): string {
  const defaultGrams = Number(food.default_serving_grams);
  if (food.servings_unit === '100 g') {
    return `${quantityGrams} g`;
  }
  if (Math.abs(quantityGrams - defaultGrams) < 0.05) {
    return `1 ${food.servings_unit} (${defaultGrams} g)`;
  }
  const equiv = round2(quantityGrams / defaultGrams);
  return `${quantityGrams} g (${equiv} × ${food.servings_unit})`;
}

export function calculateNutritionForGrams(
  food: MasterFoodDatabankItem,
  quantityGrams: number,
): ScaledFoodNutrition {
  const factor = quantityGrams / 100;
  const defaultGrams = Number(food.default_serving_grams) || 100;

  return {
    quantity_grams: round2(quantityGrams),
    serving_unit_label: formatServingLabel(food, round2(quantityGrams)),
    servings_equivalent: round2(quantityGrams / defaultGrams),
    calories: round2(Number(food.calories_per_100g) * factor),
    protein_g: round2(Number(food.protein_per_100g) * factor),
    carbs_g: round2(Number(food.carbs_per_100g) * factor),
    fats_g: round2(Number(food.fats_per_100g) * factor),
    fibre_g: round2(Number(food.fibre_per_100g) * factor),
    omega3_mg: round2(Number(food.omega3_mg_per_100g) * factor),
    vitamins_json: scaleRecordValues(food.vitamins_per_100g_json, factor),
    minerals_json: scaleRecordValues(food.minerals_per_100g_json, factor),
  };
}

function enrichFoodItem(
  food: MasterFoodDatabankItem,
): MasterFoodDatabankResult {
  const defaultGrams = Number(food.default_serving_grams) || 100;
  return {
    ...food,
    default_serving_grams: defaultGrams,
    default_serving_nutrition: calculateNutritionForGrams(food, defaultGrams),
  };
}

function rankAndFilterLocal(
  query: string,
  source: string | undefined,
  limit: number,
  offset: number,
): { total: number; items: MasterFoodDatabankResult[] } {
  const q = query.trim().toLowerCase();
  const basePool = source
    ? LOCAL_CATALOG.filter((item) => item.dataset_source === source)
    : LOCAL_CATALOG;

  let matched: MasterFoodDatabankItem[];
  if (!q) {
    matched = basePool;
  } else {
    const startsWith: MasterFoodDatabankItem[] = [];
    const wordStarts: MasterFoodDatabankItem[] = [];
    const contains: MasterFoodDatabankItem[] = [];

    for (const item of basePool) {
      const nameLower = item.food_name.toLowerCase();
      const codeLower = item.food_code.toLowerCase();
      if (nameLower.startsWith(q) || codeLower === q) {
        startsWith.push(item);
      } else if (nameLower.includes(` ${q}`)) {
        wordStarts.push(item);
      } else if (nameLower.includes(q) || codeLower.includes(q)) {
        contains.push(item);
      }
    }
    matched = [...startsWith, ...wordStarts, ...contains];
  }

  return {
    total: matched.length,
    items: matched.slice(offset, offset + limit).map(enrichFoodItem),
  };
}

export async function searchMasterFoodDatabank(params: {
  q?: string;
  source?: string;
  limit?: number;
  offset?: number;
  accessToken?: string;
}): Promise<{ total: number; items: MasterFoodDatabankResult[] }> {
  const q = params.q?.trim() ?? '';
  const source = params.source?.trim() || undefined;
  const limit = params.limit ?? 25;
  const offset = params.offset ?? 0;

  if (isSupabaseConfigured()) {
    try {
      const supabase = params.accessToken
        ? getSupabaseForUser(params.accessToken)
        : getSupabaseAdmin();
      let dbQuery = supabase
        .from('gym_food_databank')
        .select('*', { count: 'exact' })
        .order('food_name', { ascending: true })
        .range(offset, offset + limit - 1);

      if (source) {
        dbQuery = dbQuery.eq('dataset_source', source);
      }
      if (q) {
        dbQuery = dbQuery.or(`food_name.ilike.%${q}%,food_code.ilike.%${q}%`);
      }

      const { data, count, error } =
        await dbQuery.returns<MasterFoodDatabankItem[]>();

      if (!error && data && (count ?? 0) > 0) {
        return {
          total: count ?? data.length,
          items: data.map(enrichFoodItem),
        };
      }
    } catch {
      // Fallback cleanly to bundled master catalog if table is not yet seeded
    }
  }

  return rankAndFilterLocal(q, source, limit, offset);
}

export async function getMasterFoodByCode(
  foodCode: string,
  accessToken?: string,
): Promise<MasterFoodDatabankResult> {
  const normalizedCode = foodCode.trim();

  if (isSupabaseConfigured()) {
    try {
      const supabase = accessToken
        ? getSupabaseForUser(accessToken)
        : getSupabaseAdmin();
      const { data, error } = await supabase
        .from('gym_food_databank')
        .select('*')
        .eq('food_code', normalizedCode)
        .maybeSingle<MasterFoodDatabankItem>();

      if (!error && data) {
        return enrichFoodItem(data);
      }
    } catch {
      // Fallback to local master catalog
    }
  }

  const local = LOCAL_CATALOG.find(
    (item) => item.food_code.toLowerCase() === normalizedCode.toLowerCase(),
  );

  if (!local) {
    throw new AppError(
      `Food code "${normalizedCode}" not found in master food databank`,
      404,
      'DATABANK_FOOD_NOT_FOUND',
    );
  }

  return enrichFoodItem(local);
}

/**
 * Resolves default 1-unit serving weight (in grams) and fibre_per_100g for a batch
 * of food codes from the bundled catalog first, querying `gym_food_databank` only for custom codes.
 */
export async function getFoodMetaByCodes(
  foodCodes: string[],
  accessToken?: string,
): Promise<Map<string, { default_serving_grams: number; fibre_per_100g: number }>> {
  const result = new Map<
    string,
    { default_serving_grams: number; fibre_per_100g: number }
  >();
  const missing: string[] = [];

  for (const rawCode of foodCodes) {
    const code = rawCode.trim();
    if (!code || result.has(code)) continue;
    const localMeta = LOCAL_META_BY_CODE.get(code.toLowerCase());
    if (localMeta && localMeta.default_serving_grams > 0) {
      result.set(code, localMeta);
    } else {
      missing.push(code);
    }
  }

  if (missing.length > 0 && isSupabaseConfigured()) {
    try {
      const supabase = accessToken
        ? getSupabaseForUser(accessToken)
        : getSupabaseAdmin();
      const { data, error } = await supabase
        .from('gym_food_databank')
        .select('food_code, default_serving_grams, fibre_per_100g')
        .in('food_code', missing)
        .returns<
          Array<{
            food_code: string;
            default_serving_grams: number;
            fibre_per_100g: number;
          }>
        >();

      if (!error && data) {
        for (const row of data) {
          const grams = Number(row.default_serving_grams);
          if (grams > 0) {
            result.set(row.food_code, {
              default_serving_grams: grams,
              fibre_per_100g: Number(row.fibre_per_100g) || 0,
            });
          }
        }
      }
    } catch {
      // Fallback gracefully if lookup fails
    }
  }

  return result;
}

export async function getServingGramsByFoodCodes(
  foodCodes: string[],
  accessToken?: string,
): Promise<Map<string, number>> {
  const meta = await getFoodMetaByCodes(foodCodes, accessToken);
  const result = new Map<string, number>();
  for (const [code, val] of meta.entries()) {
    result.set(code, val.default_serving_grams);
  }
  return result;
}

export interface CreateCustomMasterFoodInput {
  food_name: string;
  default_serving_grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number;
  omega3_mg?: number;
  vitamins_json?: VitaminsPayload;
  minerals_json?: MineralsPayload;
}

/**
 * Inserts a user-created custom meal into the shared `gym_food_databank` master catalog
 * converting 1-serving values (`default_serving_grams`) into per-100g normalized values
 * so any user can later search it and log arbitrary gram quantities.
 */
export async function createCustomMasterFood(
  authToken: string,
  input: CreateCustomMasterFoodInput,
): Promise<MasterFoodDatabankResult> {
  const supabase = getSupabaseForUser(authToken);
  const servingGrams = Math.max(0.5, Number(input.default_serving_grams));
  const per100Factor = 100 / servingGrams;

  const cleanSlug = input.food_name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  const foodCode = `CUST_${cleanSlug || 'MEAL'}_${suffix}`.slice(0, 40);

  const insertPayload = {
    food_code: foodCode,
    food_name: input.food_name.trim(),
    dataset_source: 'custom',
    primary_source: 'custom',
    servings_unit: 'serving',
    default_serving_grams: round2(servingGrams),
    calories_per_100g: round2(Math.max(0, input.calories) * per100Factor),
    protein_per_100g: round2(Math.max(0, input.protein_g) * per100Factor),
    carbs_per_100g: round2(Math.max(0, input.carbs_g) * per100Factor),
    fats_per_100g: round2(Math.max(0, input.fats_g) * per100Factor),
    fibre_per_100g: round2(Math.max(0, input.fiber_g ?? 0) * per100Factor),
    omega3_mg_per_100g: round2(Math.max(0, input.omega3_mg ?? 0) * per100Factor),
    vitamins_per_100g_json: scaleRecordValues(
      input.vitamins_json ?? {},
      per100Factor,
    ),
    minerals_per_100g_json: scaleRecordValues(
      input.minerals_json ?? {},
      per100Factor,
    ),
  };

  const { data, error } = await supabase
    .from('gym_food_databank')
    .insert(insertPayload)
    .select('*')
    .single<MasterFoodDatabankItem>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save custom meal to master food databank',
      500,
      'CUSTOM_FOOD_SAVE_FAILED',
    );
  }

  return enrichFoodItem(data);
}

export const searchIndianFoodDatabank = searchMasterFoodDatabank;
export const getIndianFoodByCode = getMasterFoodByCode;
