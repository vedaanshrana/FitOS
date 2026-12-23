import type {
  AttendanceStatus,
  GymAttendanceRow,
  RequestAuthContext,
  UserGoalRow,
  WellnessLogRow,
  WorkoutSplitRow,
  WorkoutTemplateRow,
} from '../types/domain.types';
import { calculateDailyAdherenceScore } from '../utils/adherenceScore';
import { shiftIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import { recomputeActiveGoalForUser } from './goals.service';
import { getSupabaseForUser } from './supabase.service';

export interface CheckinView {
  id: string | null;
  date: string;
  visited_gym: boolean | null;
  status: AttendanceStatus | 'pending';
  assigned_template_id: string | null;
  notes: string | null;
}

export interface ScheduleState {
  activeSplit: WorkoutSplitRow;
  templates: WorkoutTemplateRow[];
  checkin: CheckinView;
  scheduledTemplate: WorkoutTemplateRow;
  nextTemplate: WorkoutTemplateRow;
}

/**
 * Pure rolling-queue resolver.
 * Never depends on weekday names; advances strictly by sequence_order modulo split length.
 */
export function resolveNextTemplateInQueue(
  templates: readonly WorkoutTemplateRow[],
  lastCompletedSequenceOrder: number,
): WorkoutTemplateRow {
  const first = templates[0];
  if (!first) {
    throw new AppError(
      'Active workout split has no workout templates configured.',
      400,
      'EMPTY_SPLIT_TEMPLATES',
    );
  }

  if (lastCompletedSequenceOrder <= 0) {
    return first;
  }

  const exactIndex = templates.findIndex(
    (tpl) => tpl.sequence_order === lastCompletedSequenceOrder,
  );

  if (exactIndex !== -1) {
    const nextIndex = (exactIndex + 1) % templates.length;
    return templates[nextIndex] ?? first;
  }

  const nextHigher = templates.find(
    (tpl) => tpl.sequence_order > lastCompletedSequenceOrder,
  );
  return nextHigher ?? first;
}

export async function getActiveSplitWithTemplates(
  auth: RequestAuthContext,
): Promise<{
  split: WorkoutSplitRow;
  templates: WorkoutTemplateRow[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  let { data: split, error: splitError } = await supabase
    .from('gym_splits')
    .select('*')
    .eq('user_id', auth.userId)
    .eq('is_active', true)
    .maybeSingle<WorkoutSplitRow>();

  if (splitError) {
    throw new AppError(splitError.message, 500, 'SPLIT_FETCH_FAILED');
  }

  if (!split) {
    // Automatically provision starter 4-day Upper/Lower split for first-time user login
    await supabase.rpc('gym_bootstrap_user_defaults', { p_user_id: auth.userId });
    const retry = await supabase
      .from('gym_splits')
      .select('*')
      .eq('user_id', auth.userId)
      .eq('is_active', true)
      .maybeSingle<WorkoutSplitRow>();
    split = retry.data ?? null;
  }

  if (!split) {
    throw new AppError(
      'No active workout split found. Activate or create a split first.',
      404,
      'NO_ACTIVE_SPLIT',
    );
  }

  const { data: templates, error: tplError } = await supabase
    .from('gym_workouts')
    .select('*')
    .eq('user_id', auth.userId)
    .eq('split_id', split.id)
    .order('sequence_order', { ascending: true })
    .returns<WorkoutTemplateRow[]>();

  if (tplError) {
    throw new AppError(tplError.message, 500, 'TEMPLATES_FETCH_FAILED');
  }

  if (!templates || templates.length === 0) {
    throw new AppError(
      `Active split "${split.name}" has no workout day templates.`,
      400,
      'EMPTY_SPLIT_TEMPLATES',
    );
  }

  return { split, templates };
}

async function getAttendanceForDate(
  auth: RequestAuthContext,
  date: string,
): Promise<GymAttendanceRow | null> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const { data, error } = await supabase
    .from('gym_attendance')
    .select('*')
    .eq('user_id', auth.userId)
    .eq('date', date)
    .maybeSingle<GymAttendanceRow>();

  if (error) {
    throw new AppError(error.message, 500, 'ATTENDANCE_FETCH_FAILED');
  }

  return data;
}

async function findRewindSequenceOrder(
  auth: RequestAuthContext,
  excludeDate: string,
  templates: readonly WorkoutTemplateRow[],
): Promise<number> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const templateIds = templates.map((t) => t.id);

  const { data: previousCompleted, error } = await supabase
    .from('gym_attendance')
    .select('assigned_template_id')
    .eq('user_id', auth.userId)
    .eq('status', 'completed')
    .neq('date', excludeDate)
    .in('assigned_template_id', templateIds)
    .order('date', { ascending: false })
    .limit(1)
    .maybeSingle<{ assigned_template_id: string | null }>();

  if (error) {
    throw new AppError(error.message, 500, 'POINTER_REWIND_FAILED');
  }

  if (!previousCompleted?.assigned_template_id) {
    return 0;
  }

  const matched = templates.find(
    (t) => t.id === previousCompleted.assigned_template_id,
  );
  return matched ? matched.sequence_order : 0;
}

