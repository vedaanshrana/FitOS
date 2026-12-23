import type { ReactNode } from 'react';

interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: PageHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && (
          <p className="text-[13px] font-medium text-[var(--text-muted)]">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-0.5 text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[var(--text-primary)]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-[15px] leading-snug text-[var(--text-secondary)]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
