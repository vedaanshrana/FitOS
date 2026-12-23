export interface DailyAdherenceInputs {
  /** 1 if workout completed or planned rest_day, 0 if missed/unlogged */
  gymScore: 0 | 1;
  caloriesActual: number;
  caloriesTarget: number;
  proteinActual: number;
  proteinTarget: number;
  carbsActual: number;
  carbsTarget: number;
  fatsActual: number;
  fatsTarget: number;
  waterActual: number;
  waterTarget: number;
  stepsActual: number;
  stepsTarget: number;
  /** Yesterday's sleep hours (log_date = heatmap_date - 1) */
  sleepActual: number;
  sleepTarget: number;
}

export interface DailyAdherenceResult {
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Computes daily adherence score out of 100 points:
 * - Gym: 20 * G
 * - Calories: 25 * max(0, 1 - |Ca - Ct| / Bc)
 * - Protein: 20 * min(1, Pa / Pt)
 * - Carbs: 10 * max(0, 1 - max(0, Carba - Carbt - Bcarb) / Bcarb)
 * - Fats: 10 * max(0, 1 - max(0, Fa - Ft - Bf) / Bf)
 * - Water: 5 * min(1, Wa / Wt)
 * - Steps: 5 * min(1, Sa / St)
 * - Sleep: 5 * min(1, Sla / Slt)
 */
export function calculateDailyAdherenceScore(
  inputs: DailyAdherenceInputs,
): DailyAdherenceResult {
  const gymPts = 20 * inputs.gymScore;

  // Buffers proportional to target with sensible floors so unlogged (0 kcal) scores 0
  const bc = Math.max(200, Math.round(inputs.caloriesTarget * 0.15));
  const bCarb = Math.max(15, Math.round(inputs.carbsTarget * 0.1));
  const bFat = Math.max(5, Math.round(inputs.fatsTarget * 0.1));

  const caloriePts =
    inputs.caloriesTarget > 0
      ? 25 *
        Math.max(
          0,
          1 - Math.abs(inputs.caloriesActual - inputs.caloriesTarget) / bc,
        )
      : 0;

  const proteinPts =
    inputs.proteinTarget > 0
      ? 20 * Math.min(1, Math.max(0, inputs.proteinActual) / inputs.proteinTarget)
      : 0;

  const hasNutritionLogged =
    inputs.caloriesActual > 0 ||
    inputs.proteinActual > 0 ||
    inputs.carbsActual > 0 ||
    inputs.fatsActual > 0;

  const carbsPts =
    hasNutritionLogged && inputs.carbsTarget > 0
      ? 10 *
        Math.max(
          0,
          1 -
            Math.max(0, inputs.carbsActual - inputs.carbsTarget - bCarb) /
              bCarb,
        )
      : 0;

  const fatsPts =
    hasNutritionLogged && inputs.fatsTarget > 0
      ? 10 *
        Math.max(
          0,
          1 - Math.max(0, inputs.fatsActual - inputs.fatsTarget - bFat) / bFat,
        )
      : 0;

  const waterPts =
    inputs.waterTarget > 0
      ? 5 * Math.min(1, Math.max(0, inputs.waterActual) / inputs.waterTarget)
      : 0;

  const stepsPts =
    inputs.stepsTarget > 0
      ? 5 * Math.min(1, Math.max(0, inputs.stepsActual) / inputs.stepsTarget)
      : 0;

  const sleepPts =
    inputs.sleepTarget > 0
      ? 5 * Math.min(1, Math.max(0, inputs.sleepActual) / inputs.sleepTarget)
      : 0;

  const rawScore =
    gymPts +
    caloriePts +
    proteinPts +
    carbsPts +
    fatsPts +
    waterPts +
    stepsPts +
    sleepPts;

  const score = Math.round(Math.max(0, Math.min(100, rawScore)) * 10) / 10;

  let level: 0 | 1 | 2 | 3 | 4 = 0;
  if (score > 0) {
    if (score >= 85) level = 4;
    else if (score >= 65) level = 3;
    else if (score >= 40) level = 2;
    else level = 1;
  }

  return { score, level };
}
