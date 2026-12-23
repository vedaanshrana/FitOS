import masterExercises from '../data/master_exercises.json';
import type {
  AnatomyMuscleKey,
  ExerciseSetLogRow,
  MasterExerciseItem,
  MuscleRecoveryStatus,
  MuscleStatusEntry,
  RequestAuthContext,
} from '../types/domain.types';
import { shiftIsoDate } from '../utils/date';
import { AppError } from '../utils/errorHandler';
import {
  getSupabaseAdmin,
  getSupabaseForUser,
  isSupabaseConfigured,
  signStoragePathsMap,
} from './supabase.service';
import { getScheduleStateForDate } from './workoutScheduler';

const LOCAL_EXERCISES = masterExercises as MasterExerciseItem[];

const BY_CODE = new Map<string, MasterExerciseItem>(
  LOCAL_EXERCISES.map((ex) => [ex.exercise_code.toLowerCase(), ex]),
);

const BY_NAME = new Map<string, MasterExerciseItem>(
  LOCAL_EXERCISES.map((ex) => [ex.name.toLowerCase(), ex]),
);

const SPLIT_EXERCISE_ALIASES: Record<string, string> = {
  'machine chest press': 'EX_0577',
  'seated shoulder press': 'EX_0405',
  'lat pulldown': 'EX_0197',
  'dumbbell lateral raises': 'EX_0334',
  'cable triceps pushdown': 'EX_0241',
  'dumbbell biceps curls': 'EX_0294',
  'leg press': 'EX_0760',
  'dumbbell romanian deadlift': 'EX_1459',
  'leg extension': 'EX_0585',
  'seated leg curl': 'EX_0599',
  'standing calf raises': 'EX_1373',
  plank: 'EX_2135',
  'dead bugs': 'EX_0276',
  'seated cable row': 'EX_0861',
  'incline dumbbell chest press': 'EX_0314',
  'cable lateral raises': 'EX_0178',
  'hammer curls': 'EX_2402',
  'overhead cable triceps extension': 'EX_0194',
  'reverse wrist curls': 'EX_0082',
  'goblet squat': 'EX_1760',
  'leg curl': 'EX_0582',
  'calf raises': 'EX_1373',
  'hip thrust machine': 'EX_3562',
  'cable crunches': 'EX_0175',
  'reverse crunches': 'EX_0872',
};

const ANATOMY_LABELS: Record<AnatomyMuscleKey, string> = {
  chest: 'Chest',
  shoulders: 'Shoulders',
  lats: 'Lats',
  upper_back: 'Upper Back',
  traps: 'Traps',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  abs: 'Abs & Core',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  neck: 'Neck',
};

const ALL_MUSCLE_KEYS = Object.keys(ANATOMY_LABELS) as AnatomyMuscleKey[];

const DEFAULT_NEXT_EXERCISES_FALLBACK = [
  'Machine Chest Press',
  'Seated Shoulder Press',
  'Lat Pulldown',
  'Dumbbell Lateral Raises',
  'Cable Triceps Pushdown',
  'Dumbbell Biceps Curls',
];

function tokenize(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .split(' ')
      .map((t) => (t.length > 3 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t))
      .filter(Boolean),
  );
}

async function hydrateExerciseMedia(
  items: readonly MasterExerciseItem[],
  accessToken?: string,
): Promise<MasterExerciseItem[]> {
  if (items.length === 0) return [];
  const paths: string[] = [];
  for (const item of items) {
    if (item.image_url) paths.push(item.image_url);
    if (item.gif_url) paths.push(item.gif_url);
  }
  const signedMap = isSupabaseConfigured()
    ? await signStoragePathsMap(paths, accessToken)
    : new Map<string, string>();

  return items.map((item) => ({
    ...item,
    image_url: item.image_url ? (signedMap.get(item.image_url) ?? item.image_url) : null,
    gif_url: item.gif_url ? (signedMap.get(item.gif_url) ?? item.gif_url) : null,
  }));
}