async function updateSplitPointer(
  auth: RequestAuthContext,
  splitId: string,
  lastCompletedSequenceOrder: number,
): Promise<WorkoutSplitRow> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const { data, error } = await supabase
    .from('gym_splits')
    .update({ last_completed_sequence_order: lastCompletedSequenceOrder })
    .eq('id', splitId)
    .eq('user_id', auth.userId)
    .select('*')
    .single<WorkoutSplitRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to update workout queue pointer',
      500,
      'POINTER_UPDATE_FAILED',
    );
  }

  return data;
}

/**
 * Computes today's aligned workout, queue pointer state, and check-in status.
 */
export async function getScheduleStateForDate(
  auth: RequestAuthContext,
  date: string,
): Promise<ScheduleState> {
  const [{ split, templates }, existing] = await Promise.all([
    getActiveSplitWithTemplates(auth),
    getAttendanceForDate(auth, date),
  ]);

  const queueHead = resolveNextTemplateInQueue(
    templates,
    split.last_completed_sequence_order,
  );

  const matchedAssigned = existing?.assigned_template_id
    ? templates.find((t) => t.id === existing.assigned_template_id)
    : undefined;

  if (!existing || !matchedAssigned) {
    return {
      activeSplit: split,
      templates,
      checkin: {
        id: null,
        date,
        visited_gym: null,
        status: 'pending',
        assigned_template_id: queueHead.id,
        notes: null,
      },
      scheduledTemplate: queueHead,
      nextTemplate: resolveNextTemplateInQueue(
        templates,
        queueHead.sequence_order,
      ),
    };
  }

  return {
    activeSplit: split,
    templates,
    checkin: {
      id: existing.id,
      date: existing.date,
      visited_gym: existing.visited_gym,
      status: existing.status,
      assigned_template_id: existing.assigned_template_id,
      notes: existing.notes,
    },
    scheduledTemplate: matchedAssigned,
    nextTemplate: queueHead,
  };
}

/**
 * Processes daily gym check-in for authenticated user:
 * - visited_gym === true: marks scheduled workout completed & advances queue pointer.
 * - visited_gym === false: marks date as missed_shifted (or rest_day), keeps pointer unchanged.
 */
