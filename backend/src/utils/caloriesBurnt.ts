import type {
  ExerciseSetLogRow,
  MasterExerciseItem,
  TemplateExercise,
} from '../types/domain.types';
import { DEFAULT_HEIGHT_CM, DEFAULT_WEIGHT_KG } from './bodyComposition';

export interface DailyCaloriesBurntSummary {
  total_kcal: number;
  steps_kcal: number;
  workout_kcal: number;
  target_kcal: number;
  steps_target_kcal: number;
  workout_target_kcal: number;
  estimated_workout_minutes: number;
}

export interface CalculateDailyCaloriesBurntParams {
  bodyWeightKg?: number | null;
  heightCm?: number | null;
  sex?: 'male' | 'female' | null;
  stepsCount?: number | null;
  dailyStepsTarget?: number | null;
  loggedSets: readonly ExerciseSetLogRow[];
  scheduledExercises: readonly (TemplateExercise & {
    lastPerformance?: { topWeightKg: number } | null;
  })[];
  checkinStatus: 'completed' | 'missed_shifted' | 'rest_day' | 'pending';
  visitedGym: boolean | null;
  resolveExercise: (nameOrCode: string) => MasterExerciseItem | null;
}

interface ExerciseMetProfile {
  met: number;
  isCompound: boolean;
  isIsometric: boolean;
  isBodyweight: boolean;
}

const LOWER_COMPOUND_PATTERN =
  /\b(squat|deadlift|leg press|lunge|split squat|step[- ]up|hip thrust|glute bridge|rdl|romanian|clean|snatch|thruster|hack squat)\b/i;

const UPPER_COMPOUND_PATTERN =
  /\b(bench|chest press|shoulder press|overhead press|military press|row|pulldown|pull[- ]up|chin[- ]up|dip|push[- ]up|arnold press)\b/i;

const ISOMETRIC_PATTERN = /\b(plank|hold|wall sit|dead bug|hollow)\b/i;

/**
 * Estimates net active calories burnt from walking steps using stride length
 * derived from height and biological sex (~0.57 kcal/kg/km ACSM net walking cost).
 */
export function estimateStepsCalories(
  steps: number | null | undefined,
  bodyWeightKg: number,
  heightCm: number,
  sex: 'male' | 'female',
): number {
  if (!steps || !Number.isFinite(steps) || steps <= 0) return 0;
  const strideMeters =
    (heightCm / 100) * (sex === 'female' ? 0.413 : 0.415);
  const distanceKm = (steps * strideMeters) / 1000;
  return Math.max(0, Math.round(distanceKm * bodyWeightKg * 0.57));
}

/**
 * Derives an exercise's Compendium MET tier and movement profile from
 * `master_exercises.json` metadata with keyword fallbacks for custom entries.
 */
export function classifyExerciseMet(
  exercise: MasterExerciseItem | null,
  exerciseName: string,
): ExerciseMetProfile {
  const lowerName = exerciseName.toLowerCase();
  const bodyPart = (exercise?.body_part ?? '').toLowerCase();
  const target = (exercise?.target_muscle ?? '').toLowerCase();
  const mechanics = (exercise?.mechanics ?? '').toLowerCase();
  const equipment = (exercise?.equipment ?? '').toLowerCase();

  const isBodyweight =
    equipment.includes('body weight') ||
    /\b(plank|push[- ]up|pull[- ]up|chin[- ]up|dead bug|crunch|sit[- ]up|dip)\b/i.test(
      lowerName,
    );

  const isIsometric = ISOMETRIC_PATTERN.test(lowerName);

  if (
    exercise?.dataset_source === 'kaggle_stretch' ||
    /\bstretch\b/i.test(lowerName)
  ) {
    return {
      met: 2.3,
      isCompound: false,
      isIsometric: true,
      isBodyweight,
    };
  }

  const isLowerBody =
    bodyPart.includes('leg') ||
    target.includes('quad') ||
    target.includes('hamstring') ||
    target.includes('glute');

  const isCompoundByMeta = mechanics === 'compound';
  const isCompound =
    isCompoundByMeta ||
    LOWER_COMPOUND_PATTERN.test(lowerName) ||
    UPPER_COMPOUND_PATTERN.test(lowerName);

  if (
    LOWER_COMPOUND_PATTERN.test(lowerName) ||
    (isCompound && isLowerBody)
  ) {
    return {
      met: 5.5,
      isCompound: true,
      isIsometric,
      isBodyweight,
    };
  }

  if (
    UPPER_COMPOUND_PATTERN.test(lowerName) ||
    isCompound ||
    (bodyPart.includes('chest') && !/\bfly|pec deck|crossover\b/i.test(lowerName)) ||
    (bodyPart.includes('back') && !/\bshrug|wrist\b/i.test(lowerName))
  ) {
    return {
      met: 4.3,
      isCompound: true,
      isIsometric,
      isBodyweight,
    };
  }

  return {
    met: 3.2,
    isCompound: false,
    isIsometric,
    isBodyweight,
  };
}

