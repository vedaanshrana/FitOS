export type NavTab = 'dashboard' | 'nutrition' | 'workout' | 'body-goals';
export type BiologicalSex = 'male' | 'female';
export type ActivityMode = 'auto' | 'manual';

export interface GymProfile {
  id: string;
  email: string;
  display_name: string;
  role: 'primary' | 'partner' | 'member';
  sex: BiologicalSex;
  birth_year: number | null;
  birth_month: number | null;
  age_years: number;
  avatar_path: string | null;
  avatar_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface VitaminsMap {
  vitamin_a_mcg: number;
  vitamin_b_complex_mg: number;
  vitamin_c_mg: number;
  vitamin_d_iu: number;
  vitamin_k_mcg: number;
}

export interface MineralsMap {
  iron_mg: number;
  magnesium_mg: number;
  zinc_mg: number;
  calcium_mg: number;
  potassium_mg: number;
}

export interface UserGoal {
  id: string;
  effective_from_date: string;
  bmr_calories: number | null;
  activity_factor: number;
  activity_mode: ActivityMode;
  maintenance_calories: number | null;
  calorie_deficit: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg: number;
  vitamins_json: VitaminsMap;
  minerals_json: MineralsMap;
  daily_steps_target: number;
  daily_sleep_target_hours?: number;
  notes: string | null;
}

export interface SaveGoalPayload {
  effective_from_date?: string;
  weekly_workouts?: number;
  activity_factor?: number;
  activity_mode?: ActivityMode;
  calorie_deficit?: number;
  calories?: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg?: number;
  vitamins_json?: Partial<VitaminsMap>;
  minerals_json?: Partial<MineralsMap>;
  daily_steps_target?: number;
  daily_sleep_target_hours?: number;
  notes?: string | null;
}

export interface GoalsSummaryResponse {
  date: string;
  activeGoal: UserGoal | null;
  history: UserGoal[];
  biometrics?: {
    sex: BiologicalSex;
    ageYears: number;
    weightKg: number;
    heightCm: number;
    completedWorkouts7d: number;
    hasLoggedAttendance7d: boolean;
  };
}

export interface NutritionTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g: number;
  water_ml: number;
  omega3_mg: number;
  vitamins: VitaminsMap;
  minerals: MineralsMap;
}

export type MealSlot =
  | 'breakfast'
  | 'lunch'
  | 'snack'
  | 'dinner'
  | 'hydration'
  | 'meal';

export interface NutritionLogEntry {
  id: string;
  log_date: string;
  meal_name: string;
  meal_slot: MealSlot;
  saved_food_id: string | null;
  food_code: string | null;
  quantity_grams: number | null;
  serving_unit_label: string | null;
  servings: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg: number;
  vitamins_json: Partial<VitaminsMap>;
  minerals_json: Partial<MineralsMap>;
  photo_path?: string | null;
  photo_url?: string | null;
  default_serving_grams?: number | null;
  notes: string | null;
  created_at: string;
}

export interface CreateNutritionLogPayload {
  log_date: string;
  meal_name?: string;
  meal_slot?: MealSlot;
  saved_food_id?: string | null;
  food_code?: string | null;
  quantity_grams?: number | null;
  servings?: number;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fats_g?: number;
  fiber_g?: number;
  water_ml?: number;
  omega3_mg?: number;
  vitamins_json?: Partial<VitaminsMap>;
  minerals_json?: Partial<MineralsMap>;
  photo_path?: string | null;
  notes?: string | null;
}

export interface DailyNutritionResponse {
  date: string;
  goals: UserGoal | null;
  totals: NutritionTotals;
  logs: NutritionLogEntry[];
}

export interface SavedFoodItem {
  id: string;
  name: string;
  serving_label: string;
  category: 'home' | 'hostel' | 'supplement' | 'general';
  is_vegetarian: boolean;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg: number;
  vitamins_json?: Partial<VitaminsMap>;
  minerals_json?: Partial<MineralsMap>;
}

