import { Smartphone, X } from 'lucide-react';
import { useState } from 'react';

interface InstallBannerProps {
  visible: boolean;
  onInstall: () => Promise<boolean>;
}

export function InstallBanner({ visible, onInstall }: InstallBannerProps) {
  const [dismissed, setDismissed] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (!visible || dismissed) {
    return null;
  }

  const handleInstall = async () => {
    if (installing) return;
    setInstalling(true);
    try {
      await onInstall();
    } finally {
      setInstalling(false);
    }
  };

  return (
    <aside
      aria-label="Install app on Android"
      className="surface-card mb-4 flex items-center justify-between gap-3 p-3.5"
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent-ink)',
          }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]"
        >
          <Smartphone className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-[var(--text-primary)]">
            Install App on Android
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
            Launch fullscreen from your home screen with offline gym caching.
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          disabled={installing}
          onClick={() => void handleInstall()}
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-fg)',
          }}
          className="btn-press rounded-[10px] px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
        >
          {installing ? 'Opening' : 'Install'}
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss install banner"
          className="btn-press inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[var(--text-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
