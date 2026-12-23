interface ProgressRingProps {
  value: number;
  max: number;
  label: string;
  primaryText: string;
  secondaryText: string;
  bottomText?: string;
  sizePx?: number;
  fillColor?: string;
  innerValue?: number;
  innerMax?: number;
  innerColor?: string;
}

/**
 * 80% (288-degree) open-bottom SVG radial gauge using app CSS semantic tokens,
 * with an optional thinner inner counter-clockwise ring for active calories burnt.
 */
export function ProgressRing({
  value,
  max,
  label,
  primaryText,
  secondaryText,
  bottomText,
  sizePx = 156,
  fillColor = 'var(--accent)',
  innerValue,
  innerMax,
  innerColor = '#EE6200',
}: ProgressRingProps) {
  const safeMax = max > 0 ? max : 1;
  const ratio = Math.min(1, Math.max(0, value / safeMax));
  const percent = Math.round(ratio * 100);
  const isOver = value > max && max > 0;
  const resolvedFill = isOver
    ? 'var(--warning)'
    : percent >= 100
      ? 'var(--positive)'
      : fillColor;

  const viewBoxSize = 164;
  const center = viewBoxSize / 2;
  const radius = 64;
  const strokeWidth = 11;
  const circumference = 2 * Math.PI * radius;
  const arcFraction = 0.8; // 80% circle (288 degrees)
  const arcLength = circumference * arcFraction;
  const filledLength = arcLength * ratio;

  // Outer 288° sweep centered at bottom (90°): starts at 126° (bottom-left), sweeps clockwise to 54° (bottom-right)
  const startAngleDeg = 126;
  const endAngleDeg = startAngleDeg + 360 * arcFraction * ratio;
  const endAngleRad = (endAngleDeg * Math.PI) / 180;
  const thumbX = center + radius * Math.cos(endAngleRad);
  const thumbY = center + radius * Math.sin(endAngleRad);

  // Inner circle for Calories Burnt: thinner stroke, mirrored to start from opposite side (bottom-right) counter-clockwise
  const hasInnerRing = innerValue !== undefined && innerMax !== undefined;
  const safeInnerMax = innerMax && innerMax > 0 ? innerMax : 1;
  const innerRatio = hasInnerRing
    ? Math.min(1, Math.max(0, (innerValue ?? 0) / safeInnerMax))
    : 0;
  const innerRadius = 50;
  const innerStrokeWidth = 6;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerArcLength = innerCircumference * arcFraction;
  const innerFilledLength = innerArcLength * innerRatio;
  const innerMirroredTransform = `translate(${viewBoxSize} 0) scale(-1 1) rotate(${startAngleDeg} ${center} ${center})`;

  return (
    <div
      style={{ width: sizePx, height: sizePx }}
      className="relative shrink-0 select-none"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(safeMax)}
      aria-valuenow={Math.round(Math.max(0, value))}
      aria-valuetext={`${primaryText} ${secondaryText}${hasInnerRing ? `, ${Math.round(innerValue ?? 0)} calories burnt` : ''}`}
    >
      <svg
        viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
        className="h-full w-full overflow-visible"
        aria-hidden="true"
      >
        {/* Outer 80% Background Track */}
        <circle
          cx={center}
          cy={center}
          r={radius}
          fill="none"
          stroke="var(--bg-raised)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={`${arcLength} ${circumference}`}
          transform={`rotate(${startAngleDeg} ${center} ${center})`}
        />

        {/* Outer Active Progress Arc */}
        {ratio > 0 && (
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={resolvedFill}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${filledLength} ${circumference}`}
            transform={`rotate(${startAngleDeg} ${center} ${center})`}
            style={{ transition: 'stroke-dasharray 0.35s var(--ease-ui)' }}
          />
        )}

        {/* Inner 80% Background Track & Active Calories Burnt Arc (opposite direction: right -> left) */}
        {hasInnerRing && (
          <>
            <circle
              cx={center}
              cy={center}
              r={innerRadius}
              fill="none"
              stroke="var(--bg-raised)"
              strokeWidth={innerStrokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${innerArcLength} ${innerCircumference}`}
              transform={innerMirroredTransform}
            />
            {innerRatio > 0 && (
              <circle
                cx={center}
                cy={center}
                r={innerRadius}
                fill="none"
                stroke={innerColor}
                strokeWidth={innerStrokeWidth}
                strokeLinecap="round"
                strokeDasharray={`${innerFilledLength} ${innerCircumference}`}
                transform={innerMirroredTransform}
                style={{ transition: 'stroke-dasharray 0.35s var(--ease-ui)' }}
              />
            )}
          </>
        )}

        {/* Outer Active Progress Indicator Handle */}
        <circle
          cx={thumbX}
          cy={thumbY}
          r={8.5}
          fill="var(--bg-surface)"
          stroke="var(--hairline-strong)"
          strokeWidth={1.5}
        />
        <circle cx={thumbX} cy={thumbY} r={4} fill={resolvedFill} />
      </svg>

      <div
        className="pointer-events-none absolute inset-5 flex flex-col items-center justify-center text-center"
        aria-hidden="true"
      >
        <span className="text-[22px] font-bold leading-none tracking-tight tabular-nums text-[var(--text-primary)] sm:text-2xl">
          {primaryText}
        </span>
        <span className="mt-1 text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
          {secondaryText}
        </span>
      </div>

      {bottomText && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 bottom-0.5 text-center text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]"
        >
          {bottomText}
        </span>
      )}
    </div>
  );
}
