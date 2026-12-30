import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { fetchAutoMessage } from './api';

/**
 * Mesajlar sekmesindeki "Oto mesajını doldur" hatırlatma kartının durumu.
 *
 * Kart yalnızca otomatik mesaj boşken (kapalı ya da metin/fotoğraf yokken)
 * gösterilir. Kullanıcı kartı kapatınca cihazda 14 günlük bir erteleme yazılır
 * ve süre dolunca mesaj hâlâ boşsa hatırlatma yeniden çıkar. Ekran her öne
 * geldiğinde (ör. ayarlardan dönünce) durum tazelenir; ağ hatasında kart
 * gösterilmez, kullanıcı boşuna dürtülmez. Erteleme kullanıcı başına tutulur.
 */

const STORAGE_PREFIX = 'sigo.autoMessageNudge.v1';
/** Kart kapatıldıktan sonra en az bu süre gösterilmez (14 gün). */
export const AUTO_MESSAGE_NUDGE_HIDE_MS = 14 * 24 * 60 * 60 * 1000;

type NudgeStatus = 'idle' | 'empty' | 'configured' | 'dismissed';

function storageKey(userId: string): string {
  return `${STORAGE_PREFIX}.${userId}`;
}

async function readMutedUntil(userId: string): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(storageKey(userId));
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { mutedUntil?: unknown };
    return typeof parsed.mutedUntil === 'number' && Number.isFinite(parsed.mutedUntil)
      ? parsed.mutedUntil
      : 0;
  } catch {
    return 0;
  }
}

export interface AutoMessageNudge {
  /** Kart gösterilmeli mi? Yalnızca özellik açık, kullanıcı girişli ve oto mesaj boşsa. */
  visible: boolean;
  /** Kartı kapatır: 14 gün boyunca bir daha gösterilmez. */
  dismiss: () => void;
}

export function useAutoMessageNudge(
  enabled: boolean,
  userId: string | null | undefined
): AutoMessageNudge {
  const [status, setStatus] = useState<NudgeStatus>('idle');

  useFocusEffect(
    useCallback(() => {
      if (!enabled || !userId) return undefined;
      let active = true;
      const check = async () => {
        const mutedUntil = await readMutedUntil(userId);
        if (!active) return;
        if (mutedUntil > Date.now()) {
          setStatus('dismissed');
          return;
        }
        try {
          const config = await fetchAutoMessage();
          if (!active) return;
          const filled =
            config.enabled && (config.body.trim().length > 0 || config.image !== null);
          setStatus(filled ? 'configured' : 'empty');
        } catch {
          if (!active) return;
          setStatus('idle');
        }
      };
      void check();
      return () => {
        active = false;
      };
    }, [enabled, userId])
  );

  const dismiss = useCallback(() => {
    if (!userId) return;
    setStatus('dismissed');
    const mutedUntil = Date.now() + AUTO_MESSAGE_NUDGE_HIDE_MS;
    void AsyncStorage.setItem(storageKey(userId), JSON.stringify({ mutedUntil })).catch(
      () => undefined
    );
  }, [userId]);

  return { visible: enabled && Boolean(userId) && status === 'empty', dismiss };
}
