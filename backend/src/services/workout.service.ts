import type {
  ExerciseSetLogRow,
  RequestAuthContext,
  WorkoutSplitRow,
  WorkoutTemplateInput,
  WorkoutTemplateRow,
} from '../types/domain.types';
import { AppError } from '../utils/errorHandler';
import {
  canonicalizeSplitExerciseName,
  getEquivalentExerciseNames,
} from './exercise.service';
import { getSupabaseForUser } from './supabase.service';
import { ensureAttendanceForWorkoutLog } from './workoutScheduler';

export const MAX_SAVED_SPLITS = 3;

export interface SplitWithTemplates extends WorkoutSplitRow {
  templates: WorkoutTemplateRow[];
}

export interface SetPerformanceInput {
  set_number: number;
  weight_kg: number;
  reps_completed: number;
  rir?: number | null;
  notes?: string | null;
}

export interface LogExerciseSetsInput {
  date: string;
  template_id?: string;
  exercise_name: string;
  sets: SetPerformanceInput[];
}

export interface ExerciseSessionSummary {
  log_date: string;
  sets: ExerciseSetLogRow[];
  topWeightKg: number;
  totalVolumeKg: number;
}

export interface LatestExerciseReference {
  log_date: string;
  sets: Array<{
    set_number: number;
    weight_kg: number;
    reps_completed: number;
    rir: number | null;
  }>;
  topWeightKg: number;
}

export async function listSplitsWithTemplates(
  auth: RequestAuthContext,
): Promise<SplitWithTemplates[]> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [splitsRes, templatesRes] = await Promise.all([
    supabase
      .from('gym_splits')
      .select('*')
      .eq('user_id', auth.userId)
      .order('is_active', { ascending: false })
      .order('created_at', { ascending: false })
      .returns<WorkoutSplitRow[]>(),
    supabase
      .from('gym_workouts')
      .select('*')
      .eq('user_id', auth.userId)
      .order('sequence_order', { ascending: true })
      .returns<WorkoutTemplateRow[]>(),
  ]);

  if (splitsRes.error) {
    throw new AppError(splitsRes.error.message, 500, 'SPLITS_FETCH_FAILED');
  }
  if (templatesRes.error) {
    throw new AppError(
      templatesRes.error.message,
      500,
      'TEMPLATES_FETCH_FAILED',
    );
  }

  const bySplit = new Map<string, WorkoutTemplateRow[]>();
  for (const tpl of templatesRes.data ?? []) {
    const group = bySplit.get(tpl.split_id) ?? [];
    group.push(tpl);
    bySplit.set(tpl.split_id, group);
  }

  return (splitsRes.data ?? []).map((split) => ({
    ...split,
    templates: bySplit.get(split.id) ?? [],
  }));
}

async function deactivateAllSplits(
  auth: RequestAuthContext,
  excludeSplitId?: string,
): Promise<void> {
  const supabase = getSupabaseForUser(auth.accessToken);
  let query = supabase
    .from('gym_splits')
    .update({ is_active: false })
    .eq('user_id', auth.userId)
    .eq('is_active', true);

  if (excludeSplitId) {
    query = query.neq('id', excludeSplitId);
  }

  const { error } = await query;
  if (error) {
    throw new AppError(error.message, 500, 'SPLIT_DEACTIVATE_FAILED');
  }
}

