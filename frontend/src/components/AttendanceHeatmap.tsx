import { useMemo } from 'react';
import type { HeatmapEntry } from '../types/fitness.types';
import { shiftMonthsIso } from '../utils/date';

interface AttendanceHeatmapProps {
  endDate: string;
  entries: readonly HeatmapEntry[];
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parseUtcDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function toIsoUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(date: Date, days: number): Date {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

function getTileFillOpacity(entry: HeatmapEntry | null): number {
  if (!entry) return 0;
  const rawScore =
    entry.score != null ? Number(entry.score) : Number(entry.level) * 25;
  if (!Number.isFinite(rawScore) || rawScore <= 0) return 0;
  const clamped = Math.max(0, Math.min(100, rawScore));
  return Number((0.14 + 0.86 * (clamped / 100)).toFixed(3));
}

export function AttendanceHeatmap({
  endDate,
  entries,
}: AttendanceHeatmapProps) {
  const leftGutter = 28;
  const rightPad = 14;
  const topHeader = 16;
  const tileSize = 10;
  const gap = 3;
  const step = tileSize + gap;

  const { weeks, monthLabels, svgWidth, svgHeight } = useMemo(() => {
    const byDate = new Map(entries.map((e) => [e.date, e]));
    const end = parseUtcDate(endDate);
    // Rightmost column always ends on the week containing endDate (rolls automatically with months)
    const endSaturday = addDaysUtc(end, 6 - end.getUTCDay());
    const sixMonthsBack = parseUtcDate(shiftMonthsIso(endDate, -6));
    const startSunday = addDaysUtc(sixMonthsBack, -sixMonthsBack.getUTCDay());

    const totalDays = Math.max(
      7,
      Math.round((endSaturday.getTime() - startSunday.getTime()) / 86400000) + 1,
    );
    const weeksCount = Math.ceil(totalDays / 7);
    const width = leftGutter + weeksCount * step - gap + rightPad;
    const height = topHeader + 7 * step - gap;

    const cols: Array<Array<{ iso: string; entry: HeatmapEntry | null; future: boolean }>> = [];
    const labels: Array<{ colIndex: number; label: string }> = [];
    let lastMonth = -1;
    let lastLabelCol = -3;

    for (let w = 0; w < weeksCount; w += 1) {
      const colDays: Array<{ iso: string; entry: HeatmapEntry | null; future: boolean }> = [];
      const weekStart = addDaysUtc(startSunday, w * 7);
      const month = weekStart.getUTCMonth();

      if (month !== lastMonth) {
        if (w - lastLabelCol >= 2) {
          labels.push({
            colIndex: w,
            label: MONTH_SHORT[month] ?? '',
          });
          lastLabelCol = w;
        }
        lastMonth = month;
      }

      for (let d = 0; d < 7; d += 1) {
        const cellDate = addDaysUtc(weekStart, d);
        const iso = toIsoUtc(cellDate);
        const future = cellDate.getTime() > end.getTime();
        colDays.push({
          iso,
          entry: future ? null : (byDate.get(iso) ?? null),
          future,
        });
      }
      cols.push(colDays);
    }

    return { weeks: cols, monthLabels: labels, svgWidth: width, svgHeight: height };
  }, [endDate, entries, step, gap]);

  return (
    <div className="w-full overflow-hidden rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] px-3 py-2.5">
      <svg
        width="100%"
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        role="img"
        aria-label="Gym adherence 6-month heatmap"
        className="block w-full select-none"
      >
        {/* Full Month Names Above Columns */}
        {monthLabels.map((m) => (
          <text
            key={`${m.colIndex}-${m.label}`}
            x={leftGutter + m.colIndex * step}
            y={10}
            fill="var(--text-secondary)"
            fontSize="10"
            fontWeight="500"
            textAnchor="start"
          >
            {m.label}
          </text>
        ))}

        {/* Day Labels (Mon, Wed, Fri) */}
        {[
          { row: 1, label: 'Mon' },
          { row: 3, label: 'Wed' },
          { row: 5, label: 'Fri' },
        ].map((d) => (
          <text
            key={d.label}
            x={0}
            y={topHeader + d.row * step + tileSize * 0.78}
            fill="var(--text-secondary)"
            fontSize="10"
            fontWeight="500"
            textAnchor="start"
          >
            {d.label}
          </text>
        ))}

        {/* Week Columns */}
        {weeks.map((col, wIdx) =>
          col.map((cell, dIdx) => {
            const fillOpacity = cell.future
              ? 0
              : getTileFillOpacity(cell.entry);
            const tooltip = cell.future
              ? cell.iso
              : cell.entry
                ? `${cell.iso}: Score ${Math.round(cell.entry.score ?? 0)}/100 · ${
                    cell.entry.status === 'completed'
                      ? `Visited (${cell.entry.setsCount} sets)`
                      : cell.entry.status === 'rest_day'
                        ? 'Planned rest'
                        : cell.entry.status === 'missed_shifted'
                          ? 'Missed'
                          : 'Daily log'
                  }`
                : `${cell.iso}: No data`;

            const x = leftGutter + wIdx * step;
            const y = topHeader + dIdx * step;

            return (
              <g key={cell.iso}>
                <title>{tooltip}</title>
                <rect
                  x={x}
                  y={y}
                  width={tileSize}
                  height={tileSize}
                  rx={2.5}
                  fill="var(--bg-raised)"
                />
                {fillOpacity > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={tileSize}
                    height={tileSize}
                    rx={2.5}
                    fill="var(--positive)"
                    fillOpacity={fillOpacity}
                  />
                )}
              </g>
            );
          }),
        )}
      </svg>
    </div>
  );
}
