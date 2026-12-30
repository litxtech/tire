import { useState } from 'react';
import { applyTheme, readTheme, type ThemeMode } from '../lib/theme';
import { Icon } from './icons';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>(() => readTheme());
  const toggle = () => {
    const next: ThemeMode = mode === 'dark' ? 'light' : 'dark';
    setMode(next);
    applyTheme(next);
  };
  return (
    <button
      type="button"
      className={compact ? 'icon-btn' : 'btn btn-ghost btn-sm'}
      onClick={toggle}
      title={mode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
      aria-label={mode === 'dark' ? 'Açık temaya geç' : 'Koyu temaya geç'}
    >
      <Icon name={mode === 'dark' ? 'sun' : 'moon'} size={16} />
      {!compact && <span>{mode === 'dark' ? 'Açık tema' : 'Koyu tema'}</span>}
    </button>
  );
}
