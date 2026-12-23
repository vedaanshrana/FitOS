-- Migration: Add dietary fiber tracking to goals, saved foods, nutrition logs, and daily summary view.
-- Safe to run multiple times (idempotent).

ALTER TABLE public.gym_goals
  ADD COLUMN IF NOT EXISTS fiber_g NUMERIC(6, 2) CHECK (fiber_g >= 0);

-- Auto-populate fiber target for existing goals using (calories / 1000) * 14
UPDATE public.gym_goals
SET fiber_g = ROUND(((calories::NUMERIC / 1000.0) * 14.0), 1)
WHERE fiber_g IS NULL;

ALTER TABLE public.gym_saved_foods
  ADD COLUMN IF NOT EXISTS fiber_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fiber_g >= 0);

ALTER TABLE public.gym_nutrition_logs
  ADD COLUMN IF NOT EXISTS fiber_g NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (fiber_g >= 0);

-- Backfill fiber_g on previously logged databank meals from gym_food_databank.fibre_per_100g
UPDATE public.gym_nutrition_logs AS l
SET fiber_g = ROUND(
  ((COALESCE(l.quantity_grams, f.default_serving_grams) / 100.0) * f.fibre_per_100g)::NUMERIC,
  2
)
FROM public.gym_food_databank AS f
WHERE l.food_code = f.food_code
  AND COALESCE(l.fiber_g, 0) = 0
  AND f.fibre_per_100g > 0;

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

GRANT SELECT ON TABLE public.gym_user_daily_summary TO authenticated;
GRANT ALL PRIVILEGES ON TABLE public.gym_user_daily_summary TO service_role;
