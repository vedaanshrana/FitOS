import {
  CheckCircle2,
  ChevronRight,
  Moon,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BentoCard } from "../components/BentoCard";
import { ExerciseDetailDialog } from "../components/ExerciseDetailDialog";
import {
  MealSlotPicker,
  type MealSlotOption,
} from "../components/MealSlotPicker";
import { MuscleBodyDiagram } from "../components/MuscleBodyDiagram";
import { StatusBadge } from "../components/StatusBadge";
import { ToastRegion, type ToastMessage } from "../components/ToastRegion";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../services/api";
import type {
  AnatomyMuscleKey,
  DashboardSummary,
  MasterExerciseItem,
  MuscleStatusResponse,
  TemplateExercise,
  WorkoutTemplate,
} from "../types/fitness.types";
import { getTodayIsoDate } from "../utils/date";
import { NO_AUTOFILL_TEXT_PROPS } from "../utils/noAutofill";

interface SetDraft {
  set_number: number;
  weight_kg: string;
  reps_completed: string;
  rir: string;
}

type WorkoutSubTab = "session" | "library";

const FALLBACK_TEMPLATE: WorkoutTemplate = {
  id: "preview-upper-a",
  split_id: "preview-split",
  sequence_order: 1,
  day_name: "Upper A",
  focus: "Shoulders, chest, and general upper-body strength",
  exercises: [
    {
      exercise_name: "Machine Chest Press",
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 12,
      rest_seconds: 90,
      notes: "Controlled eccentric; stop with 2-3 reps in reserve.",
      lastPerformance: null,
    },
    {
      exercise_name: "Seated Shoulder Press",
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 12,
      rest_seconds: 90,
      notes: "Keep core braced and avoid lower-back arching.",
      lastPerformance: null,
    },
    {
      exercise_name: "Lat Pulldown",
      target_sets: 3,
      target_reps_min: 10,
      target_reps_max: 12,
      rest_seconds: 90,
      notes: "Pull elbows down toward ribs; full stretch at top.",
      lastPerformance: null,
    },
    {
      exercise_name: "Dumbbell Lateral Raises",
      target_sets: 3,
      target_reps_min: 12,
      target_reps_max: 15,
      rest_seconds: 60,
      notes: "Lead with elbows; avoid swinging torso.",
      lastPerformance: null,
    },
    {
      exercise_name: "Cable Triceps Pushdown",
      target_sets: 2,
      target_reps_min: 12,
      target_reps_max: 12,
      rest_seconds: 60,
      notes: "Keep elbows pinned by sides.",
      lastPerformance: null,
    },
    {
      exercise_name: "Dumbbell Biceps Curls",
      target_sets: 2,
      target_reps_min: 12,
      target_reps_max: 12,
      rest_seconds: 60,
      notes: "Full range of motion without shoulder swing.",
      lastPerformance: null,
    },
  ],
};

function buildInitialDrafts(
  exercises: readonly TemplateExercise[],
): Record<string, SetDraft[]> {
  const map: Record<string, SetDraft[]> = {};
  for (const ex of exercises) {
    const prevSets = ex.lastPerformance?.sets ?? [];
    const rows: SetDraft[] = [];
    for (let i = 1; i <= ex.target_sets; i += 1) {
      const prev = prevSets.find((s) => s.set_number === i) ?? prevSets[0];
      rows.push({
        set_number: i,
        weight_kg: prev ? String(prev.weight_kg) : "",
        reps_completed: prev
          ? String(prev.reps_completed)
          : String(ex.target_reps_min),
        rir: prev?.rir != null ? String(prev.rir) : "2",
      });
    }
    map[ex.exercise_name] = rows;
  }
  return map;
}

function formatLastSessionBadge(ex: TemplateExercise): string {
  const sets = ex.lastPerformance?.sets;
  if (!sets || sets.length === 0) {
    return "Last session: First time";
  }
  const best = sets.reduce((top, curr) =>
    curr.weight_kg > top.weight_kg ? curr : top,
  );
  return `Last session: ${best.weight_kg} kg × ${best.reps_completed} reps`;
}

interface WorkoutProps {
  initialTab?: WorkoutSubTab;
  initialMuscle?: AnatomyMuscleKey | null;
}