/**
 * Estimates net active calories and effective duration (minutes) for a single set
 * from reps, lifted weight, rest window, body weight, and exercise MET tier.
 */
function estimateSingleSetEnergy(params: {
  profile: ExerciseMetProfile;
  weightKg: number;
  repsCompleted: number;
  restSeconds: number;
  rir: number | null;
  bodyWeightKg: number;
}): { kcal: number; minutes: number } {
  const { profile, weightKg, repsCompleted, restSeconds, rir, bodyWeightKg } =
    params;

  const reps = Math.max(1, repsCompleted);
  const repSeconds = profile.isCompound ? 4.0 : 3.0;
  const workSeconds = profile.isIsometric
    ? Math.max(15, reps)
    : Math.max(8, reps * repSeconds);

  // Rest interval stays capped so long pauses don't artificially inflate calorie burn
  const effectiveRestSeconds = Math.min(120, Math.max(30, restSeconds || 90));

  // Scale active intensity modestly by external load relative to body weight and RIR
  const loadMultiplier =
    profile.isBodyweight && weightKg <= 0
      ? 1.0
      : Math.min(
          1.3,
          Math.max(
            0.85,
            0.85 + 0.3 * Math.min(1.5, Math.max(0, weightKg) / Math.max(40, bodyWeightKg)),
          ),
        );

  const effortMultiplier =
    rir == null ? 1.0 : rir <= 1 ? 1.08 : rir === 2 ? 1.03 : rir >= 4 ? 0.95 : 1.0;

  const netWorkMet = Math.max(1.0, (profile.met - 1.0) * loadMultiplier * effortMultiplier);
  const netRecoveryMet = Math.max(0.5, netWorkMet * 0.35);

  const workKcal =
    ((netWorkMet * 3.5 * bodyWeightKg) / 200) * (workSeconds / 60);
  const recoveryKcal =
    ((netRecoveryMet * 3.5 * bodyWeightKg) / 200) * (effectiveRestSeconds / 60);

  return {
    kcal: workKcal + recoveryKcal,
    minutes: (workSeconds + effectiveRestSeconds) / 60,
  };
}

function estimateScheduledWorkout(
  scheduledExercises: CalculateDailyCaloriesBurntParams['scheduledExercises'],
  bodyWeightKg: number,
  resolveExercise: (nameOrCode: string) => MasterExerciseItem | null,
): { kcal: number; minutes: number } {
  let totalKcal = 0;
  let totalMinutes = 0;

  for (const ex of scheduledExercises) {
    const profile = classifyExerciseMet(
      resolveExercise(ex.exercise_name),
      ex.exercise_name,
    );
    const sets = Math.max(1, ex.target_sets || 3);
    const reps = Math.max(
      1,
      Math.round(((ex.target_reps_min || 10) + (ex.target_reps_max || 12)) / 2),
    );
    const referenceWeight = ex.lastPerformance?.topWeightKg ?? 0;
    const perSet = estimateSingleSetEnergy({
      profile,
      weightKg: referenceWeight,
      repsCompleted: reps,
      restSeconds: ex.rest_seconds || 90,
      rir: null,
      bodyWeightKg,
    });

    totalKcal += perSet.kcal * sets;
    totalMinutes += perSet.minutes * sets;
  }

  return {
    kcal: Math.round(totalKcal),
    minutes: Math.round(totalMinutes),
  };
}

