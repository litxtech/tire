import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

/**
 * "Sigo önerileri" şeridinin kullanıcı tercihi.
 *
 * Yönetimin `messages.friend_suggestions` anahtarı herkese kapatabilir; bu
 * modül ise kullanıcının kendi şeridi için verdiği kapatma kararını tutar.
 * Karar hesap bazlı yazılır (aynı cihazda ikinci hesap kendi seçimini görür)
 * ve AsyncStorage ile kalıcıdır: uygulama kapanıp açılınca, hatta sekmeler
 * arasında gezinince şerid eski halinde kalır.
 *
 * Sunucuya hiçbir şey yazılmaz; şerit kapalıyken `get_friend_suggestions`
 * hiç çağrılmaz. Bu önemli, çünkü o RPC döndürdüğü adayları "sunuldu" olarak
 * işaretleyip rotasyonu tüketiyor; kimsenin görmediği kartlar için kota
 * harcanmış olurdu.
 */

const COLLAPSED_KEY_PREFIX = 'sigo.friend-suggestions.collapsed.v1.';

/** Sekme her açıldığında AsyncStorage'ı tekrar okumamak için oturum önbelleği. */
const collapsedCache = new Map<string, boolean>();
const hydratedUsers = new Set<string>();

export function isSuggestionsCollapsedSync(userId: string | null): boolean {
  return userId ? collapsedCache.get(userId) === true : false;
}

function readCollapsed(userId: string): Promise<boolean> {
  return AsyncStorage.getItem(COLLAPSED_KEY_PREFIX + userId)
    .then((raw) => {
      const collapsed = raw === '1';
      collapsedCache.set(userId, collapsed);
      return collapsed;
    })
    .catch(() => false);
}

/** Tercihi yazar: bellek anında, disk arkadan. */
export function setSuggestionsCollapsed(userId: string, collapsed: boolean): void {
  collapsedCache.set(userId, collapsed);
  hydratedUsers.add(userId);
  void AsyncStorage.setItem(COLLAPSED_KEY_PREFIX + userId, collapsed ? '1' : '0').catch(
    () => undefined
  );
}

/**
 * Şeridin kapalı olup olmadığını izler. İlk okuma bitmeden `ready` false
 * döner; çağıran o durumda hiçbir şey çizmez, böylece yanlış hâl bir an için
 * bile gösterilip sonra zıplamaz.
 */
export function useSuggestionsCollapsed(userId: string | null) {
  const [collapsed, setCollapsed] = useState<boolean>(() => isSuggestionsCollapsedSync(userId));
  const [ready, setReady] = useState<boolean>(() => (userId ? hydratedUsers.has(userId) : false));

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    // Senkron durumda bile setState bir mikro-görevde koşar; lint kuralları
    // effect gövdesinde doğrudan setState'i saf-dışılık gerekçesiyle reddediyor.
    const work = hydratedUsers.has(userId)
      ? Promise.resolve(isSuggestionsCollapsedSync(userId))
      : readCollapsed(userId).then((value) => {
          hydratedUsers.add(userId);
          return value;
        });
    void work.then((value) => {
      if (!active) return;
      setCollapsed(value);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  const toggle = useCallback(() => {
    if (!userId) return;
    const next = !isSuggestionsCollapsedSync(userId);
    setSuggestionsCollapsed(userId, next);
    setCollapsed(next);
  }, [userId]);

  return { collapsed, ready, toggle };
}
