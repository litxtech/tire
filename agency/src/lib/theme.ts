export type ThemeMode = 'light' | 'dark';

const KEY = 'sigo.agency.theme';

export function readTheme(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // yoksay
  }
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(mode: ThemeMode, persist = true): void {
  document.documentElement.dataset.theme = mode;
  if (persist) {
    try {
      window.localStorage.setItem(KEY, mode);
    } catch {
      // yoksay
    }
  }
}

export function initTheme(): ThemeMode {
  const mode = readTheme();
  applyTheme(mode, false);
  return mode;
}
