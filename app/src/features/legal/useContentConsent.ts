import { useCallback, useEffect, useState } from 'react';
import { acceptContentConsent, fetchContentConsentStatus } from './api';

/**
 * İçerik hakları/rıza beyanı durum makinesi.
 * - `loading`: sunucudaki kayıt okunuyor; beyan kartı gösterilmez.
 * - `granted` : hesap zaten onaylamış; kart hiç gösterilmez, gönderim onayı tekrar yazılmaz.
 * - `required`: onay kaydı yok (veya sunucu okunamıyor); kart çıkar ve işaretlenmeli.
 */
export type ContentConsentState = 'loading' | 'granted' | 'required';

export interface ContentConsent {
  /** Sunucuda kayıt var ya da bu oturumda işaretlendi. */
  accepted: boolean;
  /** Beyan kartının ekranda görünüp görünmeyeceği. */
  needsPrompt: boolean;
  toggle: () => void;
  /** Beyanı sunucuya yazar; zaten onaylıysa hiçbir şey yapmaz. */
  save: () => Promise<void>;
}

/**
 * Rıza beyanı hesap başına bir kez alınır. Oturum sahibi kullanıcı id'siyle
 * sunucudaki kabul kaydı açılışta okunur; RPC erişilemezse akış bloke
 * edilmez ve eski davranışa (her seferinde onay isteme) dönülür.
 */
export function useContentConsent(userId: string | null): ContentConsent {
  const [state, setState] = useState<ContentConsentState>('loading');
  const [checked, setChecked] = useState(false);
  const [seenUser, setSeenUser] = useState(userId);

  // Oturum değişince durumu sıfırla; render sırasında korumalı sıfırlama,
  // efekt içinde senkron setState yazılmıyor.
  if (seenUser !== userId) {
    setSeenUser(userId);
    setState('loading');
    setChecked(false);
  }

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchContentConsentStatus()
      .then((status) => {
        if (alive) setState(status.accepted ? 'granted' : 'required');
      })
      .catch(() => {
        if (alive) setState('required');
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const toggle = useCallback(() => setChecked((value) => !value), []);

  const save = useCallback(async () => {
    if (state === 'granted') return;
    await acceptContentConsent();
    setState('granted');
  }, [state]);

  return {
    accepted: state === 'granted' || checked,
    needsPrompt: state === 'required',
    toggle,
    save,
  };
}