export interface QuickAddMealItem {
  key: string;
  meal_name: string;
  meal_slot: MealSlot;
  food_code: string | null;
  saved_food_id: string | null;
  quantity_grams: number | null;
  quantity_label: string;
  servings: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg: number;
  vitamins_json: Partial<VitaminsMap>;
  minerals_json: Partial<MineralsMap>;
  frequency: number;
}

export interface CreateSavedFoodPayload {
  name: string;
  serving_label: string;
  category?: 'home' | 'hostel' | 'supplement' | 'general';
  is_vegetarian?: boolean;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  water_ml?: number;
  omega3_mg?: number;
  vitamins_json?: Partial<VitaminsMap>;
  minerals_json?: Partial<MineralsMap>;
}

export interface ExerciseSetInput {
  set_number: number;
  weight_kg: number;
  reps_completed: number;
  rir?: number | null;
  notes?: string | null;
}

export interface ExerciseHistoryResponse {
  exerciseName: string;
  personalBestWeightKg: number | null;
  latestSession: {
    log_date: string;
    topWeightKg: number;
    totalVolumeKg: number;
  } | null;
  sessions: Array<{
    log_date: string;
    topWeightKg: number;
    totalVolumeKg: number;
    sets: Array<{
      id: string;
      set_number: number;
      weight_kg: number;
      reps_completed: number;
      rir: number | null;
    }>;
  }>;
}

export interface SplitTemplateInput {
  sequence_order: number;
  day_name: string;
  focus: string;
  exercises: Array<{
    exercise_name: string;
    target_sets: number;
    target_reps_min: number;
    target_reps_max: number;
    rest_seconds: number;
    notes: string;
  }>;
}

export interface SaveOrActivateSplitPayload {
  split_id?: string;
  name?: string;
  description?: string | null;
  days_per_week?: number;
  activate?: boolean;
  templates?: SplitTemplateInput[];
}

export type AnatomyMuscleKey =
  | 'chest'
  | 'shoulders'
  | 'lats'
  | 'upper_back'
  | 'traps'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'neck';

export type MuscleRecoveryStatus =
  | 'fatigued'
  | 'recovering'
  | 'next_to_train'
  | 'ready';

export interface MasterExerciseItem {
  exercise_code: string;
  name: string;
  dataset_source: 'animated_db' | 'merged' | 'kaggle_gym' | 'kaggle_stretch';
  body_part: string;
  target_muscle: string;
  muscle_group: string | null;
  secondary_muscles: string[];
  equipment: string;
  variation: string | null;
  utility: string | null;
  mechanics: string | null;
  force: string | null;
  difficulty: number | null;
  instructions: string;
  instruction_steps: string[];
  preparation: string | null;
  execution: string | null;
  stabilizer_muscles: string[];
  antagonist_muscles: string[];
  dynamic_stabilizer_muscles: string[];
  image_url: string | null;
  gif_url: string | null;
  anatomy_primary: AnatomyMuscleKey[];
  anatomy_secondary: AnatomyMuscleKey[];
}

export interface MuscleStatusEntry {
  muscle: AnatomyMuscleKey;
  label: string;
  status: MuscleRecoveryStatus;
  lastTrainedDate: string | null;
  hoursSinceTrained: number | null;
  recentExercises: string[];
  nextScheduledExercises: string[];
}

export interface MuscleStatusResponse {
  date: string;
  nextWorkoutName: string;
  muscles: MuscleStatusEntry[];
  counts: Record<MuscleRecoveryStatus, number>;
}

export interface MasterFoodDatabankItem {
  food_code: string;
  food_name: string;
  dataset_source: string;
  primary_source: string | null;
  servings_unit: string;
  default_serving_grams: number;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fats_per_100g: number;
  fibre_per_100g: number;
  omega3_mg_per_100g: number;
  vitamins_per_100g_json: Record<string, number>;
  minerals_per_100g_json: Record<string, number>;
  default_serving_nutrition: {
    quantity_grams: number;
    serving_unit_label: string;
    servings_equivalent: number;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fats_g: number;
    fibre_g: number;
    omega3_mg: number;
    vitamins_json: Record<string, number>;
    minerals_json: Record<string, number>;
  };
}

