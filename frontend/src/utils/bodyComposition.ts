import type { BiologicalSex } from '../types/fitness.types';

export const ACTIVITY_FACTOR_LEVELS = [
  {
    factor: 1.2,
    label: 'Sedentary (1.2)',
    description: 'Desk job, little to no intentional exercise',
  },
  {
    factor: 1.375,
    label: 'Lightly active (1.375)',
    description: 'Light exercise or sports 1–2 days/week',
  },
  {
    factor: 1.55,
    label: 'Moderately active (1.55)',
    description: 'Moderate exercise 3–5 days/week',
  },
  {
    factor: 1.725,
    label: 'Very active (1.725)',
    description: 'Hard exercise 6–7 days/week',
  },
  {
    factor: 1.9,
    label: 'Extra active (1.9)',
    description: 'Intense daily training or physical labor',
  },
] as const;

export function activityLevelFromWeeklyWorkouts(
  weeklyWorkouts: number,
): (typeof ACTIVITY_FACTOR_LEVELS)[number] {
  if (!Number.isFinite(weeklyWorkouts) || weeklyWorkouts <= 0) {
    return ACTIVITY_FACTOR_LEVELS[0];
  }
  if (weeklyWorkouts <= 2) return ACTIVITY_FACTOR_LEVELS[1];
  if (weeklyWorkouts <= 5) return ACTIVITY_FACTOR_LEVELS[2];
  if (weeklyWorkouts <= 7) return ACTIVITY_FACTOR_LEVELS[3];
  return ACTIVITY_FACTOR_LEVELS[4];
}

export function weeklyWorkoutsFromActivityFactor(factor: number): number {
  if (factor <= 1.25) return 0;
  if (factor <= 1.45) return 2;
  if (factor <= 1.65) return 4;
  if (factor <= 1.8) return 6;
  return 8;
}

export function calculateNavyBodyFatPct(params: {
  sex: BiologicalSex;
  waistInches: number;
  neckCm: number;
  heightCm: number;
  hipInches?: number;
}): number | null {
  const { sex, waistInches, neckCm, heightCm, hipInches = 0 } = params;
  if (
    !Number.isFinite(waistInches) ||
    !Number.isFinite(neckCm) ||
    !Number.isFinite(heightCm) ||
    waistInches <= 0 ||
    neckCm <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }

  const waistCm = waistInches * 2.54;
  let denom: number;

  if (sex === 'female') {
    if (!Number.isFinite(hipInches) || hipInches <= 0) return null;
    const hipCm = hipInches * 2.54;
    const circ = waistCm + hipCm - neckCm;
    if (circ <= 0) return null;
    denom =
      1.29579 -
      0.35004 * Math.log10(circ) +
      0.221 * Math.log10(heightCm);
  } else {
    const circ = waistCm - neckCm;
    if (circ <= 0) return null;
    denom =
      1.0324 -
      0.19077 * Math.log10(circ) +
      0.15456 * Math.log10(heightCm);
  }

  if (denom <= 0) return null;
  const bf = 495 / denom - 450;
  if (!Number.isFinite(bf) || bf < 0 || bf > 70) return null;
  return Math.round(bf * 100) / 100;
}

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

export function calculateAgeFromBirthYearMonth(
  birthYear: number | null | undefined,
  birthMonth: number | null | undefined,
  referenceDateIso: string,
  fallbackAge = 25,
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

export const BIRTH_MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatBirthYearMonth(
  birthYear: number | null | undefined,
  birthMonth: number | null | undefined,
): string | null {
  if (
    birthYear == null ||
    birthMonth == null ||
    birthMonth < 1 ||
    birthMonth > 12
  ) {
    return null;
  }
  const monthLabel = BIRTH_MONTH_LABELS[birthMonth - 1] ?? String(birthMonth);
  return `${monthLabel} ${birthYear}`;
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
  return { bmrCalories, maintenanceCalories, targetCalories };
}

/**
 * Auto-calculates daily dietary fiber target from daily target calories:
 * Daily Fiber (g) = (Daily Calories ÷ 1,000) × 14
 */
export function computeAutoFiberTarget(calories: number): number {
  return Math.max(
    0,
    Math.round(((Math.max(0, calories) / 1000) * 14) * 10) / 10,
  );
}