export async function createOrActivateSplit(
  auth: RequestAuthContext,
  input: {
    split_id?: string;
    name?: string;
    description?: string | null;
    days_per_week?: number;
    templates?: WorkoutTemplateInput[];
    activate?: boolean;
  },
): Promise<SplitWithTemplates> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const shouldActivate = input.activate ?? true;

  if (input.split_id && !input.name) {
    const { data: existing, error: findErr } = await supabase
      .from('gym_splits')
      .select('*')
      .eq('id', input.split_id)
      .eq('user_id', auth.userId)
      .maybeSingle<WorkoutSplitRow>();

    if (findErr) {
      throw new AppError(findErr.message, 500, 'SPLIT_FETCH_FAILED');
    }
    if (!existing) {
      throw new AppError('Workout split not found', 404, 'SPLIT_NOT_FOUND');
    }

    await deactivateAllSplits(auth, existing.id);

    const { data: activated, error: actErr } = await supabase
      .from('gym_splits')
      .update({ is_active: true, last_completed_sequence_order: 0 })
      .eq('id', existing.id)
      .eq('user_id', auth.userId)
      .select('*')
      .single<WorkoutSplitRow>();

    if (actErr || !activated) {
      throw new AppError(
        actErr?.message ?? 'Failed to activate workout split',
        500,
        'SPLIT_ACTIVATE_FAILED',
      );
    }

    const { data: templates, error: tplErr } = await supabase
      .from('gym_workouts')
      .select('*')
      .eq('user_id', auth.userId)
      .eq('split_id', activated.id)
      .order('sequence_order', { ascending: true })
      .returns<WorkoutTemplateRow[]>();

    if (tplErr) {
      throw new AppError(tplErr.message, 500, 'TEMPLATES_FETCH_FAILED');
    }

    return {
      ...activated,
      templates: templates ?? [],
    };
  }

  if (!input.name || !input.templates || input.templates.length === 0) {
    throw new AppError(
      'Provide either split_id to activate an existing split, or name and templates to create one.',
      400,
      'INVALID_SPLIT_PAYLOAD',
    );
  }

  const trimmedName = input.name.trim();
  const canonicalizedTemplates = [...input.templates]
    .sort((a, b) => a.sequence_order - b.sequence_order)
    .map((tpl, idx) => ({
      sequence_order: idx + 1,
      day_name: tpl.day_name.trim(),
      focus: tpl.focus,
      exercises: tpl.exercises.map((ex) => {
        const { canonicalName } = canonicalizeSplitExerciseName(ex.exercise_name);
        return {
          ...ex,
          exercise_name: canonicalName,
        };
      }),
    }));

  const { data: userSplits, error: listErr } = await supabase
    .from('gym_splits')
    .select('id, name, is_active')
    .eq('user_id', auth.userId)
    .returns<Array<{ id: string; name: string; is_active: boolean }>>();

  if (listErr) {
    throw new AppError(listErr.message, 500, 'SPLITS_FETCH_FAILED');
  }

  const existingSplits = userSplits ?? [];
  let split: WorkoutSplitRow;

  if (input.split_id) {
    const editingTarget = existingSplits.find((s) => s.id === input.split_id);
    if (!editingTarget) {
      throw new AppError('Workout split not found', 404, 'SPLIT_NOT_FOUND');
    }

    const nameConflict = existingSplits.find(
      (s) =>
        s.id !== editingTarget.id &&
        s.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (nameConflict) {
      throw new AppError(
        `Another saved plan is already named "${nameConflict.name}". Choose a different name.`,
        409,
        'SPLIT_NAME_EXISTS',
      );
    }

    if (shouldActivate && !editingTarget.is_active) {
      await deactivateAllSplits(auth, editingTarget.id);
    }

    const { data: updated, error: updateErr } = await supabase
      .from('gym_splits')
      .update({
        name: trimmedName,
        description: input.description ?? null,
        days_per_week: input.days_per_week ?? canonicalizedTemplates.length,
        is_active: shouldActivate ? true : editingTarget.is_active,
        last_completed_sequence_order: 0,
      })
      .eq('id', editingTarget.id)
      .eq('user_id', auth.userId)
      .select('*')
      .single<WorkoutSplitRow>();

    if (updateErr || !updated) {
      throw new AppError(
        updateErr?.message ?? 'Failed to update workout plan',
        500,
        'SPLIT_SAVE_FAILED',
      );
    }
    split = updated;
  } else {
    if (existingSplits.length >= MAX_SAVED_SPLITS) {
      throw new AppError(
        `You can store up to ${MAX_SAVED_SPLITS} workout plans at once. Delete an existing plan or edit one directly.`,
        400,
        'MAX_SPLITS_REACHED',
      );
    }

    const nameConflict = existingSplits.find(
      (s) => s.name.toLowerCase() === trimmedName.toLowerCase(),
    );
    if (nameConflict) {
      throw new AppError(
        `A workout plan named "${nameConflict.name}" already exists. Edit it or choose a different name.`,
        409,
        'SPLIT_NAME_EXISTS',
      );
    }

    if (shouldActivate) {
      await deactivateAllSplits(auth);
    }

    const { data: created, error: createErr } = await supabase
      .from('gym_splits')
      .insert({
        user_id: auth.userId,
        name: trimmedName,
        description: input.description ?? null,
        days_per_week: input.days_per_week ?? canonicalizedTemplates.length,
        is_active: shouldActivate,
        last_completed_sequence_order: 0,
      })
      .select('*')
      .single<WorkoutSplitRow>();

    if (createErr || !created) {
      throw new AppError(
        createErr?.message ?? 'Failed to create workout plan',
        500,
        'SPLIT_SAVE_FAILED',
      );
    }
    split = created;
  }

  const { error: deleteErr } = await supabase
    .from('gym_workouts')
    .delete()
    .eq('user_id', auth.userId)
    .eq('split_id', split.id);

  if (deleteErr) {
    throw new AppError(deleteErr.message, 500, 'TEMPLATES_RESET_FAILED');
  }

  const normalizedTemplates = canonicalizedTemplates.map((tpl) => ({
    user_id: auth.userId,
    split_id: split.id,
    sequence_order: tpl.sequence_order,
    day_name: tpl.day_name,
    focus: tpl.focus,
    exercises: tpl.exercises,
  }));

  const { data: insertedTemplates, error: insertTplErr } = await supabase
    .from('gym_workouts')
    .insert(normalizedTemplates)
    .select('*')
    .order('sequence_order', { ascending: true })
    .returns<WorkoutTemplateRow[]>();

  if (insertTplErr || !insertedTemplates) {
    throw new AppError(
      insertTplErr?.message ?? 'Failed to insert workout templates',
      500,
      'TEMPLATES_INSERT_FAILED',
    );
  }

  return {
    ...split,
    templates: insertedTemplates,
  };
}

