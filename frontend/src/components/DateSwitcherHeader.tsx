import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { formatFriendlyDate, shiftIsoDate } from '../utils/date';

interface DateSwitcherHeaderProps {
  selectedDate: string;
  todayIso: string;
  onChange: (nextDate: string) => void;
}

/**
 * Shared mobile-first date switcher card allowing navigation between Today and previous dates.
 */
export function DateSwitcherHeader({
  selectedDate,
  todayIso,
  onChange,
}: DateSwitcherHeaderProps) {
  const isToday = selectedDate === todayIso;

  return (
    <div className="surface-card flex items-center justify-between gap-2 p-2">
      <button
        type="button"
        onClick={() => onChange(shiftIsoDate(selectedDate, -1))}
        aria-label="Previous day"
        className="btn-press inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      >
        <ChevronLeft
          className="h-[18px] w-[18px]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      <div className="flex min-w-0 items-center gap-2">
        <label className="relative flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] px-3 py-2 text-[15px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]">
          <Calendar
            className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span className="truncate">
            {formatFriendlyDate(selectedDate, todayIso)}
          </span>
          <input
            type="date"
            value={selectedDate}
            max={todayIso}
            onChange={(e) => {
              if (e.target.value) onChange(e.target.value);
            }}
            aria-label="Select date"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>

        {!isToday && (
          <button
            type="button"
            onClick={() => onChange(todayIso)}
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent-ink)',
            }}
            className="btn-press rounded-lg px-2.5 py-1 text-xs font-semibold"
          >
            Today
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => {
          if (!isToday) onChange(shiftIsoDate(selectedDate, 1));
        }}
        disabled={isToday}
        aria-label="Next day"
        className="btn-press inline-flex h-11 w-11 items-center justify-center rounded-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30"
      >
        <ChevronRight
          className="h-[18px] w-[18px]"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}
