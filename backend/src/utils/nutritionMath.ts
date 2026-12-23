import type {
  MineralsPayload,
  NutritionTotals,
  VitaminsPayload,
} from '../types/domain.types';

export interface NutritionLogLike {
  calories: number | string;
  protein_g: number | string;
  carbs_g: number | string;
  fats_g: number | string;
  fiber_g?: number | string | null;
  water_ml: number | string;
  omega3_mg: number | string;
  vitamins_json?: VitaminsPayload | null;
  minerals_json?: MineralsPayload | null;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function createEmptyVitamins(): Required<VitaminsPayload> {
  return {
    vitamin_a_mcg: 0,
    vitamin_b_complex_mg: 0,
    vitamin_c_mg: 0,
    vitamin_d_iu: 0,
    vitamin_k_mcg: 0,
  };
}

export function createEmptyMinerals(): Required<MineralsPayload> {
  return {
    iron_mg: 0,
    magnesium_mg: 0,
    zinc_mg: 0,
    calcium_mg: 0,
    potassium_mg: 0,
  };
}

export function scaleRecordValues<T extends object>(
  input: T | null | undefined,
  multiplier: number,
): T {
  if (!input) return {} as T;
  const scaled: Record<string, number> = {};
  for (const [key, val] of Object.entries(input)) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      scaled[key] = round2(val * multiplier);
    }
  }
  return scaled as T;
}

export function aggregateNutritionLogs(
  logs: readonly NutritionLogLike[],
): NutritionTotals {
  const vitamins = createEmptyVitamins();
  const minerals = createEmptyMinerals();

  let calories = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fats_g = 0;
  let fiber_g = 0;
  let water_ml = 0;
  let omega3_mg = 0;

  for (const log of logs) {
    calories += Number(log.calories) || 0;
    protein_g += Number(log.protein_g) || 0;
    carbs_g += Number(log.carbs_g) || 0;
    fats_g += Number(log.fats_g) || 0;
    fiber_g += Number(log.fiber_g) || 0;
    water_ml += Number(log.water_ml) || 0;
    omega3_mg += Number(log.omega3_mg) || 0;

    if (log.vitamins_json) {
      vitamins.vitamin_a_mcg += Number(log.vitamins_json.vitamin_a_mcg) || 0;
      vitamins.vitamin_b_complex_mg +=
        Number(log.vitamins_json.vitamin_b_complex_mg) || 0;
      vitamins.vitamin_c_mg += Number(log.vitamins_json.vitamin_c_mg) || 0;
      vitamins.vitamin_d_iu += Number(log.vitamins_json.vitamin_d_iu) || 0;
      vitamins.vitamin_k_mcg += Number(log.vitamins_json.vitamin_k_mcg) || 0;
    }

    if (log.minerals_json) {
      minerals.iron_mg += Number(log.minerals_json.iron_mg) || 0;
      minerals.magnesium_mg += Number(log.minerals_json.magnesium_mg) || 0;
      minerals.zinc_mg += Number(log.minerals_json.zinc_mg) || 0;
      minerals.calcium_mg += Number(log.minerals_json.calcium_mg) || 0;
      minerals.potassium_mg += Number(log.minerals_json.potassium_mg) || 0;
    }
  }

  return {
    calories: round2(calories),
    protein_g: round2(protein_g),
    carbs_g: round2(carbs_g),
    fats_g: round2(fats_g),
    fiber_g: round2(fiber_g),
    water_ml: Math.round(water_ml),
    omega3_mg: round2(omega3_mg),
    vitamins: {
      vitamin_a_mcg: round2(vitamins.vitamin_a_mcg),
      vitamin_b_complex_mg: round2(vitamins.vitamin_b_complex_mg),
      vitamin_c_mg: round2(vitamins.vitamin_c_mg),
      vitamin_d_iu: round2(vitamins.vitamin_d_iu),
      vitamin_k_mcg: round2(vitamins.vitamin_k_mcg),
    },
    minerals: {
      iron_mg: round2(minerals.iron_mg),
      magnesium_mg: round2(minerals.magnesium_mg),
      zinc_mg: round2(minerals.zinc_mg),
      calcium_mg: round2(minerals.calcium_mg),
      potassium_mg: round2(minerals.potassium_mg),
    },
  };
}
