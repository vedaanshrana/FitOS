import { Check, ChevronsUpDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { MealSlot } from '../types/fitness.types';

export interface MealSlotOption<T extends string = MealSlot> {
  value: T;
  label: string;
}

export const DEFAULT_MEAL_SLOT_OPTIONS: readonly MealSlotOption<MealSlot>[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'snack', label: 'Snacks' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'meal', label: 'General' },
] as const;

interface MealSlotPickerProps<T extends string = MealSlot> {
  id: string;
  labelId?: string;
  value: T;
  onChange: (next: T) => void;
  options?: readonly MealSlotOption<T>[];
  compact?: boolean;
  dialogTitle?: string;
  buttonClassName?: string;
}

const ITEM_HEIGHT = 44;

export function MealSlotPicker<T extends string = MealSlot>({
  id,
  labelId,
  value,
  onChange,
  options = DEFAULT_MEAL_SLOT_OPTIONS as unknown as readonly MealSlotOption<T>[],
  compact = false,
  dialogTitle = 'Meal slot',
  buttonClassName,
}: MealSlotPickerProps<T>) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const suppressSyncUntilRef = useRef<number>(0);
  const initialIndexRef = useRef<number>(0);
  const listboxId = useId();
  const titleId = useId();

  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  );
  initialIndexRef.current = activeIndex;
  const currentOption = options[activeIndex] ?? options[0];

  const scrollToIndex = (index: number, smooth: boolean) => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const clamped = Math.max(0, Math.min(options.length - 1, index));
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const useSmooth = smooth && !prefersReduced;
    suppressSyncUntilRef.current = performance.now() + (useSmooth ? 420 : 60);
    scroller.scrollTo({
      top: clamped * ITEM_HEIGHT,
      behavior: useSmooth ? 'smooth' : 'auto',
    });
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
      // Align selected option in the fixed center frame once when opening
      requestAnimationFrame(() => {
        const scroller = scrollerRef.current;
        if (scroller) {
          suppressSyncUntilRef.current = performance.now() + 60;
          scroller.scrollTop = initialIndexRef.current * ITEM_HEIGHT;
          scroller.focus({ preventScroll: true });
        }
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!open || !scroller) return;

    const commitFromScrollTop = () => {
      if (performance.now() < suppressSyncUntilRef.current) return;
      const idx = Math.max(
        0,
        Math.min(
          options.length - 1,
          Math.round(scroller.scrollTop / ITEM_HEIGHT),
        ),
      );
      const next = options[idx];
      if (next && next.value !== value) {
        onChange(next.value);
      }
    };

    const handleSnapChange = (
      event: Event & { snapTargetBlock?: Element | null },
    ) => {
      suppressSyncUntilRef.current = 0;
      const targetIndexAttr =
        event.snapTargetBlock?.getAttribute('data-wheel-index');
      if (targetIndexAttr != null) {
        const idx = Number(targetIndexAttr);
        const next = options[idx];
        if (next && next.value !== value) {
          onChange(next.value);
        }
        return;
      }
      commitFromScrollTop();
    };

    const hasNativeSnapEvent = 'onscrollsnapchange' in HTMLElement.prototype;
    if (hasNativeSnapEvent) {
      scroller.addEventListener(
        'scrollsnapchange',
        handleSnapChange as EventListener,
      );
    }

    const handleScroll = () => {
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
      scrollRafRef.current = requestAnimationFrame(() => {
        commitFromScrollTop();
      });
    };

    scroller.addEventListener('scroll', handleScroll, { passive: true });

    return () => {
      if (hasNativeSnapEvent) {
        scroller.removeEventListener(
          'scrollsnapchange',
          handleSnapChange as EventListener,
        );
      }
      scroller.removeEventListener('scroll', handleScroll);
      if (scrollRafRef.current != null) {
        cancelAnimationFrame(scrollRafRef.current);
      }
    };
  }, [open, options, value, onChange]);

  const handleListboxKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = Math.min(options.length - 1, activeIndex + 1);
      onChange(options[nextIdx].value);
      scrollToIndex(nextIdx, true);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIdx = Math.max(0, activeIndex - 1);
      onChange(options[prevIdx].value);
      scrollToIndex(prevIdx, true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onChange(options[0].value);
      scrollToIndex(0, true);
    } else if (e.key === 'End') {
      e.preventDefault();
      const last = options.length - 1;
      onChange(options[last].value);
      scrollToIndex(last, true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        onClick={() => setOpen(true)}
        className={
          buttonClassName ??
          (compact
            ? 'surface-input btn-press inline-flex min-h-[36px] items-center justify-between gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]'
            : 'surface-input btn-press mt-1 flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-base font-medium text-[var(--text-primary)]')
        }
      >
        <span className="truncate">{currentOption?.label ?? 'General'}</span>
        <ChevronsUpDown
          className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(e) => {
          e.preventDefault();
          setOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            setOpen(false);
          }
        }}
        className="wheel-dialog"
      >
        <div className="flex items-center justify-between border-b border-[var(--hairline)] px-4 py-3">
          <p
            id={titleId}
            className="text-sm font-semibold text-[var(--text-primary)]"
          >
            {dialogTitle}
          </p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            style={{ color: 'var(--accent-ink)' }}
            className="btn-press inline-flex min-h-[36px] items-center rounded-[10px] px-2.5 text-sm font-semibold hover:bg-[var(--accent-soft)]"
          >
            Done
          </button>
        </div>

        {/* Fixed center frame; options scroll smoothly underneath */}
        <div className="relative px-3 py-2">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-1/2 z-10 flex h-[44px] -translate-y-1/2 items-center justify-end rounded-[12px] border border-[var(--hairline-strong)] bg-[var(--accent-soft)] px-3"
          >
            <Check
              className="h-4 w-4 text-[var(--accent-ink)]"
              strokeWidth={2}
            />
          </div>

          <div
            ref={scrollerRef}
            id={listboxId}
            role="listbox"
            tabIndex={0}
            aria-labelledby={titleId}
            onKeyDown={handleListboxKeyDown}
            className="wheel-scroller relative z-20 h-[220px] snap-y snap-mandatory overflow-y-auto overscroll-contain focus:outline-none"
          >
            <div className="h-[88px] shrink-0" aria-hidden="true" />
            {options.map((opt, idx) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-wheel-index={idx}
                  onClick={() => {
                    onChange(opt.value);
                    scrollToIndex(idx, true);
                  }}
                  className={`flex h-[44px] w-full shrink-0 snap-center items-center justify-center rounded-[10px] px-8 text-center transition-colors ${
                    selected
                      ? 'text-[17px] font-semibold text-[var(--text-primary)]'
                      : 'text-[15px] font-medium text-[var(--text-secondary)]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
            <div className="h-[88px] shrink-0" aria-hidden="true" />
          </div>
        </div>
      </dialog>
    </>
  );
}
