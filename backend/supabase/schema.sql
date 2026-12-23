-- ============================================================================
-- PhysiqueOS — Supabase PostgreSQL Schema Migration (2-User Isolated Namespace)
-- Strict `gym_` table, index, view, trigger, and RPC naming in `public` schema
-- Auth-scoped RLS policies + `gym-media` Supabase Storage bucket & policies
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- Shared trigger function: gym_set_updated_at
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gym_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. gym_profiles: Two-user identity & switcher metadata linked to auth.users
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('primary', 'partner', 'member')),
  sex TEXT NOT NULL DEFAULT 'male' CHECK (sex IN ('male', 'female')),
  birth_year INTEGER CHECK (birth_year BETWEEN 1920 AND 2020),
  birth_month INTEGER CHECK (birth_month BETWEEN 1 AND 12),
  age_years INTEGER NOT NULL DEFAULT 25 CHECK (age_years BETWEEN 10 AND 120),
  avatar_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.gym_profiles
  ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT 'male',
  ADD COLUMN IF NOT EXISTS birth_year INTEGER,
  ADD COLUMN IF NOT EXISTS birth_month INTEGER,
  ADD COLUMN IF NOT EXISTS age_years INTEGER NOT NULL DEFAULT 25;

DROP TRIGGER IF EXISTS gym_trg_profiles_updated_at ON public.gym_profiles;
CREATE TRIGGER gym_trg_profiles_updated_at
  BEFORE UPDATE ON public.gym_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- Automatically provision gym_profiles row when an invited/pre-created user registers
CREATE OR REPLACE FUNCTION public.gym_handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_display_name TEXT;
  v_role TEXT;
BEGIN
  v_display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'display_name'), ''),
    SPLIT_PART(COALESCE(NEW.email, 'athlete'), '@', 1)
  );
  v_role := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data ->> 'role'), ''),
    'member'
  );
  IF v_role NOT IN ('primary', 'partner', 'member') THEN
    v_role := 'member';
  END IF;

  INSERT INTO public.gym_profiles (id, email, display_name, role)
  VALUES (NEW.id, COALESCE(NEW.email, NEW.id::text || '@local.invalid'), v_display_name, v_role)
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email,
        display_name = EXCLUDED.display_name,
        updated_at = NOW();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS gym_on_auth_user_created ON auth.users;
CREATE TRIGGER gym_on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_handle_new_user();

-- ----------------------------------------------------------------------------
-- 2. gym_goals: User-scoped versioned nutrition, micronutrient & step targets
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  effective_from_date DATE NOT NULL,
  bmr_calories INTEGER CHECK (bmr_calories > 0),
  activity_factor NUMERIC(5, 3) NOT NULL DEFAULT 1.375 CHECK (activity_factor >= 1.0 AND activity_factor <= 2.5),
  activity_mode TEXT NOT NULL DEFAULT 'auto' CHECK (activity_mode IN ('auto', 'manual')),
  maintenance_calories INTEGER CHECK (maintenance_calories > 0),
  calorie_deficit INTEGER NOT NULL DEFAULT 400 CHECK (calorie_deficit >= -2000 AND calorie_deficit <= 3000),
  calories INTEGER NOT NULL CHECK (calories > 0),
  protein_g NUMERIC(6, 2) NOT NULL CHECK (protein_g >= 0),
  carbs_g NUMERIC(6, 2) NOT NULL CHECK (carbs_g >= 0),
  fats_g NUMERIC(6, 2) NOT NULL CHECK (fats_g >= 0),
  fiber_g NUMERIC(6, 2) CHECK (fiber_g >= 0),
  water_ml INTEGER NOT NULL CHECK (water_ml >= 0),
  omega3_mg NUMERIC(8, 2) NOT NULL DEFAULT 1000 CHECK (omega3_mg >= 0),
  vitamins_json JSONB NOT NULL DEFAULT '{
    "vitamin_a_mcg": 900,
    "vitamin_b_complex_mg": 50,
    "vitamin_c_mg": 90,
    "vitamin_d_iu": 600,
    "vitamin_k_mcg": 120
  }'::jsonb,
  minerals_json JSONB NOT NULL DEFAULT '{
    "iron_mg": 8,
    "magnesium_mg": 400,
    "zinc_mg": 11,
    "calcium_mg": 1000,
    "potassium_mg": 3400
  }'::jsonb,
    daily_steps_target INTEGER NOT NULL DEFAULT 6000 CHECK (daily_steps_target >= 0),
  daily_sleep_target_hours NUMERIC(4, 2) NOT NULL DEFAULT 8.0 CHECK (daily_sleep_target_hours >= 0 AND daily_sleep_target_hours <= 24),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, effective_from_date)
);

