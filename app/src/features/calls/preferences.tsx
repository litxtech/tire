import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';

const STORAGE_KEY = 'six7.callPrefs.v1';

export interface CallPreferences {
  incomingCalls: boolean;
  ringtone: boolean;
  ringback: boolean;
  vibration: boolean;
  miniWindow: boolean;
  systemPip: boolean;
  dnd: boolean;
}

const DEFAULTS: CallPreferences = {
  incomingCalls: true,
  ringtone: true,
  ringback: true,
  vibration: true,
  miniWindow: true,
  systemPip: true,
  dnd: false,
};

interface CallPreferencesValue {
  prefs: CallPreferences;
  update: (patch: Partial<CallPreferences>) => void;
}

const CallPreferencesContext = createContext<CallPreferencesValue | null>(null);

function readPrefs(raw: string | null): CallPreferences {
  if (!raw) return DEFAULTS;
  try {
    const parsed = JSON.parse(raw) as Partial<CallPreferences>;
    return {
      incomingCalls: parsed.incomingCalls ?? DEFAULTS.incomingCalls,
      ringtone: parsed.ringtone ?? DEFAULTS.ringtone,
      ringback: parsed.ringback ?? DEFAULTS.ringback,
      vibration: parsed.vibration ?? DEFAULTS.vibration,
      miniWindow: parsed.miniWindow ?? DEFAULTS.miniWindow,
      systemPip: parsed.systemPip ?? DEFAULTS.systemPip,
      dnd: parsed.dnd ?? DEFAULTS.dnd,
    };
  } catch {
    return DEFAULTS;
  }
}

export function CallPreferencesProvider({ children }: PropsWithChildren) {
  const [prefs, setPrefs] = useState<CallPreferences>(DEFAULTS);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (active && raw) setPrefs(readPrefs(raw));
      })
      .catch(() => {
        // Depolama okunamazsa varsayılan tercihlerle devam edilir.
      });
    return () => {
      active = false;
    };
  }, []);

  const update = useCallback((patch: Partial<CallPreferences>) => {
    setPrefs((current) => {
      const next = { ...current, ...patch };
      void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
      return next;
    });
  }, []);

  const value = useMemo<CallPreferencesValue>(() => ({ prefs, update }), [prefs, update]);

  return <CallPreferencesContext.Provider value={value}>{children}</CallPreferencesContext.Provider>;
}

export function useCallPreferences(): CallPreferencesValue {
  const context = useContext(CallPreferencesContext);
  if (!context) {
    throw new Error('useCallPreferences must be used within CallPreferencesProvider');
  }
  return context;
}
