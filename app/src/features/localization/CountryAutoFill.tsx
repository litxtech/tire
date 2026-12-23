import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { updateCountry } from '@/features/profile/api';
import { ensureAutoCountry } from './autoCountry';
import { getPreferredCountryMode } from './countryPreference';

/**
 * Uygulama açılışında (ve oturum açıldığında) ülkeyi konuma göre otomatik
 * doldurur. Kullanıcı ülkeyi elle değiştirdiyse tercih 'manual' olarak
 * kilitlidir; bu bileşen o durumda hiçbir şey yapmaz ve izin sormaz.
 * Otomatik algılanan ülke, hesap ülkesini de yalnızca kullanıcı elle
 * değiştirmediyse günceller.
 */
export function CountryAutoFill() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const result = await ensureAutoCountry({ requestPermission: true });
        if (!active || !userId) return;
        if (result.mode !== 'auto' || !result.fromLocation || !result.code) return;
        if (getPreferredCountryMode() !== 'auto') return;
        if (!result.changed) return;
        await updateCountry(userId, result.code);
      } catch {
        // Konum veya ağ hatası ülke tercihini bozmaz; sonraki açılışta yeniden denenir.
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  return null;
}
