/**
 * Oda sohbetinin üstündeki kartların (sesli sohbet şeridi, yayıncı canlı özeti,
 * öneri şeridi) görünürlük tercihi.
 *
 * Tercih hesap başına AsyncStorage'da saklanır; kullanıcı kartları gizlediğinde
 * sonraki girişlerde ve diğer odalarda da gizli kalır, göster dediğinde yeniden
 * açılır. `visible` null iken tercih henüz okunmamıştır; varsayılan görünürdür.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const STORAGE_PREFIX = 'sigo.room.topCardsHidden.';

export interface RoomTopCardsPref {
  /** null = tercih henüz yüklenmedi; true/false = görünürlük kararı. */
  visible: boolean | null;
  toggle: () => void;
}

interface StoredPref {
  userId: string;
  hidden: boolean;
}

export function useRoomTopCardsPref(userId: string | null | undefined): RoomTopCardsPref {
  const [stored, setStored] = useState<StoredPref | null>(null);

  useEffect(() => {
    if (!userId) return;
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
  }, [userId]);

  const currentHidden = userId && stored?.userId === userId ? stored.hidden : null;

  const toggle = useCallback(() => {
    if (!userId) return;
    const nextHidden = !(stored?.userId === userId ? stored.hidden : false);
    setStored({ userId, hidden: nextHidden });
    AsyncStorage.setItem(`${STORAGE_PREFIX}${userId}`, nextHidden ? '1' : '0').catch(
      () => undefined
    );
  }, [stored, userId]);

  return {
    visible: currentHidden === null ? null : !currentHidden,
    toggle,
  };
}
