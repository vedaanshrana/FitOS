import type {
  BodyMeasurement,
  CheckinResponse,
  CreateCustomMasterFoodPayload,
  CreateNutritionLogPayload,
  CreateSavedFoodPayload,
  DashboardSummary,
  DailyNutritionResponse,
  ExerciseHistoryResponse,
  ExerciseSetInput,
  GoalsSummaryResponse,
  GymProfile,
  MasterExerciseItem,
  MasterFoodDatabankItem,
  MealSlot,
  MeasurementsListResponse,
  MuscleStatusResponse,
  NutritionLogEntry,
  QuickAddMealItem,
  SavedFoodItem,
  SaveGoalPayload,
  SaveMeasurementPayload,
  SaveOrActivateSplitPayload,
  UserGoal,
  WorkoutSplit,
} from '../types/fitness.types';
import type { ApiResponse, HealthStatus } from '../types/api.types';
import {
  DEMO_BEARER_TOKEN,
  demoStore,
  isDemoSessionActive,
} from './demoStore';

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:4000/api')
).replace(/\/+$/, '');

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
    this.name = 'ApiClientError';
  }
}

async function getBearerHeader(): Promise<Record<string, string>> {
  if (isDemoSessionActive()) {
    return { Authorization: `Bearer ${DEMO_BEARER_TOKEN}` };
  }
  return {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const authHeader = await getBearerHeader();
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    headers: {
      'Content-Type': 'application/json',
      ...authHeader,
      ...init?.headers,
    },
    ...init,
  });

  const payload = (await response.json()) as ApiResponse<T>;

  if (!response.ok || !payload.success) {
    throw new ApiClientError(
      payload.error?.message || `Request failed with status ${response.status}`,
      response.status,
      payload.error?.code || 'REQUEST_FAILED',
    );
  }

  if (payload.data === undefined) {
    throw new ApiClientError(
      'Empty response payload',
      response.status,
      'EMPTY_PAYLOAD',
    );
  }

  return payload.data;
}

