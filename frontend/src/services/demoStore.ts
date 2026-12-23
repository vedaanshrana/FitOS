import type { Session, User } from '@supabase/supabase-js';
import type {
  AnatomyMuscleKey,
  BodyMeasurement,
  CheckinResponse,
  CreateCustomMasterFoodPayload,
  CreateNutritionLogPayload,
  CreateSavedFoodPayload,
  DailyNutritionResponse,
  DashboardSummary,
  ExerciseHistoryResponse,
  ExerciseSetInput,
  GoalsSummaryResponse,
  GymCheckinStatus,
  GymProfile,
  MasterFoodDatabankItem,
  MealSlot,
  MeasurementsListResponse,
  MineralsMap,
  MuscleRecoveryStatus,
  MuscleStatusEntry,
  MuscleStatusResponse,
  NutritionLogEntry,
  NutritionTotals,
  QuickAddMealItem,
  SavedFoodItem,
  SaveGoalPayload,
  SaveMeasurementPayload,
  SaveOrActivateSplitPayload,
  UserGoal,
  VitaminsMap,
  WorkoutSplit,
  WorkoutTemplate,
} from '../types/fitness.types';

export const DEMO_EMAIL = 'demo@fitos.app';
export const DEMO_USER_ID = '00000000-0000-4000-8000-00000000d3m0';
export const DEMO_BEARER_TOKEN = 'demo-session';

const DEMO_ACTIVE_KEY = 'fitos-demo-active';
const DEMO_STATE_KEY = 'fitos-demo-state';

const EMPTY_VITAMINS: VitaminsMap = {
  vitamin_a_mcg: 0,
  vitamin_b_complex_mg: 0,
  vitamin_c_mg: 0,
  vitamin_d_iu: 0,
  vitamin_k_mcg: 0,
};

const EMPTY_MINERALS: MineralsMap = {
  iron_mg: 0,
  magnesium_mg: 0,
  zinc_mg: 0,
  calcium_mg: 0,
  potassium_mg: 0,
};

const DEFAULT_VITAMINS_TARGET: VitaminsMap = {
  vitamin_a_mcg: 900,
  vitamin_b_complex_mg: 20,
  vitamin_c_mg: 90,
  vitamin_d_iu: 1000,
  vitamin_k_mcg: 120,
};

const DEFAULT_MINERALS_TARGET: MineralsMap = {
  iron_mg: 8,
  magnesium_mg: 400,
  zinc_mg: 11,
  calcium_mg: 1000,
  potassium_mg: 3400,
};

interface DemoSetLogRecord {
  id: string;
  log_date: string;
  template_id: string | null;
  exercise_name: string;
  sets: ExerciseSetInput[];
  created_at: string;
}

