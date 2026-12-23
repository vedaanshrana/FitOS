-- Migration: Prevent gym_bootstrap_user_defaults from inserting a fresh default
-- row into gym_goals every new day, and remove any untouched daily bootstrap
-- rows that overrode user-customized targets.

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

  -- Only seed starter goals once when the user has zero rows in gym_goals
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

-- Remove untouched daily bootstrap rows whenever the user already has customized goals
DELETE FROM public.gym_goals g
WHERE g.notes = 'Default body-recomposition baseline.'
  AND g.protein_g = 150
  AND g.carbs_g = 290
  AND g.fats_g = 70
  AND g.water_ml = 3000
  AND g.omega3_mg = 1000
  AND g.daily_steps_target = 6000
  AND g.calorie_deficit = 400
  AND EXISTS (
    SELECT 1
    FROM public.gym_goals custom
    WHERE custom.user_id = g.user_id
      AND custom.id <> g.id
      AND (
        custom.notes IS DISTINCT FROM 'Default body-recomposition baseline.'
        OR custom.protein_g <> 150
        OR custom.carbs_g <> 290
        OR custom.fats_g <> 70
        OR custom.water_ml <> 3000
        OR custom.omega3_mg <> 1000
        OR custom.daily_steps_target <> 6000
        OR custom.calorie_deficit <> 400
      )
  );
