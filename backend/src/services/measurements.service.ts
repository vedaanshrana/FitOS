import type {
  BodyMeasurementInput,
  BodyMeasurementRow,
  GymProfileRow,
  RequestAuthContext,
} from '../types/domain.types';
import {
  calculateAgeFromBirthYearMonth,
  calculateNavyBodyFatPct,
  cmToInches,
  computeMassBreakdown,
  DEFAULT_AGE_YEARS,
  DEFAULT_HEIGHT_CM,
  inchesToCm,
  type BiologicalSex,
} from '../utils/bodyComposition';
import { shiftIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import { recomputeActiveGoalForUser } from './goals.service';
import {
  getSupabaseForUser,
  signStoragePathsMap,
} from './supabase.service';

export interface EnrichedBodyMeasurement extends BodyMeasurementRow {
  fat_mass_kg: number | null;
  lean_mass_kg: number | null;
}

export interface SaveMeasurementPayload extends BodyMeasurementInput {
  waist_cm?: number | null;
}

function enrichMeasurement(
  row: BodyMeasurementRow,
  signedPhotoMap?: Map<string, string>,
): EnrichedBodyMeasurement {
  const sex: BiologicalSex = row.sex === 'female' ? 'female' : 'male';
  const waistCm =
    row.waist_navel_cm ??
    (row.waist_navel_inches != null
      ? inchesToCm(Number(row.waist_navel_inches))
      : null);
  const hipCm =
    sex === 'female'
      ? (row.hip_cm ??
        (row.hip_inches != null ? inchesToCm(Number(row.hip_inches)) : null))
      : null;

  const computedBf =
    row.body_fat_pct ??
    calculateNavyBodyFatPct({
      sex,
      waistCm,
      neckCm: row.neck_cm != null ? Number(row.neck_cm) : null,
      heightCm: row.height_cm != null ? Number(row.height_cm) : DEFAULT_HEIGHT_CM,
      hipCm,
    });

  const { fat_mass_kg, lean_mass_kg } = computeMassBreakdown(
    Number(row.weight_kg),
    computedBf != null ? Number(computedBf) : null,
  );

  return {
    ...row,
    sex,
    age_years: row.age_years ?? DEFAULT_AGE_YEARS,
    waist_navel_cm: waistCm,
    hip_cm: hipCm,
    hip_inches:
      sex === 'female'
        ? (row.hip_inches ?? (hipCm != null ? cmToInches(hipCm) : null))
        : null,
    body_fat_pct: computedBf != null ? Number(computedBf) : null,
    progress_photo_url: row.progress_photo_path
      ? (signedPhotoMap?.get(row.progress_photo_path) ?? null)
      : null,
    fat_mass_kg,
    lean_mass_kg,
  };
}

function computeWeeklyAverageWeight(
  entries: readonly BodyMeasurementRow[],
  referenceDate: string,
): number | null {
  const windowStart = shiftIsoDate(referenceDate, -6);
  const inWindow = entries.filter(
    (e) => e.measured_date >= windowStart && e.measured_date <= referenceDate,
  );

  if (inWindow.length === 0) return null;

  const total = inWindow.reduce((sum, e) => sum + Number(e.weight_kg), 0);
  return Math.round((total / inWindow.length) * 100) / 100;
}

async function signRowsPhotos(
  rows: readonly BodyMeasurementRow[],
  accessToken: string,
): Promise<Map<string, string>> {
  const paths = rows
    .map((r) => r.progress_photo_path)
    .filter((p): p is string => Boolean(p));
  return signStoragePathsMap(paths, accessToken);
}

export async function getMeasurements(
  auth: RequestAuthContext,
  limit = 30,
): Promise<{
  latest: EnrichedBodyMeasurement | null;
  previous: EnrichedBodyMeasurement | null;
  baseline: EnrichedBodyMeasurement | null;
  weeklyAverageWeightKg: number | null;
  entries: EnrichedBodyMeasurement[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [recentRes, baselineRes] = await Promise.all([
    supabase
      .from('gym_body_metrics')
      .select('*')
      .eq('user_id', auth.userId)
      .order('measured_date', { ascending: false })
      .limit(limit)
      .returns<BodyMeasurementRow[]>(),
    supabase
      .from('gym_body_metrics')
      .select('*')
      .eq('user_id', auth.userId)
      .order('measured_date', { ascending: true })
      .limit(1)
      .maybeSingle<BodyMeasurementRow>(),
  ]);

  if (recentRes.error) {
    throw new AppError(recentRes.error.message, 500, 'MEASUREMENTS_FETCH_FAILED');
  }

  const rawEntries = recentRes.data ?? [];
  const signedMap = await signRowsPhotos(rawEntries, auth.accessToken);
  const entries = rawEntries.map((row) => enrichMeasurement(row, signedMap));
  const latest = entries[0] ?? null;
  const previous = entries[1] ?? null;
  const baselineRow = baselineRes.data ?? rawEntries[rawEntries.length - 1] ?? null;
  const baseline = baselineRow ? enrichMeasurement(baselineRow, signedMap) : null;
  const weeklyAverageWeightKg = latest
    ? computeWeeklyAverageWeight(rawEntries, latest.measured_date)
    : null;

  return {
    latest,
    previous,
    baseline,
    weeklyAverageWeightKg,
    entries,
  };
}

export async function getMeasurementsForDashboard(
  auth: RequestAuthContext,
  date: string,
): Promise<{
  latest: EnrichedBodyMeasurement | null;
  baseline: EnrichedBodyMeasurement | null;
  weeklyAverageWeightKg: number | null;
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const [recentRes, baselineRes] = await Promise.all([
    supabase
      .from('gym_body_metrics')
      .select('*')
      .eq('user_id', auth.userId)
      .lte('measured_date', date)
      .order('measured_date', { ascending: false })
      .limit(14)
      .returns<BodyMeasurementRow[]>(),
    supabase
      .from('gym_body_metrics')
      .select('*')
      .eq('user_id', auth.userId)
      .order('measured_date', { ascending: true })
      .limit(1)
      .maybeSingle<BodyMeasurementRow>(),
  ]);

  if (recentRes.error) {
    throw new AppError(recentRes.error.message, 500, 'MEASUREMENTS_FETCH_FAILED');
  }

  let rawEntries = recentRes.data ?? [];
  if (rawEntries.length === 0) {
    const fallback = await getMeasurements(auth, 7);
    rawEntries = fallback.entries;
  }

  const signedMap = await signRowsPhotos(rawEntries.slice(0, 1), auth.accessToken);
  let latest: EnrichedBodyMeasurement | null = null;
  if (rawEntries[0]) {
    // Carry forward the latest recorded circumferences/height onto a partial (e.g. weight-only) row
    const newest = { ...rawEntries[0] };
    for (const prev of rawEntries.slice(1)) {
      if (newest.height_cm == null && prev.height_cm != null) {
        newest.height_cm = prev.height_cm;
      }
      if (newest.neck_cm == null && prev.neck_cm != null) {
        newest.neck_cm = prev.neck_cm;
      }
      if (newest.waist_navel_inches == null && prev.waist_navel_inches != null) {
        newest.waist_navel_inches = prev.waist_navel_inches;
        newest.waist_navel_cm = newest.waist_navel_cm ?? prev.waist_navel_cm;
      }
      if (newest.waist_inches == null && prev.waist_inches != null) {
        newest.waist_inches = prev.waist_inches;
      }
      if (newest.sex === 'female' && newest.hip_inches == null && prev.hip_inches != null) {
        newest.hip_inches = prev.hip_inches;
        newest.hip_cm = newest.hip_cm ?? prev.hip_cm;
      }
    }
    latest = enrichMeasurement(newest, signedMap);
  }
  const baselineRow = baselineRes.data ?? rawEntries[rawEntries.length - 1] ?? null;
  const baseline = baselineRow ? enrichMeasurement(baselineRow, signedMap) : latest;
  const weeklyAverageWeightKg = computeWeeklyAverageWeight(rawEntries, date);

  return {
    latest,
    baseline,
    weeklyAverageWeightKg,
  };
}

export async function upsertMeasurement(
  auth: RequestAuthContext,
  input: SaveMeasurementPayload,
): Promise<EnrichedBodyMeasurement> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data: existingProfile } = await supabase
    .from('gym_profiles')
    .select('sex, birth_year, birth_month, age_years')
    .eq('id', auth.userId)
    .maybeSingle<Pick<GymProfileRow, 'sex' | 'birth_year' | 'birth_month' | 'age_years'>>();

  // Lock gender alongside birth year & month once initial demographics are saved
  const demographicsLocked =
    existingProfile?.birth_year != null && existingProfile?.birth_month != null;
  const sex: BiologicalSex =
    demographicsLocked && existingProfile?.sex
      ? existingProfile.sex
      : input.sex === 'female'
        ? 'female'
        : 'male';

  const birthYear =
    existingProfile?.birth_year ?? input.birth_year ?? null;
  const birthMonth =
    existingProfile?.birth_month ?? input.birth_month ?? null;

  const ageYears = calculateAgeFromBirthYearMonth(
    birthYear,
    birthMonth,
    input.measured_date,
    input.age_years ?? existingProfile?.age_years ?? DEFAULT_AGE_YEARS,
  );

  const waistCm =
    input.waist_navel_cm ??
    (input.waist_navel_inches != null
      ? inchesToCm(input.waist_navel_inches)
      : null);
  const waistInches =
    input.waist_navel_inches ??
    (input.waist_navel_cm != null ? cmToInches(input.waist_navel_cm) : null);

  const hipCm =
    sex === 'female'
      ? (input.hip_cm ??
        (input.hip_inches != null ? inchesToCm(input.hip_inches) : null))
      : null;
  const hipInches =
    sex === 'female'
      ? (input.hip_inches ??
        (input.hip_cm != null ? cmToInches(input.hip_cm) : null))
      : null;

  const waistCircumferenceInches =
    input.waist_inches ??
    (input.waist_cm != null ? cmToInches(input.waist_cm) : null);

  const heightCm = input.height_cm ?? DEFAULT_HEIGHT_CM;
  const neckCm = input.neck_cm ?? null;

  if (waistCm != null && neckCm != null) {
    if (sex === 'male' && waistCm <= neckCm) {
      throw new AppError(
        'Waist circumference must be greater than neck circumference to compute U.S. Navy body fat.',
        400,
        'INVALID_BODY_CIRCUMFERENCES',
      );
    }
    if (sex === 'female' && hipCm != null && waistCm + hipCm <= neckCm) {
      throw new AppError(
        'Waist plus hip circumference must be greater than neck circumference to compute U.S. Navy body fat.',
        400,
        'INVALID_BODY_CIRCUMFERENCES',
      );
    }
  }

  const bodyFatPct = calculateNavyBodyFatPct({
    sex,
    waistCm,
    neckCm,
    heightCm,
    hipCm,
  });

  const dbPayload: BodyMeasurementInput & { user_id: string } = {
    user_id: auth.userId,
    measured_date: input.measured_date,
    sex,
    age_years: ageYears,
    weight_kg: input.weight_kg,
    height_cm: heightCm,
    neck_cm: neckCm,
    waist_navel_cm: waistCm,
    waist_navel_inches: waistInches,
    hip_cm: hipCm,
    hip_inches: hipInches,
    waist_inches: waistCircumferenceInches,
    body_fat_pct: bodyFatPct,
    progress_photo_path: input.progress_photo_path ?? null,
    notes: input.notes ?? null,
  };

  const { data, error } = await supabase
    .from('gym_body_metrics')
    .upsert(dbPayload, { onConflict: 'user_id,measured_date' })
    .select('*')
    .single<BodyMeasurementRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to save measurement',
      500,
      'MEASUREMENT_SAVE_FAILED',
    );
  }

  // Sync user's computed age; lock sex & birth year/month once first saved
  const profilePatch: Record<string, unknown> = { age_years: ageYears };
  if (!demographicsLocked) {
    profilePatch.sex = sex;
    if (birthYear != null && birthMonth != null) {
      profilePatch.birth_year = birthYear;
      profilePatch.birth_month = birthMonth;
    }
  }
  await supabase
    .from('gym_profiles')
    .update(profilePatch)
    .eq('id', auth.userId);

  // Recalculate active BMR / Maintenance / Target calories automatically
  await recomputeActiveGoalForUser(auth, input.measured_date).catch(() => undefined);

  const signedMap = await signRowsPhotos([data], auth.accessToken);
  return enrichMeasurement(data, signedMap);
}
