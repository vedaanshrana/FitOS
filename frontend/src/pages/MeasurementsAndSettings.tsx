import {
  ChevronDown,
  ChevronRight,
  Lock,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Save,
  Search,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BentoCard } from "../components/BentoCard";
import { ExercisePickerDialog } from "../components/ExercisePickerDialog";
import {
  MealSlotPicker,
  type MealSlotOption,
} from "../components/MealSlotPicker";
import { StatusBadge } from "../components/StatusBadge";
import { ToastRegion, type ToastMessage } from "../components/ToastRegion";
import { useAuth } from "../contexts/AuthContext";
import { useGymMedia } from "../hooks/useGymMedia";
import { useTheme, type ThemeMode } from "../hooks/useTheme";
import { api } from "../services/api";
import type {
  ActivityMode,
  BiologicalSex,
  BodyMeasurement,
  ExerciseHistoryResponse,
  MasterExerciseItem,
  SplitTemplateInput,
  WorkoutSplit,
} from "../types/fitness.types";
import {
  activityLevelFromWeeklyWorkouts,
  BIRTH_MONTH_LABELS,
  calculateAgeFromBirthYearMonth,
  calculateNavyBodyFatPct,
  computeAutoFiberTarget,
  computeCalorieTargets,
  weeklyWorkoutsFromActivityFactor,
} from "../utils/bodyComposition";
import { getTodayIsoDate } from "../utils/date";
import { NO_AUTOFILL_TEXT_PROPS } from "../utils/noAutofill";

const MAX_SAVED_PLANS = 3;

function createBlankBuilderDay(sequenceOrder = 1): SplitTemplateInput {
  return {
    sequence_order: sequenceOrder,
    day_name: `Day ${sequenceOrder}`,
    focus: "",
    exercises: [
      {
        exercise_name: "",
        target_sets: 3,
        target_reps_min: 10,
        target_reps_max: 12,
        rest_seconds: 90,
        notes: "",
      },
    ],
  };
}

