import masterExercises from '../data/master_exercises.json';
import masterFoodDatabank from '../data/master_food_databank.json';
import { getSupabaseAdmin } from '../services/supabase.service';
import type {
  BodyMeasurementInput,
  MasterExerciseItem,
  MasterFoodDatabankItem,
  SavedFoodInput,
  UserGoalInput,
  WorkoutTemplateInput,
} from '../types/domain.types';

const BASELINE_DATE = '2026-12-14';

const INITIAL_USER_GOAL: UserGoalInput = {
  effective_from_date: BASELINE_DATE,
  bmr_calories: 1845,
  activity_factor: 1.55,
  activity_mode: 'auto',
  maintenance_calories: 2860,
  calorie_deficit: 460,
  calories: 2400,
  protein_g: 150,
  carbs_g: 290,
  fats_g: 70,
  water_ml: 3000,
  omega3_mg: 1000,
  vitamins_json: {
    vitamin_a_mcg: 900,
    vitamin_b_complex_mg: 50,
    vitamin_c_mg: 90,
    vitamin_d_iu: 600,
    vitamin_k_mcg: 120,
  },
  minerals_json: {
    iron_mg: 8,
    magnesium_mg: 400,
    zinc_mg: 11,
    calcium_mg: 1000,
    potassium_mg: 3400,
  },
  daily_steps_target: 6000,
  daily_sleep_target_hours: 8,
  notes: 'Initial body-recomposition baseline from 6-month transformation plan.',
};

