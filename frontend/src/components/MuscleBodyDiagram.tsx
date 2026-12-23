import Body, { type ExtendedBodyPart } from 'react-muscle-highlighter';
import type {
  AnatomyMuscleKey,
  MuscleRecoveryStatus,
  MuscleStatusEntry,
} from '../types/fitness.types';
import {
  buildHighlighterData,
  HIDDEN_ANATOMY_SLUGS,
  resolveSlugToAnatomy,
} from '../utils/muscleBridge';

interface MuscleBodyDiagramProps {
  muscles: MuscleStatusEntry[];
  selectedMuscle: AnatomyMuscleKey | null;
  onSelectMuscle: (muscle: AnatomyMuscleKey | null) => void;
  nextWorkoutName?: string | null;
  gender?: 'male' | 'female';
  compact?: boolean;
}

const STATUS_LABEL: Record<MuscleRecoveryStatus, string> = {
  fatigued: 'Fatigued',
  recovering: 'Recovering',
  next_to_train: 'Next up',
  ready: 'Ready',
};

const STATUS_STYLE: Record<
  MuscleRecoveryStatus,
  { dot: string; badgeBg: string; badgeText: string }
> = {
  fatigued: {
    dot: 'var(--danger)',
    badgeBg: 'bg-[var(--danger-soft)]',
    badgeText: 'text-[var(--danger)]',
  },
  recovering: {
    dot: 'var(--warning)',
    badgeBg: 'bg-[var(--warning-soft)]',
    badgeText: 'text-[var(--warning)]',
  },
  next_to_train: {
    dot: 'var(--accent)',
    badgeBg: 'bg-[var(--accent-soft)]',
    badgeText: 'text-[var(--accent-ink)]',
  },
  ready: {
    dot: 'var(--hairline-strong)',
    badgeBg: 'bg-[var(--bg-subtle)]',
    badgeText: 'text-[var(--text-secondary)]',
  },
};

function formatTrainedAge(hoursSinceTrained: number | null): string {
  if (hoursSinceTrained === null) return 'Not trained yet';
  if (hoursSinceTrained < 24) return `${hoursSinceTrained}h ago`;
  const days = Math.round(hoursSinceTrained / 24);
  return `${days}d ago`;
}

export function MuscleBodyDiagram({
  muscles,
  selectedMuscle,
  onSelectMuscle,
  nextWorkoutName,
  gender = 'male',
  compact = false,
}: MuscleBodyDiagramProps) {
  const highlighterData = buildHighlighterData(muscles, selectedMuscle);

  const handleToggle = (key: AnatomyMuscleKey) => {
    onSelectMuscle(selectedMuscle === key ? null : key);
  };

  const handleBodyPress = (part: ExtendedBodyPart) => {
    const resolved = resolveSlugToAnatomy(part.slug, muscles);
    if (!resolved) return;
    handleToggle(resolved);
  };

  const selectedEntry = selectedMuscle
    ? muscles.find((m) => m.muscle === selectedMuscle) ?? null
    : null;

  return (
    <div className="space-y-3.5">
      {/* Legend + Next Workout Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-nowrap items-center gap-1 overflow-x-auto text-[11px] sm:gap-1.5 sm:text-xs">
          {(
            ['fatigued', 'recovering', 'next_to_train', 'ready'] as MuscleRecoveryStatus[]
          ).map((status) => (
            <span
              key={status}
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 font-medium sm:gap-1.5 sm:px-2.5 sm:py-1 ${STATUS_STYLE[status].badgeBg} ${STATUS_STYLE[status].badgeText}`}
            >
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full sm:h-2 sm:w-2"
                style={{ backgroundColor: STATUS_STYLE[status].dot }}
                aria-hidden="true"
              />
              <span>{STATUS_LABEL[status]}</span>
            </span>
          ))}
        </div>
        {nextWorkoutName && (
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Next:{' '}
            <span className="font-semibold text-[var(--text-primary)]">
              {nextWorkoutName}
            </span>
          </p>
        )}
      </div>

      {/* Interactive Front & Back Human Body Map (react-muscle-highlighter) */}
      <div className="grid grid-cols-2 gap-2.5 rounded-[14px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3 sm:gap-4 sm:p-4">
        <div className="muscle-map-svg flex flex-col items-center">
          <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            Front
          </p>
          <Body
            data={highlighterData}
            side="front"
            gender={gender}
            scale={compact ? 0.72 : 0.8}
            border="var(--hairline-strong)"
            defaultFill="var(--bg-raised)"
            defaultStroke="var(--bg-surface)"
            defaultStrokeWidth={3.5}
            hiddenParts={HIDDEN_ANATOMY_SLUGS}
            onBodyPartPress={handleBodyPress}
          />
        </div>

        <div className="muscle-map-svg flex flex-col items-center">
          <p className="mb-1.5 text-xs font-semibold text-[var(--text-secondary)]">
            Back
          </p>
          <Body
            data={highlighterData}
            side="back"
            gender={gender}
            scale={compact ? 0.72 : 0.8}
            border="var(--hairline-strong)"
            defaultFill="var(--bg-raised)"
            defaultStroke="var(--bg-surface)"
            defaultStrokeWidth={3.5}
            hiddenParts={HIDDEN_ANATOMY_SLUGS}
            onBodyPartPress={handleBodyPress}
          />
        </div>
      </div>

      {/* Selected Muscle Summary Pill */}
      {selectedEntry && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)]">
              {selectedEntry.label} · {STATUS_LABEL[selectedEntry.status]}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
              {selectedEntry.recentExercises.length > 0
                ? `Recent: ${selectedEntry.recentExercises.slice(0, 2).join(', ')}`
                : selectedEntry.nextScheduledExercises.length > 0
                  ? `Queued: ${selectedEntry.nextScheduledExercises.slice(0, 2).join(', ')}`
                  : formatTrainedAge(selectedEntry.hoursSinceTrained)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onSelectMuscle(null)}
            className="btn-press min-h-[36px] rounded-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            Clear
          </button>
        </div>
      )}
    </div>
  );
}
