import type {
  BodyMeasurementRow,
  GymProfileRow,
  RequestAuthContext,
  UserGoalInput,
  UserGoalRow,
} from '../types/domain.types';
import {
  activityFactorFromWeeklyWorkouts,
  calculateAgeFromBirthYearMonth,
  computeAutoFiberTarget,
  computeCalorieTargets,
  DEFAULT_ACTIVITY_FACTOR,
  DEFAULT_AGE_YEARS,
  DEFAULT_CALORIE_DEFICIT,
  DEFAULT_HEIGHT_CM,
  DEFAULT_WEIGHT_KG,
  type BiologicalSex,
} from '../utils/bodyComposition';
import { shiftIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import { getSupabaseForUser } from './supabase.service';

interface AnthropometricSnapshot {
  sex: BiologicalSex;
  ageYears: number;
  weightKg: number;
  heightCm: number;
  completedWorkouts7d: number;
  hasLoggedAttendance7d: boolean;
}

async function getAnthropometricSnapshot(
  auth: RequestAuthContext,
  referenceDate: string,
): Promise<AnthropometricSnapshot> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const windowStart = shiftIsoDate(referenceDate, -6);

  const [metricRes, profileRes, attendanceRes, earliestAttendanceRes] =
    await Promise.all([
      supabase
        .from('gym_body_metrics')
        .select('sex, age_years, weight_kg, height_cm')
        .eq('user_id', auth.userId)
        .lte('measured_date', referenceDate)
        .order('measured_date', { ascending: false })
        .limit(1)
        .maybeSingle<Pick<BodyMeasurementRow, 'sex' | 'age_years' | 'weight_kg' | 'height_cm'>>(),
      supabase
        .from('gym_profiles')
        .select('sex, birth_year, birth_month, age_years')
        .eq('id', auth.userId)
        .maybeSingle<Pick<GymProfileRow, 'sex' | 'birth_year' | 'birth_month' | 'age_years'>>(),
      supabase
        .from('gym_attendance')
        .select('status')
        .eq('user_id', auth.userId)
        .gte('date', windowStart)
        .lte('date', referenceDate),
      supabase
        .from('gym_attendance')
        .select('date')
        .eq('user_id', auth.userId)
        .order('date', { ascending: true })
        .limit(1)
        .maybeSingle<{ date: string }>(),
    ]);

  const metric = metricRes.data;
  const profile = profileRes.data;
  const attendanceRows = (attendanceRes.data ?? []) as Array<{ status: string }>;

  const completedWorkouts7d = attendanceRows.filter(
    (r) => r.status === 'completed',
  ).length;
  const earliestAttendanceDate = earliestAttendanceRes.data?.date ?? null;
  const hasFullWeekAttendance =
    earliestAttendanceDate != null && earliestAttendanceDate <= windowStart;

  const ageYears = calculateAgeFromBirthYearMonth(
    profile?.birth_year,
    profile?.birth_month,
    referenceDate,
    Number(metric?.age_years ?? profile?.age_years ?? DEFAULT_AGE_YEARS),
  );

  return {
    sex: (profile?.sex ?? metric?.sex ?? 'male') as BiologicalSex,
    ageYears,
    weightKg: Number(metric?.weight_kg ?? DEFAULT_WEIGHT_KG),
    heightCm: Number(metric?.height_cm ?? DEFAULT_HEIGHT_CM),
    completedWorkouts7d,
    hasLoggedAttendance7d: hasFullWeekAttendance,
  };
}

