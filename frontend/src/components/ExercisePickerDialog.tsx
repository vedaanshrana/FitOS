import { Check, Search, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { api } from '../services/api';
import type { MasterExerciseItem } from '../types/fitness.types';
import { NO_AUTOFILL_TEXT_PROPS } from '../utils/noAutofill';

interface ExercisePickerDialogProps {
  open: boolean;
  currentExerciseName?: string;
  onSelect: (exercise: MasterExerciseItem) => void;
  onClose: () => void;
}

export function ExercisePickerDialog({
  open,
  currentExerciseName,
  onSelect,
  onClose,
}: ExercisePickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pointerDownOnBackdropRef = useRef(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const [searchFieldName] = useState(
    () => `plan-ex-search-${Math.random().toString(36).slice(2, 8)}`,
  );

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [items, setItems] = useState<MasterExerciseItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    dialog.setAttribute('closedby', 'any');

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      requestAnimationFrame(() => {
        searchInputRef.current?.focus({ preventScroll: true });
      });
    } else if (dialog.open) {
      dialog.close();
      setQuery('');
      setDebouncedQuery('');
    }
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    api
      .searchExercises({
        q: debouncedQuery || undefined,
        limit: 30,
      })
      .then((res) => {
        if (!cancelled) {
          setItems(res.items);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setItems([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, debouncedQuery]);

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

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      className="wheel-dialog max-w-[480px]"
    >
      <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
        <p
          id={titleId}
          className="text-sm font-semibold text-[var(--text-primary)]"
        >
          Select Exercise
        </p>
        <button
          type="button"
          onClick={onClose}
          style={{ color: 'var(--accent-ink)' }}
          className="btn-press inline-flex min-h-[36px] items-center rounded-[10px] px-2.5 text-sm font-semibold hover:bg-[var(--accent-soft)]"
        >
          Done
        </button>
      </div>

      <div className="space-y-3 p-3.5">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            name={searchFieldName}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search exercise name, muscle, or equipment…"
            aria-label="Search master exercises"
            {...NO_AUTOFILL_TEXT_PROPS}
            className="surface-input h-11 w-full pl-10 pr-9 text-sm"
          />
          {query.trim().length > 0 && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear exercise search"
              className="btn-press absolute right-2 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="max-h-72 divide-y divide-[var(--hairline)] overflow-y-auto rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)]">
          {loading && items.length === 0 ? (
            <p className="px-3.5 py-6 text-center text-xs text-[var(--text-muted)]">
              Loading exercises…
            </p>
          ) : items.length === 0 ? (
            <p className="px-3.5 py-6 text-center text-xs text-[var(--text-muted)]">
              No matching exercises found
            </p>
          ) : (
            items.map((item) => {
              const selected =
                currentExerciseName?.trim().toLowerCase() ===
                item.name.toLowerCase();
              return (
                <button
                  key={item.exercise_code}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="btn-press flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-[var(--bg-surface)]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                      {item.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {item.target_muscle} · {item.equipment}
                      {item.mechanics ? ` · ${item.mechanics}` : ''}
                    </p>
                  </div>
                  {selected && (
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--accent-ink)]"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </dialog>
  );
}