export async function deleteSplit(
  auth: RequestAuthContext,
  splitId: string,
): Promise<{ deleted_id: string; activated_split_id: string | null }> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const { data: existingSplits, error: listErr } = await supabase
    .from('gym_splits')
    .select('id, is_active')
    .eq('user_id', auth.userId)
    .order('created_at', { ascending: false })
    .returns<Array<{ id: string; is_active: boolean }>>();

  if (listErr) {
    throw new AppError(listErr.message, 500, 'SPLITS_FETCH_FAILED');
  }

  const splits = existingSplits ?? [];
  const target = splits.find((s) => s.id === splitId);
  if (!target) {
    throw new AppError('Workout plan not found', 404, 'SPLIT_NOT_FOUND');
  }

  if (splits.length <= 1) {
    throw new AppError(
      'Keep at least one workout plan, or edit this plan directly.',
      400,
      'CANNOT_DELETE_LAST_SPLIT',
    );
  }

  const { error: delErr } = await supabase
    .from('gym_splits')
    .delete()
    .eq('id', splitId)
    .eq('user_id', auth.userId);

  if (delErr) {
    throw new AppError(delErr.message, 500, 'SPLIT_DELETE_FAILED');
  }

  let activatedId: string | null = null;
  if (target.is_active) {
    const fallback = splits.find((s) => s.id !== splitId);
    if (fallback) {
      await supabase
        .from('gym_splits')
        .update({ is_active: true, last_completed_sequence_order: 0 })
        .eq('id', fallback.id)
        .eq('user_id', auth.userId);
      activatedId = fallback.id;
    }
  }

  return {
    deleted_id: splitId,
    activated_split_id: activatedId,
  };
}

export async function logExerciseSets(
  auth: RequestAuthContext,
  input: LogExerciseSetsInput,
): Promise<{
  attendance_log_id: string;
  date: string;
  exercise_name: string;
  sets: ExerciseSetLogRow[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const attendance = await ensureAttendanceForWorkoutLog(
    auth,
    input.date,
    input.template_id,
  );

  const rows = input.sets.map((set) => ({
    user_id: auth.userId,
    attendance_log_id: attendance.id,
    log_date: input.date,
    exercise_name: input.exercise_name.trim(),
    set_number: set.set_number,
    weight_kg: set.weight_kg,
    reps_completed: set.reps_completed,
    rir: set.rir ?? null,
    notes: set.notes ?? null,
  }));

  const { data, error } = await supabase
    .from('gym_sets')
    .upsert(rows, {
      onConflict: 'attendance_log_id,exercise_name,set_number',
    })
    .select('*')
    .order('set_number', { ascending: true })
    .returns<ExerciseSetLogRow[]>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to log exercise sets',
      500,
      'SET_LOG_FAILED',
    );
  }

  return {
    attendance_log_id: attendance.id,
    date: input.date,
    exercise_name: input.exercise_name.trim(),
    sets: data,
  };
}