/**
 * Calculates daily active calories burnt from walking steps and resistance training
 * without requiring manual duration inputs (duration is estimated from reps,
 * exercise mechanics, and template rest windows).
 */
export function calculateDailyCaloriesBurnt(
  params: CalculateDailyCaloriesBurntParams,
): DailyCaloriesBurntSummary {
  const bodyWeightKg =
    params.bodyWeightKg && params.bodyWeightKg > 0
      ? params.bodyWeightKg
      : DEFAULT_WEIGHT_KG;
  const heightCm =
    params.heightCm && params.heightCm > 0 ? params.heightCm : DEFAULT_HEIGHT_CM;
  const sex: 'male' | 'female' = params.sex === 'female' ? 'female' : 'male';

  const stepsKcal = estimateStepsCalories(
    params.stepsCount,
    bodyWeightKg,
    heightCm,
    sex,
  );
  const stepsTargetKcal = estimateStepsCalories(
    params.dailyStepsTarget ?? 6000,
    bodyWeightKg,
    heightCm,
    sex,
  );

  const restSecondsByName = new Map<string, number>();
  for (const ex of params.scheduledExercises) {
    restSecondsByName.set(
      ex.exercise_name.trim().toLowerCase(),
      ex.rest_seconds || 90,
    );
  }

  let workoutKcal = 0;
  let workoutMinutes = 0;

  if (params.loggedSets.length > 0) {
    let rawKcal = 0;
    let rawMinutes = 0;

    for (const setRow of params.loggedSets) {
      const profile = classifyExerciseMet(
        params.resolveExercise(setRow.exercise_name),
        setRow.exercise_name,
      );
      const restSeconds =
        restSecondsByName.get(setRow.exercise_name.trim().toLowerCase()) ?? 90;
      const perSet = estimateSingleSetEnergy({
        profile,
        weightKg: Number(setRow.weight_kg) || 0,
        repsCompleted: Number(setRow.reps_completed) || 0,
        restSeconds,
        rir: setRow.rir != null ? Number(setRow.rir) : null,
        bodyWeightKg,
      });
      rawKcal += perSet.kcal;
      rawMinutes += perSet.minutes;
    }

    workoutKcal = Math.round(rawKcal);
    workoutMinutes = Math.round(rawMinutes);
  } else if (
    params.visitedGym === true ||
    params.checkinStatus === 'completed'
  ) {
    const estimated = estimateScheduledWorkout(
      params.scheduledExercises,
      bodyWeightKg,
      params.resolveExercise,
    );
    workoutKcal = estimated.kcal;
    workoutMinutes = estimated.minutes;
  }

  const scheduledEstimate =
    params.checkinStatus === 'rest_day' ||
    params.checkinStatus === 'missed_shifted'
      ? { kcal: 0, minutes: 0 }
      : estimateScheduledWorkout(
          params.scheduledExercises,
          bodyWeightKg,
          params.resolveExercise,
        );

  const workoutTargetKcal = Math.max(workoutKcal, scheduledEstimate.kcal);
  const targetKcal = Math.max(150, stepsTargetKcal + workoutTargetKcal);

  return {
    total_kcal: stepsKcal + workoutKcal,
    steps_kcal: stepsKcal,
    workout_kcal: workoutKcal,
    target_kcal: targetKcal,
    steps_target_kcal: stepsTargetKcal,
    workout_target_kcal: workoutTargetKcal,
    estimated_workout_minutes: workoutMinutes,
  };
}
