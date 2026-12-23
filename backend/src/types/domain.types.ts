export interface RequestAuthContext {
  userId: string;
  email: string;
  accessToken: string;
}

export interface GymProfileRow {
  id: string;
  email: string;
  display_name: string;
  role: 'primary' | 'partner' | 'member';
  sex: 'male' | 'female';
  birth_year: number | null;
  birth_month: number | null;
  age_years: number;
  avatar_path: string | null;
  created_at: string;
  updated_at: string;
}

export interface VitaminsPayload {
  vitamin_a_mcg?: number;
  vitamin_b_complex_mg?: number;
  vitamin_c_mg?: number;
  vitamin_d_iu?: number;
  vitamin_k_mcg?: number;
}

export interface MineralsPayload {
  iron_mg?: number;
  magnesium_mg?: number;
  zinc_mg?: number;
  calcium_mg?: number;
  potassium_mg?: number;
}

export interface UserGoalInput {
  effective_from_date: string;
  bmr_calories?: number | null;
  weekly_workouts?: number;
  activity_factor?: number;
  activity_mode?: 'auto' | 'manual';
  maintenance_calories?: number | null;
  calorie_deficit?: number;
  calories?: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g?: number | null;
  water_ml: number;
  omega3_mg: number;
  vitamins_json: Required<VitaminsPayload>;
  minerals_json: Required<MineralsPayload>;
  daily_steps_target: number;
  daily_sleep_target_hours?: number;
  notes?: string | null;
}

export interface UserGoalRow extends Omit<UserGoalInput, 'calories' | 'daily_sleep_target_hours'> {
  id: string;
  user_id: string;
  bmr_calories: number | null;
  activity_factor: number;
  activity_mode: 'auto' | 'manual';
  maintenance_calories: number | null;
  calorie_deficit: number;
  calories: number;
  fiber_g: number;
  daily_sleep_target_hours: number;
  created_at: string;
  updated_at: string;
}

export interface WellnessLogRow {
  id: string;
  user_id: string;
  log_date: string;
  steps_count: number | null;
  sleep_hours: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface SavedFoodInput {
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
  vitamins_json: VitaminsPayload;
  minerals_json: MineralsPayload;
}

export interface SavedFoodRow extends SavedFoodInput {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export type MealSlot =
  | 'breakfast'
  | 'lunch'
  | 'snack'
  | 'dinner'
  | 'hydration'
  | 'meal';

export interface NutritionLogRow {
  id: string;
  user_id: string;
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
  vitamins_json: VitaminsPayload;
  minerals_json: MineralsPayload;
  photo_path: string | null;
  photo_url?: string | null;
  default_serving_grams?: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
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
  vitamins_per_100g_json: VitaminsPayload;
  minerals_per_100g_json: MineralsPayload;
}

export interface NutritionTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g: number;
  water_ml: number;
  omega3_mg: number;
  vitamins: Required<VitaminsPayload>;
  minerals: Required<MineralsPayload>;
}

export interface TemplateExercise {
  exercise_name: string;
  target_sets: number;
  target_reps_min: number;
  target_reps_max: number;
  rest_seconds: number;
  notes: string;
}

export interface WorkoutTemplateInput {
  sequence_order: number;
  day_name: string;
  focus: string;
  exercises: TemplateExercise[];
}

export interface WorkoutSplitRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  days_per_week: number;
  last_completed_sequence_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WorkoutTemplateRow extends WorkoutTemplateInput {
  id: string;
  user_id: string;
  split_id: string;
  created_at: string;
  updated_at: string;
}

export type AttendanceStatus = 'completed' | 'missed_shifted' | 'rest_day';

export interface GymAttendanceRow {
  id: string;
  user_id: string;
  date: string;
  visited_gym: boolean;
  assigned_template_id: string | null;
  status: AttendanceStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ExerciseSetLogRow {
  id: string;
  user_id: string;
  attendance_log_id: string;
  log_date: string;
  exercise_name: string;
  set_number: number;
  weight_kg: number;
  reps_completed: number;
  rir: number | null;
  notes: string | null;
  created_at: string;
}

export interface BodyMeasurementInput {
  measured_date: string;
  sex?: 'male' | 'female';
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
  waist_inches?: number | null;
  body_fat_pct?: number | null;
  progress_photo_path?: string | null;
  notes?: string | null;
}

export interface BodyMeasurementRow {
  id: string;
  user_id: string;
  measured_date: string;
  sex: 'male' | 'female';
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
  progress_photo_path: string | null;
  progress_photo_url?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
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