const INITIAL_SAVED_FOODS: SavedFoodInput[] = [
  {
    name: 'Whole Egg (Boiled / Omelette)',
    serving_label: '1 large egg (50 g)',
    category: 'general',
    is_vegetarian: false,
    calories: 72,
    protein_g: 6.3,
    carbs_g: 0.4,
    fats_g: 4.8,
    water_ml: 38,
    omega3_mg: 40,
    vitamins_json: { vitamin_a_mcg: 80, vitamin_b_complex_mg: 1.2, vitamin_d_iu: 44, vitamin_k_mcg: 0.2 },
    minerals_json: { iron_mg: 0.9, zinc_mg: 0.6, calcium_mg: 28, potassium_mg: 69 },
  },
  {
    name: 'Chicken Breast (Cooked)',
    serving_label: '100 g cooked',
    category: 'home',
    is_vegetarian: false,
    calories: 165,
    protein_g: 31,
    carbs_g: 0,
    fats_g: 3.6,
    water_ml: 65,
    omega3_mg: 30,
    vitamins_json: { vitamin_b_complex_mg: 14 },
    minerals_json: { iron_mg: 1, magnesium_mg: 29, zinc_mg: 1, potassium_mg: 256 },
  },
  {
    name: 'Toned Milk',
    serving_label: '250 ml glass',
    category: 'general',
    is_vegetarian: true,
    calories: 150,
    protein_g: 7.5,
    carbs_g: 12,
    fats_g: 7.5,
    water_ml: 220,
    omega3_mg: 10,
    vitamins_json: { vitamin_a_mcg: 110, vitamin_b_complex_mg: 1.5, vitamin_d_iu: 100 },
    minerals_json: { calcium_mg: 300, potassium_mg: 350, magnesium_mg: 27, zinc_mg: 1 },
  },
  {
    name: 'Curd / Plain Dahi',
    serving_label: '200 g bowl',
    category: 'general',
    is_vegetarian: true,
    calories: 120,
    protein_g: 7,
    carbs_g: 9,
    fats_g: 6,
    water_ml: 170,
    omega3_mg: 10,
    vitamins_json: { vitamin_b_complex_mg: 1.1 },
    minerals_json: { calcium_mg: 240, potassium_mg: 280, zinc_mg: 1.1 },
  },
  {
    name: 'Soy Chunks (Dry Weight)',
    serving_label: '50 g dry',
    category: 'general',
    is_vegetarian: true,
    calories: 172,
    protein_g: 26,
    carbs_g: 16.5,
    fats_g: 0.3,
    water_ml: 0,
    omega3_mg: 20,
    vitamins_json: { vitamin_b_complex_mg: 2.1, vitamin_k_mcg: 18 },
    minerals_json: { iron_mg: 10, calcium_mg: 175, magnesium_mg: 140, potassium_mg: 880, zinc_mg: 2.4 },
  },
  {
    name: 'Whey Protein Concentrate',
    serving_label: '1 scoop (30 g)',
    category: 'supplement',
    is_vegetarian: true,
    calories: 120,
    protein_g: 24,
    carbs_g: 3,
    fats_g: 1.5,
    water_ml: 0,
    omega3_mg: 0,
    vitamins_json: {},
    minerals_json: { calcium_mg: 130, potassium_mg: 160 },
  },
  {
    name: 'Hostel Dal (Cooked)',
    serving_label: '1 bowl (200 g)',
    category: 'hostel',
    is_vegetarian: true,
    calories: 180,
    protein_g: 9,
    carbs_g: 24,
    fats_g: 5,
    water_ml: 140,
    omega3_mg: 15,
    vitamins_json: { vitamin_b_complex_mg: 0.9 },
    minerals_json: { iron_mg: 2.4, magnesium_mg: 42, potassium_mg: 360, zinc_mg: 1.1 },
  },
  {
    name: 'Whole Wheat Roti',
    serving_label: '1 medium roti (35 g)',
    category: 'hostel',
    is_vegetarian: true,
    calories: 95,
    protein_g: 3,
    carbs_g: 18,
    fats_g: 1,
    water_ml: 10,
    omega3_mg: 0,
    vitamins_json: { vitamin_b_complex_mg: 0.8 },
    minerals_json: { iron_mg: 1.1, magnesium_mg: 32, potassium_mg: 90 },
  },
  {
    name: 'Roasted Chana',
    serving_label: '50 g handful',
    category: 'hostel',
    is_vegetarian: true,
    calories: 180,
    protein_g: 10,
    carbs_g: 29,
    fats_g: 2.5,
    water_ml: 0,
    omega3_mg: 15,
    vitamins_json: { vitamin_b_complex_mg: 1.2 },
    minerals_json: { iron_mg: 2.9, magnesium_mg: 65, zinc_mg: 1.5, potassium_mg: 420 },
  },
  {
    name: 'Paneer (Low-Fat / Standard)',
    serving_label: '100 g',
    category: 'general',
    is_vegetarian: true,
    calories: 265,
    protein_g: 18,
    carbs_g: 3.5,
    fats_g: 20,
    water_ml: 50,
    omega3_mg: 25,
    vitamins_json: { vitamin_a_mcg: 190, vitamin_b_complex_mg: 1.2 },
    minerals_json: { calcium_mg: 480, zinc_mg: 2.2, potassium_mg: 100 },
  },
  {
    name: 'Steamed Rice',
    serving_label: '150 g cooked',
    category: 'hostel',
    is_vegetarian: true,
    calories: 195,
    protein_g: 4,
    carbs_g: 42,
    fats_g: 0.4,
    water_ml: 100,
    omega3_mg: 0,
    vitamins_json: { vitamin_b_complex_mg: 0.6 },
    minerals_json: { magnesium_mg: 18, potassium_mg: 55 },
  },
  {
    name: 'Banana',
    serving_label: '1 medium (118 g)',
    category: 'general',
    is_vegetarian: true,
    calories: 105,
    protein_g: 1.3,
    carbs_g: 27,
    fats_g: 0.4,
    water_ml: 88,
    omega3_mg: 0,
    vitamins_json: { vitamin_b_complex_mg: 0.5, vitamin_c_mg: 10 },
    minerals_json: { potassium_mg: 422, magnesium_mg: 32 },
  },
];

const UPPER_LOWER_SPLIT = {
  name: '4-Day Upper / Lower Split',
  description:
    'Beginner-friendly 4-day body recomposition split emphasizing shoulders, back, arms, abs, and legs.',
  days_per_week: 4,
  last_completed_sequence_order: 0,
  is_active: true,
};