ALTER TABLE public.gym_goals
  ADD COLUMN IF NOT EXISTS bmr_calories INTEGER,
  ADD COLUMN IF NOT EXISTS activity_factor NUMERIC(5, 3) NOT NULL DEFAULT 1.375,
  ADD COLUMN IF NOT EXISTS activity_mode TEXT NOT NULL DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS maintenance_calories INTEGER,
  ADD COLUMN IF NOT EXISTS calorie_deficit INTEGER NOT NULL DEFAULT 400,
  ADD COLUMN IF NOT EXISTS fiber_g NUMERIC(6, 2),
  ADD COLUMN IF NOT EXISTS daily_sleep_target_hours NUMERIC(4, 2) NOT NULL DEFAULT 8.0;

CREATE INDEX IF NOT EXISTS gym_idx_goals_user_effective_date
  ON public.gym_goals (user_id, effective_from_date DESC);

DROP TRIGGER IF EXISTS gym_trg_goals_updated_at ON public.gym_goals;
CREATE TRIGGER gym_trg_goals_updated_at
  BEFORE UPDATE ON public.gym_goals
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. gym_saved_foods: Per-user reusable quick-food meal templates
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_saved_foods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  serving_label TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general'
    CHECK (category IN ('home', 'hostel', 'supplement', 'general')),
  is_vegetarian BOOLEAN NOT NULL DEFAULT FALSE,
  calories NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (calories >= 0),
  protein_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  carbs_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),
  fats_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fats_g >= 0),
  fiber_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fiber_g >= 0),
  water_ml INTEGER NOT NULL DEFAULT 0 CHECK (water_ml >= 0),
  omega3_mg NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (omega3_mg >= 0),
  vitamins_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  minerals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

CREATE INDEX IF NOT EXISTS gym_idx_saved_foods_user
  ON public.gym_saved_foods (user_id, category, name);