function hydrateGoalRow(
  goal: UserGoalRow,
  snapshot: AnthropometricSnapshot,
): UserGoalRow {
  const effectiveFactor =
    goal.activity_mode === 'auto' && snapshot.hasLoggedAttendance7d
      ? activityFactorFromWeeklyWorkouts(snapshot.completedWorkouts7d)
      : Number(goal.activity_factor ?? DEFAULT_ACTIVITY_FACTOR);

  const deficit = Number(goal.calorie_deficit ?? DEFAULT_CALORIE_DEFICIT);
  const { bmrCalories, maintenanceCalories, targetCalories } =
    computeCalorieTargets({
      sex: snapshot.sex,
      weightKg: snapshot.weightKg,
      heightCm: snapshot.heightCm,
      ageYears: snapshot.ageYears,
      activityFactor: effectiveFactor,
      calorieDeficit: deficit,
    });

  const factorChanged =
    goal.activity_factor == null ||
    Math.abs(effectiveFactor - Number(goal.activity_factor)) > 0.001;

  const resolvedCalories =
    factorChanged || goal.maintenance_calories == null
      ? targetCalories
      : goal.calories;
  const previousAutoFiber = computeAutoFiberTarget(Number(goal.calories ?? resolvedCalories));
  const wasAutoFiber =
    goal.fiber_g == null ||
    Math.abs(Number(goal.fiber_g) - previousAutoFiber) <= 0.15;
  const resolvedFiber = wasAutoFiber
    ? computeAutoFiberTarget(resolvedCalories)
    : Number(goal.fiber_g);

  return {
    ...goal,
    bmr_calories: factorChanged ? bmrCalories : (goal.bmr_calories ?? bmrCalories),
    activity_factor: effectiveFactor,
    maintenance_calories: factorChanged
      ? maintenanceCalories
      : (goal.maintenance_calories ?? maintenanceCalories),
    calorie_deficit: deficit,
    calories: resolvedCalories,
    fiber_g: resolvedFiber,
    daily_sleep_target_hours: Number(goal.daily_sleep_target_hours ?? 8),
  };
}

export async function getActiveGoalForDate(
  auth: RequestAuthContext,
  date: string,
): Promise<UserGoalRow | null> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [{ data: current, error }, snapshot] = await Promise.all([
    supabase
      .from('gym_goals')
      .select('*')
      .eq('user_id', auth.userId)
      .lte('effective_from_date', date)
      .order('effective_from_date', { ascending: false })
      .limit(1)
      .maybeSingle<UserGoalRow>(),
    getAnthropometricSnapshot(auth, date),
  ]);

  if (error) {
    throw new AppError(error.message, 500, 'GOALS_FETCH_FAILED');
  }

  if (current) {
    return hydrateGoalRow(current, snapshot);
  }

  const { data: earliest, error: fallbackError } = await supabase
    .from('gym_goals')
    .select('*')
    .eq('user_id', auth.userId)
    .order('effective_from_date', { ascending: true })
    .limit(1)
    .maybeSingle<UserGoalRow>();

  if (fallbackError) {
    throw new AppError(fallbackError.message, 500, 'GOALS_FETCH_FAILED');
  }

  return earliest ? hydrateGoalRow(earliest, snapshot) : null;
}

export async function getGoalsSummary(
  auth: RequestAuthContext,
  date: string,
): Promise<{
  date: string;
  activeGoal: UserGoalRow | null;
  history: UserGoalRow[];
  biometrics: AnthropometricSnapshot;
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [activeGoal, historyRes, biometrics] = await Promise.all([
    getActiveGoalForDate(auth, date),
    supabase
      .from('gym_goals')
      .select('*')
      .eq('user_id', auth.userId)
      .order('effective_from_date', { ascending: false })
      .returns<UserGoalRow[]>(),
    getAnthropometricSnapshot(auth, date),
  ]);

  if (historyRes.error) {
    throw new AppError(historyRes.error.message, 500, 'GOALS_HISTORY_FAILED');
  }

  return {
    date,
    activeGoal,
    history: (historyRes.data ?? []).map((row) => hydrateGoalRow(row, biometrics)),
    biometrics,
  };
}

