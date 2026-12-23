import { useCallback, useEffect, useState } from 'react';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedScheme = 'light' | 'dark';

const STORAGE_KEY = 'color-scheme';

function getSystemScheme(): ResolvedScheme {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function readStoredMode(): ThemeMode {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    if (val === 'light' || val === 'dark') return val;
  } catch {
    // Ignore storage access failures
  }
  return 'system';
}

function applySchemeToDocument(mode: ThemeMode, systemScheme: ResolvedScheme) {
  const metaContent = mode === 'system' ? 'light dark' : mode;
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', metaContent);
  }

  const resolved: ResolvedScheme = mode === 'system' ? systemScheme : mode;
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute(
      'content',
      resolved === 'dark' ? '#0b0b0d' : '#f2f2f7',
    );
  }
}

export function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => readStoredMode());
  const [systemScheme, setSystemScheme] = useState<ResolvedScheme>(() =>
    getSystemScheme(),
  );

  const resolvedScheme: ResolvedScheme =
    mode === 'system' ? systemScheme : mode;

  useEffect(() => {
    applySchemeToDocument(mode, systemScheme);
  }, [mode, systemScheme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setSystemScheme(event.matches ? 'dark' : 'light');
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        setMode(readStoredMode());
      }
    };

    media.addEventListener('change', handleMediaChange);
    window.addEventListener('storage', handleStorage);
    return () => {
      media.removeEventListener('change', handleMediaChange);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const setThemeMode = useCallback((nextMode: ThemeMode) => {
    try {
      if (nextMode === 'system') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, nextMode);
      }
    } catch {
      // Ignore storage access failures
    }
    setMode(nextMode);
  }, []);

  /**
   * Two-state comfort toggle: targets the opposite of the currently rendered
   * scheme, returning to system default when the target matches OS preference.
   */
  const toggleQuickTheme = useCallback(() => {
    const target: ResolvedScheme =
      resolvedScheme === 'dark' ? 'light' : 'dark';
    const nextMode: ThemeMode = target === systemScheme ? 'system' : target;
    setThemeMode(nextMode);
  }, [resolvedScheme, systemScheme, setThemeMode]);

  return {
    mode,
    systemScheme,
    resolvedScheme,
    setThemeMode,
    toggleQuickTheme,
  };
}
