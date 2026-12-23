import {
  CheckCircle2,
  ChevronDown,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BentoCard } from "../components/BentoCard";
import { DateSwitcherHeader } from "../components/DateSwitcherHeader";
import {
  MealSlotPicker,
  type MealSlotOption,
} from "../components/MealSlotPicker";
import { ToastRegion, type ToastMessage } from "../components/ToastRegion";
import { UnitsGramsInput } from "../components/UnitsGramsInput";
import { useTheme } from "../hooks/useTheme";
import { api } from "../services/api";
import type {
  DailyNutritionResponse,
  MasterFoodDatabankItem,
  MealSlot,
  NutritionLogEntry,
  QuickAddMealItem,
} from "../types/fitness.types";
import { getTodayIsoDate } from "../utils/date";
import { NO_AUTOFILL_TEXT_PROPS } from "../utils/noAutofill";

const VITAMIN_FIELDS = [
  { key: "vitamin_a_mcg", label: "Vit A (mcg)", defaultVal: 900 },
  { key: "vitamin_b_complex_mg", label: "Vit B (mg)", defaultVal: 50 },
  { key: "vitamin_c_mg", label: "Vit C (mg)", defaultVal: 90 },
  { key: "vitamin_d_iu", label: "Vit D (IU)", defaultVal: 600 },
  { key: "vitamin_k_mcg", label: "Vit K (mcg)", defaultVal: 120 },
] as const;

const MINERAL_FIELDS = [
  { key: "iron_mg", label: "Iron (mg)", defaultVal: 8 },
  { key: "magnesium_mg", label: "Mg (mg)", defaultVal: 400 },
  { key: "zinc_mg", label: "Zinc (mg)", defaultVal: 11 },
  { key: "calcium_mg", label: "Calcium (mg)", defaultVal: 1000 },
  { key: "potassium_mg", label: "Potassium (mg)", defaultVal: 3400 },
] as const;

/**
 * Default meal slot based on local time of day:
 * - 05:00 to 11:00 -> breakfast
 * - 12:00 to 15:00 -> lunch
 * - 15:00 to 19:00 -> snack
 * - 19:30 to 23:00 -> dinner
 * - All remaining times -> meal (General)
 */
function getDefaultMealSlotForTime(now: Date = new Date()): MealSlot {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins >= 300 && mins < 660) return "breakfast";
  if (mins >= 720 && mins < 900) return "lunch";
  if (mins >= 900 && mins < 1140) return "snack";
  if (mins >= 1170 && mins < 1380) return "dinner";
  return "meal";
}

type LogCategoryFilter = "all" | MealSlot;

const LOG_FILTER_OPTIONS: readonly MealSlotOption<LogCategoryFilter>[] = [
  { value: "all", label: "All" },
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "snack", label: "Snacks" },
  { value: "dinner", label: "Dinner" },
  { value: "meal", label: "General" },
  { value: "hydration", label: "Hydration" },
] as const;

function formatMealSlotLabel(slot: MealSlot): string {
  switch (slot) {
    case "breakfast":
      return "Breakfast";
    case "lunch":
      return "Lunch";
    case "snack":
      return "Snacks";
    case "dinner":
      return "Dinner";
    case "hydration":
      return "Hydration";
    default:
      return "General";
  }
}

type ChartMetricKey = "calories" | "protein_g" | "carbs_g" | "fats_g";

const CHART_METRIC_OPTIONS: readonly {
  key: ChartMetricKey;
  label: string;
  unit: string;
}[] = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "protein_g", label: "Protein", unit: "g" },
  { key: "carbs_g", label: "Carbs", unit: "g" },
  { key: "fats_g", label: "Fats", unit: "g" },
] as const;

const MEAL_BUDGET_BUCKETS: readonly {
  key: "breakfast" | "lunch" | "snacks" | "dinner";
  label: string;
  share: number;
  slots: readonly MealSlot[];
}[] = [
  { key: "breakfast", label: "Breakfast", share: 0.3, slots: ["breakfast"] },
  { key: "lunch", label: "Lunch", share: 0.35, slots: ["lunch"] },
  { key: "snacks", label: "Snacks", share: 0.1, slots: ["snack", "meal"] },
  { key: "dinner", label: "Dinner", share: 0.25, slots: ["dinner"] },
] as const;