export function MeasurementsAndSettings() {
  const { profile, refreshProfiles } = useAuth();
  const todayIso = getTodayIsoDate();
  const { mode, systemScheme, resolvedScheme, setThemeMode } = useTheme();
  const [activeSubTab, setActiveSubTab] = useState<"measurements" | "settings">(
    "measurements",
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const demographicsLocked =
    profile?.birth_year != null && profile?.birth_month != null;

  const [entries, setEntries] = useState<BodyMeasurement[]>([]);
  const [measuredDate, setMeasuredDate] = useState<string>(todayIso);
  const [sex, setSex] = useState<BiologicalSex>(() => profile?.sex ?? "male");
  const [birthYear, setBirthYear] = useState<string>(() =>
    profile?.birth_year != null ? String(profile.birth_year) : "2001",
  );
  const [birthMonth, setBirthMonth] = useState<string>(() =>
    profile?.birth_month != null ? String(profile.birth_month) : "1",
  );
  const [weightKg, setWeightKg] = useState<string>("");
  const [heightCm, setHeightCm] = useState<string>("");
  const [neckCm, setNeckCm] = useState<string>("");
  const [waistInches, setWaistInches] = useState<string>("");
  const [hipInches, setHipInches] = useState<string>("");
  const [bellyInches, setBellyInches] = useState<string>("");
  const [savingMeasurement, setSavingMeasurement] = useState<boolean>(false);

  const [splits, setSplits] = useState<WorkoutSplit[]>([]);
  const [strengthScope, setStrengthScope] = useState<"planned" | "all">(
    "planned",
  );
  const [strengthSearchFieldName] = useState(
    () => `strength-search-${Math.random().toString(36).slice(2, 8)}`,
  );
  const [strengthSearchQuery, setStrengthSearchQuery] = useState<string>("");
  const [strengthSearchResults, setStrengthSearchResults] = useState<
    MasterExerciseItem[]
  >([]);
  const [strengthSearching, setStrengthSearching] = useState<boolean>(false);
  const [selectedExercise, setSelectedExercise] = useState<string>(
    "Machine Chest Press",
  );
  const [exerciseHistory, setExerciseHistory] =
    useState<ExerciseHistoryResponse | null>(null);

  const [effectiveDate, setEffectiveDate] = useState<string>(todayIso);
  const [weeklyWorkouts, setWeeklyWorkouts] = useState<string>("2");
  const [activityMode, setActivityMode] = useState<ActivityMode>("auto");
  const [calorieDeficit, setCalorieDeficit] = useState<string>("400");
  const [workouts7dCount, setWorkouts7dCount] = useState<number>(0);
  const [hasAttendance7d, setHasAttendance7d] = useState<boolean>(false);
  const [goalProtein, setGoalProtein] = useState<string>("150");
  const [goalCarbs, setGoalCarbs] = useState<string>("290");
  const [goalFats, setGoalFats] = useState<string>("70");
  const [goalFiber, setGoalFiber] = useState<string>("33.6");
  const [fiberAuto, setFiberAuto] = useState<boolean>(true);
  const [goalWater, setGoalWater] = useState<string>("3000");
  const [goalOmega3, setGoalOmega3] = useState<string>("1000");
  const [goalSteps, setGoalSteps] = useState<string>("6000");
  const [goalSleep, setGoalSleep] = useState<string>("8");
  const [goalVitA, setGoalVitA] = useState<string>("900");
  const [goalVitB, setGoalVitB] = useState<string>("50");
  const [goalVitC, setGoalVitC] = useState<string>("90");
  const [goalVitD, setGoalVitD] = useState<string>("600");
  const [goalVitK, setGoalVitK] = useState<string>("120");
  const [goalIron, setGoalIron] = useState<string>("8");
  const [goalMg, setGoalMg] = useState<string>("400");
  const [goalZinc, setGoalZinc] = useState<string>("11");
  const [goalCa, setGoalCa] = useState<string>("1000");
  const [goalK, setGoalK] = useState<string>("3400");
  const [savingGoals, setSavingGoals] = useState<boolean>(false);

  const [editingSplitId, setEditingSplitId] = useState<string | null>(null);
  const [planBuilderOpen, setPlanBuilderOpen] = useState<boolean>(false);
  const [splitName, setSplitName] = useState<string>("");
  const [splitDescription, setSplitDescription] = useState<string>("");
  const [builderDays, setBuilderDays] = useState<SplitTemplateInput[]>(() => [
    createBlankBuilderDay(1),
  ]);
  const [pickerTarget, setPickerTarget] = useState<{
    dayIdx: number;
    exIdx: number;
  } | null>(null);
  const builderSectionRef = useRef<HTMLDivElement | null>(null);
  const [savingSplit, setSavingSplit] = useState<boolean>(false);
  const progressMedia = useGymMedia("progress");

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      setToast({ id: `${Date.now()}`, text, tone });
    },
    [],
  );

  const loadAll = useCallback(async () => {
    try {
      const [measRes, goalsRes, splitsRes] = await Promise.all([
        api.getMeasurements(60),
        api.getGoals(todayIso),
        api.getWorkoutSplits(),
      ]);

      setEntries(measRes.entries);
      if (measRes.latest) {
        setSex(
          demographicsLocked && profile?.sex
            ? profile.sex
            : measRes.latest.sex === "female"
              ? "female"
              : "male",
        );
        setWeightKg(String(measRes.latest.weight_kg));
        setHeightCm(String(measRes.latest.height_cm ?? 180));
        if (measRes.latest.neck_cm != null) {
          setNeckCm(String(measRes.latest.neck_cm));
        }
        if (measRes.latest.waist_navel_inches != null) {
          setWaistInches(String(measRes.latest.waist_navel_inches));
        }
        if (measRes.latest.hip_inches != null) {
          setHipInches(String(measRes.latest.hip_inches));
        } else {
          setHipInches("");
        }
        if (measRes.latest.waist_inches != null) {
          setBellyInches(String(measRes.latest.waist_inches));
        }
      }

      if (goalsRes.biometrics) {
        setWorkouts7dCount(goalsRes.biometrics.completedWorkouts7d);
        setHasAttendance7d(goalsRes.biometrics.hasLoggedAttendance7d);
      }

      if (goalsRes.activeGoal) {
        const g = goalsRes.activeGoal;
        const resolvedWeekly =
          g.activity_mode === "auto" &&
          goalsRes.biometrics?.hasLoggedAttendance7d
            ? goalsRes.biometrics.completedWorkouts7d
            : weeklyWorkoutsFromActivityFactor(
                Number(g.activity_factor ?? 1.375),
              );
        setWeeklyWorkouts(String(resolvedWeekly));
        setActivityMode(g.activity_mode === "manual" ? "manual" : "auto");
        setCalorieDeficit(String(g.calorie_deficit ?? 400));
        setGoalProtein(String(g.protein_g));
        setGoalCarbs(String(g.carbs_g));
        setGoalFats(String(g.fats_g));
        const defaultFiberForGoal = computeAutoFiberTarget(g.calories);
        const savedFiber =
          g.fiber_g != null ? Number(g.fiber_g) : defaultFiberForGoal;
        const isSavedFiberAuto =
          g.fiber_g == null || Math.abs(savedFiber - defaultFiberForGoal) <= 0.15;
        setFiberAuto(isSavedFiberAuto);
        setGoalFiber(String(savedFiber));
        setGoalWater(String(g.water_ml));
        setGoalOmega3(String(g.omega3_mg));
        setGoalSteps(String(g.daily_steps_target));
        setGoalSleep(String(g.daily_sleep_target_hours ?? 8));
        setGoalVitA(String(g.vitamins_json.vitamin_a_mcg ?? 900));
        setGoalVitB(String(g.vitamins_json.vitamin_b_complex_mg ?? 50));
        setGoalVitC(String(g.vitamins_json.vitamin_c_mg ?? 90));
        setGoalVitD(String(g.vitamins_json.vitamin_d_iu ?? 600));
        setGoalVitK(String(g.vitamins_json.vitamin_k_mcg ?? 120));
        setGoalIron(String(g.minerals_json.iron_mg ?? 8));
        setGoalMg(String(g.minerals_json.magnesium_mg ?? 400));
        setGoalZinc(String(g.minerals_json.zinc_mg ?? 11));
        setGoalCa(String(g.minerals_json.calcium_mg ?? 1000));
        setGoalK(String(g.minerals_json.potassium_mg ?? 3400));
      }

      setSplits(splitsRes);
    } catch {
      // Offline preview
    }
  }, [todayIso]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!selectedExercise) return;
    api
      .getExerciseHistory(selectedExercise, 15)
      .then(setExerciseHistory)
      .catch(() => setExerciseHistory(null));
  }, [selectedExercise]);

  useEffect(() => {
    if (strengthScope !== "all") {
      setStrengthSearchQuery("");
      setStrengthSearchResults([]);
      setStrengthSearching(false);
      return;
    }

    const q = strengthSearchQuery.trim();
    if (!q) {
      setStrengthSearchResults([]);
      setStrengthSearching(false);
      return;
    }

    let cancelled = false;
    setStrengthSearching(true);
    const timer = window.setTimeout(() => {
      api
        .searchExercises({ q, limit: 15 })
        .then((res) => {
          if (!cancelled) {
            setStrengthSearchResults(res.items);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setStrengthSearchResults([]);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setStrengthSearching(false);
          }
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [strengthScope, strengthSearchQuery]);

  const exerciseOptions = useMemo(() => {
    const active = splits.find((s) => s.is_active) ?? splits[0];
    const set = new Set<string>();
    if (active) {
      for (const t of active.templates) {
        for (const ex of t.exercises) {
          set.add(ex.exercise_name);
        }
      }
    }
    if (set.size === 0) {
      for (const fallbackName of [
        "Machine Chest Press",
        "Seated Shoulder Press",
        "Lat Pulldown",
        "Seated Cable Row",
        "Incline Dumbbell Chest Press",
        "Leg Press",
        "Goblet Squat",
        "Dumbbell Romanian Deadlift",
        "Dumbbell Lateral Raises",
        "Dumbbell Biceps Curls",
        "Hammer Curls",
      ]) {
        set.add(fallbackName);
      }
    }
    return Array.from(set);
  }, [splits]);

  const plannedPickerOptions = useMemo<readonly MealSlotOption<string>[]>(
    () => exerciseOptions.map((name) => ({ value: name, label: name })),
    [exerciseOptions],
  );

  const measurementChartData = useMemo(() => {
    const asc = [...entries].sort((a, b) =>
      a.measured_date.localeCompare(b.measured_date),
    );
    return asc.map((item, idx) => {
      const targetTime = new Date(`${item.measured_date}T00:00:00Z`).getTime();
      const windowEntries = asc.slice(0, idx + 1).filter((other) => {
        const t = new Date(`${other.measured_date}T00:00:00Z`).getTime();
        return (targetTime - t) / 86400000 <= 6;
      });
      const avgWeight =
        windowEntries.reduce((sum, x) => sum + Number(x.weight_kg), 0) /
        windowEntries.length;

      return {
        date: item.measured_date.slice(5),
        weight: Number(item.weight_kg),
        weeklyAvg: Math.round(avgWeight * 100) / 100,
        waist:
          item.waist_navel_inches != null
            ? Number(item.waist_navel_inches)
            : null,
        belly: item.waist_inches != null ? Number(item.waist_inches) : null,
      };
    });
  }, [entries]);

  const strengthChartData = useMemo(() => {
    if (!exerciseHistory) return [];
    return [...exerciseHistory.sessions]
      .sort((a, b) => a.log_date.localeCompare(b.log_date))
      .map((s) => ({
        date: s.log_date.slice(5),
        topWeight: s.topWeightKg,
        volume: s.totalVolumeKg,
      }));
  }, [exerciseHistory]);

  useEffect(() => {
    if (profile?.birth_year != null && profile?.birth_month != null) {
      setBirthYear(String(profile.birth_year));
      setBirthMonth(String(profile.birth_month));
      setSex(profile.sex);
    } else if (profile?.sex && entries.length === 0) {
      setSex(profile.sex);
    }
  }, [profile?.birth_year, profile?.birth_month, profile?.sex, entries.length]);

  const effectiveSex: BiologicalSex =
    demographicsLocked && profile?.sex ? profile.sex : sex;

  const effectiveBirthYear =
    profile?.birth_year ?? (birthYear.trim() !== "" ? Number(birthYear) : null);
  const effectiveBirthMonth =
    profile?.birth_month ??
    (birthMonth.trim() !== "" ? Number(birthMonth) : null);

  const computedAgeYears = calculateAgeFromBirthYearMonth(
    effectiveBirthYear,
    effectiveBirthMonth,
    todayIso,
    profile?.age_years ?? 25,
  );

  const previewBf = calculateNavyBodyFatPct({
    sex: effectiveSex,
    waistInches: Number(waistInches),
    neckCm: Number(neckCm),
    heightCm: Number(heightCm) || 180,
    hipInches: Number(hipInches),
  });

  const resolvedWeeklyWorkouts = Math.max(
    0,
    Math.min(21, Math.round(Number(weeklyWorkouts) || 0)),
  );
  const resolvedActivityLevel = activityLevelFromWeeklyWorkouts(
    resolvedWeeklyWorkouts,
  );

  const liveCaloriePreview = computeCalorieTargets({
    sex: effectiveSex,
    weightKg: Number(weightKg) || 84,
    heightCm: Number(heightCm) || 180,
    ageYears: computedAgeYears,
    activityFactor: resolvedActivityLevel.factor,
    calorieDeficit: Number(calorieDeficit) || 0,
  });

  const autoFiberTarget = computeAutoFiberTarget(
    liveCaloriePreview.targetCalories,
  );

  useEffect(() => {
    if (fiberAuto) {
      setGoalFiber(String(autoFiberTarget));
    }
  }, [fiberAuto, autoFiberTarget]);

  const chartTheme = useMemo(
    () =>
      resolvedScheme === "dark"
        ? {
            grid: "rgba(245, 245, 247, 0.1)",
            tick: "#8e8e96",
            accent: "#409cff",
            secondary: "#b4b4bc",
            positive: "#4ade80",
            tooltipBg: "#1c1c20",
            tooltipBorder: "rgba(245, 245, 247, 0.16)",
            tooltipText: "#f5f5f7",
          }
        : {
            grid: "rgba(17, 17, 19, 0.08)",
            tick: "#66666e",
            accent: "#0066cc",
            secondary: "#4a4a50",
            positive: "#15803d",
            tooltipBg: "#ffffff",
            tooltipBorder: "rgba(17, 17, 19, 0.14)",
            tooltipText: "#111113",
          },
    [resolvedScheme],
  );

  const handleSaveMeasurement = async (e: FormEvent) => {
    e.preventDefault();
    const w = Number(weightKg);
    if (!Number.isFinite(w) || w <= 0) {
      showToast("Enter a valid weight in kg", "error");
      return;
    }
    setSavingMeasurement(true);
    try {
      await api.saveMeasurement({
        measured_date: measuredDate,
        sex: effectiveSex,
        ...(demographicsLocked
          ? {}
          : {
              birth_year: effectiveBirthYear,
              birth_month: effectiveBirthMonth,
            }),
        weight_kg: w,
        height_cm: Number(heightCm) || 180,
        neck_cm: neckCm.trim() !== "" ? Number(neckCm) : null,
        waist_navel_inches:
          waistInches.trim() !== "" ? Number(waistInches) : null,
        hip_inches:
          effectiveSex === "female" && hipInches.trim() !== ""
            ? Number(hipInches)
            : null,
        waist_inches: bellyInches.trim() !== "" ? Number(bellyInches) : null,
        progress_photo_path: progressMedia.uploadedPath,
      });
      progressMedia.clear();
      showToast("Logged", "success");
      await Promise.all([loadAll(), refreshProfiles()]);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save", "error");
    } finally {
      setSavingMeasurement(false);
    }
  };

  const handleSaveGoals = async (e: FormEvent) => {
    e.preventDefault();
    setSavingGoals(true);
    try {
      if (
        !demographicsLocked &&
        effectiveBirthYear != null &&
        effectiveBirthMonth != null
      ) {
        await api.updateProfile({
          sex: effectiveSex,
          birth_year: effectiveBirthYear,
          birth_month: effectiveBirthMonth,
        });
      }
      await api.saveGoals({
        effective_from_date: effectiveDate,
        weekly_workouts: resolvedWeeklyWorkouts,
        activity_mode: activityMode,
        calorie_deficit: Math.round(Number(calorieDeficit) || 0),
        protein_g: Number(goalProtein) || 0,
        carbs_g: Number(goalCarbs) || 0,
        fats_g: Number(goalFats) || 0,
        fiber_g: fiberAuto
          ? autoFiberTarget
          : Math.max(0, Number(goalFiber) || 0),
        water_ml: Math.round(Number(goalWater) || 3000),
        omega3_mg: Number(goalOmega3) || 0,
        daily_steps_target: Math.round(Number(goalSteps) || 6000),
        daily_sleep_target_hours: Math.max(
          0,
          Math.min(24, Number(goalSleep) || 8),
        ),
        vitamins_json: {
          vitamin_a_mcg: Number(goalVitA) || 900,
          vitamin_b_complex_mg: Number(goalVitB) || 50,
          vitamin_c_mg: Number(goalVitC) || 90,
          vitamin_d_iu: Number(goalVitD) || 600,
          vitamin_k_mcg: Number(goalVitK) || 120,
        },
        minerals_json: {
          iron_mg: Number(goalIron) || 8,
          magnesium_mg: Number(goalMg) || 400,
          zinc_mg: Number(goalZinc) || 11,
          calcium_mg: Number(goalCa) || 1000,
          potassium_mg: Number(goalK) || 3400,
        },
      });
      showToast(`Goals updated`, "success");
      await Promise.all([loadAll(), refreshProfiles()]);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save goals",
        "error",
      );
    } finally {
      setSavingGoals(false);
    }
  };

  const resetBuilderToCreate = () => {
    setEditingSplitId(null);
    setPlanBuilderOpen(false);
    setSplitName("");
    setSplitDescription("");
    setBuilderDays([createBlankBuilderDay(1)]);
  };

  const startEditSplit = (split: WorkoutSplit) => {
    setEditingSplitId(split.id);
    setPlanBuilderOpen(true);
    setSplitName(split.name);
    setSplitDescription(split.description ?? "");
    setBuilderDays(
      split.templates.map((t) => ({
        sequence_order: t.sequence_order,
        day_name: t.day_name,
        focus: t.focus,
        exercises: t.exercises.map((ex) => ({
          exercise_name: ex.exercise_name,
          target_sets: ex.target_sets,
          target_reps_min: ex.target_reps_min,
          target_reps_max: ex.target_reps_max,
          rest_seconds: ex.rest_seconds,
          notes: ex.notes,
        })),
      })),
    );
    requestAnimationFrame(() => {
      builderSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const addBuilderDay = () => {
    setBuilderDays((prev) => {
      if (prev.length >= 7) {
        showToast("Maximum 7 sessions", "info");
        return prev;
      }
      return [...prev, createBlankBuilderDay(prev.length + 1)];
    });
  };

  const removeBuilderDay = (dayIdx: number) => {
    setBuilderDays((prev) =>
      prev
        .filter((_, idx) => idx !== dayIdx)
        .map((d, idx) => ({ ...d, sequence_order: idx + 1 })),
    );
  };

  const addBuilderExercise = (dayIdx: number) => {
    setBuilderDays((prev) =>
      prev.map((day, idx) =>
        idx !== dayIdx
          ? day
          : {
              ...day,
              exercises: [
                ...day.exercises,
                {
                  exercise_name: "",
                  target_sets: 3,
                  target_reps_min: 10,
                  target_reps_max: 12,
                  rest_seconds: 90,
                  notes: "",
                },
              ],
            },
      ),
    );
  };

  const removeBuilderExercise = (dayIdx: number, exIdx: number) => {
    setBuilderDays((prev) =>
      prev.map((day, idx) =>
        idx !== dayIdx
          ? day
          : {
              ...day,
              exercises: day.exercises.filter((_, i) => i !== exIdx),
            },
      ),
    );
  };

  const updateBuilderDayField = (
    dayIdx: number,
    field: "day_name" | "focus",
    value: string,
  ) => {
    setBuilderDays((prev) =>
      prev.map((d, idx) => (idx === dayIdx ? { ...d, [field]: value } : d)),
    );
  };

  const updateBuilderExercise = (
    dayIdx: number,
    exIdx: number,
    field: keyof SplitTemplateInput["exercises"][number],
    value: string | number,
  ) => {
    setBuilderDays((prev) =>
      prev.map((day, dIdx) =>
        dIdx !== dayIdx
          ? day
          : {
              ...day,
              exercises: day.exercises.map((ex, eIdx) =>
                eIdx === exIdx ? { ...ex, [field]: value } : ex,
              ),
            },
      ),
    );
  };

  const handleApplyBuilderSplit = async () => {
    if (!editingSplitId && splits.length >= MAX_SAVED_PLANS) {
      showToast("Delete a plan first to save new", "error");
      return;
    }

    if (!splitName.trim() || builderDays.length === 0) {
      showToast("Add more details or days", "error");
      return;
    }

    if (
      builderDays.some((d) =>
        d.exercises.some((ex) => ex.exercise_name.trim() === ""),
      )
    ) {
      showToast("Select an exercise", "error");
      return;
    }

    const sanitizedDays = builderDays.map((d, i) => ({
      ...d,
      sequence_order: i + 1,
      day_name: d.day_name.trim() || `Day ${i + 1}`,
      exercises: d.exercises.filter((ex) => ex.exercise_name.trim() !== ""),
    }));

    if (sanitizedDays.some((d) => d.exercises.length === 0)) {
      showToast("Needs at least one exercise", "error");
      return;
    }

    const editingTarget = editingSplitId
      ? splits.find((s) => s.id === editingSplitId)
      : undefined;

    setSavingSplit(true);
    try {
      await api.saveOrActivateSplit({
        split_id: editingSplitId ?? undefined,
        name: splitName.trim(),
        description: splitDescription.trim() || null,
        days_per_week: sanitizedDays.length,
        activate: editingTarget ? editingTarget.is_active : true,
        templates: sanitizedDays,
      });
      showToast(
        editingSplitId
          ? `Updated "${splitName.trim()}"`
          : `"${splitName.trim()}" saved and activated`,
        "success",
      );
      resetBuilderToCreate();
      await loadAll();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save split",
        "error",
      );
    } finally {
      setSavingSplit(false);
    }
  };

  const handleDeleteSplit = async (split: WorkoutSplit) => {
    if (splits.length <= 1) {
      showToast("Keep at least one workout plan, or edit it instead", "info");
      return;
    }

    setSavingSplit(true);
    try {
      await api.deleteWorkoutSplit(split.id);
      if (editingSplitId === split.id) {
        resetBuilderToCreate();
      }
      showToast(`Deleted "${split.name}"`, "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete split",
        "error",
      );
    } finally {
      setSavingSplit(false);
    }
  };

  const handleActivateExistingSplit = async (split: WorkoutSplit) => {
    setSavingSplit(true);
    try {
      await api.saveOrActivateSplit({ split_id: split.id, activate: true });
      showToast(`Activated "${split.name}"`, "success");
      await loadAll();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to switch split",
        "error",
      );
    } finally {
      setSavingSplit(false);
    }
  };

  const themeOptions: ReadonlyArray<{
    id: ThemeMode;
    label: string;
    Icon: typeof Monitor;
  }> = [
    { id: "system", label: `System (${systemScheme})`, Icon: Monitor },
    { id: "light", label: "Light", Icon: Sun },
    { id: "dark", label: "Dark", Icon: Moon },
  ];

  return (
    <div className="space-y-4">
      {/* Apple Segmented Tablist */}
      <div
        role="tablist"
        aria-label="Body and goals sections"
        className="grid grid-cols-2 gap-1 rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-1"
      >
        <button
          type="button"
          role="tab"
          id="tab-measurements"
          aria-selected={activeSubTab === "measurements"}
          onClick={() => setActiveSubTab("measurements")}
          className={`btn-press min-h-[44px] rounded-[11px] px-3 text-sm font-semibold transition-colors ${
            activeSubTab === "measurements"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Measurements
        </button>
        <button
          type="button"
          role="tab"
          id="tab-settings"
          aria-selected={activeSubTab === "settings"}
          onClick={() => setActiveSubTab("settings")}
          className={`btn-press min-h-[44px] rounded-[11px] px-3 text-sm font-semibold transition-colors ${
            activeSubTab === "settings"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Targets
        </button>
      </div>

      {/* TAB 1: Measurements */}
      <div
        role="tabpanel"
        aria-labelledby="tab-measurements"
        hidden={activeSubTab !== "measurements"}
      >
        {activeSubTab === "measurements" && (
          <div className="space-y-4">
            <BentoCard title="Log Measurements">
              <form
                autoComplete="off"
                onSubmit={(e) => void handleSaveMeasurement(e)}
                className="space-y-3"
              >
                {/* Locked Profile Demographics (Gender + Birth Month & Year -> Auto Age) */}
                {demographicsLocked ? (
                  <div className="surface-inset flex flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 text-xs">
                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <Lock
                        className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="capitalize text-[var(--text-primary)]">
                          {effectiveSex}
                        </strong>
                      </span>
                    </div>
                    <span className="tabular-nums font-semibold text-[var(--text-primary)]">
                      Age: {computedAgeYears} yrs
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Sex Segmented Selector (saved once with birth month/year) */}
                    <div>
                      <span className="block text-xs font-medium text-[var(--text-secondary)]">
                        Profile gender (saved once · updates Navy BFP, BMR &amp;
                        muscle map)
                      </span>
                      <div
                        role="radiogroup"
                        aria-label="Biological sex"
                        className="mt-1.5 grid grid-cols-2 gap-2"
                      >
                        {(["male", "female"] as const).map((option) => {
                          const active = effectiveSex === option;
                          return (
                            <button
                              key={option}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setSex(option)}
                              style={
                                active
                                  ? {
                                      backgroundColor: "var(--accent-soft)",
                                      borderColor: "var(--accent)",
                                      color: "var(--accent-ink)",
                                    }
                                  : {
                                      backgroundColor: "var(--bg-subtle)",
                                      borderColor: "var(--hairline)",
                                      color: "var(--text-secondary)",
                                    }
                              }
                              className="btn-press min-h-[44px] rounded-[12px] border px-3 text-sm font-semibold capitalize"
                            >
                              {option}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="surface-inset space-y-2 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">
                          Birth month &amp; year (saved once)
                        </span>
                        <span className="tabular-nums text-xs font-medium text-[var(--text-secondary)]">
                          Age: {computedAgeYears} yrs
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label
                            htmlFor="m-birth-month"
                            className="block text-[11px] font-medium text-[var(--text-muted)]"
                          >
                            Birth month
                          </label>
                          <select
                            id="m-birth-month"
                            value={birthMonth}
                            onChange={(e) => setBirthMonth(e.target.value)}
                            className="surface-input mt-1 h-10 w-full px-2.5 text-sm font-medium"
                          >
                            {BIRTH_MONTH_LABELS.map((label, idx) => (
                              <option key={label} value={String(idx + 1)}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="m-birth-year"
                            className="block text-[11px] font-medium text-[var(--text-muted)]"
                          >
                            Birth year
                          </label>
                          <select
                            id="m-birth-year"
                            value={birthYear}
                            onChange={(e) => setBirthYear(e.target.value)}
                            className="surface-input mt-1 h-10 w-full px-2.5 text-sm font-medium tabular-nums"
                          >
                            {Array.from({ length: 75 }, (_, i) => 2016 - i).map(
                              (yr) => (
                                <option key={yr} value={String(yr)}>
                                  {yr}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Gender and birth date lock after your first save and
                        increment age automatically each birthday.
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="m-date"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Date
                    </label>
                    <input
                      id="m-date"
                      type="date"
                      value={measuredDate}
                      max={todayIso}
                      onChange={(e) => setMeasuredDate(e.target.value)}
                      className="surface-input mt-1 w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="m-weight"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Weight (kg) *
                    </label>
                    <input
                      id="m-weight"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      required
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="m-height"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Height (cm)
                    </label>
                    <input
                      id="m-height"
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="m-neck"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Neck (cm)
                    </label>
                    <input
                      id="m-neck"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={neckCm}
                      onChange={(e) => setNeckCm(e.target.value)}
                      placeholder="38"
                      className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="m-waist"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Waist at navel (in)
                    </label>
                    <input
                      id="m-waist"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={waistInches}
                      onChange={(e) => setWaistInches(e.target.value)}
                      className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                    />
                  </div>
                  {effectiveSex === "female" && (
                    <div>
                      <label
                        htmlFor="m-hip"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Hip (in) *
                      </label>
                      <input
                        id="m-hip"
                        type="number"
                        inputMode="decimal"
                        step="0.1"
                        value={hipInches}
                        onChange={(e) => setHipInches(e.target.value)}
                        placeholder="38.5"
                        className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                      />
                    </div>
                  )}
                  <div>
                    <label
                      htmlFor="m-belly"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Waist (in)
                    </label>
                    <input
                      id="m-belly"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      value={bellyInches}
                      onChange={(e) => setBellyInches(e.target.value)}
                      className="surface-input mt-1 w-full px-3 py-2 text-base font-semibold tabular-nums"
                    />
                  </div>
                </div>

                <div className="surface-inset flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                  <span className="font-medium text-[var(--text-secondary)]">
                    Body Fat
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--text-primary)]">
                    {previewBf != null
                      ? `${previewBf.toFixed(1)}%`
                      : effectiveSex === "female"
                        ? "Enter neck (cm), waist (in), and hip (in)"
                        : "Enter neck (cm) and waist (in)"}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={savingMeasurement || progressMedia.uploading}
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                  className="btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-[15px] font-semibold disabled:opacity-50"
                >
                  <Save
                    className="h-4 w-4"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {savingMeasurement ? "Saving" : "Save Measurement"}
                  </span>
                </button>
              </form>

              {entries.some((item) => Boolean(item.progress_photo_url)) && (
                <div className="mt-4 space-y-2 border-t border-[var(--hairline)] pt-3.5">
                  <p className="text-xs font-semibold text-[var(--text-secondary)]">
                    Recent progress photos
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {entries
                      .filter((item) => Boolean(item.progress_photo_url))
                      .slice(0, 8)
                      .map((item) => (
                        <div
                          key={item.id}
                          className="overflow-hidden rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-subtle)]"
                        >
                          <img
                            src={item.progress_photo_url!}
                            alt={`Progress check-in on ${item.measured_date}`}
                            loading="lazy"
                            className="aspect-square w-full object-cover"
                          />
                          <p className="truncate px-1.5 py-1 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                            {item.measured_date}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </BentoCard>

            {/* Weight & Weekly Average Chart */}
            <BentoCard title="Weight Trend (kg)">
              {measurementChartData.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Log weight measurements to view the trend chart.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={measurementChartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartTheme.grid}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                      />
                      <YAxis
                        domain={["auto", "auto"]}
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                        width={36}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: chartTheme.tooltipBg,
                          borderColor: chartTheme.tooltipBorder,
                          borderRadius: "10px",
                          color: chartTheme.tooltipText,
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Line
                        type="monotone"
                        dataKey="weight"
                        name="Weight (kg)"
                        stroke={chartTheme.secondary}
                        strokeWidth={1.75}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="weeklyAvg"
                        name="7-day avg (kg)"
                        stroke={chartTheme.accent}
                        strokeWidth={2.5}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </BentoCard>

            {/* Waist & Navel Trend Chart */}
            <BentoCard title="Waist trend (in)">
              {measurementChartData.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  Log waist measurements to track midsection progress.
                </p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={measurementChartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartTheme.grid}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                      />
                      <YAxis
                        domain={["auto", "auto"]}
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                        width={36}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: chartTheme.tooltipBg,
                          borderColor: chartTheme.tooltipBorder,
                          borderRadius: "10px",
                          color: chartTheme.tooltipText,
                          fontSize: "12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Line
                        type="monotone"
                        dataKey="waist"
                        name="Waist navel (in)"
                        stroke={chartTheme.accent}
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="belly"
                        name="Waist (in)"
                        stroke={chartTheme.positive}
                        strokeWidth={2}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </BentoCard>

            {/* Strength Progression Chart */}
            <BentoCard
              title="Strength progression"
              action={
                exerciseHistory?.personalBestWeightKg != null ? (
                  <StatusBadge
                    label={`PR: ${exerciseHistory.personalBestWeightKg} kg`}
                    tone="success"
                  />
                ) : undefined
              }
            >
              <div className="mb-3 space-y-2.5">
                <div
                  role="radiogroup"
                  aria-label="Exercise source filter"
                  className="grid grid-cols-2 gap-1 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-1"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={strengthScope === "planned"}
                    onClick={() => {
                      setStrengthScope("planned");
                      if (
                        exerciseOptions.length > 0 &&
                        !exerciseOptions.includes(selectedExercise)
                      ) {
                        setSelectedExercise(exerciseOptions[0]);
                      }
                    }}
                    className={`btn-press min-h-[38px] rounded-[9px] px-2.5 text-xs font-semibold transition-colors ${
                      strengthScope === "planned"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Planned Exercises
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={strengthScope === "all"}
                    onClick={() => setStrengthScope("all")}
                    className={`btn-press min-h-[38px] rounded-[9px] px-2.5 text-xs font-semibold transition-colors ${
                      strengthScope === "all"
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    All Exercises
                  </button>
                </div>

                {strengthScope === "planned" ? (
                  <div>
                    <label
                      htmlFor="strength-exercise-select"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Select exercise
                    </label>
                    <MealSlotPicker<string>
                      id="strength-exercise-select"
                      dialogTitle="Select exercise"
                      value={selectedExercise}
                      onChange={setSelectedExercise}
                      options={plannedPickerOptions}
                    />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <input
                        name={strengthSearchFieldName}
                        type="text"
                        inputMode="search"
                        enterKeyHint="search"
                        value={strengthSearchQuery}
                        onChange={(e) => setStrengthSearchQuery(e.target.value)}
                        placeholder="Search any exercise…"
                        aria-label="Search all exercises"
                        {...NO_AUTOFILL_TEXT_PROPS}
                        className="surface-input h-11 w-full pl-10 pr-9 text-sm"
                      />
                      {strengthSearchQuery.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setStrengthSearchQuery("");
                            setStrengthSearchResults([]);
                          }}
                          aria-label="Clear exercise search"
                          className="btn-press absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
                        >
                          <X
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      )}
                    </div>

                    {strengthSearchQuery.trim().length > 0 && (
                      <div className="max-h-48 divide-y divide-[var(--hairline)] overflow-y-auto rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)]">
                        {strengthSearching ? (
                          <p className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                            Searching exercises…
                          </p>
                        ) : strengthSearchResults.length === 0 ? (
                          <p className="px-3 py-2.5 text-xs text-[var(--text-muted)]">
                            No matching exercises
                          </p>
                        ) : (
                          strengthSearchResults.map((item) => (
                            <button
                              key={item.exercise_code}
                              type="button"
                              onClick={() => {
                                setSelectedExercise(item.name);
                                setStrengthSearchQuery("");
                                setStrengthSearchResults([]);
                              }}
                              className="btn-press flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-[var(--bg-surface)]"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                                  {item.name}
                                </p>
                                <p className="truncate text-[11px] text-[var(--text-muted)]">
                                  {item.target_muscle} · {item.equipment}
                                </p>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                    )}

                    <p className="text-xs font-medium text-[var(--text-secondary)]">
                      Showing:{" "}
                      <span className="font-semibold text-[var(--text-primary)]">
                        {selectedExercise}
                      </span>
                    </p>
                  </div>
                )}
              </div>

              {strengthChartData.length === 0 ? (
                <p className="text-[13px] text-[var(--text-muted)]">
                  No {selectedExercise} sets logged yet
                </p>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={strengthChartData}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke={chartTheme.grid}
                      />
                      <XAxis
                        dataKey="date"
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                      />
                      <YAxis
                        domain={["auto", "auto"]}
                        tick={{ fontSize: 11, fill: chartTheme.tick }}
                        stroke={chartTheme.grid}
                        width={36}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: chartTheme.tooltipBg,
                          borderColor: chartTheme.tooltipBorder,
                          borderRadius: "10px",
                          color: chartTheme.tooltipText,
                          fontSize: "12px",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="topWeight"
                        name="Top weight (kg)"
                        stroke={chartTheme.accent}
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </BentoCard>
          </div>
        )}
      </div>

      {/* TAB 2: Targets & Split Editor */}
      <div
        role="tabpanel"
        aria-labelledby="tab-settings"
        hidden={activeSubTab !== "settings"}
      >
        {activeSubTab === "settings" && (
          <div className="space-y-4">
            {/* Appearance Preference (Collapsible) */}
            <section className="surface-card min-w-0">
              <details className="micro-drawer">
                <summary className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-3.5 text-[17px] font-semibold leading-snug tracking-tight text-[var(--text-primary)] sm:px-5">
                  <div className="flex items-center gap-2">
                    <ChevronDown
                      className="drawer-chevron h-4 w-4 shrink-0 text-[var(--text-muted)]"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Appearance</span>
                  </div>
                  <span className="text-xs font-medium capitalize text-[var(--text-muted)]">
                    {mode}
                  </span>
                </summary>

                <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3.5 sm:px-5">
                  <div
                    role="radiogroup"
                    aria-label="Color appearance"
                    className="grid grid-cols-3 gap-2"
                  >
                    {themeOptions.map(({ id, label, Icon }) => {
                      const selected = mode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          onClick={() => setThemeMode(id)}
                          style={
                            selected
                              ? {
                                  backgroundColor: "var(--accent-soft)",
                                  borderColor: "var(--accent)",
                                  color: "var(--accent-ink)",
                                }
                              : {
                                  backgroundColor: "var(--bg-subtle)",
                                  borderColor: "var(--hairline)",
                                  color: "var(--text-secondary)",
                                }
                          }
                          className="btn-press flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-[12px] border px-2 py-2.5 text-xs font-semibold"
                        >
                          <Icon
                            className="h-4 w-4"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </details>
            </section>

            {/* Daily Goals Form */}
            <BentoCard title="Nutrition Targets">
              <form
                autoComplete="off"
                onSubmit={(e) => void handleSaveGoals(e)}
                className="space-y-4"
              >
                {/* Automatic Maintenance & Deficit Summary */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <div className="surface-inset p-3">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      BMR ({effectiveSex}, {computedAgeYears}y)
                    </p>
                    <p className="tabular-nums mt-1 text-lg font-bold text-[var(--text-primary)]">
                      {liveCaloriePreview.bmrCalories} kcal
                    </p>
                  </div>

                  <div className="surface-inset p-3">
                    <p className="text-xs font-medium text-[var(--text-muted)]">
                      Maintenance Calories
                    </p>
                    <p className="tabular-nums mt-1 text-lg font-bold text-[var(--text-primary)]">
                      {liveCaloriePreview.maintenanceCalories} kcal
                    </p>
                  </div>

                  <div className="surface-inset border border-[var(--accent)]/30 bg-[var(--accent-soft)] p-3">
                    <p className="text-xs font-medium text-[var(--accent-ink)]">
                      Daily Calorie Target
                    </p>
                    <p className="tabular-nums mt-1 text-lg font-bold text-[var(--accent-ink)]">
                      {liveCaloriePreview.targetCalories} kcal
                    </p>
                  </div>
                </div>

                {/* Weekly Exercise Frequency -> Backend Activity Factor + Editable Deficit */}
                <div className="space-y-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="g-weekly-workouts"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Current Workout Frequency (per week)
                      </label>
                      <input
                        id="g-weekly-workouts"
                        type="number"
                        inputMode="numeric"
                        min="0"
                        max="21"
                        step="1"
                        value={weeklyWorkouts}
                        onChange={(e) => setWeeklyWorkouts(e.target.value)}
                        placeholder="e.g. 4"
                        className="surface-input mt-1 h-11 w-full px-3 text-sm font-semibold tabular-nums"
                      />
                      <p className="mt-1 text-[11px] font-medium text-[var(--text-muted)]">
                        {resolvedActivityLevel.label}
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="g-deficit"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Calorie Deficit (kcal)
                      </label>
                      <input
                        id="g-deficit"
                        type="number"
                        inputMode="numeric"
                        min="-2000"
                        max="3000"
                        step="25"
                        value={calorieDeficit}
                        onChange={(e) => setCalorieDeficit(e.target.value)}
                        className="surface-input mt-1 h-11 w-full px-3 text-sm font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <label className="flex min-h-[40px] cursor-pointer items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                    <input
                      type="checkbox"
                      checked={activityMode === "auto"}
                      onChange={(e) =>
                        setActivityMode(e.target.checked ? "auto" : "manual")
                      }
                      className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
                    />
                    <span>
                      <strong className="font-semibold text-[var(--text-primary)]">
                        Auto-update
                      </strong>
                      <span className="block text-[11px] text-[var(--text-muted)]">
                        {hasAttendance7d
                          ? `${workouts7dCount} workout${workouts7dCount === 1 ? "" : "s"} logged in last 7 days`
                          : "Uses your baseline until workouts are logged"}
                      </span>
                    </span>
                  </label>

                  <div className="border-t border-[var(--hairline)] pt-3">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="g-fiber"
                        className="block text-xs font-medium text-[var(--text-secondary)]"
                      >
                        Daily Fiber Target (g)
                      </label>
                      {fiberAuto ? (
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          Auto ({liveCaloriePreview.targetCalories} ÷ 1000 × 14)
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFiberAuto(true);
                            setGoalFiber(String(autoFiberTarget));
                          }}
                          className="btn-press rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent-ink)]"
                        >
                          Reset to Auto ({autoFiberTarget} g)
                        </button>
                      )}
                    </div>
                    <input
                      id="g-fiber"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max="300"
                      step="0.1"
                      value={goalFiber}
                      onChange={(e) => {
                        setFiberAuto(false);
                        setGoalFiber(e.target.value);
                      }}
                      className="surface-input mt-1 h-11 w-full px-3 text-sm font-semibold tabular-nums"
                    />
                  </div>
                </div>

                {/* Collapsible Macros, Hydration, Steps, Sleep, Vitamins & Minerals */}
                <details className="micro-drawer rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)]">
                  <summary className="flex min-h-[44px] items-center justify-between gap-3 px-3.5 py-2.5 text-[13px] font-semibold text-[var(--text-primary)]">
                    <div className="flex items-center gap-2">
                      <ChevronDown
                        className="drawer-chevron h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>Macros, Vitamins &amp; Minerals</span>
                    </div>
                    <span className="truncate text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                      {goalProtein}P · {goalCarbs}C · {goalFats}F
                    </span>
                  </summary>

                  <div className="space-y-4 border-t border-[var(--hairline)] p-3.5">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label
                          htmlFor="g-date"
                          className="block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Effective from
                        </label>
                        <input
                          id="g-date"
                          type="date"
                          value={effectiveDate}
                          onChange={(e) => setEffectiveDate(e.target.value)}
                          className="surface-input mt-1 w-full px-2.5 py-2 text-sm"
                        />
                      </div>
                      {[
                        {
                          id: "g-pro",
                          label: "Protein (g)",
                          val: goalProtein,
                          set: setGoalProtein,
                        },
                        {
                          id: "g-carb",
                          label: "Carbs (g)",
                          val: goalCarbs,
                          set: setGoalCarbs,
                        },
                        {
                          id: "g-fat",
                          label: "Fats (g)",
                          val: goalFats,
                          set: setGoalFats,
                        },
                        {
                          id: "g-wat",
                          label: "Water (ml)",
                          val: goalWater,
                          set: setGoalWater,
                        },
                        {
                          id: "g-omg",
                          label: "Omega-3 (mg)",
                          val: goalOmega3,
                          set: setGoalOmega3,
                        },
                        {
                          id: "g-stp",
                          label: "Steps target",
                          val: goalSteps,
                          set: setGoalSteps,
                        },
                        {
                          id: "g-slp",
                          label: "Sleep target (hrs)",
                          val: goalSleep,
                          set: setGoalSleep,
                        },
                      ].map((f) => (
                        <div key={f.id}>
                          <label
                            htmlFor={f.id}
                            className="block text-xs font-medium text-[var(--text-secondary)]"
                          >
                            {f.label}
                          </label>
                          <input
                            id={f.id}
                            type="number"
                            inputMode="decimal"
                            value={f.val}
                            onChange={(e) => f.set(e.target.value)}
                            className="surface-input mt-1 w-full px-3 py-2 text-sm font-semibold tabular-nums"
                          />
                        </div>
                      ))}
                    </div>

                    <fieldset className="surface-inset p-3">
                      <legend className="px-1 text-xs font-semibold text-[var(--text-secondary)]">
                        Vitamins
                      </legend>
                      <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {[
                          {
                            id: "gv-a",
                            label: "Vit A (mcg)",
                            val: goalVitA,
                            set: setGoalVitA,
                          },
                          {
                            id: "gv-b",
                            label: "Vit B (mg)",
                            val: goalVitB,
                            set: setGoalVitB,
                          },
                          {
                            id: "gv-c",
                            label: "Vit C (mg)",
                            val: goalVitC,
                            set: setGoalVitC,
                          },
                          {
                            id: "gv-d",
                            label: "Vit D (IU)",
                            val: goalVitD,
                            set: setGoalVitD,
                          },
                          {
                            id: "gv-k",
                            label: "Vit K (mcg)",
                            val: goalVitK,
                            set: setGoalVitK,
                          },
                        ].map((f) => (
                          <div key={f.id}>
                            <label
                              htmlFor={f.id}
                              className="block text-xs font-medium text-[var(--text-muted)]"
                            >
                              {f.label}
                            </label>
                            <input
                              id={f.id}
                              type="number"
                              inputMode="decimal"
                              value={f.val}
                              onChange={(e) => f.set(e.target.value)}
                              className="surface-input mt-1 w-full px-2.5 py-1.5 text-sm tabular-nums"
                            />
                          </div>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset className="surface-inset p-3">
                      <legend className="px-1 text-xs font-semibold text-[var(--text-secondary)]">
                        Minerals
                      </legend>
                      <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-5">
                        {[
                          {
                            id: "gm-fe",
                            label: "Iron (mg)",
                            val: goalIron,
                            set: setGoalIron,
                          },
                          {
                            id: "gm-mg",
                            label: "Magnesium (mg)",
                            val: goalMg,
                            set: setGoalMg,
                          },
                          {
                            id: "gm-zn",
                            label: "Zinc (mg)",
                            val: goalZinc,
                            set: setGoalZinc,
                          },
                          {
                            id: "gm-ca",
                            label: "Calcium (mg)",
                            val: goalCa,
                            set: setGoalCa,
                          },
                          {
                            id: "gm-k",
                            label: "Potassium (mg)",
                            val: goalK,
                            set: setGoalK,
                          },
                        ].map((f) => (
                          <div key={f.id}>
                            <label
                              htmlFor={f.id}
                              className="block text-xs font-medium text-[var(--text-muted)]"
                            >
                              {f.label}
                            </label>
                            <input
                              id={f.id}
                              type="number"
                              inputMode="decimal"
                              value={f.val}
                              onChange={(e) => f.set(e.target.value)}
                              className="surface-input mt-1 w-full px-2.5 py-1.5 text-sm tabular-nums"
                            />
                          </div>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                </details>

                <button
                  type="submit"
                  disabled={savingGoals}
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                  className="btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-[15px] font-semibold disabled:opacity-50"
                >
                  <span>{savingGoals ? "Updating" : "Save"}</span>
                </button>
              </form>
            </BentoCard>

            {/* Saved Splits Switcher */}
            {splits.length > 0 && (
              <BentoCard
                title="Saved Workout Plan"
                action={
                  <span className="text-xs font-semibold tabular-nums text-[var(--text-muted)]">
                    {splits.length} / {MAX_SAVED_PLANS}
                  </span>
                }
              >
                <ul className="divide-y divide-[var(--hairline)]">
                  {splits.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-[var(--text-primary)]">
                          {s.name}
                        </p>
                        <p className="text-xs text-[var(--text-muted)]">
                          {s.days_per_week} sessions in rotation
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {s.is_active ? (
                          <StatusBadge label="Active" tone="success" />
                        ) : (
                          <button
                            type="button"
                            disabled={savingSplit}
                            onClick={() => void handleActivateExistingSplit(s)}
                            className="btn-press rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                          >
                            Activate
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={savingSplit}
                          onClick={() => startEditSplit(s)}
                          aria-label={`Edit ${s.name}`}
                          className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                        <button
                          type="button"
                          disabled={savingSplit || splits.length <= 1}
                          onClick={() => void handleDeleteSplit(s)}
                          aria-label={`Delete ${s.name}`}
                          className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] disabled:opacity-35"
                        >
                          <Trash2
                            className="h-3.5 w-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </BentoCard>
            )}

            {/* Workout Split Builder (Collapsible) */}
            <div ref={builderSectionRef}>
              <section className="surface-card min-w-0">
                <div className="flex min-h-[48px] items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
                  <button
                    type="button"
                    aria-expanded={planBuilderOpen}
                    onClick={() => setPlanBuilderOpen((v) => !v)}
                    className="btn-press flex min-w-0 flex-1 items-center gap-2 text-left text-[17px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]"
                  >
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform ${
                        planBuilderOpen ? "rotate-180" : ""
                      }`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {editingSplitId ? "Edit Plan" : "Create New Plan"}
                    </span>
                  </button>
                  {editingSplitId && (
                    <button
                      type="button"
                      onClick={resetBuilderToCreate}
                      className="btn-press shrink-0 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                    >
                      Cancel
                    </button>
                  )}
                </div>

                {planBuilderOpen && (
                  <div className="space-y-4 border-t border-[var(--hairline)] px-4 pb-4 pt-3.5 sm:px-5">
                    {!editingSplitId && splits.length >= MAX_SAVED_PLANS && (
                      <p className="surface-inset px-3 py-2.5 text-xs font-medium text-[var(--text-secondary)]">
                        Maximum {MAX_SAVED_PLANS} workout plans saved. Delete an
                        existing plan above to create a new one, or tap Edit on
                        a saved plan.
                      </p>
                    )}

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="split-name"
                          className="block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Split name
                        </label>
                        <input
                          id="split-name"
                          type="text"
                          value={splitName}
                          onChange={(e) => setSplitName(e.target.value)}
                          placeholder="e.g. Push / Pull / Legs"
                          autoComplete="off"
                          aria-autocomplete="none"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="surface-input mt-1 w-full px-3 py-2 text-sm font-semibold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="split-desc"
                          className="block text-xs font-medium text-[var(--text-secondary)]"
                        >
                          Notes or description
                        </label>
                        <input
                          id="split-desc"
                          type="text"
                          value={splitDescription}
                          onChange={(e) => setSplitDescription(e.target.value)}
                          placeholder="Optional description"
                          autoComplete="off"
                          aria-autocomplete="none"
                          autoCorrect="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          className="surface-input mt-1 w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      {builderDays.map((day, dayIdx) => (
                        <div
                          key={`${day.sequence_order}-${dayIdx}`}
                          className="surface-inset space-y-2.5 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--text-muted)]">
                              Session {dayIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeBuilderDay(dayIdx)}
                              aria-label={`Remove session ${dayIdx + 1}`}
                              className="btn-press inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2
                                className="h-4 w-4"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              type="text"
                              value={day.day_name}
                              onChange={(e) =>
                                updateBuilderDayField(
                                  dayIdx,
                                  "day_name",
                                  e.target.value,
                                )
                              }
                              placeholder="Day name (Push A)"
                              aria-label={`Session ${dayIdx + 1} name`}
                              autoComplete="off"
                              aria-autocomplete="none"
                              autoCorrect="off"
                              autoCapitalize="none"
                              spellCheck={false}
                              className="surface-input px-2.5 py-1.5 text-sm font-semibold"
                            />
                            <input
                              type="text"
                              value={day.focus}
                              onChange={(e) =>
                                updateBuilderDayField(
                                  dayIdx,
                                  "focus",
                                  e.target.value,
                                )
                              }
                              placeholder="Muscle focus"
                              aria-label={`Session ${dayIdx + 1} focus`}
                              autoComplete="off"
                              aria-autocomplete="none"
                              autoCorrect="off"
                              autoCapitalize="none"
                              spellCheck={false}
                              className="surface-input px-2.5 py-1.5 text-sm"
                            />
                          </div>

                          <div className="space-y-2">
                            {day.exercises.map((ex, exIdx) => (
                              <div
                                key={exIdx}
                                className="grid grid-cols-[1fr_48px_48px_48px_36px] items-center gap-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPickerTarget({ dayIdx, exIdx })
                                  }
                                  aria-label={`Select exercise for session ${dayIdx + 1} row ${exIdx + 1}`}
                                  className="surface-input btn-press flex h-9 min-w-0 items-center justify-between gap-1.5 px-2.5 text-left text-xs font-medium"
                                >
                                  <span
                                    className={`truncate ${
                                      ex.exercise_name
                                        ? "text-[var(--text-primary)]"
                                        : "text-[var(--text-muted)]"
                                    }`}
                                  >
                                    {ex.exercise_name || "Select exercise"}
                                  </span>
                                  <ChevronRight
                                    className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                </button>
                                <input
                                  type="number"
                                  min="1"
                                  value={ex.target_sets}
                                  onChange={(e) =>
                                    updateBuilderExercise(
                                      dayIdx,
                                      exIdx,
                                      "target_sets",
                                      Number(e.target.value) || 1,
                                    )
                                  }
                                  aria-label="Target sets"
                                  title="Sets"
                                  className="surface-input h-9 px-1.5 text-center text-xs tabular-nums"
                                />
                                <input
                                  type="number"
                                  min="1"
                                  value={ex.target_reps_min}
                                  onChange={(e) =>
                                    updateBuilderExercise(
                                      dayIdx,
                                      exIdx,
                                      "target_reps_min",
                                      Number(e.target.value) || 1,
                                    )
                                  }
                                  aria-label="Min reps"
                                  title="Min reps"
                                  className="surface-input h-9 px-1.5 text-center text-xs tabular-nums"
                                />
                                <input
                                  type="number"
                                  min="1"
                                  value={ex.target_reps_max}
                                  onChange={(e) =>
                                    updateBuilderExercise(
                                      dayIdx,
                                      exIdx,
                                      "target_reps_max",
                                      Number(e.target.value) || 1,
                                    )
                                  }
                                  aria-label="Max reps"
                                  title="Max reps"
                                  className="surface-input h-9 px-1.5 text-center text-xs tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    removeBuilderExercise(dayIdx, exIdx)
                                  }
                                  aria-label="Remove exercise"
                                  className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                                >
                                  <Trash2
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.75}
                                    aria-hidden="true"
                                  />
                                </button>
                              </div>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={() => addBuilderExercise(dayIdx)}
                            className="btn-press inline-flex items-center gap-1 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                          >
                            <Plus
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            <span>Add Exercise</span>
                          </button>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={builderDays.length >= 7}
                        onClick={addBuilderDay}
                        className="btn-press inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-45"
                      >
                        <span>Add Day</span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          savingSplit ||
                          (!editingSplitId && splits.length >= MAX_SAVED_PLANS)
                        }
                        onClick={() => void handleApplyBuilderSplit()}
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                        className="btn-press inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] px-4 py-2.5 text-[13px] font-semibold disabled:opacity-50"
                      >
                        <span>
                          {savingSplit
                            ? "Saving"
                            : editingSplitId
                              ? "Save Changes"
                              : "Save"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>

      <ExercisePickerDialog
        open={pickerTarget !== null}
        currentExerciseName={
          pickerTarget
            ? builderDays[pickerTarget.dayIdx]?.exercises[pickerTarget.exIdx]
                ?.exercise_name
            : undefined
        }
        onSelect={(item) => {
          if (!pickerTarget) return;
          updateBuilderExercise(
            pickerTarget.dayIdx,
            pickerTarget.exIdx,
            "exercise_name",
            item.name,
          );
        }}
        onClose={() => setPickerTarget(null)}
      />

      <ToastRegion toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
