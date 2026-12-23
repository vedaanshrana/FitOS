import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { DEMO_EMAIL } from '../services/demoStore';

export function AuthGate() {
  const { signInDemo } = useAuth();
  const [busy, setBusy] = useState<boolean>(false);

  const handleDemoLogin = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signInDemo();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh w-full flex-col bg-[#ffffff]">
      {/* Top White Hero with App-Blue Dot Pattern & Black FitOS Wordmark */}
      <div
        style={{
          backgroundColor: '#ffffff',
          backgroundImage:
            'radial-gradient(rgba(9, 105, 218, 0.34) 1.2px, transparent 1.2px)',
          backgroundSize: '18px 18px',
          backgroundPosition: 'center center',
        }}
        className="relative flex min-h-[36dvh] flex-1 items-center justify-center px-6 py-10"
      >
        <div
          aria-hidden="true"
          style={{
            background:
              'radial-gradient(circle at center, transparent 22%, #ffffff 92%)',
          }}
          className="pointer-events-none absolute inset-0"
        />
        <span className="relative z-10 select-none text-[36px] font-bold tracking-tight text-[#111113] sm:text-[42px]">
          FitOS
        </span>
      </div>

      {/* Edge-to-Edge Black Bottom Demo Sheet */}
      <section
        aria-label="Launch demo"
        style={{ paddingBottom: 'max(2.25rem, env(safe-area-inset-bottom))' }}
        className="w-full rounded-t-[32px] bg-[#000000] px-6 pt-8 text-[#f5f5f7]"
      >
        <div className="mx-auto w-full max-w-md space-y-6">
          <header className="space-y-1.5">
            <h1 className="text-[30px] leading-[1.15] tracking-tight sm:text-[34px]">
              <span className="font-light text-[#a1a1aa]">Explore </span>
              <span className="font-semibold text-[#ffffff]">FitOS Demo</span>
            </h1>
            <p className="text-[13px] leading-relaxed text-[#8e8e96]">
              Signed in as <code className="text-[#f5f5f7]">{DEMO_EMAIL}</code> with no password required.
            </p>
          </header>

          <div className="space-y-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDemoLogin()}
              className="btn-press inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-[#ffffff] px-5 text-[15px] font-semibold text-[#111113] hover:bg-[#f2f2f7] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4 text-[#0969da]" strokeWidth={2} aria-hidden="true" />
              <span>{busy ? 'Starting demo…' : 'Launch Demo'}</span>
            </button>
            <p className="text-center text-[11px] leading-relaxed text-[#7c7c84]">
              Exercise and food libraries are read-only. Anything you log stays in this browser session only and resets when you sign out.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