export async function processDailyCheckin(
  auth: RequestAuthContext,
  input: {
    date: string;
    visited_gym: boolean;
    notes?: string | null;
    missed_status?: 'missed_shifted' | 'rest_day';
    preferred_template_id?: string;
  },
): Promise<{
  checkin: GymAttendanceRow;
  activeSplit: WorkoutSplitRow;
  assignedTemplate: WorkoutTemplateRow;
  nextScheduledTemplate: WorkoutTemplateRow;
}> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const [{ split, templates }, existing] = await Promise.all([
    getActiveSplitWithTemplates(auth),
    getAttendanceForDate(auth, input.date),
  ]);

  const queueHead = resolveNextTemplateInQueue(
    templates,
    split.last_completed_sequence_order,
  );

  const preferredTemplate = input.preferred_template_id
    ? templates.find((t) => t.id === input.preferred_template_id)
    : undefined;
  const existingTemplate = existing?.assigned_template_id
    ? templates.find((t) => t.id === existing.assigned_template_id)
    : undefined;

  const targetTemplate = preferredTemplate ?? existingTemplate ?? queueHead;
  const targetStatus: AttendanceStatus = input.visited_gym
    ? 'completed'
    : (input.missed_status ?? 'missed_shifted');

  const { data: savedAttendance, error: upsertError } = await supabase
    .from('gym_attendance')
    .upsert(
      {
        user_id: auth.userId,
        date: input.date,
        visited_gym: input.visited_gym,
        assigned_template_id: targetTemplate.id,
        status: targetStatus,
        notes: input.notes ?? existing?.notes ?? null,
      },
      { onConflict: 'user_id,date' },
    )
    .select('*')
    .single<GymAttendanceRow>();

  if (upsertError || !savedAttendance) {
    throw new AppError(
      upsertError?.message ?? 'Failed to save gym check-in',
      500,
      'CHECKIN_SAVE_FAILED',
    );
  }

  let updatedSplit = split;

  if (input.visited_gym) {
    if (
      existing?.status !== 'completed' ||
      split.last_completed_sequence_order !== targetTemplate.sequence_order
    ) {
      updatedSplit = await updateSplitPointer(
        auth,
        split.id,
        targetTemplate.sequence_order,
      );
    }
  } else if (existing?.status === 'completed') {
    const rewoundOrder = await findRewindSequenceOrder(auth, input.date, templates);
    updatedSplit = await updateSplitPointer(auth, split.id, rewoundOrder);
  }

  const nextScheduledTemplate = resolveNextTemplateInQueue(
    templates,
    updatedSplit.last_completed_sequence_order,
  );

  // Automatically recalculate Activity Factor, Maintenance, and Target Calories when workout activity is logged
  await recomputeActiveGoalForUser(auth, input.date).catch(() => undefined);

  return {
    checkin: savedAttendance,
    activeSplit: updatedSplit,
    assignedTemplate: targetTemplate,
    nextScheduledTemplate,
  };
}

/**
 * Resets a logged attendance record back to pending so the user can re-mark Visited or Missed.
 * Rewinds the rolling split queue pointer if the cleared day was previously completed.
 */
export async function resetDailyCheckin(
  auth: RequestAuthContext,
  date: string,
): Promise<ScheduleState> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const [{ split, templates }, existing] = await Promise.all([
    getActiveSplitWithTemplates(auth),
    getAttendanceForDate(auth, date),
  ]);

  if (existing) {
    if (existing.status === 'completed') {
      const rewoundOrder = await findRewindSequenceOrder(auth, date, templates);
      await updateSplitPointer(auth, split.id, rewoundOrder);
    }

    const { error: deleteError } = await supabase
      .from('gym_attendance')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', auth.userId);

    if (deleteError) {
      throw new AppError(
        deleteError.message,
        500,
        'CHECKIN_RESET_FAILED',
      );
    }

    await recomputeActiveGoalForUser(auth, date).catch(() => undefined);
  }

  return getScheduleStateForDate(auth, date);
}

export interface HeatmapEntry {
  date: string;
  status: AttendanceStatus | 'pending';
  setsCount: number;
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
}

/**
 * Returns adherence score + color intensity points for the trailing ~40 weeks up to endDate
 * using Gym (20%), Calories (25%), Protein (20%), Carbs (10%), Fats (10%), Water (5%),
 * Steps (5%), and yesterday's Sleep (5%).
 */
