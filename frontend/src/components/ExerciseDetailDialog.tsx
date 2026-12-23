import { Dumbbell, Pause, Play, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { getSignedGymMediaUrl } from '../services/storageService';
import type { MasterExerciseItem } from '../types/fitness.types';

interface ExerciseDetailDialogProps {
  exercise: MasterExerciseItem | null;
  loading?: boolean;
  requestedName?: string | null;
  errorMessage?: string | null;
  onClose: () => void;
}

export function ExerciseDetailDialog({
  exercise,
  loading = false,
  requestedName = null,
  errorMessage = null,
  onClose,
}: ExerciseDetailDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOnBackdropRef = useRef(false);
  const titleId = useId();

  const isOpen = Boolean(exercise || loading || errorMessage);

  const [showAnimation, setShowAnimation] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [signedGifUrl, setSignedGifUrl] = useState<string | null>(null);
  const [signedImageUrl, setSignedImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!exercise) {
      setSignedGifUrl(null);
      setSignedImageUrl(null);
      return;
    }

    let cancelled = false;
    const resolveAsset = async (
      raw: string | null,
      setter: (val: string | null) => void,
    ) => {
      if (!raw) {
        setter(null);
        return;
      }
      if (raw.startsWith('http://') || raw.startsWith('https://')) {
        setter(raw);
        return;
      }
      const signed = await getSignedGymMediaUrl(raw);
      if (!cancelled) setter(signed);
    };

    void resolveAsset(exercise.gif_url, setSignedGifUrl);
    void resolveAsset(exercise.image_url, setSignedImageUrl);

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setShowAnimation(!prefersReduced && Boolean(exercise.gif_url));
    } else {
      setShowAnimation(Boolean(exercise.gif_url));
    }

    return () => {
      cancelled = true;
    };
  }, [exercise?.exercise_code, exercise?.gif_url, exercise?.image_url]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const handleCloseEvent = () => {
    onClose();
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    pointerDownOnBackdropRef.current = event.target === dialogRef.current;
  };

  const handlePointerUp = (event: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pointerDownOnBackdropRef.current && event.target === dialog) {
      pointerDownOnBackdropRef.current = false;
      dialog.close();
      return;
    }
    pointerDownOnBackdropRef.current = false;
  };

  const mediaSrc = exercise
    ? showAnimation && signedGifUrl
      ? signedGifUrl
      : signedImageUrl || signedGifUrl
    : null;

  const metadataPairs = exercise
    ? [
        { label: 'Equipment', value: exercise.equipment },
        { label: 'Mechanics', value: exercise.mechanics },
        { label: 'Force', value: exercise.force },
        { label: 'Utility', value: exercise.utility },
        {
          label: 'Difficulty',
          value: exercise.difficulty != null ? `${exercise.difficulty}/10` : null,
        },
        { label: 'Variation', value: exercise.variation },
      ].filter((item): item is { label: string; value: string } => Boolean(item.value))
    : [];

  const steps =
    exercise?.instruction_steps && exercise.instruction_steps.length > 0
      ? exercise.instruction_steps
      : exercise?.instructions
        ? [exercise.instructions]
        : [];

  return (
    <dialog
      ref={dialogRef}
      className="exercise-dialog"
      aria-labelledby={titleId}
      onClose={handleCloseEvent}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <header className="flex items-start justify-between gap-3 border-b border-[var(--hairline)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-muted)]">
            {exercise
              ? `${exercise.body_part} · ${exercise.target_muscle}`
              : loading
                ? 'Loading movement guide'
                : 'Exercise guide'}
          </p>
          <h1
            id={titleId}
            className="mt-0.5 text-lg font-semibold leading-snug tracking-tight text-[var(--text-primary)]"
          >
            {exercise?.name ?? requestedName ?? 'Exercise details'}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Close exercise guide"
          className="btn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-5">
        {loading && !exercise && (
          <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-6 text-center">
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              Loading form notes and movement animation…
            </p>
          </div>
        )}

        {errorMessage && !loading && !exercise && (
          <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--danger-soft)] p-4">
            <p className="text-sm font-medium text-[var(--danger)]">{errorMessage}</p>
          </div>
        )}

        {exercise && (
          <>
            {mediaSrc ? (
              <div className="relative overflow-hidden rounded-[12px] border border-[var(--hairline)] bg-white">
                <img
                  src={mediaSrc}
                  alt={`${exercise.name} movement demonstration`}
                  className="mx-auto max-h-64 w-full object-contain"
                />
                {exercise.gif_url && exercise.image_url && (
                  <button
                    type="button"
                    onClick={() => setShowAnimation((prev) => !prev)}
                    className="btn-press absolute bottom-2.5 right-2.5 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {showAnimation ? (
                      <>
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Still frame</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Play animation</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-3 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] px-4 py-3.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[var(--bg-raised)] text-[var(--text-secondary)]">
                  <Dumbbell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Text-only biomechanics entry — follow the preparation and execution cues below.
                </p>
              </div>
            )}

            {/* Biomechanics Metadata */}
            {metadataPairs.length > 0 && (
              <section aria-label="Biomechanics metadata">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {metadataPairs.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-2"
                    >
                      <p className="text-[11px] font-medium text-[var(--text-muted)]">
                        {item.label}
                      </p>
                      <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-primary)]">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Muscles Trained */}
            <section
              aria-label="Muscles worked"
              className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5"
            >
              <div>
                <p className="text-xs font-medium text-[var(--text-muted)]">Primary target</p>
                <p className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                  {exercise.target_muscle}
                </p>
              </div>

              {exercise.secondary_muscles.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">Secondary muscles</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {exercise.secondary_muscles.map((muscle) => (
                      <span
                        key={muscle}
                        className="rounded-full border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--text-secondary)]"
                      >
                        {muscle}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {exercise.stabilizer_muscles.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">Stabilizers</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {exercise.stabilizer_muscles.join(', ')}
                  </p>
                </div>
              )}
            </section>

            {/* Preparation & Execution */}
            {(exercise.preparation || exercise.execution) && (
              <section
                aria-label="Setup and execution"
                className="space-y-2.5 rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-surface)] p-3.5"
              >
                {exercise.preparation && (
                  <div>
                    <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                      Preparation
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {exercise.preparation}
                    </p>
                  </div>
                )}
                {exercise.execution && (
                  <div className={exercise.preparation ? 'border-t border-[var(--hairline)] pt-2.5' : ''}>
                    <h2 className="text-xs font-semibold text-[var(--text-primary)]">
                      Execution
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--text-secondary)]">
                      {exercise.execution}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* Step-by-Step Instructions */}
            {steps.length > 0 && (
              <section aria-label="How to perform" className="space-y-2">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  How to perform
                </h2>
                <ol className="space-y-2">
                  {steps.map((step, index) => (
                    <li
                      key={`${index}-${step.slice(0, 24)}`}
                      className="flex gap-2.5 rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-3 text-sm leading-relaxed text-[var(--text-secondary)]"
                    >
                      <span className="tabular-nums inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--bg-raised)] text-xs font-semibold text-[var(--text-primary)]">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </>
        )}
      </div>

      <footer className="border-t border-[var(--hairline)] bg-[var(--bg-subtle)] px-4 py-3 sm:px-5">
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          className="btn-press min-h-[44px] w-full rounded-[12px] bg-[var(--accent)] px-4 text-sm font-semibold text-[var(--accent-fg)]"
        >
          Done
        </button>
      </footer>
    </dialog>
  );
}