const UPPER_LOWER_TEMPLATES: WorkoutTemplateInput[] = [
  {
    sequence_order: 1,
    day_name: 'Upper A',
    focus: 'Shoulders, chest, and general upper-body strength',
    exercises: [
      {
        exercise_name: 'Machine Chest Press',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Controlled eccentric; stop with 2-3 reps in reserve.',
      },
      {
        exercise_name: 'Seated Shoulder Press',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Keep core braced and avoid lower-back arching.',
      },
      {
        exercise_name: 'Lat Pulldown',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Pull elbows down toward ribs; full stretch at top.',
      },
      {
        exercise_name: 'Dumbbell Lateral Raises',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 15,
        rest_seconds: 60,
        notes: 'Lead with elbows; avoid swinging torso.',
      },
      {
        exercise_name: 'Cable Triceps Pushdown',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Keep elbows pinned by sides.',
      },
      {
        exercise_name: 'Dumbbell Biceps Curls',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Full range of motion without shoulder swing.',
      },
    ],
  },
  {
    sequence_order: 2,
    day_name: 'Lower A + Abs',
    focus: 'Legs, hamstrings, calves, and core stability',
    exercises: [
      {
        exercise_name: 'Leg Press',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 120,
        notes: 'Keep lower back flat against pad; do not lock knees.',
      },
      {
        exercise_name: 'Dumbbell Romanian Deadlift',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 10,
        rest_seconds: 120,
        notes: 'Hinge at hips with soft knees; feel hamstring stretch.',
      },
      {
        exercise_name: 'Leg Extension',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Brief pause at peak quad contraction.',
      },
      {
        exercise_name: 'Seated Leg Curl',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Controlled 2-second return.',
      },
      {
        exercise_name: 'Standing Calf Raises',
        target_sets: 3,
        target_reps_min: 15,
        target_reps_max: 15,
        rest_seconds: 60,
        notes: 'Full stretch at bottom and 1-second squeeze at top.',
      },
      {
        exercise_name: 'Plank',
        target_sets: 3,
        target_reps_min: 30,
        target_reps_max: 30,
        rest_seconds: 60,
        notes: 'Hold 30 seconds per set with glutes and abs braced.',
      },
      {
        exercise_name: 'Dead Bugs',
        target_sets: 2,
        target_reps_min: 10,
        target_reps_max: 10,
        rest_seconds: 60,
        notes: '10 reps per side; keep lower back pressed into floor.',
      },
    ],
  },
  {
    sequence_order: 3,
    day_name: 'Upper B',
    focus: 'Back width, shoulders, biceps, and forearms',
    exercises: [
      {
        exercise_name: 'Lat Pulldown',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Focus on scapular depression and smooth tempo.',
      },
      {
        exercise_name: 'Seated Cable Row',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Squeeze shoulder blades together without leaning back excessively.',
      },
      {
        exercise_name: 'Incline Dumbbell Chest Press',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 10,
        rest_seconds: 90,
        notes: '30-degree bench angle for upper chest.',
      },
      {
        exercise_name: 'Cable Lateral Raises',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 15,
        rest_seconds: 60,
        notes: 'Constant tension from bottom through shoulder height.',
      },
      {
        exercise_name: 'Hammer Curls',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Neutral grip targeting brachialis and forearms.',
      },
      {
        exercise_name: 'Overhead Cable Triceps Extension',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Full triceps long-head stretch behind head.',
      },
      {
        exercise_name: 'Reverse Wrist Curls',
        target_sets: 2,
        target_reps_min: 15,
        target_reps_max: 15,
        rest_seconds: 60,
        notes: 'Light weight for forearm extensors.',
      },
    ],
  },
  {
    sequence_order: 4,
    day_name: 'Lower B + Abs',
    focus: 'Balanced leg development and abdominal strength',
    exercises: [
      {
        exercise_name: 'Goblet Squat',
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 10,
        rest_seconds: 120,
        notes: 'Upright torso; knees track in line with toes.',
      },
      {
        exercise_name: 'Leg Curl',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Keep hips pressed down on bench.',
      },
      {
        exercise_name: 'Hip Thrust Machine',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: 'Lock out with glutes; avoid lumbar hyperextension.',
      },
      {
        exercise_name: 'Leg Extension',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Smooth tempo; stop 2-3 reps short of failure.',
      },
      {
        exercise_name: 'Calf Raises',
        target_sets: 3,
        target_reps_min: 15,
        target_reps_max: 15,
        rest_seconds: 60,
        notes: 'Pause in stretched position at bottom.',
      },
      {
        exercise_name: 'Cable Crunches',
        target_sets: 3,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Flex spine toward pelvis rather than hinging at hips.',
      },
      {
        exercise_name: 'Reverse Crunches',
        target_sets: 2,
        target_reps_min: 12,
        target_reps_max: 12,
        rest_seconds: 60,
        notes: 'Curl pelvis off bench with slow lowering phase.',
      },
    ],
  },
];