DROP TRIGGER IF EXISTS gym_trg_saved_foods_updated_at ON public.gym_saved_foods;
CREATE TRIGGER gym_trg_saved_foods_updated_at
  BEFORE UPDATE ON public.gym_saved_foods
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. gym_food_databank: Shared 3,380-item food catalog (INDB + Groups 1-5)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_food_databank (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  food_code TEXT NOT NULL UNIQUE,
  food_name TEXT NOT NULL,
  dataset_source TEXT NOT NULL DEFAULT 'indian_databank',
  primary_source TEXT,
  servings_unit TEXT NOT NULL DEFAULT '100 g',
  default_serving_grams NUMERIC(7, 2) NOT NULL DEFAULT 100 CHECK (default_serving_grams > 0),
  calories_per_100g NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (calories_per_100g >= 0),
  protein_per_100g NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (protein_per_100g >= 0),
  carbs_per_100g NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (carbs_per_100g >= 0),
  fats_per_100g NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (fats_per_100g >= 0),
  fibre_per_100g NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (fibre_per_100g >= 0),
  omega3_mg_per_100g NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (omega3_mg_per_100g >= 0),
  vitamins_per_100g_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  minerals_per_100g_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gym_idx_food_databank_name
  ON public.gym_food_databank (food_name);

CREATE INDEX IF NOT EXISTS gym_idx_food_databank_source
  ON public.gym_food_databank (dataset_source);

DROP TRIGGER IF EXISTS gym_trg_food_databank_updated_at ON public.gym_food_databank;
CREATE TRIGGER gym_trg_food_databank_updated_at
  BEFORE UPDATE ON public.gym_food_databank
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. gym_nutrition_logs: Per-user daily nutrition logs & `gym-media` meal photos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_nutrition_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  meal_name TEXT NOT NULL,
  meal_slot TEXT NOT NULL DEFAULT 'meal'
    CHECK (meal_slot IN ('breakfast', 'lunch', 'snack', 'dinner', 'hydration', 'meal')),
  saved_food_id UUID REFERENCES public.gym_saved_foods(id) ON DELETE SET NULL,
  food_code TEXT,
  quantity_grams NUMERIC(7, 2) CHECK (quantity_grams > 0),
  serving_unit_label TEXT,
  servings NUMERIC(5, 2) NOT NULL DEFAULT 1 CHECK (servings > 0),
  calories NUMERIC(7, 2) NOT NULL DEFAULT 0 CHECK (calories >= 0),
  protein_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (protein_g >= 0),
  carbs_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (carbs_g >= 0),
  fats_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fats_g >= 0),
  fiber_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fiber_g >= 0),
  water_ml INTEGER NOT NULL DEFAULT 0 CHECK (water_ml >= 0),
  omega3_mg NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (omega3_mg >= 0),
  vitamins_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  minerals_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  photo_path TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gym_idx_nutrition_logs_user_date
  ON public.gym_nutrition_logs (user_id, log_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS gym_idx_nutrition_logs_food_code
  ON public.gym_nutrition_logs (food_code)
  WHERE food_code IS NOT NULL;

DROP TRIGGER IF EXISTS gym_trg_nutrition_logs_updated_at ON public.gym_nutrition_logs;
CREATE TRIGGER gym_trg_nutrition_logs_updated_at
  BEFORE UPDATE ON public.gym_nutrition_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. gym_splits: Per-user training splits (4-Day U/L, 6-Day PPL, custom)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_splits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  days_per_week INTEGER NOT NULL CHECK (days_per_week BETWEEN 1 AND 7),
  last_completed_sequence_order INTEGER NOT NULL DEFAULT 0 CHECK (last_completed_sequence_order >= 0),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, name)
);

-- Enforce at most one active training split per user
CREATE UNIQUE INDEX IF NOT EXISTS gym_idx_splits_single_active
  ON public.gym_splits (user_id)
  WHERE is_active = TRUE;

DROP TRIGGER IF EXISTS gym_trg_splits_updated_at ON public.gym_splits;
CREATE TRIGGER gym_trg_splits_updated_at
  BEFORE UPDATE ON public.gym_splits
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. gym_workouts: Ordered workout days & exercise prescriptions per user split
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_workouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  split_id UUID NOT NULL REFERENCES public.gym_splits(id) ON DELETE CASCADE,
  sequence_order INTEGER NOT NULL CHECK (sequence_order > 0),
  day_name TEXT NOT NULL,
  focus TEXT,
  exercises JSONB NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(exercises) = 'array'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (split_id, sequence_order)
);

CREATE INDEX IF NOT EXISTS gym_idx_workouts_user_split_order
  ON public.gym_workouts (user_id, split_id, sequence_order ASC);

DROP TRIGGER IF EXISTS gym_trg_workouts_updated_at ON public.gym_workouts;
CREATE TRIGGER gym_trg_workouts_updated_at
  BEFORE UPDATE ON public.gym_workouts
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. gym_exercises: Shared Super Master Exercise Database (`gym-media` assets)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  dataset_source TEXT NOT NULL DEFAULT 'animated_db'
    CHECK (dataset_source IN ('animated_db', 'merged', 'kaggle_gym', 'kaggle_stretch')),
  body_part TEXT NOT NULL,
  target_muscle TEXT NOT NULL,
  muscle_group TEXT,
  secondary_muscles JSONB NOT NULL DEFAULT '[]'::jsonb,
  equipment TEXT NOT NULL,
  variation TEXT,
  utility TEXT,
  mechanics TEXT,
  force TEXT,
  difficulty INTEGER CHECK (difficulty BETWEEN 1 AND 5),
  instructions TEXT NOT NULL DEFAULT '',
  instruction_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  preparation TEXT,
  execution TEXT,
  stabilizer_muscles JSONB NOT NULL DEFAULT '[]'::jsonb,
  antagonist_muscles JSONB NOT NULL DEFAULT '[]'::jsonb,
  dynamic_stabilizer_muscles JSONB NOT NULL DEFAULT '[]'::jsonb,
  image_url TEXT,
  gif_url TEXT,
  anatomy_primary JSONB NOT NULL DEFAULT '[]'::jsonb,
  anatomy_secondary JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS gym_idx_exercises_name
  ON public.gym_exercises (name);