export async function searchMasterExercises(
  params: {
    q?: string;
    body_part?: string;
    target?: string;
    equipment?: string;
    mechanics?: string;
    force?: string;
    animated_only?: boolean;
    limit?: number;
    offset?: number;
  },
  auth?: RequestAuthContext,
): Promise<{
  total: number;
  items: MasterExerciseItem[];
  filters: {
    bodyParts: string[];
    equipment: string[];
    mechanics: string[];
    forces: string[];
  };
}> {
  const q = params.q?.trim().toLowerCase() ?? '';
  const bodyPart = params.body_part?.trim().toLowerCase();
  const target = params.target?.trim().toLowerCase();
  const equipment = params.equipment?.trim().toLowerCase();
  const mechanics = params.mechanics?.trim().toLowerCase();
  const force = params.force?.trim().toLowerCase();
  const animatedOnly = params.animated_only === true;
  const limit = params.limit ?? 24;
  const offset = params.offset ?? 0;

  let pool = LOCAL_EXERCISES;

  if (isSupabaseConfigured()) {
    try {
      const supabase = auth
        ? getSupabaseForUser(auth.accessToken)
        : getSupabaseAdmin();
      const { count } = await supabase
        .from('gym_exercises')
        .select('exercise_code', { count: 'exact', head: true });

      if ((count ?? 0) > 0 && !q && !target) {
        let dbQuery = supabase
          .from('gym_exercises')
          .select('*', { count: 'exact' })
          .order('name', { ascending: true })
          .range(offset, offset + limit - 1);

        if (bodyPart) dbQuery = dbQuery.ilike('body_part', bodyPart);
        if (equipment) dbQuery = dbQuery.ilike('equipment', equipment);
        if (mechanics) dbQuery = dbQuery.ilike('mechanics', mechanics);
        if (force) dbQuery = dbQuery.ilike('force', force);
        if (animatedOnly) dbQuery = dbQuery.not('gif_url', 'is', null);

        const { data, count: exactCount, error } =
          await dbQuery.returns<MasterExerciseItem[]>();
        if (!error && data) {
          return {
            total: exactCount ?? data.length,
            items: await hydrateExerciseMedia(data, auth?.accessToken),
            filters: getExerciseFilterOptions(),
          };
        }
      }
    } catch {
      // Fallback cleanly to bundled catalog
    }
  }

  pool = pool.filter((ex) => {
    if (bodyPart && ex.body_part.toLowerCase() !== bodyPart) return false;
    if (
      target &&
      ex.target_muscle.toLowerCase() !== target &&
      !ex.anatomy_primary.includes(target as AnatomyMuscleKey) &&
      !ex.anatomy_secondary.includes(target as AnatomyMuscleKey)
    ) {
      return false;
    }
    if (equipment && ex.equipment.toLowerCase() !== equipment) return false;
    if (mechanics && (ex.mechanics ?? '').toLowerCase() !== mechanics) return false;
    if (force && (ex.force ?? '').toLowerCase() !== force) return false;
    if (animatedOnly && !ex.gif_url) return false;
    return true;
  });

  if (q) {
    const startsWith: MasterExerciseItem[] = [];
    const wordStarts: MasterExerciseItem[] = [];
    const contains: MasterExerciseItem[] = [];

    for (const ex of pool) {
      const nameL = ex.name.toLowerCase();
      const targetL = ex.target_muscle.toLowerCase();
      const equipL = ex.equipment.toLowerCase();
      if (nameL.startsWith(q) || ex.exercise_code.toLowerCase() === q) {
        startsWith.push(ex);
      } else if (nameL.includes(` ${q}`)) {
        wordStarts.push(ex);
      } else if (
        nameL.includes(q) ||
        targetL.includes(q) ||
        equipL.includes(q)
      ) {
        contains.push(ex);
      }
    }
    pool = [...startsWith, ...wordStarts, ...contains];
  } else {
    pool = [...pool].sort((a, b) => {
      const aScore = (a.gif_url ? 2 : 0) + (a.mechanics ? 1 : 0);
      const bScore = (b.gif_url ? 2 : 0) + (b.mechanics ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.name.localeCompare(b.name);
    });
  }

  return {
    total: pool.length,
    items: await hydrateExerciseMedia(
      pool.slice(offset, offset + limit),
      auth?.accessToken,
    ),
    filters: getExerciseFilterOptions(),
  };
}

let cachedFilters: {
  bodyParts: string[];
  equipment: string[];
  mechanics: string[];
  forces: string[];
} | null = null;

function getExerciseFilterOptions() {
  if (cachedFilters) return cachedFilters;
  const bodyParts = new Set<string>();
  const equipment = new Set<string>();
  const mechanics = new Set<string>();
  const forces = new Set<string>();

  for (const ex of LOCAL_EXERCISES) {
    if (ex.body_part) bodyParts.add(ex.body_part);
    if (ex.equipment) equipment.add(ex.equipment);
    if (ex.mechanics) mechanics.add(ex.mechanics);
    if (ex.force) forces.add(ex.force);
  }

  cachedFilters = {
    bodyParts: Array.from(bodyParts).sort(),
    equipment: Array.from(equipment).sort(),
    mechanics: Array.from(mechanics).sort(),
    forces: Array.from(forces).sort(),
  };
  return cachedFilters;
}

export function resolveExerciseSync(nameOrCode: string): MasterExerciseItem | null {
  const clean = nameOrCode.trim().toLowerCase();
  if (!clean) return null;

  const byCode = BY_CODE.get(clean);
  if (byCode) return byCode;

  const aliasCode = SPLIT_EXERCISE_ALIASES[clean];
  if (aliasCode) {
    const aliased = BY_CODE.get(aliasCode.toLowerCase());
    if (aliased) return aliased;
  }

  const exactName = BY_NAME.get(clean);
  if (exactName) return exactName;

  const qTokens = tokenize(clean);
  if (qTokens.size === 0) return null;

  let best: MasterExerciseItem | null = null;
  let bestScore = 0;

  for (const ex of LOCAL_EXERCISES) {
    const exTokens = tokenize(ex.name);
    let inter = 0;
    for (const t of qTokens) {
      if (exTokens.has(t)) inter += 1;
    }
    if (inter === 0) continue;
    const union = new Set([...qTokens, ...exTokens]).size;
    let score = inter / union;
    if (ex.gif_url) score += 0.05;
    if (ex.mechanics) score += 0.02;
    if (score > bestScore) {
      bestScore = score;
      best = ex;
    }
  }

  return bestScore >= 0.35 ? best : null;
}

const REVERSE_ALIAS_BY_CODE = new Map<string, string[]>();
for (const [aliasLower, code] of Object.entries(SPLIT_EXERCISE_ALIASES)) {
  const codeLower = code.toLowerCase();
  const list = REVERSE_ALIAS_BY_CODE.get(codeLower) ?? [];
  const titleAlias = aliasLower.replace(/\b\w/g, (ch) => ch.toUpperCase());
  list.push(titleAlias);
  REVERSE_ALIAS_BY_CODE.set(codeLower, list);
}

/**
 * Validates and resolves a workout plan exercise name against the master exercise catalog
 * (or known starter split aliases) so muscle recovery and strength history always map cleanly.
 */
export function canonicalizeSplitExerciseName(inputName: string): {
  canonicalName: string;
  master: MasterExerciseItem;
} {
  const trimmed = inputName.trim();
  const clean = trimmed.toLowerCase();
  if (!clean) {
    throw new AppError(
      'Exercise name cannot be empty.',
      400,
      'UNKNOWN_EXERCISE',
    );
  }

  const aliasCode = SPLIT_EXERCISE_ALIASES[clean];
  if (aliasCode) {
    const aliased = BY_CODE.get(aliasCode.toLowerCase());
    if (aliased) {
      return { canonicalName: trimmed, master: aliased };
    }
  }

  const exactMaster = BY_NAME.get(clean);
  if (exactMaster) {
    return { canonicalName: exactMaster.name, master: exactMaster };
  }

  const fuzzy = resolveExerciseSync(trimmed);
  if (!fuzzy) {
    throw new AppError(
      `Exercise "${trimmed}" was not found in the exercise database. Pick an exercise from the list.`,
      400,
      'UNKNOWN_EXERCISE',
    );
  }

  return { canonicalName: fuzzy.name, master: fuzzy };
}

/**
 * Returns equivalent names (canonical master name + known aliases) so strength
 * history and last-session lookup remain linked across seeded aliases and library picks.
 */
export function getEquivalentExerciseNames(exerciseName: string): string[] {
  const clean = exerciseName.trim();
  if (!clean) return [];
  const names = new Set<string>([clean]);
  const resolved = resolveExerciseSync(clean);
  if (resolved) {
    names.add(resolved.name);
    const aliases = REVERSE_ALIAS_BY_CODE.get(resolved.exercise_code.toLowerCase());
    if (aliases) {
      for (const alias of aliases) {
        names.add(alias);
      }
    }
  }
  return Array.from(names);
}

export async function resolveExerciseByNameOrCode(
  nameOrCode: string,
  auth?: RequestAuthContext,
): Promise<MasterExerciseItem> {
  const match = resolveExerciseSync(nameOrCode);
  if (!match) {
    throw new AppError(
      `Exercise "${nameOrCode}" not found in master exercise database`,
      404,
      'EXERCISE_NOT_FOUND',
    );
  }
  const [hydrated] = await hydrateExerciseMedia([match], auth?.accessToken);
  return hydrated ?? match;
}

function diffDaysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const b = new Date(`${laterIso}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

export async function getMuscleStatusForDate(
  auth: RequestAuthContext,
  date: string,
): Promise<{
  date: string;
  nextWorkoutName: string;
  muscles: MuscleStatusEntry[];
  counts: Record<MuscleRecoveryStatus, number>;
}> {
  const windowStart = shiftIsoDate(date, -3);
  let recentLogs: ExerciseSetLogRow[] = [];
  let nextWorkoutName = 'Upper A';
  let nextExerciseNames = DEFAULT_NEXT_EXERCISES_FALLBACK;

  if (isSupabaseConfigured()) {
    try {
      const supabase = getSupabaseForUser(auth.accessToken);
      const [logsRes, schedule] = await Promise.all([
        supabase
          .from('gym_sets')
          .select('*')
          .eq('user_id', auth.userId)
          .gte('log_date', windowStart)
          .lte('log_date', date)
          .order('log_date', { ascending: false })
          .returns<ExerciseSetLogRow[]>(),
        getScheduleStateForDate(auth, date),
      ]);

      if (!logsRes.error && logsRes.data) {
        recentLogs = logsRes.data;
      }
      if (schedule?.scheduledTemplate) {
        const targetTemplate =
          schedule.checkin.status === 'completed'
            ? schedule.templates.find(
                (t) => t.id === schedule.nextTemplate.id,
              ) ?? schedule.scheduledTemplate
            : schedule.scheduledTemplate;
        nextWorkoutName = targetTemplate.day_name;
        nextExerciseNames = targetTemplate.exercises.map((e) => e.exercise_name);
      }
    } catch {
      // Fallback cleanly to baseline split preview when DB isn't configured
    }
  }

  const muscleMap = new Map<
    AnatomyMuscleKey,
    {
      lastTrainedDate: string | null;
      hoursSinceTrained: number | null;
      isPrimaryRecent: boolean;
      isSecondaryRecent: boolean;
      recentExercises: Set<string>;
      nextScheduledExercises: Set<string>;
    }
  >();

  for (const key of ALL_MUSCLE_KEYS) {
    muscleMap.set(key, {
      lastTrainedDate: null,
      hoursSinceTrained: null,
      isPrimaryRecent: false,
      isSecondaryRecent: false,
      recentExercises: new Set(),
      nextScheduledExercises: new Set(),
    });
  }

  for (const log of recentLogs) {
    const resolved = resolveExerciseSync(log.exercise_name);
    if (!resolved) continue;
    const daysAgo = diffDaysBetweenIso(log.log_date, date);
    const hoursAgo = daysAgo * 24;

    const recordTouch = (muscleKey: AnatomyMuscleKey, isPrimary: boolean) => {
      const entry = muscleMap.get(muscleKey);
      if (!entry) return;
      if (
        entry.lastTrainedDate === null ||
        log.log_date > entry.lastTrainedDate
      ) {
        entry.lastTrainedDate = log.log_date;
        entry.hoursSinceTrained = hoursAgo;
      }
      if (isPrimary && daysAgo <= 1) {
        entry.isPrimaryRecent = true;
      } else if (daysAgo <= 2) {
        entry.isSecondaryRecent = true;
      }
      entry.recentExercises.add(log.exercise_name);
    };

    for (const m of resolved.anatomy_primary) recordTouch(m, true);
    for (const m of resolved.anatomy_secondary) recordTouch(m, false);
  }

  for (const exName of nextExerciseNames) {
    const resolved = resolveExerciseSync(exName);
    if (!resolved) continue;
    for (const m of resolved.anatomy_primary) {
      muscleMap.get(m)?.nextScheduledExercises.add(exName);
    }
  }

  const counts: Record<MuscleRecoveryStatus, number> = {
    fatigued: 0,
    recovering: 0,
    next_to_train: 0,
    ready: 0,
  };

  const muscles: MuscleStatusEntry[] = ALL_MUSCLE_KEYS.map((key) => {
    const info = muscleMap.get(key)!;
    let status: MuscleRecoveryStatus = 'ready';

    if (info.isPrimaryRecent && (info.hoursSinceTrained ?? 99) <= 24) {
      status = 'fatigued';
    } else if (info.nextScheduledExercises.size > 0) {
      status = 'next_to_train';
    } else if (info.isPrimaryRecent || info.isSecondaryRecent) {
      status = 'recovering';
    }

    counts[status] += 1;

    return {
      muscle: key,
      label: ANATOMY_LABELS[key],
      status,
      lastTrainedDate: info.lastTrainedDate,
      hoursSinceTrained: info.hoursSinceTrained,
      recentExercises: Array.from(info.recentExercises),
      nextScheduledExercises: Array.from(info.nextScheduledExercises),
    };
  });

  return {
    date,
    nextWorkoutName,
    muscles,
    counts,
  };
}
