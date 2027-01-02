import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  isPersonalBubbleColorKey,
  personalBubbleHex,
} from './personalBubbleColors';

/**
 * Kullanıcının grup sohbetlerindeki kişisel baloncuk rengi tercihi.
 *
 * Tercih hesap başına AsyncStorage'da saklanır (`sigo.chat.personalBubbleColor.v1.<userId>`);
 * seçilen renk elle değiştirilene kadar sonraki oturumlarda ve tüm gruplarda
 * korunur. Modül önbelleği + `useSyncExternalStore` sayesinde oda ekranları
 * arasında geçerken renk titremez ve seçim anında tüm balonlara yansır.
 */
const STORAGE_PREFIX = 'sigo.chat.personalBubbleColor.v1.';

const colorCache = new Map<string, string>();
const loadedUsers = new Set<string>();
/** Kullanıcı aynı oturumda elle renk seçtiyse geç gelen disk okuması onu ezmez. */
const manualOverrides = new Set<string>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of [...listeners]) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function readKey(userId: string | null): string {
  if (!userId) return 'default';
  return colorCache.get(userId) ?? 'default';
}

export interface PersonalBubbleColorState {
  colorKey: string;
  colorHex: string | null;
  setColorKey: (key: string) => void;
}

export function usePersonalBubbleColor(
  userId: string | null | undefined
): PersonalBubbleColorState {
  const id = userId ?? null;

  const colorKey = useSyncExternalStore(
    subscribe,
    () => readKey(id),
    () => 'default'
  );

  useEffect(() => {
    if (!id || loadedUsers.has(id)) return;
    loadedUsers.add(id);
    AsyncStorage.getItem(`${STORAGE_PREFIX}${id}`)
      .then((raw) => {
        if (manualOverrides.has(id)) return;
        if (raw && isPersonalBubbleColorKey(raw)) {
          colorCache.set(id, raw);
          emit();
        }
      })
      .catch(() => undefined);
  }, [id]);

  const setColorKey = useCallback(
    (key: string) => {
      if (!id || !isPersonalBubbleColorKey(key)) return;
      manualOverrides.add(id);
      colorCache.set(id, key);
      loadedUsers.add(id);
      emit();
      AsyncStorage.setItem(`${STORAGE_PREFIX}${id}`, key).catch(() => undefined);
    },
    [id]
  );

  const resolvedKey = isPersonalBubbleColorKey(colorKey) ? colorKey : 'default';
  return {
    colorKey: resolvedKey,
    colorHex: personalBubbleHex(resolvedKey),
    setColorKey,
  };
}
