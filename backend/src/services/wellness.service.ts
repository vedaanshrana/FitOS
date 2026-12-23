import type {
  RequestAuthContext,
  WellnessLogRow,
} from '../types/domain.types';
import { shiftIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import { getSupabaseForUser } from './supabase.service';

export interface DashboardWellnessSummary {
  stepsDate: string;
  stepsCount: number | null;
  sleepDate: string;
  sleepHours: number | null;
}

/**
 * Fetches today's steps (log_date = selectedDate) and last night's / yesterday's sleep
 * (log_date = selectedDate - 1 day, since sleep logged today belongs to yesterday).
 */
export async function getDashboardWellness(
  auth: RequestAuthContext,
  selectedDate: string,
): Promise<DashboardWellnessSummary> {
  const supabase = getSupabaseForUser(auth.accessToken);
  const sleepDate = shiftIsoDate(selectedDate, -1);

  const { data, error } = await supabase
    .from('gym_wellness_logs')
    .select('*')
    .eq('user_id', auth.userId)
    .in('log_date', [selectedDate, sleepDate])
    .returns<WellnessLogRow[]>();

  if (error) {
    // Allow dashboard to continue gracefully if wellness migration SQL hasn't been applied yet
    return {
      stepsDate: selectedDate,
      stepsCount: null,
      sleepDate,
      sleepHours: null,
    };
  }

  const rows = data ?? [];
  const stepsRow = rows.find((r) => r.log_date === selectedDate);
  const sleepRow = rows.find((r) => r.log_date === sleepDate);

  return {
    stepsDate: selectedDate,
    stepsCount: stepsRow?.steps_count ?? null,
    sleepDate,
    sleepHours:
      sleepRow?.sleep_hours != null ? Number(sleepRow.sleep_hours) : null,
  };
}

export async function upsertDailySteps(
  auth: RequestAuthContext,
  input: {
    date: string;
    steps_count: number;
  },
): Promise<WellnessLogRow> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data: existing } = await supabase
    .from('gym_wellness_logs')
    .select('sleep_hours, notes')
    .eq('user_id', auth.userId)
    .eq('log_date', input.date)
    .maybeSingle<Pick<WellnessLogRow, 'sleep_hours' | 'notes'>>();

  const { data, error } = await supabase
    .from('gym_wellness_logs')
    .upsert(
      {
        user_id: auth.userId,
        log_date: input.date,
        steps_count: Math.round(input.steps_count),
        sleep_hours: existing?.sleep_hours ?? null,
        notes: existing?.notes ?? null,
      },
      { onConflict: 'user_id,log_date' },
    )
    .select('*')
    .single<WellnessLogRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save steps log',
      500,
      'STEPS_SAVE_FAILED',
    );
  }

  return data;
}

export async function upsertYesterdaySleep(
  auth: RequestAuthContext,
  input: {
    date: string;
    sleep_hours: number;
  },
): Promise<{ entry: WellnessLogRow; sleepDate: string }> {
  const supabase = getSupabaseForUser(auth.accessToken);
  // Sleep entered on `input.date` (e.g. Today) is stored for yesterday (`input.date - 1`).
  const sleepDate = shiftIsoDate(input.date, -1);

  const { data: existing } = await supabase
    .from('gym_wellness_logs')
    .select('steps_count, notes')
    .eq('user_id', auth.userId)
    .eq('log_date', sleepDate)
    .maybeSingle<Pick<WellnessLogRow, 'steps_count' | 'notes'>>();

  const { data, error } = await supabase
    .from('gym_wellness_logs')
    .upsert(
      {
        user_id: auth.userId,
        log_date: sleepDate,
        steps_count: existing?.steps_count ?? null,
        sleep_hours: Math.round(input.sleep_hours * 100) / 100,
        notes: existing?.notes ?? null,
      },
      { onConflict: 'user_id,log_date' },
    )
    .select('*')
    .single<WellnessLogRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save sleep log',
      500,
      'SLEEP_SAVE_FAILED',
    );
  }

  return { entry: data, sleepDate };
}