export const api = {
  // Health & public client config
  getHealth: () => request<HealthStatus>('/health'),

  getPublicClientConfig: () =>
    request<{ supabaseUrl: string; supabaseAnonKey: string }>(
      '/health/client-config',
    ),

  // Auth & Profiles
  getMe: () =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getMe())
      : request<{ profile: GymProfile; profiles: GymProfile[] }>('/auth/me'),

  updateProfile: (payload: {
    display_name?: string;
    sex?: 'male' | 'female';
    birth_year?: number;
    birth_month?: number;
    avatar_path?: string | null;
  }) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.updateProfile(payload))
      : request<GymProfile>('/auth/profile', {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),

  // Dashboard
  getDashboard: (date?: string, heatmapEndDate?: string) => {
    if (isDemoSessionActive()) {
      return Promise.resolve(demoStore.getDashboard(date, heatmapEndDate));
    }
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (heatmapEndDate) params.set('heatmap_end_date', heatmapEndDate);
    const qs = params.toString();
    return request<DashboardSummary>(qs ? `/dashboard?${qs}` : '/dashboard');
  },

  // Gym check-in & auto-shift
  checkinGym: (payload: {
    date: string;
    visited_gym: boolean;
    notes?: string;
    missed_status?: 'missed_shifted' | 'rest_day';
  }) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.checkinGym(payload))
      : request<CheckinResponse>('/gym/checkin', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  resetGymCheckin: (date: string) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.resetGymCheckin(date))
      : request<Record<string, unknown>>(
          `/gym/checkin?date=${encodeURIComponent(date)}`,
          {
            method: 'DELETE',
          },
        ),

  // Nutrition
  getDailyNutrition: (date?: string) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getDailyNutrition(date))
      : request<DailyNutritionResponse>(
          date
            ? `/nutrition/daily?date=${encodeURIComponent(date)}`
            : '/nutrition/daily',
        ),

  logNutrition: (payload: CreateNutritionLogPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.logNutrition(payload))
      : request<NutritionLogEntry>('/nutrition/log', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  updateNutritionLog: (
    id: string,
    payload: Partial<CreateNutritionLogPayload>,
  ) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.updateNutritionLog(id, payload))
      : request<NutritionLogEntry>(`/nutrition/log/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),

  deleteNutritionLog: (id: string) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.deleteNutritionLog(id))
      : request<{ id: string }>(`/nutrition/log/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),

  getSavedFoods: (params?: { category?: string; vegetarian?: boolean }) => {
    if (isDemoSessionActive()) {
      return Promise.resolve(demoStore.getSavedFoods(params));
    }
    const search = new URLSearchParams();
    if (params?.category) search.set('category', params.category);
    if (params?.vegetarian) search.set('vegetarian', 'true');
    const qs = search.toString();
    return request<SavedFoodItem[]>(
      qs ? `/nutrition/saved-foods?${qs}` : '/nutrition/saved-foods',
    );
  },

  getQuickAddMeals: (slot: MealSlot, limit = 5) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getQuickAddMeals(slot, limit))
      : request<QuickAddMealItem[]>(
          `/nutrition/quick-add?slot=${encodeURIComponent(slot)}&limit=${limit}`,
        ),

  searchFoodDatabank: async (params?: {
    q?: string;
    source?: string;
    limit?: number;
    offset?: number;
  }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.source) search.set('source', params.source);
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.offset) search.set('offset', String(params.offset));
    const qs = search.toString();
    const res = await request<{ total: number; items: MasterFoodDatabankItem[] }>(
      qs ? `/nutrition/databank?${qs}` : '/nutrition/databank',
    );
    if (isDemoSessionActive() && (!params?.offset || params.offset === 0)) {
      const custom = demoStore.getCustomFoodsMatching(params?.q);
      if (custom.length > 0) {
        return {
          total: res.total + custom.length,
          items: [...custom, ...res.items],
        };
      }
    }
    return res;
  },

  createCustomFood: (payload: CreateCustomMasterFoodPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.createCustomFood(payload))
      : request<MasterFoodDatabankItem>('/nutrition/databank/custom', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  saveFoodTemplate: (payload: CreateSavedFoodPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveFoodTemplate(payload))
      : request<SavedFoodItem>('/nutrition/saved-foods', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  // Workouts & Splits
  getWorkoutSplits: () =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getWorkoutSplits())
      : request<WorkoutSplit[]>('/workouts/splits'),

  saveOrActivateSplit: (payload: SaveOrActivateSplitPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveOrActivateSplit(payload))
      : request<WorkoutSplit>('/workouts/splits', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  deleteWorkoutSplit: (splitId: string) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.deleteWorkoutSplit(splitId))
      : request<{ deleted_id: string; activated_split_id: string | null }>(
          `/workouts/splits/${encodeURIComponent(splitId)}`,
          { method: 'DELETE' },
        ),

  logExerciseSets: (payload: {
    date: string;
    template_id?: string;
    exercise_name: string;
    sets: ExerciseSetInput[];
  }) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.logExerciseSets(payload))
      : request<{
          attendance_log_id: string;
          date: string;
          exercise_name: string;
        }>('/workouts/log-sets', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  getExerciseHistory: (exerciseName: string, limit = 12) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getExerciseHistory(exerciseName, limit))
      : request<ExerciseHistoryResponse>(
          `/workouts/history/${encodeURIComponent(exerciseName)}?limit=${limit}`,
        ),

  // Master Exercises & Muscle Status
  searchExercises: (params?: {
    q?: string;
    body_part?: string;
    target?: string;
    equipment?: string;
    mechanics?: string;
    force?: string;
    animated_only?: boolean;
    limit?: number;
    offset?: number;
  }) => {
    const search = new URLSearchParams();
    if (params?.q) search.set('q', params.q);
    if (params?.body_part) search.set('body_part', params.body_part);
    if (params?.target) search.set('target', params.target);
    if (params?.equipment) search.set('equipment', params.equipment);
    if (params?.mechanics) search.set('mechanics', params.mechanics);
    if (params?.force) search.set('force', params.force);
    if (params?.animated_only) search.set('animated_only', 'true');
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.offset) search.set('offset', String(params.offset));
    const qs = search.toString();
    return request<{
      total: number;
      items: MasterExerciseItem[];
      filters: {
        bodyParts: string[];
        equipment: string[];
        mechanics: string[];
        forces: string[];
      };
    }>(qs ? `/exercises?${qs}` : '/exercises');
  },

  resolveExercise: (nameOrCode: string) =>
    request<MasterExerciseItem>(
      `/exercises/resolve?name=${encodeURIComponent(nameOrCode)}`,
    ),

  getMuscleStatus: (date?: string) =>
    isDemoSessionActive()
      ? demoStore.getMuscleStatus(date, (name) => api.resolveExercise(name))
      : request<MuscleStatusResponse>(
          date
            ? `/exercises/muscle-status?date=${encodeURIComponent(date)}`
            : '/exercises/muscle-status',
        ),

  // Goals
  getGoals: (date?: string) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getGoals(date))
      : request<GoalsSummaryResponse>(
          date ? `/goals?date=${encodeURIComponent(date)}` : '/goals',
        ),

  saveGoals: (payload: SaveGoalPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveGoals(payload))
      : request<UserGoal>('/goals', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  // Daily Wellness (Steps for today, Sleep for yesterday)
  saveSteps: (payload: { date: string; steps_count: number }) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveSteps(payload))
      : request<{ log_date: string; steps_count: number | null }>(
          '/wellness/steps',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
        ),

  saveSleep: (payload: { date: string; sleep_hours: number }) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveSleep(payload))
      : request<{
          sleepDate: string;
          entry: { log_date: string; sleep_hours: number | null };
        }>('/wellness/sleep', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  // Measurements
  getMeasurements: (limit = 30) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.getMeasurements(limit))
      : request<MeasurementsListResponse>(`/measurements?limit=${limit}`),

  saveMeasurement: (payload: SaveMeasurementPayload) =>
    isDemoSessionActive()
      ? Promise.resolve(demoStore.saveMeasurement(payload))
      : request<BodyMeasurement>('/measurements', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
};