const INITIAL_BODY_MEASUREMENT: BodyMeasurementInput = {
  measured_date: BASELINE_DATE,
  sex: 'male',
  age_years: 25,
  weight_kg: 84.0,
  height_cm: 180.0,
  neck_cm: null,
  waist_navel_cm: 91.44,
  waist_navel_inches: 36.0,
  hip_cm: null,
  hip_inches: null,
  waist_inches: 39.7,
  body_fat_pct: null,
  notes: 'Initial baseline measurement from 6-month transformation plan.',
};

interface SeedUserSpec {
  email: string;
  password: string;
  displayName: string;
  role: 'primary' | 'partner';
}

async function resolveTargetUsers(): Promise<
  Array<{ id: string; email: string; displayName: string; role: 'primary' | 'partner' | 'member' }>
> {
  const supabase = getSupabaseAdmin();
  const specs: SeedUserSpec[] = [];

  if (process.env.SEED_USER_EMAIL_1 && process.env.SEED_USER_PASSWORD_1) {
    specs.push({
      email: process.env.SEED_USER_EMAIL_1.trim().toLowerCase(),
      password: process.env.SEED_USER_PASSWORD_1,
      displayName: process.env.SEED_USER_NAME_1?.trim() || 'Athlete 1',
      role: 'primary',
    });
  }
  if (process.env.SEED_USER_EMAIL_2 && process.env.SEED_USER_PASSWORD_2) {
    specs.push({
      email: process.env.SEED_USER_EMAIL_2.trim().toLowerCase(),
      password: process.env.SEED_USER_PASSWORD_2,
      displayName: process.env.SEED_USER_NAME_2?.trim() || 'Athlete 2',
      role: 'partner',
    });
  }

  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 10,
  });
  if (listErr) throw listErr;

  const existingByEmail = new Map(
    (listData?.users ?? [])
      .filter((u) => Boolean(u.email))
      .map((u) => [u.email!.toLowerCase(), u]),
  );

  const resolved: Array<{
    id: string;
    email: string;
    displayName: string;
    role: 'primary' | 'partner' | 'member';
  }> = [];

  for (const spec of specs) {
    const existing = existingByEmail.get(spec.email);
    if (existing) {
      resolved.push({
        id: existing.id,
        email: spec.email,
        displayName: spec.displayName,
        role: spec.role,
      });
      continue;
    }

    const { data: created, error: createErr } =
      await supabase.auth.admin.createUser({
        email: spec.email,
        password: spec.password,
        email_confirm: true,
        user_metadata: {
          display_name: spec.displayName,
          role: spec.role,
        },
      });
    if (createErr || !created.user) {
      throw createErr ?? new Error(`Failed to create seed user ${spec.email}`);
    }

    resolved.push({
      id: created.user.id,
      email: spec.email,
      displayName: spec.displayName,
      role: spec.role,
    });
  }

  if (resolved.length === 0) {
    for (const user of (listData?.users ?? []).slice(0, 2)) {
      resolved.push({
        id: user.id,
        email: user.email ?? '',
        displayName:
          (user.user_metadata?.display_name as string | undefined) ||
          (user.email?.split('@')[0] ?? 'Athlete'),
        role: 'member',
      });
    }
  }

  return resolved;
}