export async function getAttendanceHeatmap(
  auth: RequestAuthContext,
  endDate: string,
  lookbackDays = 280,
): Promise<HeatmapEntry[]> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const startDate = shiftIsoDate(endDate, -lookbackDays);
  const wellnessStartDate = shiftIsoDate(startDate, -1);

  const [attendanceRes, setsRes, nutritionRes, wellnessRes, goalsRes] =
    await Promise.all([
      supabase
        .from('gym_attendance')
        .select('date, visited_gym, status')
        .eq('user_id', auth.userId)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: true }),
      supabase
        .from('gym_sets')
        .select('log_date')
        .eq('user_id', auth.userId)
        .gte('log_date', startDate)
        .lte('log_date', endDate),
      supabase
        .from('gym_nutrition_logs')
        .select('log_date, calories, protein_g, carbs_g, fats_g, water_ml')
        .eq('user_id', auth.userId)
        .gte('log_date', startDate)
        .lte('log_date', endDate),
      supabase
        .from('gym_wellness_logs')
        .select('log_date, steps_count, sleep_hours')
        .eq('user_id', auth.userId)
        .gte('log_date', wellnessStartDate)
        .lte('log_date', endDate),
      supabase
        .from('gym_goals')
        .select(
          'effective_from_date, calories, protein_g, carbs_g, fats_g, water_ml, daily_steps_target, daily_sleep_target_hours',
        )
        .eq('user_id', auth.userId)
        .order('effective_from_date', { ascending: false }),
    ]);

  if (attendanceRes.error) {
    throw new AppError(attendanceRes.error.message, 500, 'HEATMAP_FETCH_FAILED');
  }

  const setsCountByDate = new Map<string, number>();
  for (const row of (setsRes.data ?? []) as Array<{ log_date: string }>) {
    setsCountByDate.set(row.log_date, (setsCountByDate.get(row.log_date) ?? 0) + 1);
  }

  const attendanceByDate = new Map<
    string,
    { visited_gym: boolean; status: AttendanceStatus }
  >();
  for (const row of (attendanceRes.data ?? []) as Array<{
    date: string;
    visited_gym: boolean;
    status: AttendanceStatus;
  }>) {
    attendanceByDate.set(row.date, {
      visited_gym: row.visited_gym,
      status: row.status,
    });
  }

  const nutritionByDate = new Map<
    string,
    { calories: number; protein: number; carbs: number; fats: number; water: number }
  >();
  for (const row of (nutritionRes.data ?? []) as Array<{
    log_date: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fats_g: number;
    water_ml: number;
  }>) {
    const prev = nutritionByDate.get(row.log_date) ?? {
      calories: 0,
      protein: 0,
      carbs: 0,
      fats: 0,
      water: 0,
    };
    prev.calories += Number(row.calories ?? 0);
    prev.protein += Number(row.protein_g ?? 0);
    prev.carbs += Number(row.carbs_g ?? 0);
    prev.fats += Number(row.fats_g ?? 0);
    prev.water += Number(row.water_ml ?? 0);
    nutritionByDate.set(row.log_date, prev);
  }

  const wellnessByDate = new Map<
    string,
    { stepsCount: number | null; sleepHours: number | null }
  >();
  if (!wellnessRes.error) {
    for (const row of (wellnessRes.data ?? []) as Array<
      Pick<WellnessLogRow, 'log_date' | 'steps_count' | 'sleep_hours'>
    >) {
      wellnessByDate.set(row.log_date, {
        stepsCount: row.steps_count != null ? Number(row.steps_count) : null,
        sleepHours: row.sleep_hours != null ? Number(row.sleep_hours) : null,
      });
    }
  }

  const goalsDesc = (goalsRes.data ?? []) as Array<
    Pick<
      UserGoalRow,
      | 'effective_from_date'
      | 'calories'
      | 'protein_g'
      | 'carbs_g'
      | 'fats_g'
      | 'water_ml'
      | 'daily_steps_target'
      | 'daily_sleep_target_hours'
    >
  >;

  const resolveTargetsForDate = (date: string) => {
    const matched =
      goalsDesc.find((g) => g.effective_from_date <= date) ??
      goalsDesc[goalsDesc.length - 1];
    return {
      caloriesTarget: Number(matched?.calories ?? 2400),
      proteinTarget: Number(matched?.protein_g ?? 150),
      carbsTarget: Number(matched?.carbs_g ?? 290),
      fatsTarget: Number(matched?.fats_g ?? 70),
      waterTarget: Number(matched?.water_ml ?? 3000),
      stepsTarget: Number(matched?.daily_steps_target ?? 6000),
      sleepTarget: Number(matched?.daily_sleep_target_hours ?? 8),
    };
  };

  // Collect every date inside [startDate, endDate] that has at least one datapoint
  const activeDates = new Set<string>();
  for (const date of attendanceByDate.keys()) activeDates.add(date);
  for (const date of setsCountByDate.keys()) activeDates.add(date);
  for (const date of nutritionByDate.keys()) activeDates.add(date);
  for (const [logDate, w] of wellnessByDate.entries()) {
    if (w.stepsCount != null && logDate >= startDate && logDate <= endDate) {
      activeDates.add(logDate);
    }
    // Yesterday's sleep (`logDate`) contributes to heatmap day `nextDay = logDate + 1`
    if (w.sleepHours != null) {
      const heatmapDay = shiftIsoDate(logDate, 1);
      if (heatmapDay >= startDate && heatmapDay <= endDate) {
        activeDates.add(heatmapDay);
      }
    }
  }

  const entries: HeatmapEntry[] = [];
  for (const date of activeDates) {
    const att = attendanceByDate.get(date);
    const setsCount = setsCountByDate.get(date) ?? 0;
    const nut = nutritionByDate.get(date) ?? {
      calories: 0,
      protein: 0,
      carbs: 0,
      fats: 0,
      water: 0,
    };
    const todaySteps = wellnessByDate.get(date)?.stepsCount ?? 0;
    const yesterdaySleep =
      wellnessByDate.get(shiftIsoDate(date, -1))?.sleepHours ?? 0;
    const targets = resolveTargetsForDate(date);

    // G = 1 if workout completed or planned rest day, 0 if missed/unlogged
    const gymScore: 0 | 1 =
      att?.visited_gym === true ||
      att?.status === 'completed' ||
      att?.status === 'rest_day' ||
      setsCount > 0
        ? 1
        : 0;

    const { score, level } = calculateDailyAdherenceScore({
      gymScore,
      caloriesActual: nut.calories,
      caloriesTarget: targets.caloriesTarget,
      proteinActual: nut.protein,
      proteinTarget: targets.proteinTarget,
      carbsActual: nut.carbs,
      carbsTarget: targets.carbsTarget,
      fatsActual: nut.fats,
      fatsTarget: targets.fatsTarget,
      waterActual: nut.water,
      waterTarget: targets.waterTarget,
      stepsActual: todaySteps,
      stepsTarget: targets.stepsTarget,
      sleepActual: yesterdaySleep,
      sleepTarget: targets.sleepTarget,
    });

    entries.push({
      date,
      status: att?.status ?? (setsCount > 0 ? 'completed' : 'pending'),
      setsCount,
      score,
      level,
    });
  }

  return entries.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Ensures an attendance row exists when logging exercise sets for a date.
 */
export async function ensureAttendanceForWorkoutLog(
  auth: RequestAuthContext,
  date: string,
  templateId?: string,
): Promise<GymAttendanceRow> {
  const existing = await getAttendanceForDate(auth, date);
  if (existing && existing.visited_gym && existing.status === 'completed') {
    return existing;
  }

  const result = await processDailyCheckin(auth, {
    date,
    visited_gym: true,
    preferred_template_id: templateId,
  });

  return result.checkin;
}
