import type { ReactNode } from 'react';

interface BentoCardProps {
  title?: ReactNode;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function BentoCard({
  title,
  subtitle,
  action,
  children,
  className = '',
}: BentoCardProps) {
  return (
    <section className={`surface-card min-w-0 p-4 sm:p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-3.5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[17px] font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="mt-0.5 text-[13px] leading-snug text-[var(--text-muted)]">
                {subtitle}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      {children}
    </section>
  );
}