export function Workout({
  initialTab = "session",
  initialMuscle = null,
}: WorkoutProps) {
  const [exerciseSearchName] = useState(
    () => `exercise-filter-${Math.random().toString(36).slice(2, 8)}`,
  );
  const { profile } = useAuth();
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoDate());
  const [activeTab, setActiveTab] = useState<WorkoutSubTab>(initialTab);

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [drafts, setDrafts] = useState<Record<string, SetDraft[]>>(() =>
    buildInitialDrafts(FALLBACK_TEMPLATE.exercises),
  );
  const [saving, setSaving] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  // Exercise Guide Dialog State
  const [dialogExercise, setDialogExercise] =
    useState<MasterExerciseItem | null>(null);
  const [dialogLoading, setDialogLoading] = useState<boolean>(false);
  const [dialogRequestedName, setDialogRequestedName] = useState<string | null>(
    null,
  );
  const [dialogError, setDialogError] = useState<string | null>(null);

  // Muscle Recovery & Exercise Library State
  const [muscleStatus, setMuscleStatus] = useState<MuscleStatusResponse | null>(
    null,
  );
  const [selectedMuscle, setSelectedMuscle] = useState<AnatomyMuscleKey | null>(
    initialMuscle,
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialMuscle !== undefined) {
      setSelectedMuscle(initialMuscle);
      setLibraryOffset(0);
    }
  }, [initialMuscle]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedQuery, setDebouncedQuery] = useState<string>("");
  const [bodyPartFilter, setBodyPartFilter] = useState<string>("");
  const [equipmentFilter, setEquipmentFilter] = useState<string>("");
  const [mechanicsFilter, setMechanicsFilter] = useState<string>("");
  const [forceFilter, setForceFilter] = useState<string>("");
  const [animatedOnly, setAnimatedOnly] = useState<boolean>(false);
  const [libraryItems, setLibraryItems] = useState<MasterExerciseItem[]>([]);
  const [libraryTotal, setLibraryTotal] = useState<number>(0);
  const [libraryOffset, setLibraryOffset] = useState<number>(0);
  const [libraryLoading, setLibraryLoading] = useState<boolean>(false);
  const [filterOptions, setFilterOptions] = useState<{
    bodyParts: string[];
    equipment: string[];
    mechanics: string[];
    forces: string[];
  }>({
    bodyParts: [],
    equipment: [],
    mechanics: [],
    forces: [],
  });

  const bodyPartOptions = useMemo<readonly MealSlotOption<string>[]>(
    () => [
      { value: "", label: "All body parts" },
      ...filterOptions.bodyParts.map((opt) => ({ value: opt, label: opt })),
    ],
    [filterOptions.bodyParts],
  );
  const equipmentOptions = useMemo<readonly MealSlotOption<string>[]>(
    () => [
      { value: "", label: "All equipment" },
      ...filterOptions.equipment.map((opt) => ({ value: opt, label: opt })),
    ],
    [filterOptions.equipment],
  );
  const mechanicsOptions = useMemo<readonly MealSlotOption<string>[]>(
    () => [
      { value: "", label: "All mechanics" },
      ...filterOptions.mechanics.map((opt) => ({ value: opt, label: opt })),
    ],
    [filterOptions.mechanics],
  );
  const forceOptions = useMemo<readonly MealSlotOption<string>[]>(
    () => [
      { value: "", label: "All force types" },
      ...filterOptions.forces.map((opt) => ({ value: opt, label: opt })),
    ],
    [filterOptions.forces],
  );

  const showToast = useCallback(
    (text: string, tone: ToastMessage["tone"] = "success") => {
      setToast({ id: `${Date.now()}`, text, tone });
    },
    [],
  );

  const loadWorkout = useCallback(async () => {
    try {
      const [data, muscles] = await Promise.all([
        api.getDashboard(todayIso),
        api.getMuscleStatus(todayIso).catch(() => null),
      ]);
      setSummary(data);
      setDrafts(buildInitialDrafts(data.workout.scheduledTemplate.exercises));
      if (muscles) {
        setMuscleStatus(muscles);
      }
    } catch {
      // Offline preview
    }
  }, [todayIso]);

  useEffect(() => {
    void loadWorkout();
  }, [loadWorkout]);

  useEffect(() => {
    const syncDay = () => {
      const next = getTodayIsoDate();
      setTodayIso((prev) => (prev === next ? prev : next));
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

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery);
      setLibraryOffset(0);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const loadExerciseLibrary = useCallback(
    async (offsetValue: number, append: boolean) => {
      setLibraryLoading(true);
      try {
        const res = await api.searchExercises({
          q: debouncedQuery || undefined,
          body_part: bodyPartFilter || undefined,
          target: selectedMuscle || undefined,
          equipment: equipmentFilter || undefined,
          mechanics: mechanicsFilter || undefined,
          force: forceFilter || undefined,
          animated_only: animatedOnly || undefined,
          limit: 24,
          offset: offsetValue,
        });
        setLibraryTotal(res.total);
        setFilterOptions(res.filters);
        setLibraryItems((prev) =>
          append ? [...prev, ...res.items] : res.items,
        );
      } catch {
        if (!append) {
          setLibraryItems([]);
          setLibraryTotal(0);
        }
      } finally {
        setLibraryLoading(false);
      }
    },
    [
      debouncedQuery,
      bodyPartFilter,
      selectedMuscle,
      equipmentFilter,
      mechanicsFilter,
      forceFilter,
      animatedOnly,
    ],
  );

  useEffect(() => {
    if (activeTab !== "library") return;
    void loadExerciseLibrary(0, false);
  }, [activeTab, loadExerciseLibrary]);

  const openExerciseGuide = async (exerciseName: string) => {
    setDialogRequestedName(exerciseName);
    setDialogExercise(null);
    setDialogError(null);
    setDialogLoading(true);
    try {
      const resolved = await api.resolveExercise(exerciseName);
      setDialogExercise(resolved);
    } catch (err: unknown) {
      setDialogError(
        err instanceof Error ? err.message : "Unable to load exercise guide",
      );
    } finally {
      setDialogLoading(false);
    }
  };

  const closeExerciseDialog = () => {
    setDialogExercise(null);
    setDialogLoading(false);
    setDialogRequestedName(null);
    setDialogError(null);
  };

  const updateSetField = (
    exerciseName: string,
    setIndex: number,
    field: keyof Omit<SetDraft, "set_number">,
    value: string,
  ) => {
    setDrafts((prev) => {
      const list = [...(prev[exerciseName] ?? [])];
      const current = list[setIndex];
      if (!current) return prev;
      list[setIndex] = { ...current, [field]: value };
      return { ...prev, [exerciseName]: list };
    });
  };

  const addExtraSet = (exerciseName: string) => {
    setDrafts((prev) => {
      const list = [...(prev[exerciseName] ?? [])];
      const last = list[list.length - 1];
      list.push({
        set_number: list.length + 1,
        weight_kg: last?.weight_kg ?? "",
        reps_completed: last?.reps_completed ?? "",
        rir: last?.rir ?? "2",
      });
      return { ...prev, [exerciseName]: list };
    });
  };

  const template = summary?.workout.scheduledTemplate ?? FALLBACK_TEMPLATE;
  const activeSplitName = summary?.workout.activeSplit.name ?? null;
  const checkinStatus = summary?.workout.checkin.status ?? "pending";
  const isRestDay =
    checkinStatus === "rest_day" ||
    checkinStatus === "missed_shifted" ||
    template.exercises.length === 0 ||
    /\brest\b/i.test(template.day_name);

  const handleCompleteWorkout = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const exercisePayloads = template.exercises
        .map((ex) => {
          const rows = drafts[ex.exercise_name] ?? [];
          const validSets = rows
            .filter(
              (r) =>
                r.reps_completed.trim() !== "" && Number(r.reps_completed) >= 0,
            )
            .map((r) => ({
              set_number: r.set_number,
              weight_kg: Math.max(0, Number(r.weight_kg) || 0),
              reps_completed: Math.max(
                0,
                Math.round(Number(r.reps_completed) || 0),
              ),
              rir: r.rir.trim() !== "" ? Number(r.rir) : null,
            }));

          return {
            exercise_name: ex.exercise_name,
            sets: validSets,
          };
        })
        .filter((item) => item.sets.length > 0);

      for (const item of exercisePayloads) {
        await api.logExerciseSets({
          date: todayIso,
          template_id: template.id,
          exercise_name: item.exercise_name,
          sets: item.sets,
        });
      }

      await api.checkinGym({
        date: todayIso,
        visited_gym: true,
      });

      showToast(`${template.day_name} completed`, "success");
      await loadWorkout();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to complete workout",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSelectMuscle = (muscle: AnatomyMuscleKey | null) => {
    setSelectedMuscle(muscle);
    setLibraryOffset(0);
  };

  const clearAllLibraryFilters = () => {
    setSelectedMuscle(null);
    setSearchQuery("");
    setDebouncedQuery("");
    setBodyPartFilter("");
    setEquipmentFilter("");
    setMechanicsFilter("");
    setForceFilter("");
    setAnimatedOnly(false);
    setLibraryOffset(0);
  };

  const hasActiveFilters = Boolean(
    selectedMuscle ||
    debouncedQuery ||
    bodyPartFilter ||
    equipmentFilter ||
    mechanicsFilter ||
    forceFilter ||
    animatedOnly,
  );

  return (
    <div className="space-y-4">
      {/* Apple Segmented Control */}
      <div
        role="tablist"
        aria-label="Workout workspace sections"
        className="grid grid-cols-2 gap-1 rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "session"}
          onClick={() => setActiveTab("session")}
          className={`btn-press min-h-[44px] rounded-[11px] px-3 text-sm font-semibold transition-colors ${
            activeTab === "session"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Today's Session
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "library"}
          onClick={() => setActiveTab("library")}
          className={`btn-press min-h-[44px] rounded-[11px] px-3 text-sm font-semibold transition-colors ${
            activeTab === "library"
              ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Exercise Library
        </button>
      </div>

      {activeTab === "session" ? (
        checkinStatus === "completed" ? (
          <section className="surface-card flex flex-col items-center justify-center gap-2.5 px-4 py-8 text-center sm:px-5">
            <CheckCircle2
              className="h-9 w-9 text-[var(--positive)]"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            {activeSplitName && (
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {activeSplitName}
              </p>
            )}
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              {template.day_name}
            </h2>
            <p className="text-sm font-medium text-[var(--positive)]">
              Completed for the day
            </p>
          </section>
        ) : isRestDay ? (
          <section className="surface-card flex flex-col items-center justify-center gap-2.5 px-4 py-8 text-center sm:px-5">
            <Moon
              className="h-8 w-8 text-[var(--text-muted)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {activeSplitName && (
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {activeSplitName}
              </p>
            )}
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Rest Day
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              It&apos;s a rest day
            </p>
          </section>
        ) : (
          <>
            {/* Session Name & Active Plan Bento */}
            <section className="surface-card flex min-w-0 items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
              <h2 className="truncate text-[17px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
                {template.day_name}
              </h2>
              {activeSplitName && (
                <span className="shrink-0 truncate rounded-full border border-[var(--hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] max-w-[52%]">
                  {activeSplitName}
                </span>
              )}
            </section>

            {/* Exercise Cards */}
            <div className="space-y-3">
              {template.exercises.map((ex) => {
                const rows = drafts[ex.exercise_name] ?? [];
                const repLabel =
                  ex.target_reps_min === ex.target_reps_max
                    ? `${ex.target_reps_min}`
                    : `${ex.target_reps_min}–${ex.target_reps_max}`;

                return (
                  <BentoCard
                    key={ex.exercise_name}
                    title={
                      <button
                        type="button"
                        onClick={() => void openExerciseGuide(ex.exercise_name)}
                        className="btn-press group inline-flex items-center gap-1.5 text-left text-[17px] font-semibold leading-snug tracking-tight text-[var(--text-primary)] hover:text-[var(--accent-ink)]"
                      >
                        <span>{ex.exercise_name}</span>
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--accent-ink)]"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>
                    }
                    subtitle={`Target: ${ex.target_sets} × ${repLabel} · Rest ${ex.rest_seconds}s`}
                    action={
                      <button
                        type="button"
                        onClick={() => addExtraSet(ex.exercise_name)}
                        className="btn-press inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)]"
                      >
                        <Plus
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Set</span>
                      </button>
                    }
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge
                        label={formatLastSessionBadge(ex)}
                        tone={ex.lastPerformance ? "success" : "neutral"}
                      />
                      {ex.notes && (
                        <p className="text-xs text-[var(--text-muted)]">
                          {ex.notes}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="grid grid-cols-[44px_1fr_1fr_64px] gap-2 px-1 text-xs font-medium text-[var(--text-muted)]">
                        <span>Set</span>
                        <span>Weight (kg)</span>
                        <span>Reps</span>
                        <span>RIR</span>
                      </div>

                      {rows.map((row, idx) => (
                        <div
                          key={row.set_number}
                          className="grid grid-cols-[44px_1fr_1fr_64px] items-center gap-2"
                        >
                          <span className="surface-inset flex h-11 items-center justify-center rounded-[10px] text-xs font-semibold tabular-nums text-[var(--text-secondary)]">
                            {row.set_number}
                          </span>

                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.5"
                            value={row.weight_kg}
                            onChange={(e) =>
                              updateSetField(
                                ex.exercise_name,
                                idx,
                                "weight_kg",
                                e.target.value,
                              )
                            }
                            placeholder="0"
                            aria-label={`${ex.exercise_name} set ${row.set_number} weight kg`}
                            className="surface-input h-11 w-full px-3 text-base font-semibold tabular-nums"
                          />

                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={row.reps_completed}
                            onChange={(e) =>
                              updateSetField(
                                ex.exercise_name,
                                idx,
                                "reps_completed",
                                e.target.value,
                              )
                            }
                            placeholder={String(ex.target_reps_min)}
                            aria-label={`${ex.exercise_name} set ${row.set_number} reps`}
                            className="surface-input h-11 w-full px-3 text-base font-semibold tabular-nums"
                          />

                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="10"
                            step="0.5"
                            value={row.rir}
                            onChange={(e) =>
                              updateSetField(
                                ex.exercise_name,
                                idx,
                                "rir",
                                e.target.value,
                              )
                            }
                            placeholder="2"
                            aria-label={`${ex.exercise_name} set ${row.set_number} RIR`}
                            className="surface-input h-11 w-full px-2.5 text-base tabular-nums"
                          />
                        </div>
                      ))}
                    </div>
                  </BentoCard>
                );
              })}
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void handleCompleteWorkout()}
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
              className="btn-press inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[14px] px-5 py-3.5 text-[15px] font-semibold disabled:opacity-50"
            >
              <span>{saving ? "Saving" : "Mark Complete"}</span>
            </button>
          </>
        )
      ) : (
        <div className="space-y-4">
          {/* Muscle Recovery Diagram Card */}
          <BentoCard
            title="Muscle Recovery"
            action={
              selectedMuscle ? (
                <button
                  type="button"
                  onClick={() => handleSelectMuscle(null)}
                  className="btn-press inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  <X
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Clear muscle</span>
                </button>
              ) : undefined
            }
          >
            {muscleStatus ? (
              <MuscleBodyDiagram
                muscles={muscleStatus.muscles}
                selectedMuscle={selectedMuscle}
                onSelectMuscle={handleSelectMuscle}
                nextWorkoutName={muscleStatus.nextWorkoutName}
                gender={
                  profile?.sex ?? summary?.measurements.latest?.sex ?? "male"
                }
              />
            ) : (
              <p className="py-6 text-center text-sm text-[var(--text-muted)]">
                Loading muscle recovery map…
              </p>
            )}
          </BentoCard>

          {/* Super Master Exercise Library */}
          <BentoCard
            title="Search Exercise"
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearAllLibraryFilters}
                  className="btn-press inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                >
                  Reset
                </button>
              ) : undefined
            }
          >
            <div className="space-y-3">
              {/* Search Box */}
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <input
                  name={exerciseSearchName}
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search exercise name, muscle, or cue…"
                  aria-label="Search exercise database"
                  {...NO_AUTOFILL_TEXT_PROPS}
                  className="surface-input h-11 w-full pl-10 pr-3 text-sm"
                />
              </div>

              {/* Filters Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MealSlotPicker<string>
                  id="exercise-filter-body-part"
                  dialogTitle="Body part"
                  value={bodyPartFilter}
                  onChange={(next) => {
                    setBodyPartFilter(next);
                    setLibraryOffset(0);
                  }}
                  options={bodyPartOptions}
                  buttonClassName="surface-input btn-press flex h-11 w-full items-center justify-between gap-1.5 px-2.5 text-left text-xs font-medium text-[var(--text-primary)]"
                />

                <MealSlotPicker<string>
                  id="exercise-filter-equipment"
                  dialogTitle="Equipment"
                  value={equipmentFilter}
                  onChange={(next) => {
                    setEquipmentFilter(next);
                    setLibraryOffset(0);
                  }}
                  options={equipmentOptions}
                  buttonClassName="surface-input btn-press flex h-11 w-full items-center justify-between gap-1.5 px-2.5 text-left text-xs font-medium text-[var(--text-primary)]"
                />

                <MealSlotPicker<string>
                  id="exercise-filter-mechanics"
                  dialogTitle="Mechanics"
                  value={mechanicsFilter}
                  onChange={(next) => {
                    setMechanicsFilter(next);
                    setLibraryOffset(0);
                  }}
                  options={mechanicsOptions}
                  buttonClassName="surface-input btn-press flex h-11 w-full items-center justify-between gap-1.5 px-2.5 text-left text-xs font-medium text-[var(--text-primary)]"
                />

                <MealSlotPicker<string>
                  id="exercise-filter-force"
                  dialogTitle="Force type"
                  value={forceFilter}
                  onChange={(next) => {
                    setForceFilter(next);
                    setLibraryOffset(0);
                  }}
                  options={forceOptions}
                  buttonClassName="surface-input btn-press flex h-11 w-full items-center justify-between gap-1.5 px-2.5 text-left text-xs font-medium text-[var(--text-primary)]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={animatedOnly}
                    onChange={(e) => {
                      setAnimatedOnly(e.target.checked);
                      setLibraryOffset(0);
                    }}
                    className="h-4 w-4 rounded accent-[var(--accent)]"
                  />
                  <span>With movement animation only</span>
                </label>

                <p className="tabular-nums text-xs text-[var(--text-muted)]">
                  Showing {libraryItems.length} of {libraryTotal}
                </p>
              </div>

              {/* Exercise Results List */}
              {libraryLoading && libraryItems.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
                  Searching exercise database…
                </div>
              ) : libraryItems.length === 0 ? (
                <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-6 text-center text-sm text-[var(--text-muted)]">
                  No exercises match your current filters.
                </div>
              ) : (
                <div className="space-y-2">
                  {libraryItems.map((item) => (
                    <button
                      key={item.exercise_code}
                      type="button"
                      onClick={() => {
                        setDialogRequestedName(item.name);
                        setDialogError(null);
                        setDialogLoading(false);
                        setDialogExercise(item);
                      }}
                      className="btn-press flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-2.5 text-left hover:bg-[var(--bg-raised)]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {item.image_url && item.image_url.startsWith("http") ? (
                          <img
                            src={item.image_url}
                            alt=""
                            loading="lazy"
                            className="h-12 w-12 shrink-0 rounded-[8px] border border-[var(--hairline)] bg-white object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[8px] border border-[var(--hairline)] bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-muted)]">
                            {item.gif_url ? "Demo" : "Text"}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {item.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                            {item.target_muscle} · {item.equipment}
                            {item.mechanics ? ` · ${item.mechanics}` : ""}
                            {item.force ? ` · ${item.force}` : ""}
                          </p>
                        </div>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </button>
                  ))}
                </div>
              )}

              {libraryItems.length < libraryTotal && (
                <button
                  type="button"
                  disabled={libraryLoading}
                  onClick={() => {
                    const nextOffset = libraryOffset + 24;
                    setLibraryOffset(nextOffset);
                    void loadExerciseLibrary(nextOffset, true);
                  }}
                  className="btn-press min-h-[44px] w-full rounded-[12px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-4 text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-raised)] disabled:opacity-50"
                >
                  {libraryLoading ? "Loading…" : "Load more exercises"}
                </button>
              )}
            </div>
          </BentoCard>
        </div>
      )}

      <ExerciseDetailDialog
        exercise={dialogExercise}
        loading={dialogLoading}
        requestedName={dialogRequestedName}
        errorMessage={dialogError}
        onClose={closeExerciseDialog}
      />

      <ToastRegion toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