CREATE INDEX IF NOT EXISTS gym_idx_exercises_body_part
  ON public.gym_exercises (body_part, target_muscle);

DROP TRIGGER IF EXISTS gym_trg_exercises_updated_at ON public.gym_exercises;
CREATE TRIGGER gym_trg_exercises_updated_at
  BEFORE UPDATE ON public.gym_exercises
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. gym_attendance: Per-user daily gym check-in & auto-shifting queue state
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  visited_gym BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_template_id UUID REFERENCES public.gym_workouts(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('completed', 'missed_shifted', 'rest_day')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)
);

CREATE INDEX IF NOT EXISTS gym_idx_attendance_user_date
  ON public.gym_attendance (user_id, date DESC);

DROP TRIGGER IF EXISTS gym_trg_attendance_updated_at ON public.gym_attendance;
CREATE TRIGGER gym_trg_attendance_updated_at
  BEFORE UPDATE ON public.gym_attendance
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 10. gym_sets: Per-user, per-set performance (weight, reps, RIR)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attendance_log_id UUID NOT NULL REFERENCES public.gym_attendance(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  exercise_name TEXT NOT NULL,
  set_number INTEGER NOT NULL CHECK (set_number > 0),
  weight_kg NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (weight_kg >= 0),
  reps_completed INTEGER NOT NULL CHECK (reps_completed >= 0),
  rir NUMERIC(3, 1) CHECK (rir >= 0 AND rir <= 10),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attendance_log_id, exercise_name, set_number)
);

CREATE INDEX IF NOT EXISTS gym_idx_sets_user_date_exercise
  ON public.gym_sets (user_id, log_date DESC, exercise_name);

-- ----------------------------------------------------------------------------
-- 11. gym_body_metrics: Per-user measurements, Navy BF% & `gym-media` photos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_body_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  measured_date DATE NOT NULL,
  sex TEXT NOT NULL DEFAULT 'male' CHECK (sex IN ('male', 'female')),
  age_years INTEGER NOT NULL DEFAULT 25 CHECK (age_years BETWEEN 10 AND 120),
  weight_kg NUMERIC(5, 2) NOT NULL CHECK (weight_kg > 0),
  height_cm NUMERIC(5, 2) NOT NULL DEFAULT 180 CHECK (height_cm > 0),
  neck_cm NUMERIC(5, 2) CHECK (neck_cm > 0),
  waist_navel_cm NUMERIC(5, 2) CHECK (waist_navel_cm > 0),
  waist_navel_inches NUMERIC(5, 2) CHECK (waist_navel_inches > 0),
  hip_cm NUMERIC(5, 2) CHECK (hip_cm > 0),
  hip_inches NUMERIC(5, 2) CHECK (hip_inches > 0),
  waist_inches NUMERIC(5, 2) CHECK (waist_inches > 0),
  body_fat_pct NUMERIC(5, 2) CHECK (body_fat_pct >= 0 AND body_fat_pct <= 70),
  progress_photo_path TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, measured_date)
);

ALTER TABLE public.gym_body_metrics
  ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT 'male',
  ADD COLUMN IF NOT EXISTS age_years INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS hip_cm NUMERIC(5, 2),
  ADD COLUMN IF NOT EXISTS hip_inches NUMERIC(5, 2);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'gym_body_metrics' AND column_name = 'widest_belly_inches'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'gym_body_metrics' AND column_name = 'waist_inches'
  ) THEN
    ALTER TABLE public.gym_body_metrics RENAME COLUMN widest_belly_inches TO waist_inches;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS gym_idx_body_metrics_user_date
  ON public.gym_body_metrics (user_id, measured_date DESC);

