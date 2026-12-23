import type { GymProfileRow, RequestAuthContext } from '../types/domain.types';
import { getAllowedUserName } from '../utils/allowedUsers';
import { calculateAgeFromBirthYearMonth } from '../utils/bodyComposition';
import { getTodayIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import {
  getSupabaseForUser,
  signStoragePath,
  signStoragePathsMap,
} from './supabase.service';

export interface ProfileView extends GymProfileRow {
  avatar_url: string | null;
}

export async function ensureUserProfileAndBootstrap(
  auth: RequestAuthContext,
): Promise<{
  profile: ProfileView;
  profiles: ProfileView[];
}> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const configuredName = getAllowedUserName(auth.email);
  const fallbackName =
    configuredName ||
    auth.email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() ||
    'Athlete';

  const { data: existingProfile, error: findErr } = await supabase
    .from('gym_profiles')
    .select('*')
    .eq('id', auth.userId)
    .maybeSingle<GymProfileRow>();

  if (findErr) {
    throw new AppError(findErr.message, 500, 'PROFILE_FETCH_FAILED');
  }

  let profile = existingProfile;
  if (!profile) {
    const { data: created, error: createErr } = await supabase
      .from('gym_profiles')
      .upsert(
        {
          id: auth.userId,
          email: auth.email,
          display_name: fallbackName,
          role: 'member',
        },
        { onConflict: 'id' },
      )
      .select('*')
      .single<GymProfileRow>();

    if (createErr || !created) {
      throw new AppError(
        createErr?.message ?? 'Failed to initialize user profile',
        500,
        'PROFILE_CREATE_FAILED',
      );
    }
    profile = created;
  } else if (configuredName && profile.display_name !== configuredName) {
    const { data: synced } = await supabase
      .from('gym_profiles')
      .update({ display_name: configuredName })
      .eq('id', auth.userId)
      .select('*')
      .maybeSingle<GymProfileRow>();
    if (synced) {
      profile = synced;
    }
  }

  // Only bootstrap starter defaults if the user does not yet have goals or an active split.
  // Avoid invoking on every login/reload so subsequent days never overwrite user-saved targets.
  const [goalCheck, splitCheck] = await Promise.all([
    supabase
      .from('gym_goals')
      .select('id')
      .eq('user_id', auth.userId)
      .limit(1)
      .maybeSingle<{ id: string }>(),
    supabase
      .from('gym_splits')
      .select('id')
      .eq('user_id', auth.userId)
      .eq('is_active', true)
      .limit(1)
      .maybeSingle<{ id: string }>(),
  ]);

  if (!goalCheck.data || !splitCheck.data) {
    await supabase.rpc('gym_bootstrap_user_defaults', {
      p_user_id: auth.userId,
    });
  }

  const { data: allProfiles, error: listErr } = await supabase
    .from('gym_profiles')
    .select('*')
    .order('created_at', { ascending: true })
    .returns<GymProfileRow[]>();

  if (listErr) {
    throw new AppError(listErr.message, 500, 'PROFILES_LIST_FAILED');
  }

  const profileRows = allProfiles ?? [profile];
  const avatarPaths = profileRows
    .map((p) => p.avatar_path)
    .filter((p): p is string => Boolean(p));
  const signedMap = await signStoragePathsMap(avatarPaths, auth.accessToken);

  const hydrate = (row: GymProfileRow): ProfileView => ({
    ...row,
    age_years:
      row.birth_year != null && row.birth_month != null
        ? calculateAgeFromBirthYearMonth(row.birth_year, row.birth_month, getTodayIsoDate(), row.age_years)
        : row.age_years,
    avatar_url: row.avatar_path ? (signedMap.get(row.avatar_path) ?? null) : null,
  });

  return {
    profile: hydrate(profile),
    profiles: profileRows.map(hydrate),
  };
}

export async function updateCurrentProfile(
  auth: RequestAuthContext,
  patch: {
    display_name?: string;
    sex?: 'male' | 'female';
    birth_year?: number;
    birth_month?: number;
    avatar_path?: string | null;
  },
): Promise<ProfileView> {
  const supabase = getSupabaseForUser(auth.accessToken);

  const { data: existing } = await supabase
    .from('gym_profiles')
    .select('sex, birth_year, birth_month, age_years')
    .eq('id', auth.userId)
    .maybeSingle<Pick<GymProfileRow, 'sex' | 'birth_year' | 'birth_month' | 'age_years'>>();

  const demographicsLocked =
    existing?.birth_year != null && existing?.birth_month != null;

  const updatePayload: Record<string, unknown> = {};
  if (patch.display_name !== undefined) {
    updatePayload.display_name = patch.display_name.trim();
  }
  if (patch.sex !== undefined) {
    if (demographicsLocked) {
      if (existing.sex !== patch.sex) {
        throw new AppError(
          'Gender and birth details are locked once saved.',
          409,
          'DEMOGRAPHICS_LOCKED',
        );
      }
    } else {
      updatePayload.sex = patch.sex;
    }
  }
  if (patch.avatar_path !== undefined) {
    updatePayload.avatar_path = patch.avatar_path;
  }

  // Birth year & month can only be saved once; once stored, they remain locked
  if (patch.birth_year !== undefined && patch.birth_month !== undefined) {
    if (demographicsLocked) {
      if (
        existing.birth_year !== patch.birth_year ||
        existing.birth_month !== patch.birth_month
      ) {
        throw new AppError(
          'Birth year and month are locked once saved and update age automatically each year.',
          409,
          'BIRTH_INFO_LOCKED',
        );
      }
    } else {
      updatePayload.birth_year = patch.birth_year;
      updatePayload.birth_month = patch.birth_month;
      updatePayload.age_years = calculateAgeFromBirthYearMonth(
        patch.birth_year,
        patch.birth_month,
        getTodayIsoDate(),
      );
    }
  }

  const { data, error } = await supabase
    .from('gym_profiles')
    .update(updatePayload)
    .eq('id', auth.userId)
    .select('*')
    .single<GymProfileRow>();

  if (error || !data) {
    throw new AppError(
      error?.message ?? 'Failed to update profile',
      500,
      'PROFILE_UPDATE_FAILED',
    );
  }

  return {
    ...data,
    avatar_url: data.avatar_path
      ? await signStoragePath(data.avatar_path, auth.accessToken)
      : null,
  };
}
