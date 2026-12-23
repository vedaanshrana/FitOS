export type BiologicalSex = 'male' | 'female';
export type ActivityMode = 'auto' | 'manual';

export const ACTIVITY_FACTOR_LEVELS = [
  {
    factor: 1.2,
    label: 'Sedentary',
    description: 'Desk job, little to no intentional exercise',
  },
  {
    factor: 1.375,
    label: 'Lightly active',
    description: 'Light exercise or sports 1–3 days/week',
  },
  {
    factor: 1.55,
    label: 'Moderately active',
    description: 'Moderate exercise 3–5 days/week',
  },
  {
    factor: 1.725,
    label: 'Very active',
    description: 'Hard exercise 6–7 days/week',
  },
  {
    factor: 1.9,
    label: 'Extra active',
    description: 'Intense daily training or physical labor',
  },
] as const;

const CM_PER_INCH = 2.54;
export const DEFAULT_HEIGHT_CM = 180;
export const DEFAULT_AGE_YEARS = 25;
export const DEFAULT_WEIGHT_KG = 84;
export const DEFAULT_ACTIVITY_FACTOR = 1.375;
export const DEFAULT_CALORIE_DEFICIT = 400;

/**
 * Automatically computes current age from stored birth year & month on referenceDateIso.
 * Increments automatically once the user's birth month is reached each year.
 */
export function calculateAgeFromBirthYearMonth(
  birthYear: number | null | undefined,
  birthMonth: number | null | undefined,
  referenceDateIso: string,
  fallbackAge = DEFAULT_AGE_YEARS,
): number {
  if (
    birthYear == null ||
    birthMonth == null ||
    !Number.isInteger(birthYear) ||
    !Number.isInteger(birthMonth) ||
    birthMonth < 1 ||
    birthMonth > 12
  ) {
    return fallbackAge;
  }

  const parts = referenceDateIso.split('-');
  const refYear = Number(parts[0]);
  const refMonth = Number(parts[1]);
  if (!Number.isFinite(refYear) || !Number.isFinite(refMonth)) {
    return fallbackAge;
  }

  let age = refYear - birthYear;
  if (refMonth < birthMonth) {
    age -= 1;
  }
  return Math.max(10, Math.min(120, age));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function inchesToCm(inches: number): number {
  return round2(inches * CM_PER_INCH);
}

export function cmToInches(cm: number): number {
  return round2(cm / CM_PER_INCH);
}

/**
 * U.S. Navy Method body fat percentage (variables in cm):
 * - Male:   495 / (1.0324  - 0.19077 * log10(waist - neck)       + 0.15456 * log10(height)) - 450
 * - Female: 495 / (1.29579 - 0.35004 * log10(waist + hip - neck) + 0.22100 * log10(height)) - 450
 */
export function calculateNavyBodyFatPct(params: {
  sex?: BiologicalSex | null;
  waistCm: number | null | undefined;
  neckCm: number | null | undefined;
  heightCm: number | null | undefined;
  hipCm?: number | null | undefined;
}): number | null {
  const { sex = 'male', waistCm, neckCm, heightCm, hipCm } = params;
  if (
    waistCm == null ||
    neckCm == null ||
    heightCm == null ||
    heightCm <= 0 ||
    neckCm <= 0 ||
    waistCm <= 0
  ) {
    return null;
  }

  let denominator: number;
  if (sex === 'female') {
    if (hipCm == null || hipCm <= 0) {
      return null;
    }
    const circ = waistCm + hipCm - neckCm;
    if (circ <= 0) return null;
    denominator =
      1.29579 -
      0.35004 * Math.log10(circ) +
      0.22100 * Math.log10(heightCm);
  } else {
    const circ = waistCm - neckCm;
    if (circ <= 0) return null;
    denominator =
      1.0324 -
      0.19077 * Math.log10(circ) +
      0.15456 * Math.log10(heightCm);
  }

  if (denominator <= 0) {
    return null;
  }

  const bf = 495 / denominator - 450;
  if (!Number.isFinite(bf) || bf < 0 || bf > 70) {
    return null;
  }

  return round2(bf);
}

/**
 * Mifflin-St Jeor BMR equation:
 * - Male:   (10 × weight_kg) + (6.25 × height_cm) - (5 × age_years) + 5
 * - Female: (10 × weight_kg) + (6.25 × height_cm) - (5 × age_years) - 161
 */
export function calculateMifflinStJeorBmr(params: {
  sex: BiologicalSex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
}): number {
  const { sex, weightKg, heightCm, ageYears } = params;
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  const bmr = sex === 'female' ? base - 161 : base + 5;
  return Math.max(800, Math.round(bmr));
}

/**
 * Maps weekly workout frequency to an activity level category and multiplier.
 */
export function activityCategoryFromWeeklyWorkouts(
  completedWorkoutsIn7Days: number,
): (typeof ACTIVITY_FACTOR_LEVELS)[number] {
  if (completedWorkoutsIn7Days <= 0) return ACTIVITY_FACTOR_LEVELS[0];
  if (completedWorkoutsIn7Days <= 2) return ACTIVITY_FACTOR_LEVELS[1];
  if (completedWorkoutsIn7Days <= 5) return ACTIVITY_FACTOR_LEVELS[2];
  if (completedWorkoutsIn7Days <= 7) return ACTIVITY_FACTOR_LEVELS[3];
  return ACTIVITY_FACTOR_LEVELS[4];
}

/**
 * Automatically determines Activity Factor from workouts logged over the trailing 7 days.
 */
export function activityFactorFromWeeklyWorkouts(
  completedWorkoutsIn7Days: number,
): number {
  return activityCategoryFromWeeklyWorkouts(completedWorkoutsIn7Days).factor;
}

export function computeCalorieTargets(params: {
  sex: BiologicalSex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
  activityFactor: number;
  calorieDeficit: number;
}): {
  bmrCalories: number;
  maintenanceCalories: number;
  targetCalories: number;
} {
  const bmrCalories = calculateMifflinStJeorBmr(params);
  const maintenanceCalories = Math.max(
    1000,
    Math.round(bmrCalories * params.activityFactor),
  );
  const targetCalories = Math.max(
    1000,
    Math.round(maintenanceCalories - params.calorieDeficit),
  );
  return {
    bmrCalories,
    maintenanceCalories,
    targetCalories,
  };
}

/**
 * Default daily dietary fiber target from target calorie intake:
 * Daily Fiber (g) = (Daily Calories ÷ 1,000) × 14
 */
export function computeAutoFiberTarget(calories: number): number {
  return Math.max(
    0,
    Math.round(((Math.max(0, calories) / 1000) * 14) * 10) / 10,
  );
}

export function computeMassBreakdown(
  weightKg: number,
  bodyFatPct: number | null,
): { fat_mass_kg: number | null; lean_mass_kg: number | null } {
  if (bodyFatPct == null || weightKg <= 0) {
    return { fat_mass_kg: null, lean_mass_kg: null };
  }
  const fatMass = round2((weightKg * bodyFatPct) / 100);
  const leanMass = round2(weightKg - fatMass);
  return { fat_mass_kg: fatMass, lean_mass_kg: leanMass };
}
