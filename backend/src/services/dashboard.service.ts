import type {
  ExerciseSetLogRow,
  RequestAuthContext,
} from '../types/domain.types';
import { calculateDailyCaloriesBurnt } from '../utils/caloriesBurnt';
import { resolveExerciseSync } from './exercise.service';
import { getMeasurementsForDashboard } from './measurements.service';
import { getDailyNutrition } from './nutrition.service';
import { getSupabaseForUser } from './supabase.service';
import { getDashboardWellness } from './wellness.service';
import { getLatestSetsMapForExercises } from './workout.service';
import {
  getAttendanceHeatmap,
  getScheduleStateForDate,
} from './workoutScheduler';

export async function getDashboardSummary(
  auth: RequestAuthContext,
  date: string,
  heatmapEndDate: string = date,
) {
  const supabase = getSupabaseForUser(auth.accessToken);
  const [nutrition, schedule, measurements, heatmap, wellness, loggedSetsRes] =
    await Promise.all([
      getDailyNutrition(auth, date),
      getScheduleStateForDate(auth, date),
      getMeasurementsForDashboard(auth, date),
      getAttendanceHeatmap(auth, heatmapEndDate, 200),
      getDashboardWellness(auth, date),
      supabase
        .from('gym_sets')
        .select('*')
        .eq('user_id', auth.userId)
        .eq('log_date', date)
        .order('created_at', { ascending: true })
        .returns<ExerciseSetLogRow[]>(),
    ]);

  const exerciseNames = schedule.scheduledTemplate.exercises.map(
    (ex) => ex.exercise_name,
  );
  const latestSetsMap = await getLatestSetsMapForExercises(
    auth,
    exerciseNames,
    date,
  );

  const enrichedExercises = schedule.scheduledTemplate.exercises.map((ex) => ({
    ...ex,
    lastPerformance: latestSetsMap.get(ex.exercise_name) ?? null,
  }));

  const bodyRef = measurements.latest ?? measurements.baseline;
  const caloriesBurnt = calculateDailyCaloriesBurnt({
    bodyWeightKg: bodyRef?.weight_kg != null ? Number(bodyRef.weight_kg) : null,
    heightCm: bodyRef?.height_cm != null ? Number(bodyRef.height_cm) : null,
    sex: bodyRef?.sex ?? null,
    stepsCount: wellness.stepsCount,
    dailyStepsTarget: nutrition.goals?.daily_steps_target ?? 6000,
    loggedSets: loggedSetsRes.error ? [] : (loggedSetsRes.data ?? []),
    scheduledExercises: enrichedExercises,
    checkinStatus: schedule.checkin.status,
    visitedGym: schedule.checkin.visited_gym,
    resolveExercise: resolveExerciseSync,
  });

  return {
    date,
    nutrition: {
      goals: nutrition.goals,
      totals: nutrition.totals,
      logsCount: nutrition.logs.length,
    },
    workout: {
      activeSplit: {
        id: schedule.activeSplit.id,
        name: schedule.activeSplit.name,
        days_per_week: schedule.activeSplit.days_per_week,
        last_completed_sequence_order:
          schedule.activeSplit.last_completed_sequence_order,
      },
      checkin: schedule.checkin,
      scheduledTemplate: {
        ...schedule.scheduledTemplate,
        exercises: enrichedExercises,
      },
      nextTemplate: {
        id: schedule.nextTemplate.id,
        sequence_order: schedule.nextTemplate.sequence_order,
        day_name: schedule.nextTemplate.day_name,
        focus: schedule.nextTemplate.focus,
      },
      heatmap,
    },
    measurements,
    wellness,
    activity: {
      caloriesBurnt,
    },
  };
}
