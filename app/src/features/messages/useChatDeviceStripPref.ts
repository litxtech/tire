/**
 * Yönetici sohbet şeridinin (cihaz bilgisi) görünürlük tercihi.
 *
 * Tercih hesap başına AsyncStorage'da saklanır; kullanıcı şeridi gizlediğinde
 * sonraki sohbetlerde de gizli kalır, göster dediğinde yeniden açılır.
 * `visible` null iken tercih henüz okunmamıştır ve şerit çizilmez.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'sigo.admin.chatDeviceHidden.';

export interface ChatDeviceStripPref {
  /** null = tercih henüz yüklenmedi; true/false = görünürlük kararı. */
  visible: boolean | null;
  toggle: () => void;
}

interface StoredPref {
  userId: string;
  hidden: boolean;
}

export function useChatDeviceStripPref(
  userId: string | null | undefined,
  enabled: boolean
): ChatDeviceStripPref {
  const [stored, setStored] = useState<StoredPref | null>(null);

  useEffect(() => {
    if (!enabled || !userId) return;
    let active = true;
    AsyncStorage.getItem(`${STORAGE_PREFIX}${userId}`)
      .then((raw) => {
        if (active) setStored({ userId, hidden: raw === '1' });
      })
      .catch(() => {
        if (active) setStored({ userId, hidden: false });
      });
    return () => {
      active = false;
    };
  }, [enabled, userId]);

  const currentHidden =
    enabled && userId && stored?.userId === userId ? stored.hidden : null;

  const toggle = useCallback(() => {
    if (!enabled || !userId) return;
    const nextHidden = !(stored?.userId === userId ? stored.hidden : false);
    setStored({ userId, hidden: nextHidden });
    AsyncStorage.setItem(`${STORAGE_PREFIX}${userId}`, nextHidden ? '1' : '0').catch(
      () => undefined
    );
  }, [enabled, stored, userId]);

  return {
    visible: currentHidden === null ? null : !currentHidden,
    toggle,
  };
}
