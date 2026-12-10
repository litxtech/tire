import { useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, readStoredLanguage } from '@/i18n';
import { fetchAccountLanguage, updateLanguage } from '@/features/profile/api';

/**
 * Hesap dili ile yerel tercihi eşitler.
 * Kural: elle seçilmiş yerel dil her zaman kazanır; yerel tercih yoksa hesap dili uygulanır.
 */
export function LanguageSync() {
  const { user } = useAuth();
  const { language, setLanguage, ready } = useI18n();
  const syncedUserRef = useRef<string | null>(null);

  useEffect(() => {
    if (!ready || !user || syncedUserRef.current === user.id) return;
    syncedUserRef.current = user.id;
    let active = true;

    (async () => {
      try {
        const [stored, accountLanguage] = await Promise.all([
          readStoredLanguage(),
          fetchAccountLanguage(user.id),
        ]);
        if (!active) return;

        if (stored) {
          if (accountLanguage !== stored) {
            await updateLanguage(user.id, stored);
          }
          return;
        }

        if (accountLanguage && accountLanguage !== language) {
          await setLanguage(accountLanguage);
        }
      } catch {
        // Ağ yoksa yerel dil korunur; bir sonraki oturumda yeniden denenir.
        syncedUserRef.current = null;
      }
    })();

    return () => {
      active = false;
    };
  }, [ready, user, language, setLanguage]);

  return null;
}