export async function upsertGoal(
  auth: RequestAuthContext,
  input: UserGoalInput,
): Promise<UserGoalRow> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const snapshot = await getAnthropometricSnapshot(
    auth,
    input.effective_from_date,
  );

  const { weekly_workouts: _weeklyWorkouts, ...goalColumns } = input;
  const activityMode = goalColumns.activity_mode ?? 'auto';
  const chosenFactor =
    input.weekly_workouts != null
      ? activityFactorFromWeeklyWorkouts(input.weekly_workouts)
      : Number(goalColumns.activity_factor ?? DEFAULT_ACTIVITY_FACTOR);
  const effectiveFactor =
    activityMode === 'auto' && snapshot.hasLoggedAttendance7d
      ? activityFactorFromWeeklyWorkouts(snapshot.completedWorkouts7d)
      : chosenFactor;
  const deficit = Math.round(Number(goalColumns.calorie_deficit ?? DEFAULT_CALORIE_DEFICIT));

  const { bmrCalories, maintenanceCalories, targetCalories } =
    computeCalorieTargets({
      sex: snapshot.sex,
      weightKg: snapshot.weightKg,
      heightCm: snapshot.heightCm,
      ageYears: snapshot.ageYears,
      activityFactor: effectiveFactor,
      calorieDeficit: deficit,
    });

  const resolvedFiber =
    goalColumns.fiber_g != null
      ? Number(goalColumns.fiber_g)
      : computeAutoFiberTarget(targetCalories);

  const payload = {
    ...goalColumns,
    user_id: auth.userId,
    bmr_calories: bmrCalories,
    activity_factor: effectiveFactor,
    activity_mode: activityMode,
    maintenance_calories: maintenanceCalories,
    calorie_deficit: deficit,
    calories: targetCalories,
    fiber_g: resolvedFiber,
    notes: goalColumns.notes ?? null,
  };

  let { data, error } = await supabase
    .from('gym_goals')
    .upsert(payload, { onConflict: 'user_id,effective_from_date' })
    .select('*')
    .single<UserGoalRow>();

  if (
    error &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      error.message.includes('fiber_g'))
  ) {
    const { fiber_g: _ignoredFiber, ...legacyPayload } = payload;
    const retry = await supabase
      .from('gym_goals')
      .upsert(legacyPayload, { onConflict: 'user_id,effective_from_date' })
      .select('*')
      .single<UserGoalRow>();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save nutrition goals',
      500,
      'GOALS_SAVE_FAILED',
    );
  }

  // Remove any untouched bootstrap default rows so they never shadow user-saved targets
  await supabase
    .from('gym_goals')
    .delete()
    .eq('user_id', auth.userId)
    .neq('id', data.id)
    .eq('notes', 'Default body-recomposition baseline.')
    .eq('protein_g', 150)
    .eq('carbs_g', 290)
    .eq('fats_g', 70)
    .eq('water_ml', 3000)
    .eq('daily_steps_target', 6000);

  return hydrateGoalRow(data, snapshot);
}

/**
 * Recomputes BMR, Activity Factor (if auto), Maintenance, and Daily Target Calories
 * on the active goal whenever measurements (weight/height/sex/age) or gym attendance change.
 */
export async function recomputeActiveGoalForUser(
  auth: RequestAuthContext,
  referenceDate: string,
): Promise<void> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const { data: activeGoal } = await supabase
    .from('gym_goals')
    .select('*')
    .eq('user_id', auth.userId)
    .lte('effective_from_date', referenceDate)
    .order('effective_from_date', { ascending: false })
    .limit(1)
    .maybeSingle<UserGoalRow>();

  if (!activeGoal) return;

  const snapshot = await getAnthropometricSnapshot(auth, referenceDate);
  const effectiveFactor =
    activeGoal.activity_mode === 'auto' && snapshot.hasLoggedAttendance7d
      ? activityFactorFromWeeklyWorkouts(snapshot.completedWorkouts7d)
      : Number(activeGoal.activity_factor ?? DEFAULT_ACTIVITY_FACTOR);

  const deficit = Math.round(
    Number(activeGoal.calorie_deficit ?? DEFAULT_CALORIE_DEFICIT),
  );

  const { bmrCalories, maintenanceCalories, targetCalories } =
    computeCalorieTargets({
      sex: snapshot.sex,
      weightKg: snapshot.weightKg,
      heightCm: snapshot.heightCm,
      ageYears: snapshot.ageYears,
      activityFactor: effectiveFactor,
      calorieDeficit: deficit,
    });

  const prevAutoFiber = computeAutoFiberTarget(Number(activeGoal.calories));
  const shouldAutoUpdateFiber =
    activeGoal.fiber_g == null ||
    Math.abs(Number(activeGoal.fiber_g) - prevAutoFiber) <= 0.15;

  const updatePatch: Record<string, unknown> = {
    bmr_calories: bmrCalories,
    activity_factor: effectiveFactor,
    maintenance_calories: maintenanceCalories,
    calories: targetCalories,
  };
  if (shouldAutoUpdateFiber) {
    updatePatch.fiber_g = computeAutoFiberTarget(targetCalories);
  }

  const { error } = await supabase
    .from('gym_goals')
    .update(updatePatch)
    .eq('id', activeGoal.id)
    .eq('user_id', auth.userId);

  if (
    error &&
    'fiber_g' in updatePatch &&
    (error.code === 'PGRST204' ||
      error.code === '42703' ||
      error.message.includes('fiber_g'))
  ) {
    const { fiber_g: _ignoredFiber, ...legacyPatch } = updatePatch;
    await supabase
      .from('gym_goals')
      .update(legacyPatch)
      .eq('id', activeGoal.id)
      .eq('user_id', auth.userId);
  }
}