export async function getExerciseHistory(
  auth: RequestAuthContext,
  exerciseName: string,
  limitSessions = 10,
): Promise<{
  exerciseName: string;
  personalBestWeightKg: number | null;
  latestSession: ExerciseSessionSummary | null;
  sessions: ExerciseSessionSummary[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const cleanName = exerciseName.trim();
  const equivalentNames = getEquivalentExerciseNames(cleanName);

  const baseQuery = supabase
    .from('gym_sets')
    .select('*')
    .eq('user_id', auth.userId);

  const { data, error } = await (equivalentNames.length > 1
    ? baseQuery.in('exercise_name', equivalentNames)
    : baseQuery.ilike('exercise_name', cleanName)
  )
    .order('log_date', { ascending: false })
    .order('set_number', { ascending: true })
    .returns<ExerciseSetLogRow[]>();

  if (error) {
    throw new AppError(error.message, 500, 'EXERCISE_HISTORY_FAILED');
  }

  const rows = data ?? [];
  const grouped = new Map<string, ExerciseSetLogRow[]>();
  let personalBest: number | null = null;

  for (const row of rows) {
    const weight = Number(row.weight_kg);
    if (personalBest === null || weight > personalBest) {
      personalBest = weight;
    }

    const list = grouped.get(row.log_date) ?? [];
    list.push(row);
    grouped.set(row.log_date, list);
  }

  const sessions: ExerciseSessionSummary[] = [];
  for (const [logDate, sets] of grouped.entries()) {
    if (sessions.length >= limitSessions) break;
    const topWeightKg = sets.reduce(
      (max, s) => Math.max(max, Number(s.weight_kg)),
      0,
    );
    const totalVolumeKg =
      Math.round(
        sets.reduce(
          (sum, s) => sum + Number(s.weight_kg) * Number(s.reps_completed),
          0,
        ) * 100,
      ) / 100;

    sessions.push({
      log_date: logDate,
      sets,
      topWeightKg,
      totalVolumeKg,
    });
  }

  return {
    exerciseName: cleanName,
    personalBestWeightKg: personalBest,
    latestSession: sessions[0] ?? null,
    sessions,
  };
}

export async function getLatestSetsMapForExercises(
  auth: RequestAuthContext,
  exerciseNames: readonly string[],
  upToDate?: string,
): Promise<Map<string, LatestExerciseReference>> {
  const result = new Map<string, LatestExerciseReference>();
  if (exerciseNames.length === 0) return result;

  const queryNames = new Set<string>();
  const aliasesToRequested = new Map<string, string[]>();
  for (const requested of exerciseNames) {
    const equivs = getEquivalentExerciseNames(requested);
    for (const eq of equivs) {
      queryNames.add(eq);
      const list = aliasesToRequested.get(eq.toLowerCase()) ?? [];
      list.push(requested);
      aliasesToRequested.set(eq.toLowerCase(), list);
    }
  }

  const supabase = getSupabaseForUser(auth.accessToken);
  let query = supabase
    .from('gym_sets')
    .select('*')
    .eq('user_id', auth.userId)
    .in('exercise_name', Array.from(queryNames))
    .order('log_date', { ascending: false })
    .order('set_number', { ascending: true });

  if (upToDate) {
    query = query.lte('log_date', upToDate);
  }

  const { data, error } = await query.returns<ExerciseSetLogRow[]>();
  if (error) {
    throw new AppError(error.message, 500, 'EXERCISE_SETS_FETCH_FAILED');
  }

  for (const row of data ?? []) {
    const matchedTargets = aliasesToRequested.get(
      row.exercise_name.toLowerCase(),
    ) ?? [row.exercise_name];

    for (const targetName of matchedTargets) {
      const existing = result.get(targetName);
      if (!existing) {
        result.set(targetName, {
          log_date: row.log_date,
          sets: [
            {
              set_number: row.set_number,
              weight_kg: Number(row.weight_kg),
              reps_completed: row.reps_completed,
              rir: row.rir !== null ? Number(row.rir) : null,
            },
          ],
          topWeightKg: Number(row.weight_kg),
        });
      } else if (existing.log_date === row.log_date) {
        existing.sets.push({
          set_number: row.set_number,
          weight_kg: Number(row.weight_kg),
          reps_completed: row.reps_completed,
          rir: row.rir !== null ? Number(row.rir) : null,
        });
        existing.topWeightKg = Math.max(
          existing.topWeightKg,
          Number(row.weight_kg),
        );
      }
    }
  }

  return result;
}