DROP TRIGGER IF EXISTS gym_trg_body_metrics_updated_at ON public.gym_body_metrics;
CREATE TRIGGER gym_trg_body_metrics_updated_at
  BEFORE UPDATE ON public.gym_body_metrics
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 11b. gym_wellness_logs: Per-user daily steps & previous-night sleep hours
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gym_wellness_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date DATE NOT NULL,
  steps_count INTEGER CHECK (steps_count IS NULL OR steps_count >= 0),
  sleep_hours NUMERIC(4, 2) CHECK (sleep_hours IS NULL OR (sleep_hours >= 0 AND sleep_hours <= 24)),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, log_date)
);

CREATE INDEX IF NOT EXISTS gym_idx_wellness_logs_user_date
  ON public.gym_wellness_logs (user_id, log_date DESC);

DROP TRIGGER IF EXISTS gym_trg_wellness_logs_updated_at ON public.gym_wellness_logs;
CREATE TRIGGER gym_trg_wellness_logs_updated_at
  BEFORE UPDATE ON public.gym_wellness_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.gym_set_updated_at();

-- ----------------------------------------------------------------------------
-- 12. View: gym_user_daily_summary (RLS-respecting security_invoker view)
-- ----------------------------------------------------------------------------
DROP VIEW IF EXISTS public.gym_user_daily_summary;

CREATE VIEW public.gym_user_daily_summary
WITH (security_invoker = true) AS
SELECT
  n.user_id,
  n.log_date,
  COALESCE(SUM(n.calories), 0)::NUMERIC(9, 2) AS total_calories,
  COALESCE(SUM(n.protein_g), 0)::NUMERIC(8, 2) AS total_protein_g,
  COALESCE(SUM(n.carbs_g), 0)::NUMERIC(8, 2) AS total_carbs_g,
  COALESCE(SUM(n.fats_g), 0)::NUMERIC(8, 2) AS total_fats_g,
  COALESCE(SUM(n.fiber_g), 0)::NUMERIC(8, 2) AS total_fiber_g,
  COALESCE(SUM(n.water_ml), 0)::INTEGER AS total_water_ml,
  COALESCE(SUM(n.omega3_mg), 0)::NUMERIC(9, 2) AS total_omega3_mg,
  COUNT(n.id)::INTEGER AS meal_entries_count
FROM public.gym_nutrition_logs n
GROUP BY n.user_id, n.log_date;

