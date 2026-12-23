import { LogOut, Moon, Sun, User } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useHealthCheck } from '../hooks/useHealthCheck';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useTheme } from '../hooks/useTheme';
import type { NavTab } from '../types/fitness.types';
import { BottomNav, NAV_ITEMS } from './BottomNav';
import { InstallBanner } from './InstallBanner';
import { StatusBadge } from './StatusBadge';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: ReactNode;
}

function getTimeOfDayGreeting(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
  const { user, profile, profiles, isDemo, signOut } = useAuth();
  const { data: health, loading, error } = useHealthCheck();
  const { canInstall, promptInstall } = useInstallPrompt();
  const { resolvedScheme, toggleQuickTheme } = useTheme();

  const activeName =
    profile?.display_name ||
    user?.email?.split('@')[0] ||
    'Athlete';
  const greetingText = `${getTimeOfDayGreeting()}, ${activeName}`;
  const partnerCount = isDemo
    ? 'Demo session (unsaved)'
    : profiles.length > 1
      ? `1 of ${profiles.length} users`
      : 'Signed in';

  const apiBadge = loading
    ? { label: 'Checking API', tone: 'neutral' as const }
    : error || !health
      ? { label: 'Offline cache', tone: 'warning' as const }
      : {
          label: health.supabaseConfigured ? 'Synced' : 'API ready',
          tone: 'success' as const,
        };

  const nextSchemeLabel =
    resolvedScheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';

  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--text-primary)] min-[900px]:grid min-[900px]:grid-cols-[248px_1fr]">
      {/* Desktop Sidebar (>= 900px) */}
      <aside className="apple-glass hidden min-[900px]:sticky min-[900px]:top-0 min-[900px]:flex min-[900px]:h-dvh min-[900px]:flex-col min-[900px]:justify-between min-[900px]:rounded-none min-[900px]:border-y-0 min-[900px]:border-l-0 min-[900px]:p-4">
        <div className="space-y-6">
          <div className="px-2 pt-1 text-[var(--text-primary)]">
            <span className="block text-[17px] font-semibold tracking-tight">
              FitOS
            </span>
            <span className="mt-0.5 block truncate text-xs font-medium text-[var(--text-muted)]">
              {greetingText}
            </span>
          </div>

          <nav aria-label="Sidebar">
            <ul className="space-y-1">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onTabChange(id)}
                      aria-current={isActive ? 'page' : undefined}
                      style={
                        isActive
                          ? {
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-ink)',
                            }
                          : { color: 'var(--text-secondary)' }
                      }
                      className={`btn-press flex min-h-[40px] w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] ${
                        isActive
                          ? 'font-semibold'
                          : 'font-medium hover:bg-[var(--bg-raised)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon
                        className="h-[18px] w-[18px] shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>

        <div className="space-y-3 border-t border-[var(--hairline)] pt-4">
          <div className="rounded-[12px] border border-[var(--hairline)] bg-[var(--bg-subtle)] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                  <User className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                    {activeName}
                  </p>
                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                    {partnerCount}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out and switch user"
                title="Sign out"
                className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <StatusBadge label={apiBadge.label} tone={apiBadge.tone} />
            <button
              type="button"
              onClick={toggleQuickTheme}
              aria-label={nextSchemeLabel}
              title={nextSchemeLabel}
              className="btn-press inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {resolvedScheme === 'dark' ? (
                <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="min-w-0">
        {/* Mobile Toolbar (< 900px) */}
        <header className="apple-glass sticky top-0 z-30 rounded-none border-x-0 border-t-0 min-[900px]:hidden">
          <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5">
            <div className="min-w-0 text-[var(--text-primary)]">
              <span className="block truncate text-[16px] font-semibold leading-tight tracking-tight">
                FitOS
              </span>
              <span className="block truncate text-[11px] font-medium text-[var(--text-muted)]">
                {greetingText}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <StatusBadge label={apiBadge.label} tone={apiBadge.tone} />
              <button
                type="button"
                onClick={toggleQuickTheme}
                aria-label={nextSchemeLabel}
                title={nextSchemeLabel}
                className="btn-press inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {resolvedScheme === 'dark' ? (
                  <Sun className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out and switch user"
                title="Sign out"
                className="btn-press inline-flex h-11 w-11 items-center justify-center rounded-[10px] border border-[var(--hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--danger)]"
              >
                <LogOut className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        <main className="safe-main-pad mx-auto max-w-4xl px-4 pt-5 sm:px-6 min-[900px]:pt-7">
          <InstallBanner visible={canInstall} onInstall={promptInstall} />
          {children}
        </main>
      </div>

      <BottomNav activeTab={activeTab} onChange={onTabChange} />
    </div>
  );
}
