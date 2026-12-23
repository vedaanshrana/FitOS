import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  Plus,
  RefreshCw,
  RotateCcw,
  Wheat,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AttendanceHeatmap } from "../components/AttendanceHeatmap";
import { BentoCard } from "../components/BentoCard";
import { DateSwitcherHeader } from "../components/DateSwitcherHeader";
import { ExerciseDetailDialog } from "../components/ExerciseDetailDialog";
import { MuscleBodyDiagram } from "../components/MuscleBodyDiagram";
import { ProgressBar } from "../components/ProgressBar";
import { ProgressRing } from "../components/ProgressRing";
import { ToastRegion, type ToastMessage } from "../components/ToastRegion";
import { useAuth } from "../contexts/AuthContext";
import { api, ApiClientError } from "../services/api";
import type {
  AnatomyMuscleKey,
  DashboardSummary,
  MasterExerciseItem,
  MuscleStatusResponse,
  NavTab,
} from "../types/fitness.types";
import { computeAutoFiberTarget } from "../utils/bodyComposition";
import { getTodayIsoDate, shiftMonthsIso } from "../utils/date";

interface DashboardProps {
  onNavigate: (tab: NavTab) => void;
  onOpenMuscleLibrary?: (muscle: AnatomyMuscleKey | null) => void;
}

const DEFAULT_GOALS = {
  calories: 2400,
  protein_g: 150,
  carbs_g: 290,
  fats_g: 70,
  fiber_g: 33.6,
  water_ml: 3000,
  omega3_mg: 1000,
  daily_steps_target: 6000,
  daily_sleep_target_hours: 8,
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
};

function formatDelta(
  current: number | null | undefined,
  baseline: number | null | undefined,
  unit: string,
): { text: string; bg: string; color: string } {
  if (current == null || baseline == null) {
    return {
      text: "Not logged",
      bg: "var(--bg-subtle)",
      color: "var(--text-muted)",
    };
  }
  const diff = Math.round((current - baseline) * 10) / 10;
  if (Math.abs(diff) < 0.05) {
    return {
      text: "Baseline",
      bg: "var(--bg-subtle)",
      color: "var(--text-secondary)",
    };
  }
  const sign = diff > 0 ? "+" : "";
  return {
    text: `${sign}${diff.toFixed(1)} ${unit}`,
    bg: diff < 0 ? "var(--positive-soft)" : "var(--warning-soft)",
    color: diff < 0 ? "var(--positive)" : "var(--warning)",
  };
}

