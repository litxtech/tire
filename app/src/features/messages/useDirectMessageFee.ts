import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchDirectMessageFee } from './api';
import type { DirectMessageFee } from './types';

export interface DirectMessageFeeState {
  fee: DirectMessageFee | null;
  refresh: () => void;
  markUnlocked: () => void;
}

/**
 * DM ekranında kadınlara ilk mesaj ücretinin sunucu durumunu okur.
 * `active` yalnızca özellik açık, sohbet yüklendi ve DM ise true olur; odalarda
 * veya özellik kapalıyken istek atılmaz. Hata sessizce ücretsiz kabul edilir;
 * asıl denetim `send_message` içindedir.
 */
export function useDirectMessageFee(
  conversationId: string,
  active: boolean
): DirectMessageFeeState {
  const [fee, setFee] = useState<DirectMessageFee | null>(null);
  const requestRef = useRef(0);

  const refresh = useCallback(() => {
    const seq = ++requestRef.current;
    if (!active || !conversationId) {
      setFee(null);
      return;
    }
    void fetchDirectMessageFee(conversationId)
      .then((next) => {
        if (seq !== requestRef.current) return;
        setFee(next);
      })
      .catch(() => {
        if (seq !== requestRef.current) return;
        setFee(null);
      });
  }, [active, conversationId]);

  useEffect(() => {
    if (!active || !conversationId) return;
    const seq = ++requestRef.current;
    void fetchDirectMessageFee(conversationId)
      .then((next) => {
        if (seq !== requestRef.current) return;
        setFee(next);
      })
      .catch(() => {
        if (seq !== requestRef.current) return;
        setFee(null);
      });
    return () => {
      requestRef.current += 1;
    };
  }, [active, conversationId]);

  const markUnlocked = useCallback(() => {
    setFee((prev) =>
      prev ? { ...prev, required: false, unlocked: true } : prev
    );
  }, []);

  return { fee: active ? fee : null, refresh, markUnlocked };
}
