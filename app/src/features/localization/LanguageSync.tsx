import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, type AppLanguage } from '@/i18n';
import { fetchAccountLanguage, updateLanguage } from '@/features/profile/api';

/**
 * Etkin arayüz dilini hesap diliyle eşitler.
 * - Elle seçim: yerel tercih kazanır ve hesap diline yazılır.
 * - Cihaz dili (otomatik): telefon dili neyse hesap dili de ona çekilir;
 *   böylece resmî/asistan mesajları da doğru dilde gelir.
 */
export function LanguageSync() {
  const { user } = useAuth();
  const { language, languageMode, ready } = useI18n();
  const syncedUserRef = useRef<string | null>(null);
  const reconciledRef = useRef(false);
  const languageRef = useRef(language);
  const pushedRef = useRef<AppLanguage | null>(null);

  useEffect(() => {
    languageRef.current = language;
  }, [language]);

  // Oturum açılışında etkin arayüz dili hesaba taşınır (hesap dili farklıysa).
  useEffect(() => {
    if (!ready || !user) return;
    const userId = user.id;
    if (syncedUserRef.current === userId) return;
    syncedUserRef.current = userId;
    reconciledRef.current = false;
    let active = true;

    (async () => {
      try {
        const accountLanguage = await fetchAccountLanguage(userId);
        if (!active) return;
        if (accountLanguage !== languageRef.current) {
          await updateLanguage(userId, languageRef.current);
        }
        pushedRef.current = languageRef.current;
      } catch {
        // Ağ yoksa yerel dil korunur; bir sonraki oturumda yeniden denenir.
        syncedUserRef.current = null;
      } finally {
        if (active) reconciledRef.current = true;
      }
    })();

    return () => {
      active = false;
    };
  }, [ready, user]);

  // Otomatik modda cihaz dili değiştikçe hesap dilini güncelle.
  useEffect(() => {
    if (!ready || !user || languageMode !== 'auto') return;
    // İlk eşitleme (hesap dili okuması) bitmeden yazma; aynı değeri tekrar
    // göndermemek için pushedRef ile son gönderilen dil tutulur.
    if (!reconciledRef.current) return;
    if (pushedRef.current === language) return;
    pushedRef.current = language;
    void updateLanguage(user.id, language).catch(() => {
      if (pushedRef.current === language) pushedRef.current = null;
    });
  }, [language, languageMode, ready, user]);

  return null;
}
