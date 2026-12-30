import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/**
 * "Hangi kişisel hesaptan bu ajansa geçtim" kaydı. Yalnızca bu cihazda durur;
 * ajans modundayken profil ekranındaki dönüş şeridi bunu okur. Sunucuda bir
 * şey değiştirmez, geçiş denetimi zaten agency_context_switches tablosunda.
 */
const STORAGE_KEY = 'sigo.identity.switch-back.v1';

export interface SwitchBackMark {
  personUserId: string;
  personLabel: string | null;
  agencyUserId: string;
  agencyName: string | null;
  at: string;
}

let cached: SwitchBackMark | null = null;
const listeners = new Set<(value: SwitchBackMark | null) => void>();

function publish(value: SwitchBackMark | null) {
  cached = value;
  listeners.forEach((listener) => listener(value));
}

export async function readSwitchBackMark(): Promise<SwitchBackMark | null> {
  if (cached) return cached;
  const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SwitchBackMark;
    if (parsed?.personUserId && parsed?.agencyUserId) {
      cached = parsed;
      return parsed;
    }
  } catch {
    // bozuk kayıt yok sayılır
  }
  return null;
}

export async function setSwitchBackMark(mark: SwitchBackMark): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mark)).catch(() => undefined);
  publish(mark);
}

export async function clearSwitchBackMark(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  publish(null);
}

export function useSwitchBackMark(): SwitchBackMark | null {
  const [value, setValue] = useState<SwitchBackMark | null>(cached);
  useEffect(() => {
    listeners.add(setValue);
    let alive = true;
    void readSwitchBackMark().then((mark) => {
      if (alive) setValue(mark);
    });
    return () => {
      alive = false;
      listeners.delete(setValue);
    };
  }, []);
  return value;
}