export interface CreateCustomMasterFoodPayload {
  food_name: string;
  default_serving_grams: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number;
  omega3_mg?: number;
  vitamins_json?: Partial<VitaminsMap>;
  minerals_json?: Partial<MineralsMap>;
}

export interface TemplateExercise {
  exercise_name: string;
  target_sets: number;
  target_reps_min: number;
  target_reps_max: number;
  rest_seconds: number;
  notes: string;
  lastPerformance?: {
    log_date: string;
    topWeightKg: number;
    sets: Array<{
      set_number: number;
      weight_kg: number;
      reps_completed: number;
      rir: number | null;
    }>;
  } | null;
}

export interface WorkoutTemplate {
  id: string;
  split_id: string;
  sequence_order: number;
  day_name: string;
  focus: string;
  exercises: TemplateExercise[];
}

export interface WorkoutSplit {
  id: string;
  name: string;
  description: string | null;
  days_per_week: number;
  last_completed_sequence_order: number;
  is_active: boolean;
  templates: WorkoutTemplate[];
}

export interface GymCheckinStatus {
  id: string | null;
  date: string;
  visited_gym: boolean | null;
  status: 'pending' | 'completed' | 'missed_shifted' | 'rest_day';
  assigned_template_id: string | null;
  notes: string | null;
}

export interface CheckinResponse {
  checkin: GymCheckinStatus;
  activeSplit: Omit<WorkoutSplit, 'templates'>;
  assignedTemplate: WorkoutTemplate;
  nextScheduledTemplate: WorkoutTemplate;
}

export interface BodyMeasurement {
  id: string;
  measured_date: string;
  sex: BiologicalSex;
  age_years: number;
  weight_kg: number;
  height_cm: number;
  neck_cm: number | null;
  waist_navel_cm: number | null;
  waist_navel_inches: number | null;
  hip_cm: number | null;
  hip_inches: number | null;
  waist_inches: number | null;
  body_fat_pct: number | null;
  fat_mass_kg: number | null;
  lean_mass_kg: number | null;
  progress_photo_path?: string | null;
  progress_photo_url?: string | null;
  notes: string | null;
}

export interface SaveMeasurementPayload {
  measured_date?: string;
  sex?: BiologicalSex;
  birth_year?: number | null;
  birth_month?: number | null;
  age_years?: number;
  weight_kg: number;
  height_cm?: number;
  neck_cm?: number | null;
  waist_navel_cm?: number | null;
  waist_navel_inches?: number | null;
  hip_cm?: number | null;
  hip_inches?: number | null;
  waist_cm?: number | null;
  waist_inches?: number | null;
  progress_photo_path?: string | null;
  notes?: string | null;
}

export interface MeasurementsListResponse {
  latest: BodyMeasurement | null;
  previous: BodyMeasurement | null;
  baseline?: BodyMeasurement | null;
  weeklyAverageWeightKg: number | null;
  entries: BodyMeasurement[];
}

export interface HeatmapEntry {
  date: string;
  status: 'completed' | 'missed_shifted' | 'rest_day' | 'pending';
  setsCount: number;
  score?: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface DashboardSummary {
  date: string;
  nutrition: {
    goals: UserGoal | null;
    totals: NutritionTotals;
    logsCount: number;
  };
  workout: {
    activeSplit: {
      id: string;
      name: string;
      days_per_week: number;
      last_completed_sequence_order: number;
    };
    checkin: GymCheckinStatus;
    scheduledTemplate: WorkoutTemplate;
    nextTemplate: {
      id: string;
      sequence_order: number;
      day_name: string;
      focus: string;
    };
    heatmap?: HeatmapEntry[];
  };
  measurements: {
    latest: BodyMeasurement | null;
    baseline?: BodyMeasurement | null;
    weeklyAverageWeightKg: number | null;
  };
  wellness?: {
    stepsDate: string;
    stepsCount: number | null;
    sleepDate: string;
    sleepHours: number | null;
  };
  activity?: {
    caloriesBurnt: {
      total_kcal: number;
      steps_kcal: number;
      workout_kcal: number;
      target_kcal: number;
      steps_target_kcal: number;
      workout_target_kcal: number;
      estimated_workout_minutes: number;
    };
  };
}