async function seedForUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: 'primary' | 'partner' | 'member';
}): Promise<void> {
  const supabase = getSupabaseAdmin();

  console.log(`[Seed] Upserting gym_profiles for ${user.email} (${user.id})...`);
  const { error: profileErr } = await supabase
    .from('gym_profiles')
    .upsert(
      {
        id: user.id,
        email: user.email,
        display_name: user.displayName,
        role: user.role,
      },
      { onConflict: 'id' },
    );
  if (profileErr) throw profileErr;

  const { error: goalError } = await supabase
    .from('gym_goals')
    .upsert(
      { user_id: user.id, ...INITIAL_USER_GOAL },
      { onConflict: 'user_id,effective_from_date' },
    );
  if (goalError) throw goalError;

  const savedFoodsWithUser = INITIAL_SAVED_FOODS.map((food) => ({
    user_id: user.id,
    ...food,
  }));
  const { error: foodsError } = await supabase
    .from('gym_saved_foods')
    .upsert(savedFoodsWithUser, { onConflict: 'user_id,name' });
  if (foodsError) throw foodsError;

  const { error: deactivateError } = await supabase
    .from('gym_splits')
    .update({ is_active: false })
    .eq('user_id', user.id)
    .eq('is_active', true)
    .neq('name', UPPER_LOWER_SPLIT.name);
  if (deactivateError) throw deactivateError;

  const { data: splitRow, error: splitError } = await supabase
    .from('gym_splits')
    .upsert(
      { user_id: user.id, ...UPPER_LOWER_SPLIT },
      { onConflict: 'user_id,name' },
    )
    .select('id')
    .single();
  if (splitError || !splitRow) {
    throw splitError ?? new Error('Failed to upsert gym_splits');
  }

  const templatesWithSplitId = UPPER_LOWER_TEMPLATES.map((template) => ({
    user_id: user.id,
    split_id: splitRow.id,
    ...template,
  }));
  const { error: templatesError } = await supabase
    .from('gym_workouts')
    .upsert(templatesWithSplitId, { onConflict: 'split_id,sequence_order' });
  if (templatesError) throw templatesError;

  if (user.role === 'primary') {
    const { error: measurementError } = await supabase
      .from('gym_body_metrics')
      .upsert(
        { user_id: user.id, ...INITIAL_BODY_MEASUREMENT },
        { onConflict: 'user_id,measured_date' },
      );
    if (measurementError) throw measurementError;
  }
}

async function seedDatabase(): Promise<void> {
  const supabase = getSupabaseAdmin();
  const BATCH_SIZE = 200;

  const databankItems = masterFoodDatabank as MasterFoodDatabankItem[];
  console.log(
    `[Seed] Seeding ${databankItems.length} shared gym_food_databank items...`,
  );
  for (let i = 0; i < databankItems.length; i += BATCH_SIZE) {
    const batch = databankItems.slice(i, i + BATCH_SIZE);
    const { error: databankError } = await supabase
      .from('gym_food_databank')
      .upsert(batch, { onConflict: 'food_code' });
    if (databankError) throw databankError;
  }

  const exerciseItems = masterExercises as MasterExerciseItem[];
  console.log(
    `[Seed] Seeding ${exerciseItems.length} shared gym_exercises items...`,
  );
  for (let i = 0; i < exerciseItems.length; i += BATCH_SIZE) {
    const batch = exerciseItems.slice(i, i + BATCH_SIZE);
    const { error: exerciseError } = await supabase
      .from('gym_exercises')
      .upsert(batch, { onConflict: 'exercise_code' });
    if (exerciseError) throw exerciseError;
  }

  const users = await resolveTargetUsers();
  if (users.length === 0) {
    console.log(
      '[Seed] No auth.users found and no SEED_USER_EMAIL_1/2 set. Shared catalogs seeded; per-user defaults will auto-bootstrap on first login.',
    );
  } else {
    for (const user of users) {
      await seedForUser(user);
    }
  }

  console.log('[Seed] Database seed completed successfully.');
}

seedDatabase().catch((error: unknown) => {
  console.error('[Seed] Failed to seed database:', error);
  process.exitCode = 1;
});
