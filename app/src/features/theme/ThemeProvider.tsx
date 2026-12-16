import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { applyTheme, type ThemeMode } from '@/constants/theme';

export const THEME_STORAGE_KEY = 'six7.theme';
// Kayıtlı tercih yoksa uygulama pembe temayla açılır; kullanıcı Ayarlar > Görünüm'den değiştirebilir.
export const DEFAULT_THEME_MODE: ThemeMode = 'pink';

interface ThemeValue {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeValue | null>(null);

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'pink';
}

export function ThemeProvider({ children }: PropsWithChildren) {
  // Kayıtlı tema okunana kadar çizim yapma: açılışta beyaz ekran/animasyon
  // yanıp sönmesini ve navigator'ün ikinci kez kurulmasını önler.
  const [mode, setModeState] = useState<ThemeMode | null>(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(THEME_STORAGE_KEY)
      .then((stored) => {
        if (active) setModeState(isThemeMode(stored) ? stored : DEFAULT_THEME_MODE);
      })
      .catch(() => {
        if (active) setModeState(DEFAULT_THEME_MODE);
      });
    return () => {
      active = false;
    };
  }, []);

  applyTheme(mode ?? DEFAULT_THEME_MODE);

  const setMode = useCallback((next: ThemeMode) => {
    applyTheme(next);
    setModeState(next);
    void AsyncStorage.setItem(THEME_STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const value = useMemo<ThemeValue>(
    () => ({ mode: mode ?? DEFAULT_THEME_MODE, setMode }),
    [mode, setMode]
  );

  if (mode === null) return null;

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme must be used inside ThemeProvider');
  return value;
}
