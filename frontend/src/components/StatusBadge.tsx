interface StatusBadgeProps {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'accent';
}

const TONE_STYLES: Record<
  NonNullable<StatusBadgeProps['tone']>,
  { bg: string; color: string; dot: string }
> = {
  neutral: {
    bg: 'var(--bg-subtle)',
    color: 'var(--text-secondary)',
    dot: 'var(--text-muted)',
  },
  success: {
    bg: 'var(--positive-soft)',
    color: 'var(--positive)',
    dot: 'var(--positive)',
  },
  warning: {
    bg: 'var(--warning-soft)',
    color: 'var(--warning)',
    dot: 'var(--warning)',
  },
  accent: {
    bg: 'var(--accent-soft)',
    color: 'var(--accent-ink)',
    dot: 'var(--accent-ink)',
  },
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const s = TONE_STYLES[tone];
  return (
    <span
      style={{
        backgroundColor: s.bg,
        color: s.color,
        borderColor: 'var(--hairline)',
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium"
    >
      <span
        style={{ backgroundColor: s.dot }}
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        aria-hidden="true"
      />
      <span>{label}</span>
    </span>
  );
}
