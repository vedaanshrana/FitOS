import type { CSSProperties } from 'react';

interface ProgressBarProps {
  label: string;
  value: number;
  max: number;
  unit: string;
  fillColor?: string;
  compact?: boolean;
}

export function ProgressBar({
  label,
  value,
  max,
  unit,
  fillColor = 'var(--accent)',
  compact = false,
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(safeMax, Math.max(0, value));
  const displayValue = Number.isInteger(value)
    ? String(value)
    : value.toFixed(1).replace(/\.0$/, '');
  const displayMax = Number.isInteger(max)
    ? String(max)
    : max.toFixed(1).replace(/\.0$/, '');

  const resolvedFill = value >= max && max > 0 ? 'var(--positive)' : fillColor;

  return (
    <div className={compact ? 'space-y-1' : 'space-y-1.5'}>
      <div className="flex items-baseline justify-between gap-2">
        <span
          className={
            compact
              ? 'text-xs font-medium text-[var(--text-secondary)]'
              : 'text-[13px] font-medium text-[var(--text-primary)]'
          }
        >
          {label}
        </span>
        <span className="text-xs font-medium tabular-nums text-[var(--text-muted)]">
          <strong className="font-semibold text-[var(--text-primary)]">
            {displayValue}
          </strong>
          {' / '}
          {displayMax} {unit}
        </span>
      </div>
      <progress
        value={clamped}
        max={safeMax}
        aria-label={label}
        aria-valuetext={`${displayValue} of ${displayMax} ${unit}`}
        className="macro-progress"
        style={{ '--progress-bar-fill': resolvedFill } as CSSProperties}
      />
    </div>
  );
}