interface DemoState {
  profile: GymProfile;
  goals: UserGoal[];
  savedFoods: SavedFoodItem[];
  customFoods: MasterFoodDatabankItem[];
  nutritionLogs: NutritionLogEntry[];
  splits: WorkoutSplit[];
  checkins: Record<string, GymCheckinStatus>;
  setLogs: DemoSetLogRecord[];
  measurements: BodyMeasurement[];
  stepsByDate: Record<string, number>;
  sleepByDate: Record<string, number>;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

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

interface MuscleTargetPair {
  anatomy_primary: AnatomyMuscleKey[];
  anatomy_secondary: AnatomyMuscleKey[];
}

const STARTER_EXERCISE_MUSCLES: Record<string, MuscleTargetPair> = {
  'machine chest press': { anatomy_primary: ['chest'], anatomy_secondary: ['shoulders', 'triceps'] },
  'seated shoulder press': { anatomy_primary: ['shoulders'], anatomy_secondary: ['triceps'] },
  'lat pulldown': { anatomy_primary: ['lats'], anatomy_secondary: ['biceps', 'upper_back'] },
  'dumbbell lateral raises': { anatomy_primary: ['shoulders'], anatomy_secondary: ['traps'] },
  'cable triceps pushdown': { anatomy_primary: ['triceps'], anatomy_secondary: [] },
  'dumbbell biceps curls': { anatomy_primary: ['biceps'], anatomy_secondary: ['forearms'] },
  'leg press': { anatomy_primary: ['quads'], anatomy_secondary: ['glutes', 'hamstrings'] },
  'dumbbell romanian deadlift': { anatomy_primary: ['hamstrings'], anatomy_secondary: ['glutes', 'upper_back'] },
  'leg extension': { anatomy_primary: ['quads'], anatomy_secondary: [] },
  'seated leg curl': { anatomy_primary: ['hamstrings'], anatomy_secondary: ['calves'] },
  'standing calf raises': { anatomy_primary: ['calves'], anatomy_secondary: [] },
  plank: { anatomy_primary: ['abs'], anatomy_secondary: ['shoulders'] },
  'dead bugs': { anatomy_primary: ['abs'], anatomy_secondary: [] },
  'seated cable row': { anatomy_primary: ['upper_back', 'lats'], anatomy_secondary: ['biceps', 'traps'] },
  'incline dumbbell chest press': { anatomy_primary: ['chest'], anatomy_secondary: ['shoulders', 'triceps'] },
  'cable lateral raises': { anatomy_primary: ['shoulders'], anatomy_secondary: ['traps'] },
  'hammer curls': { anatomy_primary: ['biceps', 'forearms'], anatomy_secondary: [] },
  'overhead cable triceps extension': { anatomy_primary: ['triceps'], anatomy_secondary: [] },
  'reverse wrist curls': { anatomy_primary: ['forearms'], anatomy_secondary: [] },
  'goblet squat': { anatomy_primary: ['quads', 'glutes'], anatomy_secondary: ['abs'] },
  'leg curl': { anatomy_primary: ['hamstrings'], anatomy_secondary: ['calves'] },
  'calf raises': { anatomy_primary: ['calves'], anatomy_secondary: [] },
  'hip thrust machine': { anatomy_primary: ['glutes'], anatomy_secondary: ['hamstrings'] },
  'cable crunches': { anatomy_primary: ['abs'], anatomy_secondary: [] },
  'reverse crunches': { anatomy_primary: ['abs'], anatomy_secondary: [] },
};

const resolvedMuscleCache = new Map<string, MuscleTargetPair>(
  Object.entries(STARTER_EXERCISE_MUSCLES),
);

function diffDaysBetweenIso(earlierIso: string, laterIso: string): number {
  const a = new Date(`${earlierIso}T00:00:00Z`).getTime();
  const b = new Date(`${laterIso}T00:00:00Z`).getTime();
  return Math.max(0, Math.round((b - a) / 86400000));
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildInitialDemoState(): DemoState {
  const now = new Date().toISOString();
  const today = todayIso();
  const splitId = 'demo-split-upper-lower';

  return {
    profile: {
      id: DEMO_USER_ID,
      email: DEMO_EMAIL,
      display_name: 'Demo Athlete',
      role: 'member',
      sex: 'male',
      birth_year: null,
      birth_month: null,
      age_years: 26,
      avatar_path: null,
      avatar_url: null,
      created_at: now,
      updated_at: now,
    },
    goals: [
      {
        id: 'demo-goal-1',
        effective_from_date: today,
        bmr_calories: 1780,
        activity_factor: 1.55,
        activity_mode: 'auto',
        maintenance_calories: 2760,
        calorie_deficit: 360,
        calories: 2400,
        protein_g: 150,
        carbs_g: 290,
        fats_g: 70,
        fiber_g: 33.6,
        water_ml: 3000,
        omega3_mg: 1000,
        vitamins_json: { ...DEFAULT_VITAMINS_TARGET },
        minerals_json: { ...DEFAULT_MINERALS_TARGET },
        daily_steps_target: 6000,
        daily_sleep_target_hours: 8,
        notes: 'Demo baseline target (ephemeral session).',
      },
    ],
    savedFoods: [
      {
        id: 'demo-food-1',
        name: 'Whole Egg (Boiled / Omelette)',
        serving_label: '1 large egg (50 g)',
        category: 'general',
        is_vegetarian: false,
        calories: 72,
        protein_g: 6.3,
        carbs_g: 0.4,
        fats_g: 4.8,
        fiber_g: 0,
        water_ml: 38,
        omega3_mg: 40,
      },
      {
        id: 'demo-food-2',
        name: 'Chicken Breast (Cooked)',
        serving_label: '100 g cooked',
        category: 'home',
        is_vegetarian: false,
        calories: 165,
        protein_g: 31,
        carbs_g: 0,
        fats_g: 3.6,
        fiber_g: 0,
        water_ml: 65,
        omega3_mg: 30,
      },
      {
        id: 'demo-food-3',
        name: 'Toned Milk',
        serving_label: '250 ml glass',
        category: 'general',
        is_vegetarian: true,
        calories: 150,
        protein_g: 7.5,
        carbs_g: 12,
        fats_g: 7.5,
        fiber_g: 0,
        water_ml: 220,
        omega3_mg: 10,
      },
      {
        id: 'demo-food-4',
        name: 'Curd / Plain Dahi',
        serving_label: '200 g bowl',
        category: 'general',
        is_vegetarian: true,
        calories: 120,
        protein_g: 7,
        carbs_g: 9,
        fats_g: 6,
        fiber_g: 0,
        water_ml: 170,
        omega3_mg: 10,
      },
      {
        id: 'demo-food-5',
        name: 'Whey Protein Concentrate',
        serving_label: '1 scoop (30 g)',
        category: 'supplement',
        is_vegetarian: true,
        calories: 120,
        protein_g: 24,
        carbs_g: 3,
        fats_g: 1.5,
        fiber_g: 0,
        water_ml: 0,
        omega3_mg: 0,
      },
    ],
    customFoods: [],
    nutritionLogs: [],
    splits: [
      {
        id: splitId,
        name: '4-Day Upper / Lower Split',
        description: 'Rolling 4-day Upper/Lower recomposition split.',
        days_per_week: 4,
        last_completed_sequence_order: 0,
        is_active: true,
        templates: [
          {
            id: 'demo-tpl-1',
            split_id: splitId,
            sequence_order: 1,
            day_name: 'Upper A',
            focus: 'Shoulders, chest, and upper strength',
            exercises: [
              { exercise_name: 'Machine Chest Press', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90, notes: 'Controlled eccentric.' },
              { exercise_name: 'Seated Shoulder Press', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90, notes: 'Brace core.' },
              { exercise_name: 'Lat Pulldown', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90, notes: 'Full stretch at top.' },
              { exercise_name: 'Dumbbell Lateral Raises', target_sets: 3, target_reps_min: 12, target_reps_max: 15, rest_seconds: 60, notes: 'Control tempo.' },
              { exercise_name: 'Cable Triceps Pushdown', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Pin elbows.' },
              { exercise_name: 'Dumbbell Biceps Curls', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'No torso swing.' },
            ],
          },
          {
            id: 'demo-tpl-2',
            split_id: splitId,
            sequence_order: 2,
            day_name: 'Lower A + Abs',
            focus: 'Quads, posterior chain, calves, core',
            exercises: [
              { exercise_name: 'Leg Press', target_sets: 3, target_reps_min: 12, target_reps_max: 12, rest_seconds: 120, notes: 'Full depth.' },
              { exercise_name: 'Dumbbell Romanian Deadlift', target_sets: 3, target_reps_min: 10, target_reps_max: 10, rest_seconds: 120, notes: 'Hinge at hips.' },
              { exercise_name: 'Leg Extension', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Pause at peak.' },
              { exercise_name: 'Seated Leg Curl', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Controlled eccentric.' },
              { exercise_name: 'Standing Calf Raises', target_sets: 3, target_reps_min: 15, target_reps_max: 15, rest_seconds: 60, notes: 'Pause at stretch.' },
              { exercise_name: 'Plank', target_sets: 3, target_reps_min: 30, target_reps_max: 30, rest_seconds: 45, notes: 'Seconds hold.' },
              { exercise_name: 'Dead Bugs', target_sets: 2, target_reps_min: 10, target_reps_max: 10, rest_seconds: 45, notes: '10 reps per side.' },
            ],
          },
          {
            id: 'demo-tpl-3',
            split_id: splitId,
            sequence_order: 3,
            day_name: 'Upper B',
            focus: 'Back, upper chest, lateral delts & arms',
            exercises: [
              { exercise_name: 'Lat Pulldown', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90, notes: 'Drive elbows down.' },
              { exercise_name: 'Seated Cable Row', target_sets: 3, target_reps_min: 10, target_reps_max: 12, rest_seconds: 90, notes: 'Squeeze scapulae.' },
              { exercise_name: 'Incline Dumbbell Chest Press', target_sets: 3, target_reps_min: 10, target_reps_max: 10, rest_seconds: 90, notes: 'Upper chest focus.' },
              { exercise_name: 'Cable Lateral Raises', target_sets: 3, target_reps_min: 12, target_reps_max: 15, rest_seconds: 60, notes: 'Constant tension.' },
              { exercise_name: 'Hammer Curls', target_sets: 3, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Neutral grip.' },
              { exercise_name: 'Overhead Cable Triceps Extension', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Long-head stretch.' },
              { exercise_name: 'Reverse Wrist Curls', target_sets: 2, target_reps_min: 15, target_reps_max: 15, rest_seconds: 45, notes: 'Forearms.' },
            ],
          },
          {
            id: 'demo-tpl-4',
            split_id: splitId,
            sequence_order: 4,
            day_name: 'Lower B + Abs',
            focus: 'Glutes, quads, hamstrings & core',
            exercises: [
              { exercise_name: 'Goblet Squat', target_sets: 3, target_reps_min: 10, target_reps_max: 10, rest_seconds: 120, notes: 'Upright torso.' },
              { exercise_name: 'Leg Curl', target_sets: 3, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Keep hips down.' },
              { exercise_name: 'Hip Thrust Machine', target_sets: 3, target_reps_min: 12, target_reps_max: 12, rest_seconds: 90, notes: 'Glute lockout.' },
              { exercise_name: 'Leg Extension', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Controlled tempo.' },
              { exercise_name: 'Calf Raises', target_sets: 3, target_reps_min: 15, target_reps_max: 15, rest_seconds: 60, notes: 'Full stretch.' },
              { exercise_name: 'Cable Crunches', target_sets: 3, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Flex spine.' },
              { exercise_name: 'Reverse Crunches', target_sets: 2, target_reps_min: 12, target_reps_max: 12, rest_seconds: 60, notes: 'Control lowering.' },
            ],
          },
        ],
      },
    ],
    checkins: {},
    setLogs: [],
    measurements: [],
    stepsByDate: {},
    sleepByDate: {},
  };
}

let inMemoryFallback: DemoState | null = null;

function readState(): DemoState {
  try {
    const raw = window.sessionStorage.getItem(DEMO_STATE_KEY);
    if (raw) {
      return JSON.parse(raw) as DemoState;
    }
  } catch {
    // Fallback to in-memory
  }
  if (!inMemoryFallback) {
    inMemoryFallback = buildInitialDemoState();
  }
  return inMemoryFallback;
}

function writeState(state: DemoState): void {
  inMemoryFallback = state;
  try {
    window.sessionStorage.setItem(DEMO_STATE_KEY, JSON.stringify(state));
  } catch {
    // Ignore sessionStorage quota issues
  }
}

export function isDemoEmail(email: string): boolean {
  return email.trim().toLowerCase() === DEMO_EMAIL;
}

export function isDemoSessionActive(): boolean {
  try {
    return window.sessionStorage.getItem(DEMO_ACTIVE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function createDemoSessionObject(): { session: Session; user: User } {
  const now = Math.floor(Date.now() / 1000);
  const user: User = {
    id: DEMO_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: DEMO_EMAIL,
    app_metadata: { provider: 'demo' },
    user_metadata: { display_name: 'Demo Athlete', is_demo: true },
    created_at: new Date().toISOString(),
  };
  const session: Session = {
    access_token: DEMO_BEARER_TOKEN,
    refresh_token: '',
    expires_in: 86400,
    expires_at: now + 86400,
    token_type: 'bearer',
    user,
  };
  return { session, user };
}

export function startDemoSession(): { session: Session; user: User } {
  const fresh = buildInitialDemoState();
  writeState(fresh);
  try {
    window.sessionStorage.setItem(DEMO_ACTIVE_KEY, 'true');
  } catch {
    // Ignore
  }
  return createDemoSessionObject();
}

export function endDemoSession(): void {
  inMemoryFallback = null;
  try {
    window.sessionStorage.removeItem(DEMO_ACTIVE_KEY);
    window.sessionStorage.removeItem(DEMO_STATE_KEY);
  } catch {
    // Ignore
  }
}

function getActiveSplit(state: DemoState): WorkoutSplit {
  return state.splits.find((s) => s.is_active) ?? state.splits[0];
}

function getNextTemplate(split: WorkoutSplit): WorkoutTemplate {
  const sorted = [...split.templates].sort((a, b) => a.sequence_order - b.sequence_order);
  const nextOrder =
    split.last_completed_sequence_order >= sorted.length
      ? 1
      : split.last_completed_sequence_order + 1;
  return sorted.find((t) => t.sequence_order === nextOrder) ?? sorted[0];
}

function hydrateTemplateWithLastPerf(
  template: WorkoutTemplate,
  setLogs: DemoSetLogRecord[],
): WorkoutTemplate {
  return {
    ...template,
    exercises: template.exercises.map((ex) => {
      const matching = setLogs
        .filter((l) => l.exercise_name.toLowerCase() === ex.exercise_name.toLowerCase())
        .sort((a, b) => b.log_date.localeCompare(a.log_date));
      const latest = matching[0];
      if (!latest) return { ...ex, lastPerformance: null };
      const topWeightKg = Math.max(...latest.sets.map((s) => s.weight_kg), 0);
      return {
        ...ex,
        lastPerformance: {
          log_date: latest.log_date,
          topWeightKg,
          sets: latest.sets.map((s) => ({
            set_number: s.set_number,
            weight_kg: s.weight_kg,
            reps_completed: s.reps_completed,
            rir: s.rir ?? null,
          })),
        },
      };
    }),
  };
}

function getGoalForDate(state: DemoState, date: string): UserGoal | null {
  const eligible = state.goals
    .filter((g) => g.effective_from_date <= date)
    .sort((a, b) => b.effective_from_date.localeCompare(a.effective_from_date));
  return eligible[0] ?? state.goals[0] ?? null;
}

function computeTotals(logs: NutritionLogEntry[]): NutritionTotals {
  const vitamins: VitaminsMap = { ...EMPTY_VITAMINS };
  const minerals: MineralsMap = { ...EMPTY_MINERALS };
  let calories = 0;
  let protein_g = 0;
  let carbs_g = 0;
  let fats_g = 0;
  let fiber_g = 0;
  let water_ml = 0;
  let omega3_mg = 0;

  for (const log of logs) {
    calories += Number(log.calories) || 0;
    protein_g += Number(log.protein_g) || 0;
    carbs_g += Number(log.carbs_g) || 0;
    fats_g += Number(log.fats_g) || 0;
    fiber_g += Number(log.fiber_g) || 0;
    water_ml += Number(log.water_ml) || 0;
    omega3_mg += Number(log.omega3_mg) || 0;

    for (const k of Object.keys(EMPTY_VITAMINS) as Array<keyof VitaminsMap>) {
      vitamins[k] = round2(vitamins[k] + (Number(log.vitamins_json?.[k]) || 0));
    }
    for (const k of Object.keys(EMPTY_MINERALS) as Array<keyof MineralsMap>) {
      minerals[k] = round2(minerals[k] + (Number(log.minerals_json?.[k]) || 0));
    }
  }

  return {
    calories: round2(calories),
    protein_g: round2(protein_g),
    carbs_g: round2(carbs_g),
    fats_g: round2(fats_g),
    fiber_g: round2(fiber_g),
    water_ml: Math.round(water_ml),
    omega3_mg: round2(omega3_mg),
    vitamins,
    minerals,
  };
}

export const demoStore = {
  getMe(): { profile: GymProfile; profiles: GymProfile[] } {
    const state = readState();
    return {
      profile: state.profile,
      profiles: [state.profile],
    };
  },

  updateProfile(patch: {
    display_name?: string;
    sex?: 'male' | 'female';
    birth_year?: number;
    birth_month?: number;
    avatar_path?: string | null;
  }): GymProfile {
    const state = readState();
    const updated: GymProfile = {
      ...state.profile,
      ...(patch.display_name !== undefined ? { display_name: patch.display_name.trim() } : {}),
      ...(patch.sex !== undefined ? { sex: patch.sex } : {}),
      ...(patch.birth_year !== undefined ? { birth_year: patch.birth_year } : {}),
      ...(patch.birth_month !== undefined ? { birth_month: patch.birth_month } : {}),
      ...(patch.avatar_path !== undefined
        ? { avatar_path: patch.avatar_path, avatar_url: patch.avatar_path }
        : {}),
      updated_at: new Date().toISOString(),
    };
    state.profile = updated;
    writeState(state);
    return updated;
  },

  getDashboard(date?: string, heatmapEndDate?: string): DashboardSummary {
    const state = readState();
    const targetDate = date ?? todayIso();
    const split = getActiveSplit(state);
    const checkin: GymCheckinStatus = state.checkins[targetDate] ?? {
      id: null,
      date: targetDate,
      visited_gym: null,
      status: 'pending',
      assigned_template_id: null,
      notes: null,
    };

    const assignedTemplate =
      (checkin.assigned_template_id
        ? split.templates.find((t) => t.id === checkin.assigned_template_id)
        : null) ?? getNextTemplate(split);
    const nextTemplate = getNextTemplate(split);

    const dayLogs = state.nutritionLogs.filter((l) => l.log_date === targetDate);
    const goal = getGoalForDate(state, targetDate);

    const endIso = heatmapEndDate ?? targetDate;
    const heatmap = Array.from({ length: 84 }, (_, idx) => {
      const d = shiftIsoDate(endIso, idx - 83);
      const ci = state.checkins[d];
      const setsCount = state.setLogs
        .filter((s) => s.log_date === d)
        .reduce((sum, s) => sum + s.sets.length, 0);
      const status = ci?.status ?? 'pending';
      const level: 0 | 1 | 2 | 3 | 4 =
        status === 'completed'
          ? setsCount >= 12
            ? 4
            : setsCount >= 6
              ? 3
              : 2
          : status === 'rest_day'
            ? 1
            : 0;
      return { date: d, status, setsCount, level };
    });

    const sleepDate = shiftIsoDate(targetDate, -1);
    const stepsCount = state.stepsByDate[targetDate] ?? null;
    const sleepHours = state.sleepByDate[sleepDate] ?? null;

    const latestMeas = state.measurements[0] ?? null;
    const baselineMeas = state.measurements[state.measurements.length - 1] ?? null;
    const weightKg = latestMeas?.weight_kg ?? 75;
    const stepsKcal = Math.round((stepsCount ?? 0) * 0.04 * (weightKg / 70));
    const daySets = state.setLogs
      .filter((s) => s.log_date === targetDate)
      .reduce((sum, s) => sum + s.sets.length, 0);
    const workoutMinutes = daySets > 0 ? daySets * 3 : checkin.status === 'completed' ? 45 : 0;
    const workoutKcal = Math.round(workoutMinutes * 5.5 * (weightKg / 70));

    return {
      date: targetDate,
      nutrition: {
        goals: goal,
        totals: computeTotals(dayLogs),
        logsCount: dayLogs.length,
      },
      workout: {
        activeSplit: {
          id: split.id,
          name: split.name,
          days_per_week: split.days_per_week,
          last_completed_sequence_order: split.last_completed_sequence_order,
        },
        checkin,
        scheduledTemplate: hydrateTemplateWithLastPerf(assignedTemplate, state.setLogs),
        nextTemplate: {
          id: nextTemplate.id,
          sequence_order: nextTemplate.sequence_order,
          day_name: nextTemplate.day_name,
          focus: nextTemplate.focus,
        },
        heatmap,
      },
      measurements: {
        latest: latestMeas,
        baseline: baselineMeas,
        weeklyAverageWeightKg: latestMeas ? latestMeas.weight_kg : null,
      },
      wellness: {
        stepsDate: targetDate,
        stepsCount,
        sleepDate,
        sleepHours,
      },
      activity: {
        caloriesBurnt: {
          total_kcal: stepsKcal + workoutKcal,
          steps_kcal: stepsKcal,
          workout_kcal: workoutKcal,
          target_kcal: 450,
          steps_target_kcal: 200,
          workout_target_kcal: 250,
          estimated_workout_minutes: workoutMinutes,
        },
      },
    };
  },

  checkinGym(payload: {
    date: string;
    visited_gym: boolean;
    notes?: string;
    missed_status?: 'missed_shifted' | 'rest_day';
  }): CheckinResponse {
    const state = readState();
    const split = getActiveSplit(state);
    const currentNext = getNextTemplate(split);

    const status: GymCheckinStatus['status'] = payload.visited_gym
      ? 'completed'
      : payload.missed_status ?? 'missed_shifted';

    const checkin: GymCheckinStatus = {
      id: makeId('demo-checkin'),
      date: payload.date,
      visited_gym: payload.visited_gym,
      status,
      assigned_template_id: currentNext.id,
      notes: payload.notes ?? null,
    };

    state.checkins[payload.date] = checkin;
    if (payload.visited_gym) {
      split.last_completed_sequence_order = currentNext.sequence_order;
    }

    writeState(state);
    const nextAfter = getNextTemplate(split);

    return {
      checkin,
      activeSplit: {
        id: split.id,
        name: split.name,
        description: split.description,
        days_per_week: split.days_per_week,
        last_completed_sequence_order: split.last_completed_sequence_order,
        is_active: split.is_active,
      },
      assignedTemplate: currentNext,
      nextScheduledTemplate: nextAfter,
    };
  },

  resetGymCheckin(date: string): Record<string, unknown> {
    const state = readState();
    delete state.checkins[date];
    writeState(state);
    return { reset: true, date };
  },

  getDailyNutrition(date?: string): DailyNutritionResponse {
    const state = readState();
    const targetDate = date ?? todayIso();
    const logs = state.nutritionLogs.filter((l) => l.log_date === targetDate);
    return {
      date: targetDate,
      goals: getGoalForDate(state, targetDate),
      totals: computeTotals(logs),
      logs,
    };
  },

  logNutrition(payload: CreateNutritionLogPayload): NutritionLogEntry {
    const state = readState();
    const servings = payload.servings ?? 1;
    const saved = payload.saved_food_id
      ? state.savedFoods.find((f) => f.id === payload.saved_food_id)
      : undefined;
    const custom = payload.food_code
      ? state.customFoods.find((f) => f.food_code === payload.food_code)
      : undefined;

    let mealName = payload.meal_name?.trim() || saved?.name || custom?.food_name || 'Logged meal';
    let calories = payload.calories ?? 0;
    let protein_g = payload.protein_g ?? 0;
    let carbs_g = payload.carbs_g ?? 0;
    let fats_g = payload.fats_g ?? 0;
    let fiber_g = payload.fiber_g ?? 0;
    let water_ml = payload.water_ml ?? 0;
    let omega3_mg = payload.omega3_mg ?? 0;
    let servingLabel: string | null = payload.quantity_grams ? `${payload.quantity_grams} g` : null;
    let defaultServingGrams: number | null = custom?.default_serving_grams ?? null;

    if (saved && payload.calories === undefined) {
      calories = round2(saved.calories * servings);
      protein_g = round2(saved.protein_g * servings);
      carbs_g = round2(saved.carbs_g * servings);
      fats_g = round2(saved.fats_g * servings);
      fiber_g = round2((saved.fiber_g ?? 0) * servings);
      water_ml = Math.round(saved.water_ml * servings);
      omega3_mg = round2(saved.omega3_mg * servings);
      servingLabel = saved.serving_label;
    } else if (custom && payload.calories === undefined) {
      const grams = payload.quantity_grams ?? custom.default_serving_grams;
      const factor = grams / 100;
      calories = round2(custom.calories_per_100g * factor);
      protein_g = round2(custom.protein_per_100g * factor);
      carbs_g = round2(custom.carbs_per_100g * factor);
      fats_g = round2(custom.fats_per_100g * factor);
      fiber_g = round2(custom.fibre_per_100g * factor);
      omega3_mg = round2(custom.omega3_mg_per_100g * factor);
      servingLabel = `${grams} g`;
      mealName = payload.meal_name?.trim() || custom.food_name;
    }

    const entry: NutritionLogEntry = {
      id: makeId('demo-nlog'),
      log_date: payload.log_date,
      meal_name: mealName,
      meal_slot: payload.meal_slot ?? 'meal',
      saved_food_id: payload.saved_food_id ?? null,
      food_code: payload.food_code ?? null,
      quantity_grams: payload.quantity_grams ?? null,
      serving_unit_label: servingLabel,
      servings,
      calories,
      protein_g,
      carbs_g,
      fats_g,
      fiber_g,
      water_ml,
      omega3_mg,
      vitamins_json: payload.vitamins_json ?? {},
      minerals_json: payload.minerals_json ?? {},
      photo_path: payload.photo_path ?? null,
      photo_url: payload.photo_path ?? null,
      default_serving_grams: defaultServingGrams,
      notes: payload.notes ?? null,
      created_at: new Date().toISOString(),
    };

    state.nutritionLogs.unshift(entry);
    writeState(state);
    return entry;
  },

  updateNutritionLog(
    id: string,
    payload: Partial<CreateNutritionLogPayload>,
  ): NutritionLogEntry {
    const state = readState();
    const idx = state.nutritionLogs.findIndex((l) => l.id === id);
    if (idx === -1) {
      throw new Error('Nutrition log entry not found');
    }
    const existing = state.nutritionLogs[idx];
    const updated: NutritionLogEntry = {
      ...existing,
      ...payload,
      photo_url:
        payload.photo_path !== undefined
          ? payload.photo_path ?? null
          : existing.photo_url,
    };
    state.nutritionLogs[idx] = updated;
    writeState(state);
    return updated;
  },

  deleteNutritionLog(id: string): { id: string } {
    const state = readState();
    state.nutritionLogs = state.nutritionLogs.filter((l) => l.id !== id);
    writeState(state);
    return { id };
  },

  getSavedFoods(params?: { category?: string; vegetarian?: boolean }): SavedFoodItem[] {
    const state = readState();
    return state.savedFoods.filter((f) => {
      if (params?.category && f.category !== params.category) return false;
      if (params?.vegetarian && !f.is_vegetarian) return false;
      return true;
    });
  },

  getQuickAddMeals(slot: MealSlot, limit = 5): QuickAddMealItem[] {
    const state = readState();
    const counts = new Map<string, { item: QuickAddMealItem; count: number }>();

    for (const log of state.nutritionLogs) {
      if (slot !== 'meal' && log.meal_slot !== slot) continue;
      const key = `${log.meal_name.toLowerCase()}|${log.food_code ?? ''}|${log.saved_food_id ?? ''}`;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
        existing.item.frequency = existing.count;
      } else {
        counts.set(key, {
          count: 1,
          item: {
            key,
            meal_name: log.meal_name,
            meal_slot: log.meal_slot,
            food_code: log.food_code,
            saved_food_id: log.saved_food_id,
            quantity_grams: log.quantity_grams,
            quantity_label: log.serving_unit_label ?? `${log.servings} serving`,
            servings: log.servings,
            calories: log.calories,
            protein_g: log.protein_g,
            carbs_g: log.carbs_g,
            fats_g: log.fats_g,
            fiber_g: log.fiber_g ?? 0,
            water_ml: log.water_ml,
            omega3_mg: log.omega3_mg,
            vitamins_json: log.vitamins_json,
            minerals_json: log.minerals_json,
            frequency: 1,
          },
        });
      }
    }

    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
      .map((entry) => entry.item);
  },

  getCustomFoodsMatching(q?: string): MasterFoodDatabankItem[] {
    const state = readState();
    const query = q?.trim().toLowerCase() ?? '';
    if (!query) return state.customFoods;
    return state.customFoods.filter(
      (f) =>
        f.food_name.toLowerCase().includes(query) ||
        f.food_code.toLowerCase().includes(query),
    );
  },

  createCustomFood(payload: CreateCustomMasterFoodPayload): MasterFoodDatabankItem {
    const state = readState();
    const grams = payload.default_serving_grams || 100;
    const factor = 100 / grams;
    const code = `DEMO_${Date.now().toString(36).toUpperCase()}`;

    const item: MasterFoodDatabankItem = {
      food_code: code,
      food_name: payload.food_name.trim(),
      dataset_source: 'custom',
      primary_source: 'demo_session',
      servings_unit: `${grams} g`,
      default_serving_grams: grams,
      calories_per_100g: round2(payload.calories * factor),
      protein_per_100g: round2(payload.protein_g * factor),
      carbs_per_100g: round2(payload.carbs_g * factor),
      fats_per_100g: round2(payload.fats_g * factor),
      fibre_per_100g: round2((payload.fiber_g ?? 0) * factor),
      omega3_mg_per_100g: round2((payload.omega3_mg ?? 0) * factor),
      vitamins_per_100g_json: {},
      minerals_per_100g_json: {},
      default_serving_nutrition: {
        quantity_grams: grams,
        serving_unit_label: `${grams} g`,
        servings_equivalent: 1,
        calories: payload.calories,
        protein_g: payload.protein_g,
        carbs_g: payload.carbs_g,
        fats_g: payload.fats_g,
        fibre_g: payload.fiber_g ?? 0,
        omega3_mg: payload.omega3_mg ?? 0,
        vitamins_json: (payload.vitamins_json as Record<string, number>) ?? {},
        minerals_json: (payload.minerals_json as Record<string, number>) ?? {},
      },
    };

    state.customFoods.unshift(item);
    writeState(state);
    return item;
  },

  saveFoodTemplate(payload: CreateSavedFoodPayload): SavedFoodItem {
    const state = readState();
    const item: SavedFoodItem = {
      id: makeId('demo-food'),
      name: payload.name.trim(),
      serving_label: payload.serving_label.trim(),
      category: payload.category ?? 'general',
      is_vegetarian: payload.is_vegetarian ?? false,
      calories: payload.calories,
      protein_g: payload.protein_g,
      carbs_g: payload.carbs_g,
      fats_g: payload.fats_g,
      fiber_g: 0,
      water_ml: payload.water_ml ?? 0,
      omega3_mg: payload.omega3_mg ?? 0,
      vitamins_json: payload.vitamins_json,
      minerals_json: payload.minerals_json,
    };
    state.savedFoods.unshift(item);
    writeState(state);
    return item;
  },

  getWorkoutSplits(): WorkoutSplit[] {
    const state = readState();
    return state.splits.map((s) => ({
      ...s,
      templates: s.templates.map((t) => hydrateTemplateWithLastPerf(t, state.setLogs)),
    }));
  },

  saveOrActivateSplit(payload: SaveOrActivateSplitPayload): WorkoutSplit {
    const state = readState();

    if (payload.split_id && !payload.templates && payload.activate) {
      for (const s of state.splits) {
        s.is_active = s.id === payload.split_id;
      }
      writeState(state);
      return getActiveSplit(state);
    }

    const splitId = payload.split_id ?? makeId('demo-split');
    const templates: WorkoutTemplate[] = (payload.templates ?? []).map((t, idx) => ({
      id: makeId(`demo-tpl-${idx + 1}`),
      split_id: splitId,
      sequence_order: t.sequence_order,
      day_name: t.day_name,
      focus: t.focus,
      exercises: t.exercises,
    }));

    const existingIdx = state.splits.findIndex((s) => s.id === splitId);
    const shouldActivate = payload.activate !== false;
    if (shouldActivate) {
      for (const s of state.splits) s.is_active = false;
    }

    const newSplit: WorkoutSplit = {
      id: splitId,
      name: payload.name ?? 'Custom Split',
      description: payload.description ?? null,
      days_per_week: payload.days_per_week ?? (templates.length || 4),
      last_completed_sequence_order: 0,
      is_active: shouldActivate,
      templates,
    };

    if (existingIdx >= 0) {
      state.splits[existingIdx] = newSplit;
    } else {
      state.splits.push(newSplit);
    }

    writeState(state);
    return newSplit;
  },

  deleteWorkoutSplit(splitId: string): {
    deleted_id: string;
    activated_split_id: string | null;
  } {
    const state = readState();
    state.splits = state.splits.filter((s) => s.id !== splitId);
    if (state.splits.length > 0 && !state.splits.some((s) => s.is_active)) {
      state.splits[0].is_active = true;
    }
    writeState(state);
    return {
      deleted_id: splitId,
      activated_split_id: state.splits.find((s) => s.is_active)?.id ?? null,
    };
  },

  logExerciseSets(payload: {
    date: string;
    template_id?: string;
    exercise_name: string;
    sets: ExerciseSetInput[];
  }): {
    attendance_log_id: string;
    date: string;
    exercise_name: string;
  } {
    const state = readState();
    const record: DemoSetLogRecord = {
      id: makeId('demo-setlog'),
      log_date: payload.date,
      template_id: payload.template_id ?? null,
      exercise_name: payload.exercise_name,
      sets: payload.sets,
      created_at: new Date().toISOString(),
    };
    state.setLogs.push(record);
    writeState(state);
    return {
      attendance_log_id: record.id,
      date: payload.date,
      exercise_name: payload.exercise_name,
    };
  },

  getExerciseHistory(exerciseName: string, limit = 12): ExerciseHistoryResponse {
    const state = readState();
    const target = exerciseName.trim().toLowerCase();
    const byDate = new Map<string, DemoSetLogRecord[]>();

    for (const log of state.setLogs) {
      if (log.exercise_name.toLowerCase() !== target) continue;
      const list = byDate.get(log.log_date) ?? [];
      list.push(log);
      byDate.set(log.log_date, list);
    }

    const sessions = Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, limit)
      .map(([logDate, records]) => {
        const sets = records.flatMap((r) =>
          r.sets.map((s) => ({
            id: `${r.id}-${s.set_number}`,
            set_number: s.set_number,
            weight_kg: s.weight_kg,
            reps_completed: s.reps_completed,
            rir: s.rir ?? null,
          })),
        );
        const topWeightKg = Math.max(...sets.map((s) => s.weight_kg), 0);
        const totalVolumeKg = round2(
          sets.reduce((sum, s) => sum + s.weight_kg * s.reps_completed, 0),
        );
        return { log_date: logDate, topWeightKg, totalVolumeKg, sets };
      });

    const pb =
      sessions.length > 0
        ? Math.max(...sessions.map((s) => s.topWeightKg))
        : null;

    return {
      exerciseName,
      personalBestWeightKg: pb,
      latestSession: sessions[0]
        ? {
            log_date: sessions[0].log_date,
            topWeightKg: sessions[0].topWeightKg,
            totalVolumeKg: sessions[0].totalVolumeKg,
          }
        : null,
      sessions,
    };
  },

  async getMuscleStatus(
    date?: string,
    resolveExerciseFn?: (name: string) => Promise<{
      anatomy_primary: AnatomyMuscleKey[];
      anatomy_secondary: AnatomyMuscleKey[];
    } | null>,
  ): Promise<MuscleStatusResponse> {
    const state = readState();
    const targetDate = date ?? todayIso();
    const windowStart = shiftIsoDate(targetDate, -3);
    const split = getActiveSplit(state);
    const checkin = state.checkins[targetDate];

    const nextTpl =
      checkin?.status === 'completed'
        ? getNextTemplate(split)
        : (checkin?.assigned_template_id
            ? split.templates.find((t) => t.id === checkin.assigned_template_id)
            : null) ?? getNextTemplate(split);

    const recentLogs = state.setLogs.filter(
      (l) => l.log_date >= windowStart && l.log_date <= targetDate,
    );
    const nextExerciseNames = nextTpl.exercises.map((e) => e.exercise_name);

    // Resolve any uncached exercise names via the read-only backend exercise library
    if (resolveExerciseFn) {
      const toResolve = Array.from(
        new Set([
          ...recentLogs.map((l) => l.exercise_name),
          ...nextExerciseNames,
        ]),
      ).filter((name) => !resolvedMuscleCache.has(name.trim().toLowerCase()));

      if (toResolve.length > 0) {
        await Promise.all(
          toResolve.map(async (name) => {
            try {
              const ex = await resolveExerciseFn(name);
              if (ex) {
                resolvedMuscleCache.set(name.trim().toLowerCase(), {
                  anatomy_primary: ex.anatomy_primary,
                  anatomy_secondary: ex.anatomy_secondary,
                });
              }
            } catch {
              // Ignore unknown exercises
            }
          }),
        );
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
      const resolved = resolvedMuscleCache.get(log.exercise_name.trim().toLowerCase());
      if (!resolved) continue;
      const daysAgo = diffDaysBetweenIso(log.log_date, targetDate);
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
      const resolved = resolvedMuscleCache.get(exName.trim().toLowerCase());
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
      date: targetDate,
      nextWorkoutName: nextTpl.day_name,
      muscles,
      counts,
    };
  },

  getGoals(date?: string): GoalsSummaryResponse {
    const state = readState();
    const targetDate = date ?? todayIso();
    const activeGoal = getGoalForDate(state, targetDate);
    const latestMeas = state.measurements[0];
    return {
      date: targetDate,
      activeGoal,
      history: [...state.goals].sort((a, b) =>
        b.effective_from_date.localeCompare(a.effective_from_date),
      ),
      biometrics: {
        sex: state.profile.sex,
        ageYears: state.profile.age_years,
        weightKg: latestMeas?.weight_kg ?? 75,
        heightCm: latestMeas?.height_cm ?? 175,
        completedWorkouts7d: Object.values(state.checkins).filter(
          (c) => c.status === 'completed',
        ).length,
        hasLoggedAttendance7d: Object.keys(state.checkins).length > 0,
      },
    };
  },

  saveGoals(payload: SaveGoalPayload): UserGoal {
    const state = readState();
    const effectiveDate = payload.effective_from_date ?? todayIso();
    const prev = getGoalForDate(state, effectiveDate);
    const calories =
      payload.calories ??
      Math.round(payload.protein_g * 4 + payload.carbs_g * 4 + payload.fats_g * 9);

    const newGoal: UserGoal = {
      id: makeId('demo-goal'),
      effective_from_date: effectiveDate,
      bmr_calories: prev?.bmr_calories ?? 1780,
      activity_factor: payload.activity_factor ?? prev?.activity_factor ?? 1.55,
      activity_mode: payload.activity_mode ?? prev?.activity_mode ?? 'auto',
      maintenance_calories: prev?.maintenance_calories ?? 2760,
      calorie_deficit: payload.calorie_deficit ?? prev?.calorie_deficit ?? 360,
      calories,
      protein_g: payload.protein_g,
      carbs_g: payload.carbs_g,
      fats_g: payload.fats_g,
      fiber_g: payload.fiber_g ?? prev?.fiber_g ?? 33.6,
      water_ml: payload.water_ml,
      omega3_mg: payload.omega3_mg ?? prev?.omega3_mg ?? 1000,
      vitamins_json: {
        ...DEFAULT_VITAMINS_TARGET,
        ...(payload.vitamins_json ?? {}),
      },
      minerals_json: {
        ...DEFAULT_MINERALS_TARGET,
        ...(payload.minerals_json ?? {}),
      },
      daily_steps_target:
        payload.daily_steps_target ?? prev?.daily_steps_target ?? 6000,
      daily_sleep_target_hours:
        payload.daily_sleep_target_hours ?? prev?.daily_sleep_target_hours ?? 8,
      notes: payload.notes ?? null,
    };

    const existingIdx = state.goals.findIndex(
      (g) => g.effective_from_date === effectiveDate,
    );
    if (existingIdx >= 0) {
      state.goals[existingIdx] = newGoal;
    } else {
      state.goals.push(newGoal);
    }
    writeState(state);
    return newGoal;
  },

  saveSteps(payload: {
    date: string;
    steps_count: number;
  }): { log_date: string; steps_count: number | null } {
    const state = readState();
    state.stepsByDate[payload.date] = payload.steps_count;
    writeState(state);
    return { log_date: payload.date, steps_count: payload.steps_count };
  },

  saveSleep(payload: {
    date: string;
    sleep_hours: number;
  }): {
    sleepDate: string;
    entry: { log_date: string; sleep_hours: number | null };
  } {
    const state = readState();
    state.sleepByDate[payload.date] = payload.sleep_hours;
    writeState(state);
    return {
      sleepDate: payload.date,
      entry: { log_date: payload.date, sleep_hours: payload.sleep_hours },
    };
  },

  getMeasurements(limit = 30): MeasurementsListResponse {
    const state = readState();
    const sorted = [...state.measurements]
      .sort((a, b) => b.measured_date.localeCompare(a.measured_date))
      .slice(0, limit);
    return {
      latest: sorted[0] ?? null,
      previous: sorted[1] ?? null,
      baseline: sorted[sorted.length - 1] ?? null,
      weeklyAverageWeightKg: sorted[0]?.weight_kg ?? null,
      entries: sorted,
    };
  },

  saveMeasurement(payload: SaveMeasurementPayload): BodyMeasurement {
    const state = readState();
    const measuredDate = payload.measured_date ?? todayIso();
    const waistCm =
      payload.waist_navel_cm ??
      payload.waist_cm ??
      (payload.waist_navel_inches
        ? round2(payload.waist_navel_inches * 2.54)
        : payload.waist_inches
          ? round2(payload.waist_inches * 2.54)
          : null);
    const hipCm =
      payload.hip_cm ??
      (payload.hip_inches ? round2(payload.hip_inches * 2.54) : null);

    const entry: BodyMeasurement = {
      id: makeId('demo-meas'),
      measured_date: measuredDate,
      sex: payload.sex ?? state.profile.sex,
      age_years: payload.age_years ?? state.profile.age_years,
      weight_kg: payload.weight_kg,
      height_cm: payload.height_cm ?? 175,
      neck_cm: payload.neck_cm ?? null,
      waist_navel_cm: waistCm,
      waist_navel_inches: waistCm ? round2(waistCm / 2.54) : null,
      hip_cm: hipCm,
      hip_inches: hipCm ? round2(hipCm / 2.54) : null,
      waist_inches: waistCm ? round2(waistCm / 2.54) : null,
      body_fat_pct: null,
      fat_mass_kg: null,
      lean_mass_kg: null,
      progress_photo_path: payload.progress_photo_path ?? null,
      progress_photo_url: payload.progress_photo_path ?? null,
      notes: payload.notes ?? null,
    };

    const existingIdx = state.measurements.findIndex(
      (m) => m.measured_date === measuredDate,
    );
    if (existingIdx >= 0) {
      state.measurements[existingIdx] = entry;
    } else {
      state.measurements.unshift(entry);
    }
    writeState(state);
    return entry;
  },
};