export function Nutrition() {
  const { resolvedScheme } = useTheme();
  const searchInputId = useId();
  const [searchFieldName] = useState(
    () => `food-filter-${Math.random().toString(36).slice(2, 8)}`,
  );
  const todayIso = getTodayIsoDate();
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [daily, setDaily] = useState<DailyNutritionResponse | null>(null);
  const [quickAddSlot, setQuickAddSlot] = useState<MealSlot>(() =>
    getDefaultMealSlotForTime(),
  );
  const [quickAddMeals, setQuickAddMeals] = useState<QuickAddMealItem[]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [databankResults, setDatabankResults] = useState<
    MasterFoodDatabankItem[]
  >([]);
  const [searching, setSearching] = useState<boolean>(false);
  const [selectedFood, setSelectedFood] =
    useState<MasterFoodDatabankItem | null>(null);
  const [selectedUnits, setSelectedUnits] = useState<string>("1");
  const [selectedGrams, setSelectedGrams] = useState<string>("100");
  const [databankSlot, setDatabankSlot] = useState<MealSlot>(() =>
    getDefaultMealSlotForTime(),
  );

  const [mealName, setMealName] = useState<string>("");
  const [servingGrams, setServingGrams] = useState<string>("100");
  const [calories, setCalories] = useState<string>("");
  const [protein, setProtein] = useState<string>("");
  const [carbs, setCarbs] = useState<string>("");
  const [fats, setFats] = useState<string>("");
  const [fiberGrams, setFiberGrams] = useState<string>("");
  const [waterMl, setWaterMl] = useState<string>("");
  const [omega3Mg, setOmega3Mg] = useState<string>("");
  const [vitamins, setVitamins] = useState<Record<string, string>>({});
  const [minerals, setMinerals] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);

  const [logCategoryFilter, setLogCategoryFilter] =
    useState<LogCategoryFilter>("all");
  const [chartMetric, setChartMetric] = useState<ChartMetricKey>("calories");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editUnits, setEditUnits] = useState<string>("1");
  const [editGrams, setEditGrams] = useState<string>("");
  const [editServingGrams, setEditServingGrams] = useState<number>(100);
  const [editCalories, setEditCalories] = useState<string>("");
  const [editProtein, setEditProtein] = useState<string>("");
  const [editCarbs, setEditCarbs] = useState<string>("");
  const [editFats, setEditFats] = useState<string>("");
  const [editWater, setEditWater] = useState<string>("");

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      setToast({ id: `${Date.now()}`, text, tone });
    },
    [],
  );

  const chartTheme = useMemo(
    () =>
      resolvedScheme === "dark"
        ? {
            grid: "rgba(245, 245, 247, 0.1)",
            tick: "#8e8e96",
            accent: "#0969da",
            budget: "rgba(245, 245, 247, 0.24)",
            tooltipBg: "#1c1c20",
            tooltipBorder: "rgba(245, 245, 247, 0.16)",
            tooltipText: "#f5f5f7",
          }
        : {
            grid: "rgba(17, 17, 19, 0.08)",
            tick: "#66666e",
            accent: "#0066cc",
            budget: "rgba(17, 17, 19, 0.18)",
            tooltipBg: "#ffffff",
            tooltipBorder: "rgba(17, 17, 19, 0.14)",
            tooltipText: "#111113",
          },
    [resolvedScheme],
  );

  const selectedChartOption =
    CHART_METRIC_OPTIONS.find((opt) => opt.key === chartMetric) ??
    CHART_METRIC_OPTIONS[0];

  const mealChartData = useMemo(() => {
    const goals = daily?.goals ?? {
      calories: 2400,
      protein_g: 150,
      carbs_g: 290,
      fats_g: 70,
    };
    const dailyTarget = Number(goals[chartMetric] ?? 0);
    const logs = (daily?.logs ?? []).filter(
      (entry) => entry.meal_slot !== "hydration",
    );

    return MEAL_BUDGET_BUCKETS.map((bucket) => {
      const consumedRaw = logs.reduce((acc, entry) => {
        if (!bucket.slots.includes(entry.meal_slot)) return acc;
        return acc + Number(entry[chartMetric] ?? 0);
      }, 0);
      return {
        slot: bucket.label,
        sharePct: Math.round(bucket.share * 100),
        budget: Math.round(dailyTarget * bucket.share),
        consumed: Math.round(consumedRaw),
      };
    });
  }, [daily, chartMetric]);

  const loadData = useCallback(
    async (date: string, slot: MealSlot = quickAddSlot) => {
      try {
        const [dailyRes, quickAddRes] = await Promise.all([
          api.getDailyNutrition(date),
          api.getQuickAddMeals(slot, 5),
        ]);
        setDaily(dailyRes);
        setQuickAddMeals(quickAddRes);
      } catch {
        // Offline preview
      }
    },
    [quickAddSlot],
  );

  useEffect(() => {
    void loadData(selectedDate, quickAddSlot);
  }, [selectedDate, quickAddSlot, loadData]);

  // Auto-sync Quick Add meal slot whenever the local time window transitions
  useEffect(() => {
    const syncSlot = () => {
      const next = getDefaultMealSlotForTime();
      setQuickAddSlot((prev) => (prev === next ? prev : next));
    };
    const interval = window.setInterval(syncSlot, 30_000);
    window.addEventListener("focus", syncSlot);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncSlot);
    };
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setDatabankResults([]);
      setSearching(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setSearching(true);
      api
        .searchFoodDatabank({ q: trimmed, limit: 12 })
        .then((res) => {
          setDatabankResults(res.items);
        })
        .catch(() => {
          setDatabankResults([]);
        })
        .finally(() => setSearching(false));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const getServingGrams = (food: MasterFoodDatabankItem | null): number =>
    food && food.default_serving_grams > 0 ? food.default_serving_grams : 100;

  const getEntryServingGrams = (entry: NutritionLogEntry): number => {
    if (entry.default_serving_grams && entry.default_serving_grams > 0) {
      return entry.default_serving_grams;
    }
    if (entry.quantity_grams && entry.quantity_grams > 0 && entry.servings > 0) {
      return entry.quantity_grams / entry.servings;
    }
    return 100;
  };

  const handleSelectDatabankFood = (food: MasterFoodDatabankItem) => {
    const defaultGrams = getServingGrams(food);
    setSelectedFood(food);
    setSelectedUnits("1");
    setSelectedGrams(String(Math.round(defaultGrams * 10) / 10));
    setDatabankSlot(getDefaultMealSlotForTime());
  };

  const handleLogDatabankFood = async () => {
    if (!selectedFood || submitting) return;
    const grams = Number(selectedGrams);
    if (!Number.isFinite(grams) || grams <= 0) {
      showToast("Enter a valid quantity in units or grams", "error");
      return;
    }
    setSubmitting(true);
    try {
      await api.logNutrition({
        log_date: selectedDate,
        food_code: selectedFood.food_code,
        quantity_grams: grams,
        meal_slot: databankSlot,
      });
      showToast(`Logged ${selectedFood.food_name} (${grams} g)`, "success");
      setSelectedFood(null);
      await loadData(selectedDate);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to log food",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickAddMeal = async (item: QuickAddMealItem) => {
    if (submitting) return;
    setSubmitting(true);
    const activeSlot = getDefaultMealSlotForTime();
    setQuickAddSlot(activeSlot);
    try {
      await api.logNutrition({
        log_date: selectedDate,
        meal_slot: activeSlot,
        ...(item.food_code
          ? {
              food_code: item.food_code,
              quantity_grams: item.quantity_grams ?? undefined,
            }
          : item.saved_food_id
            ? {
                saved_food_id: item.saved_food_id,
                servings: item.servings || 1,
              }
            : {
                meal_name: item.meal_name,
                calories: item.calories,
                protein_g: item.protein_g,
                carbs_g: item.carbs_g,
                fats_g: item.fats_g,
                fiber_g: item.fiber_g ?? 0,
                water_ml: item.water_ml,
                omega3_mg: item.omega3_mg,
                vitamins_json: item.vitamins_json,
                minerals_json: item.minerals_json,
              }),
      });
      showToast(
        `Logged ${item.meal_name} (${formatMealSlotLabel(activeSlot)})`,
        "success",
      );
      await loadData(selectedDate, activeSlot);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to log quick meal",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMicroCheckbox = (
    setter: React.Dispatch<React.SetStateAction<Record<string, string>>>,
    key: string,
    defaultVal: number,
    checked: boolean,
  ) => {
    setter((prev) => ({
      ...prev,
      [key]: checked ? String(defaultVal) : "",
    }));
  };

  const buildMicroMap = (source: Record<string, string>) => {
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(source)) {
      const n = Number(v);
      if (v.trim() !== "" && Number.isFinite(n) && n > 0) {
        out[k] = n;
      }
    }
    return out;
  };

  const handleCustomSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = mealName.trim();
    if (!cleanName) {
      showToast("Enter a meal or food name", "error");
      return;
    }
    const gramsNum = Number(servingGrams);
    if (!Number.isFinite(gramsNum) || gramsNum <= 0) {
      showToast("Enter a valid 1-serving weight in grams", "error");
      return;
    }
    setSubmitting(true);
    try {
      const vitMap = buildMicroMap(vitamins);
      const minMap = buildMicroMap(minerals);

      const calNum = Number(calories) || 0;
      const proNum = Number(protein) || 0;
      const carbNum = Number(carbs) || 0;
      const fatNum = Number(fats) || 0;
      const fiberNum = Number(fiberGrams) || 0;
      const watNum = Math.round(Number(waterMl) || 0);
      const omegaNum = Number(omega3Mg) || 0;

      // Save custom meal to shared master food databank in Supabase (per-100g scaled)
      const createdFood = await api.createCustomFood({
        food_name: cleanName,
        default_serving_grams: gramsNum,
        calories: calNum,
        protein_g: proNum,
        carbs_g: carbNum,
        fats_g: fatNum,
        fiber_g: fiberNum,
        omega3_mg: omegaNum,
        vitamins_json: vitMap,
        minerals_json: minMap,
      });

      const activeSlot = getDefaultMealSlotForTime();
      setQuickAddSlot(activeSlot);

      // Log 1 serving into Today's Log for the current time-of-day meal slot
      await api.logNutrition({
        log_date: selectedDate,
        food_code: createdFood.food_code,
        quantity_grams: gramsNum,
        meal_slot: activeSlot,
        water_ml: watNum,
      });

      showToast(`Saved "${cleanName}"`, "success");
      setMealName("");
      setServingGrams("100");
      setCalories("");
      setProtein("");
      setCarbs("");
      setFats("");
      setFiberGrams("");
      setWaterMl("");
      setOmega3Mg("");
      setVitamins({});
      setMinerals({});
      await loadData(selectedDate, activeSlot);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save custom meal",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (entry: NutritionLogEntry) => {
    const unitWeight = getEntryServingGrams(entry);
    const grams = entry.quantity_grams;
    const computedUnits =
      grams != null
        ? Math.round((grams / unitWeight) * 100) / 100
        : entry.servings > 0
          ? Math.round(entry.servings * 100) / 100
          : 1;
    setEditingId(entry.id);
    setEditServingGrams(unitWeight);
    setEditUnits(String(computedUnits));
    setEditGrams(grams != null ? String(grams) : "");
    setEditCalories(String(entry.calories));
    setEditProtein(String(entry.protein_g));
    setEditCarbs(String(entry.carbs_g));
    setEditFats(String(entry.fats_g));
    setEditWater(String(entry.water_ml));
  };

  const handleSaveEdit = async (entry: NutritionLogEntry) => {
    try {
      const payload: Parameters<typeof api.updateNutritionLog>[1] = {};
      if (entry.food_code) {
        const grams = Number(editGrams);
        if (!Number.isFinite(grams) || grams <= 0) {
          showToast("Enter a valid quantity in units or grams", "error");
          return;
        }
        payload.quantity_grams = grams;
      } else {
        payload.calories = Number(editCalories) || 0;
        payload.protein_g = Number(editProtein) || 0;
        payload.carbs_g = Number(editCarbs) || 0;
        payload.fats_g = Number(editFats) || 0;
        payload.water_ml = Math.round(Number(editWater) || 0);
      }
      await api.updateNutritionLog(entry.id, payload);
      setEditingId(null);
      showToast("Meal updated", "success");
      await loadData(selectedDate);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to update meal",
        "error",
      );
    }
  };

  const handleDeleteLog = async (id: string) => {
    try {
      await api.deleteNutritionLog(id);
      showToast("Meal removed", "info");
      await loadData(selectedDate);
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to delete meal",
        "error",
      );
    }
  };

  const totals = daily?.totals;
  const goals = daily?.goals;
  const parsedGrams = Number(selectedGrams) || 0;
  const previewFactor = parsedGrams / 100;

  const summaryMetrics = [
    {
      label: "Calories",
      consumed: totals?.calories ?? 0,
      target: goals?.calories ?? 2400,
      unit: "",
      canExceed: true,
    },
    {
      label: "Protein",
      consumed: totals?.protein_g ?? 0,
      target: goals?.protein_g ?? 150,
      unit: "g",
      canExceed: false,
    },
    {
      label: "Fats",
      consumed: totals?.fats_g ?? 0,
      target: goals?.fats_g ?? 70,
      unit: "g",
      canExceed: true,
    },
    {
      label: "Water",
      consumed: totals?.water_ml ?? 0,
      target: goals?.water_ml ?? 3000,
      unit: "ml",
      canExceed: false,
    },
  ];

  const handleDateChange = (nextDate: string) => {
    setSelectedDate(nextDate);
    setEditingId(null);
  };

  return (
    <div className="space-y-4">
      <DateSwitcherHeader
        selectedDate={selectedDate}
        todayIso={todayIso}
        onChange={handleDateChange}
      />

      {/* Daily Remaining / Complete / Exceeded Bento Card */}
      <BentoCard title="Checklist">
        <div className="grid grid-cols-4 gap-2">
          {summaryMetrics.map((item) => {
            const consumedRounded = Math.round(item.consumed);
            const targetRounded = Math.round(item.target);
            const remaining = Math.max(0, targetRounded - consumedRounded);
            const exceededBy = Math.max(0, consumedRounded - targetRounded);

            const isExceeded =
              Boolean(daily) && item.canExceed && exceededBy > 0;
            const isComplete =
              Boolean(daily) && !isExceeded && consumedRounded >= targetRounded;

            return (
              <div
                key={item.label}
                style={
                  isExceeded
                    ? {
                        borderColor: "var(--danger)",
                        backgroundColor: "var(--danger-soft)",
                      }
                    : isComplete
                      ? {
                          borderColor: "var(--positive)",
                          backgroundColor: "var(--positive-soft)",
                        }
                      : undefined
                }
                className="surface-inset flex min-w-0 flex-col items-center justify-center rounded-[12px] px-2 py-3 text-center"
              >
                <p
                  className={`w-full truncate text-xs font-medium ${
                    isExceeded
                      ? "text-[var(--danger)]"
                      : isComplete
                        ? "text-[var(--positive)]"
                        : "text-[var(--text-muted)]"
                  }`}
                >
                  {item.label}
                </p>

                {!daily ? (
                  <p className="mt-1.5 text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                    —
                  </p>
                ) : isExceeded ? (
                  <div className="mt-1.5">
                    <p className="truncate text-[13px] font-semibold tabular-nums text-[var(--danger)] sm:text-[14px]">
                      +{exceededBy}
                      {item.unit ? ` ${item.unit}` : ""}
                    </p>
                  </div>
                ) : isComplete ? (
                  <div className="mt-1.5 inline-flex items-center justify-center gap-1 text-[var(--positive)]">
                    <CheckCircle2
                      className="h-5.5 w-5.5 shrink-0 sm:h-4 sm:w-4"
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </div>
                ) : (
                  <p className="mt-1.5 truncate text-[15px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {remaining}
                    {item.unit ? ` ${item.unit}` : ""}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </BentoCard>

      {/* Quick Add (Top 5 most frequent meals for current time-of-day slot) */}
      <BentoCard
        title="Quick Add"
        action={
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {formatMealSlotLabel(quickAddSlot)}
          </span>
        }
      >
        {quickAddMeals.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">
            No {formatMealSlotLabel(quickAddSlot)} meals logged yet.
          </p>
        ) : (
          <div className="-mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
            {quickAddMeals.map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={submitting}
                onClick={() => void handleQuickAddMeal(item)}
                className="surface-inset btn-press flex min-w-[152px] max-w-[176px] shrink-0 flex-col items-start justify-between p-3 text-left hover:border-[var(--hairline-strong)] disabled:opacity-50"
              >
                <div className="w-full">
                  <p className="line-clamp-1 text-[13px] font-semibold text-[var(--text-primary)]">
                    {item.meal_name}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--text-muted)]">
                    {item.quantity_label}
                  </p>
                </div>
                <div className="mt-2.5 flex w-full items-center justify-between text-xs font-semibold tabular-nums">
                  <span className="text-[var(--text-secondary)]">
                    {Math.round(item.calories)} kcal
                  </span>
                  <span className="text-[var(--positive)]">
                    {Math.round(item.protein_g)} g
                  </span>
                </div>
              </button>
            ))}
          </div>
        )}
      </BentoCard>

      {/* Master Food Databank Search */}
      <BentoCard title="Search Food">
        <search>
          <label htmlFor={searchInputId} className="sr-only">
            Search Food
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <input
              id={searchInputId}
              name={searchFieldName}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="roti, dal, egg, paneer, banana"
              autoComplete="off"
              aria-autocomplete="none"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              data-lpignore="true"
              data-form-type="other"
              className="surface-input w-full py-2.5 pl-9 pr-3 text-base"
            />
          </div>
        </search>

        {selectedFood && (
          <div className="surface-inset mt-3 border-[var(--accent)] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {selectedFood.food_name}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  1 {selectedFood.servings_unit} (
                  {selectedFood.default_serving_grams} g)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFood(null)}
                aria-label="Close food selection"
                className="btn-press inline-flex h-10 w-10 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 min-[440px]:grid-cols-[1.45fr_1fr]">
              <div>
                <label
                  htmlFor="databank-units"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Add Quantity
                </label>
                <UnitsGramsInput
                  unitsId="databank-units"
                  gramsId="databank-grams"
                  units={selectedUnits}
                  grams={selectedGrams}
                  servingGrams={getServingGrams(selectedFood)}
                  onChange={({ units, grams }) => {
                    setSelectedUnits(units);
                    setSelectedGrams(grams);
                  }}
                />
              </div>
              <div>
                <label
                  id="databank-slot-label"
                  htmlFor="databank-slot"
                  className="block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Meal Slot
                </label>
                <MealSlotPicker
                  id="databank-slot"
                  labelId="databank-slot-label"
                  value={databankSlot}
                  onChange={setDatabankSlot}
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--hairline)] pt-3">
              <p className="text-xs font-medium tabular-nums text-[var(--text-secondary)]">
                {Math.round(selectedFood.calories_per_100g * previewFactor)}{" "}
                kcal ·{" "}
                {(selectedFood.protein_per_100g * previewFactor).toFixed(1)} g P
                · {(selectedFood.carbs_per_100g * previewFactor).toFixed(1)} g C
                · {(selectedFood.fats_per_100g * previewFactor).toFixed(1)} g F
                · {(selectedFood.fibre_per_100g * previewFactor).toFixed(1)} g Fiber
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleLogDatabankFood()}
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
                className="btn-press inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-[13px] font-semibold disabled:opacity-50"
              >
                <span>Save</span>
              </button>
            </div>
          </div>
        )}

        {searchQuery.trim().length > 0 && (
          <div className="mt-3 max-h-60 divide-y divide-[var(--hairline)] overflow-y-auto">
            {searching ? (
              <p className="py-3 text-[13px] text-[var(--text-muted)]">
                Searching foods
              </p>
            ) : databankResults.length === 0 ? (
              <p className="py-3 text-[13px] text-[var(--text-muted)]">
                No results: add custom meal
              </p>
            ) : (
              databankResults.map((item) => (
                <button
                  key={item.food_code}
                  type="button"
                  onClick={() => handleSelectDatabankFood(item)}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                      {item.food_name}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {item.default_serving_nutrition.serving_unit_label} ·{" "}
                      {item.dataset_source === "indian_databank"
                        ? "Indian"
                        : item.dataset_source === "custom"
                          ? "Custom"
                          : "Global"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                    <p>
                      {Math.round(item.default_serving_nutrition.calories)} kcal
                    </p>
                    <p className="text-[var(--text-muted)]">
                      {item.default_serving_nutrition.protein_g} g P
                    </p>
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </BentoCard>

      {/* Collapsible Custom Meal & Micronutrients Form */}
      <section className="surface-card min-w-0">
        <details className="micro-drawer">
          <summary className="flex min-h-[56px] list-none items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <h2 className="font-display text-[17px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
                Custom Meal
              </h2>
            </div>
            <ChevronDown
              className="drawer-chevron h-4 w-4 shrink-0 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </summary>

          <div className="border-t border-[var(--hairline)] px-4 pb-4 pt-3.5 sm:px-5 sm:pb-5">
            <form
              autoComplete="off"
              onSubmit={(e) => void handleCustomSubmit(e)}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="custom-meal-name"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Meal name*
                  </label>
                  <input
                    id="custom-meal-name"
                    name={`custom-meal-${searchFieldName}`}
                    type="text"
                    required
                    value={mealName}
                    onChange={(e) => setMealName(e.target.value)}
                    placeholder="3 Whole eggs and toast"
                    {...NO_AUTOFILL_TEXT_PROPS}
                    className="surface-input mt-1 w-full px-3 py-2 text-base"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-serving-grams"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    1 serving (grams) *
                  </label>
                  <input
                    id="custom-serving-grams"
                    type="number"
                    inputMode="decimal"
                    min="0.5"
                    step="0.5"
                    required
                    value={servingGrams}
                    onChange={(e) => setServingGrams(e.target.value)}
                    placeholder="100"
                    className="surface-input mt-1 w-full px-3 py-2 text-base tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {[
                  {
                    id: "c-kcal",
                    label: "Calories (kcal)",
                    val: calories,
                    set: setCalories,
                  },
                  {
                    id: "c-pro",
                    label: "Protein (g)",
                    val: protein,
                    set: setProtein,
                  },
                  {
                    id: "c-carb",
                    label: "Carbs (g)",
                    val: carbs,
                    set: setCarbs,
                  },
                  { id: "c-fat", label: "Fats (g)", val: fats, set: setFats },
                  {
                    id: "c-fiber",
                    label: "Fiber (g)",
                    val: fiberGrams,
                    set: setFiberGrams,
                  },
                  {
                    id: "c-water",
                    label: "Water (ml)",
                    val: waterMl,
                    set: setWaterMl,
                  },
                  {
                    id: "c-omega",
                    label: "Omega-3 (mg)",
                    val: omega3Mg,
                    set: setOmega3Mg,
                  },
                ].map((field) => (
                  <div key={field.id}>
                    <label
                      htmlFor={field.id}
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      {field.label}
                    </label>
                    <input
                      id={field.id}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="0.1"
                      value={field.val}
                      onChange={(e) => field.set(e.target.value)}
                      placeholder="0"
                      className="surface-input mt-1 w-full px-3 py-2 text-base tabular-nums"
                    />
                  </div>
                ))}
              </div>

              <fieldset className="surface-inset p-3">
                <legend className="px-1 text-xs font-semibold text-[var(--text-secondary)]">
                  Vitamins
                </legend>
                <div className="mt-1 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {VITAMIN_FIELDS.map(({ key, label, defaultVal }) => {
                    const isChecked = (Number(vitamins[key]) || 0) > 0;
                    return (
                      <div key={key} className="space-y-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              toggleMicroCheckbox(
                                setVitamins,
                                key,
                                defaultVal,
                                e.target.checked,
                              )
                            }
                            className="h-4 w-4"
                          />
                          <span>{label}</span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.1"
                          aria-label={label}
                          value={vitamins[key] ?? ""}
                          onChange={(e) =>
                            setVitamins((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="surface-input w-full px-2.5 py-1.5 text-sm tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <fieldset className="surface-inset p-3">
                <legend className="px-1 text-xs font-semibold text-[var(--text-secondary)]">
                  Minerals
                </legend>
                <div className="mt-1 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {MINERAL_FIELDS.map(({ key, label, defaultVal }) => {
                    const isChecked = (Number(minerals[key]) || 0) > 0;
                    return (
                      <div key={key} className="space-y-1">
                        <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={(e) =>
                              toggleMicroCheckbox(
                                setMinerals,
                                key,
                                defaultVal,
                                e.target.checked,
                              )
                            }
                            className="h-4 w-4"
                          />
                          <span>{label}</span>
                        </label>
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.1"
                          aria-label={label}
                          value={minerals[key] ?? ""}
                          onChange={(e) =>
                            setMinerals((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                          placeholder="0"
                          className="surface-input w-full px-2.5 py-1.5 text-sm tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              </fieldset>

              <button
                type="submit"
                disabled={submitting}
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
                className="btn-press inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[12px] px-4 py-3 text-[15px] font-semibold disabled:opacity-50"
              >
                <span>{submitting ? "Saving" : "Add Meal"}</span>
              </button>
            </form>
          </div>
        </details>
      </section>

      {/* Chronological Logged Meals */}
      <BentoCard
        title="Today's Log"
        action={
          <MealSlotPicker<LogCategoryFilter>
            id="log-category-filter"
            compact
            dialogTitle="Filter meal category"
            value={logCategoryFilter}
            onChange={setLogCategoryFilter}
            options={LOG_FILTER_OPTIONS}
          />
        }
      >
        {(() => {
          const allLogs = daily?.logs ?? [];
          const filteredLogs =
            logCategoryFilter === "all"
              ? allLogs
              : allLogs.filter((item) => item.meal_slot === logCategoryFilter);

          if (allLogs.length === 0) {
            return (
              <p className="text-[13px] text-[var(--text-muted)]">No entries</p>
            );
          }

          if (filteredLogs.length === 0) {
            return (
              <p className="text-[13px] text-[var(--text-muted)]">
                No {formatMealSlotLabel(logCategoryFilter as MealSlot)} entries
              </p>
            );
          }

          return (
            <div className="max-h-60 divide-y divide-[var(--hairline)] overflow-y-auto">
              {filteredLogs.map((entry) => {
                const isEditing = editingId === entry.id;
                const slotLabel = formatMealSlotLabel(entry.meal_slot);
                const subText =
                  entry.meal_slot === "hydration" &&
                  entry.calories === 0 &&
                  entry.protein_g === 0 &&
                  entry.carbs_g === 0 &&
                  entry.fats_g === 0
                    ? `${slotLabel}: ${Math.round(entry.water_ml)} ml`
                    : `${slotLabel}: ${Math.round(entry.protein_g)} g P, ${Math.round(entry.carbs_g)} g C, ${Math.round(entry.fats_g)} g F`;

                return (
                  <div key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                    {isEditing ? (
                      <div className="surface-inset space-y-2.5 p-3">
                        <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          {entry.meal_name}
                        </p>
                        {entry.food_code ? (
                          <div>
                            <label
                              htmlFor={`edit-units-${entry.id}`}
                              className="text-xs font-medium text-[var(--text-secondary)]"
                            >
                              Quantity
                            </label>
                            <UnitsGramsInput
                              unitsId={`edit-units-${entry.id}`}
                              gramsId={`edit-grams-${entry.id}`}
                              units={editUnits}
                              grams={editGrams}
                              servingGrams={editServingGrams}
                              onChange={({ units, grams }) => {
                                setEditUnits(units);
                                setEditGrams(grams);
                              }}
                            />
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 gap-1.5">
                            <input
                              type="number"
                              value={editCalories}
                              onChange={(e) => setEditCalories(e.target.value)}
                              placeholder="kcal"
                              aria-label="Edit calories"
                              className="surface-input px-2 py-1.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              value={editProtein}
                              onChange={(e) => setEditProtein(e.target.value)}
                              placeholder="Protein g"
                              aria-label="Edit protein"
                              className="surface-input px-2 py-1.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              value={editCarbs}
                              onChange={(e) => setEditCarbs(e.target.value)}
                              placeholder="Carbs g"
                              aria-label="Edit carbs"
                              className="surface-input px-2 py-1.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              value={editFats}
                              onChange={(e) => setEditFats(e.target.value)}
                              placeholder="Fats g"
                              aria-label="Edit fats"
                              className="surface-input px-2 py-1.5 text-xs tabular-nums"
                            />
                            <input
                              type="number"
                              value={editWater}
                              onChange={(e) => setEditWater(e.target.value)}
                              placeholder="Water ml"
                              aria-label="Edit water"
                              className="surface-input px-2 py-1.5 text-xs tabular-nums"
                            />
                          </div>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="btn-press rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleSaveEdit(entry)}
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                            className="btn-press inline-flex items-center gap-1 rounded-[10px] px-3 py-1.5 text-xs font-semibold"
                          >
                            <span>Save</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex min-h-[48px] items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {entry.photo_url && (
                            <img
                              src={entry.photo_url}
                              alt={entry.meal_name}
                              loading="lazy"
                              className="h-10 w-10 shrink-0 rounded-[8px] border border-[var(--hairline)] object-cover"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                              {entry.meal_name}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] leading-tight text-[var(--text-muted)]">
                              {subText}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <p className="text-right text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                            {Math.round(entry.calories)} kcal
                          </p>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => startEdit(entry)}
                              aria-label={`Edit ${entry.meal_name}`}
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
                              onClick={() => void handleDeleteLog(entry.id)}
                              aria-label={`Delete ${entry.meal_name}`}
                              className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })()}

        <div className="mt-4 border-t border-[var(--hairline)] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Meal Breakdown ({selectedChartOption.unit})
            </span>
            <div
              role="radiogroup"
              aria-label="Chart Y-axis metric"
              className="grid grid-cols-4 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-0.5"
            >
              {CHART_METRIC_OPTIONS.map((opt) => {
                const active = chartMetric === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setChartMetric(opt.key)}
                    className={`btn-press rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={mealChartData}
                margin={{ top: 6, right: 4, left: -12, bottom: 0 }}
                barGap={4}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={chartTheme.grid}
                />
                <XAxis
                  dataKey="slot"
                  stroke={chartTheme.tick}
                  tick={{ fill: chartTheme.tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke={chartTheme.tick}
                  tick={{ fill: chartTheme.tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  cursor={{ fill: chartTheme.grid }}
                  contentStyle={{
                    backgroundColor: chartTheme.tooltipBg,
                    border: `1px solid ${chartTheme.tooltipBorder}`,
                    borderRadius: "10px",
                    fontSize: "12px",
                    color: chartTheme.tooltipText,
                  }}
                  labelFormatter={(label, payload) => {
                    const share = payload?.[0]?.payload?.sharePct;
                    return share
                      ? `${label} (${share}% target)`
                      : String(label);
                  }}
                  formatter={(value, name) => [
                    `${Array.isArray(value) ? value.join(", ") : (value ?? 0)} ${selectedChartOption.unit}`,
                    String(name ?? ""),
                  ]}
                />
                <Legend
                  wrapperStyle={{ fontSize: "11px", paddingTop: "6px" }}
                />
                <Bar
                  dataKey="budget"
                  name="Budget"
                  fill={chartTheme.budget}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={24}
                />
                <Bar
                  dataKey="consumed"
                  name="Eaten"
                  fill={chartTheme.accent}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </BentoCard>

      <ToastRegion toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
