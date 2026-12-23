import { CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

export interface ToastMessage {
  id: string;
  text: string;
  tone?: 'success' | 'info' | 'error';
}

interface ToastRegionProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function ToastRegion({ toast, onDismiss }: ToastRegionProps) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const supportsPopover =
    typeof HTMLElement !== 'undefined' &&
    Object.hasOwn(HTMLElement.prototype, 'popover');

  useEffect(() => {
    const el = popoverRef.current;
    if (!el || !supportsPopover) return;

    const popEl = el as HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    };

    if (toast) {
      try {
        if (!el.matches(':popover-open')) {
          popEl.showPopover?.();
        }
      } catch {
        // Ignore if already open
      }
    } else {
      try {
        if (el.matches(':popover-open')) {
          popEl.hidePopover?.();
        }
      } catch {
        // Ignore if already closed
      }
    }
  }, [toast, supportsPopover]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(onDismiss, 4200);
    return () => window.clearTimeout(timer);
  }, [toast, onDismiss]);

  return (
    <div role="region" aria-label="Notifications">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {toast ? toast.text : ''}
      </div>

      {toast && (
        <div
          ref={popoverRef}
          popover={supportsPopover ? 'manual' : undefined}
          className={
            supportsPopover
              ? 'toast-popover'
              : 'fixed inset-x-4 bottom-24 z-50 mx-auto max-w-md'
          }
        >
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor:
                toast.tone === 'error'
                  ? 'var(--danger)'
                  : 'var(--hairline-strong)',
              boxShadow: 'var(--shadow-float)',
            }}
            className="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              {toast.tone === 'error' ? (
                <Info
                  className="h-4 w-4 shrink-0 text-[var(--danger)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--positive)]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
              <p className="text-[13px] font-medium leading-snug text-[var(--text-primary)]">
                {toast.text}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Close notification"
              className="btn-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