-- ----------------------------------------------------------------------------
-- 13. RPC: gym_bootstrap_user_defaults(target_user_id)
-- Seeds default goals, saved foods, baseline Upper/Lower split & metric for user
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gym_bootstrap_user_defaults(
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := COALESCE(p_user_id, auth.uid());
  v_split_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authenticated user required to bootstrap defaults';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.gym_goals
    WHERE user_id = v_uid
  ) THEN
    INSERT INTO public.gym_goals (
      user_id, effective_from_date, calories, protein_g, carbs_g, fats_g, fiber_g,
      water_ml, omega3_mg, daily_steps_target, daily_sleep_target_hours, notes
    )
    VALUES (
      v_uid, CURRENT_DATE, 2400, 150, 290, 70, 33.6, 3000, 1000, 6000, 8.0,
      'Default body-recomposition baseline.'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.gym_saved_foods LIMIT 1) THEN
    INSERT INTO public.gym_saved_foods (
      user_id, name, serving_label, category, is_vegetarian, calories, protein_g, carbs_g, fats_g, water_ml, omega3_mg
    )
    VALUES
      (v_uid, 'Whole Egg (Boiled / Omelette)', '1 large egg (50 g)', 'general', FALSE, 72, 6.3, 0.4, 4.8, 38, 40),
      (v_uid, 'Chicken Breast (Cooked)', '100 g cooked', 'home', FALSE, 165, 31, 0, 3.6, 65, 30),
      (v_uid, 'Toned Milk', '250 ml glass', 'general', TRUE, 150, 7.5, 12, 7.5, 220, 10),
      (v_uid, 'Curd / Plain Dahi', '200 g bowl', 'general', TRUE, 120, 7, 9, 6, 170, 10),
      (v_uid, 'Whey Protein Concentrate', '1 scoop (30 g)', 'supplement', TRUE, 120, 24, 3, 1.5, 0, 0)
    ON CONFLICT (user_id, name) DO NOTHING;
  END IF;

  SELECT id INTO v_split_id
  FROM public.gym_splits
  WHERE user_id = v_uid AND is_active = TRUE
  LIMIT 1;

  IF v_split_id IS NULL THEN
    INSERT INTO public.gym_splits (
      user_id, name, description, days_per_week, last_completed_sequence_order, is_active
    )
    VALUES (
      v_uid,
      '4-Day Upper / Lower Split',
      'Rolling 4-day Upper/Lower recomposition split.',
      4,
      0,
      TRUE
    )
    ON CONFLICT (user_id, name) DO UPDATE
      SET is_active = TRUE
    RETURNING id INTO v_split_id;

    INSERT INTO public.gym_workouts (user_id, split_id, sequence_order, day_name, focus, exercises)
    VALUES
      (
        v_uid, v_split_id, 1, 'Upper A', 'Shoulders, chest, and upper strength',
        '[
          {"exercise_name":"Machine Chest Press","target_sets":3,"target_reps_min":10,"target_reps_max":12,"rest_seconds":90,"notes":"Controlled eccentric."},
          {"exercise_name":"Seated Shoulder Press","target_sets":3,"target_reps_min":10,"target_reps_max":12,"rest_seconds":90,"notes":"Brace core."},
          {"exercise_name":"Lat Pulldown","target_sets":3,"target_reps_min":10,"target_reps_max":12,"rest_seconds":90,"notes":"Full stretch at top."},
          {"exercise_name":"Dumbbell Lateral Raises","target_sets":3,"target_reps_min":12,"target_reps_max":15,"rest_seconds":60,"notes":"Control tempo."},
          {"exercise_name":"Cable Triceps Pushdown","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Pin elbows."},
          {"exercise_name":"Dumbbell Biceps Curls","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"No torso swing."}
        ]'::jsonb
      ),
      (
        v_uid, v_split_id, 2, 'Lower A + Abs', 'Quads, posterior chain, calves, core',
        '[
          {"exercise_name":"Leg Press","target_sets":3,"target_reps_min":12,"target_reps_max":12,"rest_seconds":120,"notes":"Full depth."},
          {"exercise_name":"Dumbbell Romanian Deadlift","target_sets":3,"target_reps_min":10,"target_reps_max":10,"rest_seconds":120,"notes":"Hinge at hips."},
          {"exercise_name":"Leg Extension","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Pause at peak."},
          {"exercise_name":"Seated Leg Curl","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Controlled eccentric."},
          {"exercise_name":"Standing Calf Raises","target_sets":3,"target_reps_min":15,"target_reps_max":15,"rest_seconds":60,"notes":"Pause at stretch."},
          {"exercise_name":"Plank","target_sets":3,"target_reps_min":30,"target_reps_max":30,"rest_seconds":45,"notes":"Seconds hold."},
          {"exercise_name":"Dead Bugs","target_sets":2,"target_reps_min":10,"target_reps_max":10,"rest_seconds":45,"notes":"10 reps per side."}
        ]'::jsonb
      ),
      (
        v_uid, v_split_id, 3, 'Upper B', 'Back, upper chest, lateral delts & arms',
        '[
          {"exercise_name":"Lat Pulldown","target_sets":3,"target_reps_min":10,"target_reps_max":12,"rest_seconds":90,"notes":"Drive elbows down."},
          {"exercise_name":"Seated Cable Row","target_sets":3,"target_reps_min":10,"target_reps_max":12,"rest_seconds":90,"notes":"Squeeze scapulae."},
          {"exercise_name":"Incline Dumbbell Chest Press","target_sets":3,"target_reps_min":10,"target_reps_max":10,"rest_seconds":90,"notes":"Upper chest focus."},
          {"exercise_name":"Cable Lateral Raises","target_sets":3,"target_reps_min":12,"target_reps_max":15,"rest_seconds":60,"notes":"Constant tension."},
          {"exercise_name":"Hammer Curls","target_sets":3,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Neutral grip."},
          {"exercise_name":"Overhead Cable Triceps Extension","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Long-head stretch."},
          {"exercise_name":"Reverse Wrist Curls","target_sets":2,"target_reps_min":15,"target_reps_max":15,"rest_seconds":45,"notes":"Forearms."}
        ]'::jsonb
      ),
      (
        v_uid, v_split_id, 4, 'Lower B + Abs', 'Glutes, quads, hamstrings & core',
        '[
          {"exercise_name":"Goblet Squat","target_sets":3,"target_reps_min":10,"target_reps_max":10,"rest_seconds":120,"notes":"Upright torso."},
          {"exercise_name":"Leg Curl","target_sets":3,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Keep hips down."},
          {"exercise_name":"Hip Thrust Machine","target_sets":3,"target_reps_min":12,"target_reps_max":12,"rest_seconds":90,"notes":"Glute lockout."},
          {"exercise_name":"Leg Extension","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Controlled tempo."},
          {"exercise_name":"Calf Raises","target_sets":3,"target_reps_min":15,"target_reps_max":15,"rest_seconds":60,"notes":"Full stretch."},
          {"exercise_name":"Cable Crunches","target_sets":3,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Flex spine."},
          {"exercise_name":"Reverse Crunches","target_sets":2,"target_reps_min":12,"target_reps_max":12,"rest_seconds":60,"notes":"Control lowering."}
        ]'::jsonb
      )
    ON CONFLICT (split_id, sequence_order) DO NOTHING;
  END IF;

  RETURN jsonb_build_object('bootstrapped', TRUE, 'user_id', v_uid, 'split_id', v_split_id);
END;
$$;

REVOKE ALL ON FUNCTION public.gym_bootstrap_user_defaults(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gym_bootstrap_user_defaults(UUID) TO authenticated, service_role;

-- ============================================================================
-- TABLE & VIEW GRANTS FOR `authenticated` & `service_role`
-- Required in PostgreSQL alongside Row-Level Security (RLS) policies
-- ============================================================================

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

GRANT SELECT, INSERT, UPDATE ON TABLE public.gym_profiles TO authenticated;
GRANT SELECT ON TABLE public.gym_exercises TO authenticated;
GRANT SELECT, INSERT ON TABLE public.gym_food_databank TO authenticated;
GRANT SELECT ON TABLE public.gym_user_daily_summary TO authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.gym_goals,
  public.gym_saved_foods,
  public.gym_nutrition_logs,
  public.gym_splits,
  public.gym_workouts,
  public.gym_attendance,
  public.gym_sets,
  public.gym_body_metrics,
  public.gym_wellness_logs
TO authenticated;

GRANT ALL PRIVILEGES ON TABLE
  public.gym_profiles,
  public.gym_goals,
  public.gym_saved_foods,
  public.gym_food_databank,
  public.gym_nutrition_logs,
  public.gym_splits,
  public.gym_workouts,
  public.gym_exercises,
  public.gym_attendance,
  public.gym_sets,
  public.gym_body_metrics,
  public.gym_wellness_logs,
  public.gym_user_daily_summary
TO service_role;

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES FOR ALL `gym_*` TABLES
-- ============================================================================

ALTER TABLE public.gym_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_saved_foods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_nutrition_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_workouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_body_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_wellness_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_food_databank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gym_exercises ENABLE ROW LEVEL SECURITY;

-- gym_profiles: 2-user read visibility for profile switcher; strictly own row writes
DROP POLICY IF EXISTS gym_profiles_select_authenticated ON public.gym_profiles;
CREATE POLICY gym_profiles_select_authenticated
  ON public.gym_profiles FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS gym_profiles_insert_own ON public.gym_profiles;
CREATE POLICY gym_profiles_insert_own
  ON public.gym_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS gym_profiles_update_own ON public.gym_profiles;
CREATE POLICY gym_profiles_update_own
  ON public.gym_profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Shared catalogs (authenticated read; authenticated users can add custom master foods)
DROP POLICY IF EXISTS gym_food_databank_select_authenticated ON public.gym_food_databank;
CREATE POLICY gym_food_databank_select_authenticated
  ON public.gym_food_databank FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS gym_food_databank_insert_authenticated ON public.gym_food_databank;
CREATE POLICY gym_food_databank_insert_authenticated
  ON public.gym_food_databank FOR INSERT
  TO authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS gym_exercises_select_authenticated ON public.gym_exercises;
CREATE POLICY gym_exercises_select_authenticated
  ON public.gym_exercises FOR SELECT
  TO authenticated
  USING (true);

-- Strict per-user ownership on all personal tracking tables
DROP POLICY IF EXISTS gym_goals_owner_all ON public.gym_goals;
CREATE POLICY gym_goals_owner_all
  ON public.gym_goals FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_saved_foods_owner_all ON public.gym_saved_foods;
DROP POLICY IF EXISTS gym_saved_foods_select_authenticated ON public.gym_saved_foods;
CREATE POLICY gym_saved_foods_select_authenticated
  ON public.gym_saved_foods FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS gym_saved_foods_insert_own ON public.gym_saved_foods;
CREATE POLICY gym_saved_foods_insert_own
  ON public.gym_saved_foods FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_saved_foods_update_own ON public.gym_saved_foods;
CREATE POLICY gym_saved_foods_update_own
  ON public.gym_saved_foods FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_saved_foods_delete_own ON public.gym_saved_foods;
CREATE POLICY gym_saved_foods_delete_own
  ON public.gym_saved_foods FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_nutrition_logs_owner_all ON public.gym_nutrition_logs;
CREATE POLICY gym_nutrition_logs_owner_all
  ON public.gym_nutrition_logs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_splits_owner_all ON public.gym_splits;
CREATE POLICY gym_splits_owner_all
  ON public.gym_splits FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_workouts_owner_all ON public.gym_workouts;
CREATE POLICY gym_workouts_owner_all
  ON public.gym_workouts FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_attendance_owner_all ON public.gym_attendance;
CREATE POLICY gym_attendance_owner_all
  ON public.gym_attendance FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_sets_owner_all ON public.gym_sets;
CREATE POLICY gym_sets_owner_all
  ON public.gym_sets FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_body_metrics_owner_all ON public.gym_body_metrics;
CREATE POLICY gym_body_metrics_owner_all
  ON public.gym_body_metrics FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS gym_wellness_logs_owner_all ON public.gym_wellness_logs;
CREATE POLICY gym_wellness_logs_owner_all
  ON public.gym_wellness_logs FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ============================================================================
-- SUPABASE STORAGE: `gym-media` BUCKET & STORAGE RLS POLICIES
-- Paths:
--   - {user_id}/meals/...      (meal photos)
--   - {user_id}/progress/...   (progress photos)
--   - exercises/...            (shared exercise images & animated GIFs)
-- ============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'gym-media',
  'gym-media',
  FALSE,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
  SET public = EXCLUDED.public,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Shared exercise GIFs/images (`exercises/...`): any authenticated user can read
DROP POLICY IF EXISTS gym_media_exercises_select_authenticated ON storage.objects;
CREATE POLICY gym_media_exercises_select_authenticated
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = 'exercises'
  );

-- Personal folders (`{user_id}/meals/...`, `{user_id}/progress/...`): owner only
DROP POLICY IF EXISTS gym_media_user_select_own ON storage.objects;
CREATE POLICY gym_media_user_select_own
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS gym_media_user_insert_own ON storage.objects;
CREATE POLICY gym_media_user_insert_own
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
    AND (storage.foldername(name))[2] IN ('meals', 'progress', 'avatar')
  );

DROP POLICY IF EXISTS gym_media_user_update_own ON storage.objects;
CREATE POLICY gym_media_user_update_own
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS gym_media_user_delete_own ON storage.objects;
CREATE POLICY gym_media_user_delete_own
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'gym-media'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