export function Dashboard({ onNavigate, onOpenMuscleLibrary }: DashboardProps) {
  const { profile } = useAuth();
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoDate());
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getTodayIsoDate(),
  );
  const sixMonthsStartIso = shiftMonthsIso(todayIso, -6);
  const heatmapEndDate =
    selectedDate < sixMonthsStartIso ? selectedDate : todayIso;
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [muscleStatus, setMuscleStatus] = useState<MuscleStatusResponse | null>(
    null,
  );
  const [selectedMuscle, setSelectedMuscle] = useState<AnatomyMuscleKey | null>(
    null,
  );
  const [muscleExercises, setMuscleExercises] = useState<MasterExerciseItem[]>(
    [],
  );
  const [muscleExercisesTotal, setMuscleExercisesTotal] = useState<number>(0);
  const [muscleExercisesLoading, setMuscleExercisesLoading] =
    useState<boolean>(false);
  const [dialogExercise, setDialogExercise] =
    useState<MasterExerciseItem | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [checkinBusy, setCheckinBusy] = useState<boolean>(false);
  const [waterBusy, setWaterBusy] = useState<boolean>(false);
  const [showCustomWater, setShowCustomWater] = useState<boolean>(false);
  const [customWaterMl, setCustomWaterMl] = useState<string>("");
  const [sleepInput, setSleepInput] = useState<string>("");
  const [sleepBusy, setSleepBusy] = useState<boolean>(false);
  const [stepsInput, setStepsInput] = useState<string>("");
  const [stepsBusy, setStepsBusy] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    if (!selectedMuscle) {
      setMuscleExercises([]);
      setMuscleExercisesTotal(0);
      setMuscleExercisesLoading(false);
      return;
    }

    let cancelled = false;
    setMuscleExercisesLoading(true);
    api
      .searchExercises({
        target: selectedMuscle,
        limit: 4,
        offset: 0,
      })
      .then((res) => {
        if (cancelled) return;
        setMuscleExercises(res.items);
        setMuscleExercisesTotal(res.total);
      })
      .catch(() => {
        if (cancelled) return;
        setMuscleExercises([]);
        setMuscleExercisesTotal(0);
      })
      .finally(() => {
        if (!cancelled) {
          setMuscleExercisesLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMuscle]);

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      setToast({ id: `${Date.now()}`, text, tone });
    },
    [],
  );

  const loadDashboard = useCallback(
    async (date: string) => {
      const targetHeatmapEnd =
        date < shiftMonthsIso(todayIso, -6) ? date : todayIso;
      setLoading(true);
      setLoadError(null);
      try {
        const [data, muscles] = await Promise.all([
          api.getDashboard(date, targetHeatmapEnd),
          api.getMuscleStatus(date).catch(() => null),
        ]);
        setSummary(data);
        setSleepInput(
          data.wellness?.sleepHours != null
            ? String(data.wellness.sleepHours)
            : "",
        );
        setStepsInput(
          data.wellness?.stepsCount != null
            ? String(data.wellness.stepsCount)
            : "",
        );
        if (muscles) {
          setMuscleStatus(muscles);
        }
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError ? err.message : "Unable to reach API";
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [todayIso],
  );

  useEffect(() => {
    void loadDashboard(selectedDate);
  }, [selectedDate, loadDashboard]);

  useEffect(() => {
    const syncDay = () => {
      const next = getTodayIsoDate();
      setTodayIso((prev) => {
        if (prev === next) return prev;
        setSelectedDate((sel) => (sel === prev ? next : sel));
        return next;
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        syncDay();
      }
    };
    const timer = window.setInterval(syncDay, 60_000);
    window.addEventListener("focus", syncDay);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncDay);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const handleGymCheckin = async (visitedGym: boolean) => {
    if (checkinBusy) return;
    setCheckinBusy(true);
    try {
      const res = await api.checkinGym({
        date: selectedDate,
        visited_gym: visitedGym,
      });

      if (visitedGym) {
        showToast(`${res.assignedTemplate.day_name} completed`, "success");
      } else {
        showToast(
          `${res.assignedTemplate.day_name} shifted to tomorrow`,
          "info",
        );
      }

      await loadDashboard(selectedDate);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to update gym check-in";
      showToast(msg, "error");
    } finally {
      setCheckinBusy(false);
    }
  };

  const handleResetCheckin = async () => {
    if (checkinBusy) return;
    setCheckinBusy(true);
    try {
      await api.resetGymCheckin(selectedDate);
      showToast("Attendance reset", "info");
      await loadDashboard(selectedDate);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to reset gym check-in";
      showToast(msg, "error");
    } finally {
      setCheckinBusy(false);
    }
  };

  const handleQuickWater = async (amountMl: number): Promise<boolean> => {
    if (waterBusy) return false;
    const cleanMl = Math.round(amountMl);
    if (!Number.isFinite(cleanMl) || cleanMl <= 0) {
      showToast("Enter a valid amount", "error");
      return false;
    }
    setWaterBusy(true);
    try {
      await api.logNutrition({
        log_date: selectedDate,
        meal_name: "Water",
        meal_slot: "hydration",
        water_ml: cleanMl,
        calories: 0,
        protein_g: 0,
        carbs_g: 0,
        fats_g: 0,
      });
      showToast(`+${cleanMl} ml water logged`, "success");
      await loadDashboard(selectedDate);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to log water intake";
      showToast(msg, "error");
      return false;
    } finally {
      setWaterBusy(false);
    }
  };

  const handleCustomWaterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = Number(customWaterMl);
    if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 10000) {
      showToast("Enter an amount between 1 and 10000 ml", "error");
      return;
    }
    const ok = await handleQuickWater(parsed);
    if (ok) {
      setCustomWaterMl("");
      setShowCustomWater(false);
    }
  };

  const handleSaveSleep = async (e: FormEvent) => {
    e.preventDefault();
    if (sleepBusy) return;
    const parsed = Number(sleepInput);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > 24 ||
      sleepInput.trim() === ""
    ) {
      showToast("Enter between (0 to 24 hrs)", "error");
      return;
    }
    setSleepBusy(true);
    try {
      await api.saveSleep({
        date: selectedDate,
        sleep_hours: parsed,
      });
      showToast(`Sleep saved`, "success");
      await loadDashboard(selectedDate);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save sleep log",
        "error",
      );
    } finally {
      setSleepBusy(false);
    }
  };

  const handleSaveSteps = async (e: FormEvent) => {
    e.preventDefault();
    if (stepsBusy) return;
    const parsed = Math.round(Number(stepsInput));
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > 200000 ||
      stepsInput.trim() === ""
    ) {
      showToast("Enter valid step count", "error");
      return;
    }
    setStepsBusy(true);
    try {
      await api.saveSteps({
        date: selectedDate,
        steps_count: parsed,
      });
      showToast("Steps saved", "success");
      await loadDashboard(selectedDate);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save steps log",
        "error",
      );
    } finally {
      setStepsBusy(false);
    }
  };

  const goals = summary?.nutrition.goals ?? DEFAULT_GOALS;
  const totals = summary?.nutrition.totals ?? {
    calories: 0,
    protein_g: 0,
    carbs_g: 0,
    fats_g: 0,
    fiber_g: 0,
    water_ml: 0,
    omega3_mg: 0,
    vitamins: {
      vitamin_a_mcg: 0,
      vitamin_b_complex_mg: 0,
      vitamin_c_mg: 0,
      vitamin_d_iu: 0,
      vitamin_k_mcg: 0,
    },
    minerals: {
      iron_mg: 0,
      magnesium_mg: 0,
      zinc_mg: 0,
      calcium_mg: 0,
      potassium_mg: 0,
    },
  };

  const remainingCalories = Math.max(
    0,
    Math.round(goals.calories - totals.calories),
  );
  const fiberTarget = goals.fiber_g ?? computeAutoFiberTarget(goals.calories);
  const fiberConsumed = totals.fiber_g ?? 0;
  const caloriesBurnt = summary?.activity?.caloriesBurnt ?? {
    total_kcal: 0,
    steps_kcal: 0,
    workout_kcal: 0,
    target_kcal: 250,
    steps_target_kcal: 250,
    workout_target_kcal: 0,
    estimated_workout_minutes: 0,
  };
  const checkinStatus = summary?.workout.checkin.status ?? "pending";
  const scheduled = summary?.workout.scheduledTemplate;
  const nextQueued = summary?.workout.nextTemplate;

  const latestMeasurement = summary?.measurements.latest ?? null;
  const baselineMeasurement =
    summary?.measurements.baseline ?? latestMeasurement;

  const weightValue = latestMeasurement?.weight_kg ?? null;
  const waistValue = latestMeasurement?.waist_navel_inches ?? null;
  const bellyValue = latestMeasurement?.waist_inches ?? null;
  const hipValue =
    latestMeasurement?.sex === "female"
      ? (latestMeasurement.hip_inches ?? null)
      : null;

  const weightDelta = formatDelta(
    weightValue,
    baselineMeasurement?.weight_kg ?? null,
    "kg",
  );
  const waistDelta = formatDelta(
    waistValue,
    baselineMeasurement?.waist_navel_inches ?? null,
    "in",
  );
  const bellyDelta = formatDelta(
    bellyValue,
    baselineMeasurement?.waist_inches ?? null,
    "in",
  );

  return (
    <div className="space-y-4">
      <DateSwitcherHeader
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={setSelectedDate}
      />

      {loadError && (
        <div
          role="status"
          style={{
            backgroundColor: "var(--warning-soft)",
            borderColor: "var(--hairline)",
            color: "var(--warning)",
          }}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] border px-4 py-3 text-[13px]"
        >
          <div className="flex min-w-0 items-center gap-2">
            <AlertCircle
              className="h-4 w-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <p className="min-w-0 font-medium">
              Previewing baseline targets ({loadError})
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboard(selectedDate)}
            className="btn-press inline-flex items-center gap-1.5 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <RefreshCw
              className="h-3.5 w-3.5"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Progress Card: Attendance Heatmap + Today's Session & Attendance Toggle */}
      <BentoCard title="Progress">
        <AttendanceHeatmap
          endDate={heatmapEndDate}
          entries={summary?.workout.heatmap ?? []}
        />

        <div className="surface-inset mt-3.5 h-[154px] rounded-[14px] p-3.5 sm:h-[152px] sm:p-4">
          {checkinStatus === "pending" ? (
            <div className="grid h-full grid-cols-[minmax(0,1fr)_122px] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_168px] sm:gap-4">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-muted)] sm:text-sm">
                  For Today
                </p>
                <h3 className="mt-0.5 truncate text-base font-bold leading-snug tracking-tight text-[var(--text-primary)] sm:text-lg">
                  {scheduled?.day_name ?? "Upper A"}
                </h3>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)] sm:text-sm">
                    {scheduled
                      ? `${scheduled.exercises.length} Exercises`
                      : "6 Exercises"}
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate("workout")}
                    aria-label="Open workout log"
                    className="btn-press inline-flex min-h-[28px] items-center gap-1 rounded-[7px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                  >
                    <Dumbbell
                      className="h-3 w-3"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Open</span>
                  </button>
                </div>

                <p className="mt-2 truncate text-[11px] font-medium text-[var(--text-muted)] sm:text-xs">
                  Tomorrow: {nextQueued?.day_name ?? "Lower A + Abs"}
                </p>
              </div>

              <div className="w-full space-y-1.5">
                <p className="whitespace-nowrap text-center text-[11px] font-medium text-[var(--text-muted)]">
                  Mark Gym Attendance
                </p>
                <button
                  type="button"
                  disabled={checkinBusy || loading}
                  onClick={() => void handleGymCheckin(true)}
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                    borderColor: "transparent",
                  }}
                  className="btn-press flex min-h-[38px] w-full items-center justify-center rounded-[11px] border px-3 text-[13px] font-semibold disabled:opacity-50 sm:min-h-[42px] sm:text-sm"
                >
                  Visited
                </button>

                <button
                  type="button"
                  disabled={checkinBusy || loading}
                  onClick={() => void handleGymCheckin(false)}
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                    borderColor: "var(--hairline-strong)",
                  }}
                  className="btn-press flex min-h-[38px] w-full items-center justify-center rounded-[11px] border px-3 text-[13px] font-semibold disabled:opacity-50 sm:min-h-[42px] sm:text-sm"
                >
                  Missed
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col justify-between gap-2">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2">
                  {checkinStatus === "completed" ? (
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 text-[var(--positive)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  ) : (
                    <Clock
                      className="h-5 w-5 shrink-0 text-[var(--warning)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                  <h3 className="truncate text-lg font-bold tracking-tight text-[var(--text-primary)] sm:text-xl">
                    {checkinStatus === "completed"
                      ? "Completed Today"
                      : "Shifted to tomorrow"}
                  </h3>
                </div>

                <p className="truncate text-xs font-medium text-[var(--text-secondary)] sm:text-sm">
                  Up next tomorrow:{" "}
                  {checkinStatus === "completed"
                    ? (nextQueued?.day_name ?? "Lower A + Abs")
                    : (nextQueued?.day_name ??
                      scheduled?.day_name ??
                      "Upper A")}
                </p>
              </div>

              <div className="flex items-end justify-end">
                <button
                  type="button"
                  disabled={checkinBusy || loading}
                  onClick={() => void handleResetCheckin()}
                  aria-label="Reset attendance selection"
                  className="btn-press inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)] disabled:opacity-50"
                >
                  <RotateCcw
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </BentoCard>

      {/* Nutrition Bento Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <BentoCard
          title="Calories and Macros"
          className="sm:col-span-2"
          action={
            <button
              type="button"
              onClick={() => onNavigate("nutrition")}
              className="btn-press inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <span>Log food</span>
              <ArrowUpRight
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          }
        >
          <div className="grid grid-cols-[136px_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[164px_minmax(0,1fr)] sm:gap-6">
            <div className="flex flex-col items-center">
              <ProgressRing
                value={totals.calories}
                max={goals.calories}
                label="Daily calorie progress and calories burnt"
                primaryText={`${Math.round(totals.calories)}`}
                secondaryText={`${remainingCalories} left`}
                innerValue={caloriesBurnt.total_kcal}
                innerMax={caloriesBurnt.target_kcal}
                innerColor="#EE6200"
                sizePx={136}
              />
              <div
                className="-mt-2 flex items-center justify-center gap-1 text-xs font-semibold tabular-nums"
                aria-label={`${Math.round(caloriesBurnt.total_kcal)} calories burnt`}
              >
                <Flame
                  className="h-4 w-4 shrink-0"
                  style={{ color: "#EE6200" }}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span style={{ color: "#EE6200" }}>
                  {Math.round(caloriesBurnt.total_kcal)}
                </span>
              </div>
            </div>

            <div className="min-w-0 space-y-3">
              <ProgressBar
                compact
                label="Protein"
                value={totals.protein_g}
                max={goals.protein_g}
                unit="g"
                fillColor="var(--accent)"
              />
              <ProgressBar
                compact
                label="Carbs"
                value={totals.carbs_g}
                max={goals.carbs_g}
                unit="g"
                fillColor="var(--text-secondary)"
              />
              <ProgressBar
                compact
                label="Fats"
                value={totals.fats_g}
                max={goals.fats_g}
                unit="g"
                fillColor="var(--text-muted)"
              />
            </div>
          </div>
        </BentoCard>

        {/* Expandable Micronutrients & Omega-3 Drawer */}
        <section className="surface-card order-1 min-w-0 sm:col-span-2">
          <details className="micro-drawer">
            <summary className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-3.5 text-[15px] font-semibold text-[var(--text-primary)] sm:px-5">
              <div className="flex items-center gap-2">
                <ChevronDown
                  className="drawer-chevron h-4 w-4 shrink-0 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Micronutrients</span>
              </div>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                vits, mins and omg-3
              </span>
            </summary>

            <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3.5 sm:px-5">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Vitamins and Omega-3
                  </p>
                  <ProgressBar
                    compact
                    label="Omega-3"
                    value={totals.omega3_mg}
                    max={goals.omega3_mg}
                    unit="mg"
                    fillColor="var(--accent)"
                  />
                  <ProgressBar
                    compact
                    label="Vitamin A"
                    value={totals.vitamins.vitamin_a_mcg}
                    max={goals.vitamins_json.vitamin_a_mcg}
                    unit="mcg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Vitamin B-Complex"
                    value={totals.vitamins.vitamin_b_complex_mg}
                    max={goals.vitamins_json.vitamin_b_complex_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Vitamin C"
                    value={totals.vitamins.vitamin_c_mg}
                    max={goals.vitamins_json.vitamin_c_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Vitamin D"
                    value={totals.vitamins.vitamin_d_iu}
                    max={goals.vitamins_json.vitamin_d_iu}
                    unit="IU"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Vitamin K"
                    value={totals.vitamins.vitamin_k_mcg}
                    max={goals.vitamins_json.vitamin_k_mcg}
                    unit="mcg"
                    fillColor="var(--text-secondary)"
                  />
                </div>

                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-[var(--text-muted)]">
                    Key minerals
                  </p>
                  <ProgressBar
                    compact
                    label="Iron"
                    value={totals.minerals.iron_mg}
                    max={goals.minerals_json.iron_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Magnesium"
                    value={totals.minerals.magnesium_mg}
                    max={goals.minerals_json.magnesium_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Zinc"
                    value={totals.minerals.zinc_mg}
                    max={goals.minerals_json.zinc_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Calcium"
                    value={totals.minerals.calcium_mg}
                    max={goals.minerals_json.calcium_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                  <ProgressBar
                    compact
                    label="Potassium"
                    value={totals.minerals.potassium_mg}
                    max={goals.minerals_json.potassium_mg}
                    unit="mg"
                    fillColor="var(--text-secondary)"
                  />
                </div>
              </div>
            </div>
          </details>
        </section>

        {/* Quick Water Intake Widget */}
        <BentoCard
          title="Water"
          className="order-2"
          action={
            <Droplets
              className="h-4 w-4 text-[var(--hydration)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          }
        >
          <div className="space-y-3.5">
            <ProgressBar
              label="Hydration"
              value={totals.water_ml}
              max={goals.water_ml}
              unit="ml"
              fillColor="var(--hydration)"
            />
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => void handleQuickWater(250)}
                className="btn-press inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[13px] font-semibold tabular-nums text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-50"
              >
                +250 ml
              </button>
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => void handleQuickWater(500)}
                className="btn-press inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[13px] font-semibold tabular-nums text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-50"
              >
                +500 ml
              </button>
              <button
                type="button"
                disabled={waterBusy}
                onClick={() => setShowCustomWater((v) => !v)}
                aria-expanded={showCustomWater}
                className="btn-press inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-50"
              >
                {showCustomWater ? (
                  <>
                    <X
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Custom</span>
                  </>
                )}
              </button>
            </div>

            {showCustomWater && (
              <form
                autoComplete="off"
                onSubmit={(e) => void handleCustomWaterSubmit(e)}
                className="flex items-center gap-2 pt-0.5"
              >
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="10000"
                  step="1"
                  required
                  value={customWaterMl}
                  onChange={(e) => setCustomWaterMl(e.target.value)}
                  placeholder="Amount (in ml)"
                  aria-label="Custom water amount in ml"
                  className="surface-input h-11 min-w-0 flex-1 px-3 text-sm font-semibold tabular-nums"
                />
                <button
                  type="submit"
                  disabled={waterBusy}
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                  className="btn-press inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] px-4 text-xs font-semibold disabled:opacity-50"
                >
                  Save
                </button>
              </form>
            )}
          </div>
        </BentoCard>

        {/* Sleep Card (logs yesterday's sleep when entered today) */}
        <BentoCard
          title="Sleep"
          className="order-3 sm:order-4"
          action={
            <Moon
              className="h-4 w-4 text-[var(--accent-ink)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          }
        >
          <div className="space-y-3.5">
            <ProgressBar
              label="Last night"
              value={summary?.wellness?.sleepHours ?? 0}
              max={goals.daily_sleep_target_hours ?? 8}
              unit="hrs"
              fillColor="var(--accent)"
            />
            <form
              autoComplete="off"
              onSubmit={(e) => void handleSaveSleep(e)}
              className="flex items-center gap-2"
            >
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max="24"
                step="0.25"
                required
                value={sleepInput}
                onChange={(e) => setSleepInput(e.target.value)}
                placeholder={`Hours (e.g. ${goals.daily_sleep_target_hours ?? 8})`}
                aria-label="Yesterday's sleep hours"
                className="surface-input h-11 min-w-0 flex-1 px-3 text-sm font-semibold tabular-nums"
              />
              <button
                type="submit"
                disabled={sleepBusy}
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
                className="btn-press inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] px-4 text-xs font-semibold disabled:opacity-50"
              >
                {sleepBusy ? "Saving" : "Save"}
              </button>
            </form>
          </div>
        </BentoCard>

        {/* Steps Card (logs today's steps) */}
        <BentoCard
          title="Steps"
          className="order-4 sm:order-5"
          action={
            <Footprints
              className="h-4 w-4 text-[var(--positive)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          }
        >
          <div className="space-y-3.5">
            <ProgressBar
              label="Movement"
              value={summary?.wellness?.stepsCount ?? 0}
              max={goals.daily_steps_target ?? 6000}
              unit="steps"
              fillColor="var(--positive)"
            />
            <form
              autoComplete="off"
              onSubmit={(e) => void handleSaveSteps(e)}
              className="flex items-center gap-2"
            >
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="200000"
                step="100"
                required
                value={stepsInput}
                onChange={(e) => setStepsInput(e.target.value)}
                placeholder={`Steps (e.g. ${goals.daily_steps_target ?? 6000})`}
                aria-label="Daily step count"
                className="surface-input h-11 min-w-0 flex-1 px-3 text-sm font-semibold tabular-nums"
              />
              <button
                type="submit"
                disabled={stepsBusy}
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
                className="btn-press inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] px-4 text-xs font-semibold disabled:opacity-50"
              >
                {stepsBusy ? "Saving" : "Save"}
              </button>
            </form>
          </div>
        </BentoCard>

        {/* Fiber Card */}
        <BentoCard
          title="Fiber"
          className="order-5 sm:order-6"
          action={
            <Wheat
              className="h-4 w-4 text-[#E384FF]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          }
        >
          <div className="space-y-3">
            <ProgressBar
              label="Dietary fiber"
              value={fiberConsumed}
              max={fiberTarget}
              unit="g"
              fillColor="#E384FF"
            />
          </div>
        </BentoCard>

        {/* Body Snapshot Card */}
        <BentoCard
          title="Body snapshot"
          className="order-6 sm:order-3"
          action={
            <button
              type="button"
              onClick={() => onNavigate("body-goals")}
              className="btn-press inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <span>{latestMeasurement ? "Update" : "Log metrics"}</span>
              <ArrowUpRight
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          }
        >
          <dl className="space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[13px] text-[var(--text-secondary)]">
                Weight
              </dt>
              <dd className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {weightValue != null
                    ? `${Number(weightValue).toFixed(1)} kg`
                    : "—"}
                </span>
                <span
                  style={{
                    backgroundColor: weightDelta.bg,
                    color: weightDelta.color,
                  }}
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                >
                  {weightDelta.text}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[13px] text-[var(--text-secondary)]">
                Waist at navel
              </dt>
              <dd className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {waistValue != null
                    ? `${Number(waistValue).toFixed(1)} in`
                    : "—"}
                </span>
                <span
                  style={{
                    backgroundColor: waistDelta.bg,
                    color: waistDelta.color,
                  }}
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                >
                  {waistDelta.text}
                </span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="text-[13px] text-[var(--text-secondary)]">
                Waist
              </dt>
              <dd className="flex items-center gap-2">
                <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {bellyValue != null
                    ? `${Number(bellyValue).toFixed(1)} in`
                    : "—"}
                </span>
                <span
                  style={{
                    backgroundColor: bellyDelta.bg,
                    color: bellyDelta.color,
                  }}
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                >
                  {bellyDelta.text}
                </span>
              </dd>
            </div>

            {hipValue != null && (
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[13px] text-[var(--text-secondary)]">
                  Hip
                </dt>
                <dd className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {Number(hipValue).toFixed(1)} in
                </dd>
              </div>
            )}

            {latestMeasurement?.body_fat_pct != null && (
              <div className="flex items-center justify-between gap-2 border-t border-[var(--hairline)] pt-2">
                <dt className="text-[13px] text-[var(--text-secondary)]">
                  Body fat
                </dt>
                <dd className="font-semibold tabular-nums text-[var(--text-primary)]">
                  {Number(latestMeasurement.body_fat_pct).toFixed(1)}%
                </dd>
              </div>
            )}
          </dl>
        </BentoCard>

        {/* Muscle Recovery Snapshot Card + Human Body Map */}
        <BentoCard
          title="Muscle recovery"
          className="order-6 sm:col-span-2"
          action={
            <button
              type="button"
              onClick={() =>
                onOpenMuscleLibrary
                  ? onOpenMuscleLibrary(selectedMuscle)
                  : onNavigate("workout")
              }
              className="btn-press inline-flex items-center gap-1 rounded-[10px] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-soft)]"
            >
              <span>Full library</span>
              <ArrowUpRight
                className="h-3.5 w-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="surface-inset p-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Fatigued
                </p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[var(--danger)]">
                  {muscleStatus?.counts.fatigued ?? 0}
                </p>
              </div>
              <div className="surface-inset p-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Recovering
                </p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[var(--warning)]">
                  {muscleStatus?.counts.recovering ?? 0}
                </p>
              </div>
              <div className="surface-inset p-3">
                <p className="text-xs font-medium text-[var(--text-muted)]">
                  Next to train
                </p>
                <p className="tabular-nums mt-1 text-xl font-bold text-[var(--accent-ink)]">
                  {muscleStatus?.counts.next_to_train ?? 0}
                </p>
              </div>
            </div>

            {muscleStatus ? (
              <MuscleBodyDiagram
                muscles={muscleStatus.muscles}
                selectedMuscle={selectedMuscle}
                onSelectMuscle={setSelectedMuscle}
                nextWorkoutName={muscleStatus.nextWorkoutName}
                gender={
                  profile?.sex ?? summary?.measurements.latest?.sex ?? "male"
                }
                compact
              />
            ) : (
              <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                Loading muscle recovery anatomy…
              </div>
            )}

            {/* Muscle -> Master Exercise Database Bridge */}
            {selectedMuscle && (
              <div className="space-y-2.5 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Matching exercises ({muscleExercisesTotal})
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenMuscleLibrary
                        ? onOpenMuscleLibrary(selectedMuscle)
                        : onNavigate("workout")
                    }
                    className="btn-press inline-flex min-h-[32px] items-center gap-1 rounded-[8px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 text-xs font-semibold text-[var(--accent-ink)]"
                  >
                    <span>Browse all</span>
                    <ChevronRight
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>
                </div>

                {muscleExercisesLoading ? (
                  <p className="py-2 text-xs text-[var(--text-muted)]">
                    Finding exercises for this muscle…
                  </p>
                ) : muscleExercises.length === 0 ? (
                  <p className="py-2 text-xs text-[var(--text-muted)]">
                    No matching exercises found.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {muscleExercises.map((item) => (
                      <button
                        key={item.exercise_code}
                        type="button"
                        onClick={() => setDialogExercise(item)}
                        className="btn-press flex min-h-[56px] items-center justify-between gap-2.5 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-surface)] p-2 text-left hover:bg-[var(--bg-raised)]"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {item.image_url &&
                          item.image_url.startsWith("http") ? (
                            <img
                              src={item.image_url}
                              alt=""
                              loading="lazy"
                              className="h-10 w-10 shrink-0 rounded-[7px] border border-[var(--hairline)] bg-white object-cover"
                            />
                          ) : (
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[7px] border border-[var(--hairline)] bg-[var(--bg-subtle)] text-[11px] font-semibold text-[var(--text-muted)]">
                              {item.gif_url ? "Demo" : "Text"}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {item.name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--text-muted)]">
                              {item.equipment}
                              {item.mechanics ? ` · ${item.mechanics}` : ""}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </BentoCard>
      </div>

      <ExerciseDetailDialog
        exercise={dialogExercise}
        onClose={() => setDialogExercise(null)}
      />

      <ToastRegion toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
