import { useCallback, useSyncExternalStore } from 'react';

import { supabase } from '@/services/supabase';

/**
 * Kartlarda "Ajans" rozeti için toplu hesap türü önbelleği.
 *
 * Neden ayrı bir modül? Keşfet'in kullanıcı tipi (features/discover/types.ts)
 * dosyası eski kodlamayla yazılmış ve yeni alan eklemeye uygun değil; rozet
 * durumu bu yüzden harici bir store'da tutulur. Böylece DiscoverUser sözleşmesi
 * ve onu üreten RPC'ler dokunulmadan kalır.
 *
 * Hesap türü oturum boyunca değişmez (bir hesap sonradan ajans kimliğine
 * dönüştürülemez), bu yüzden önbellek yalnızca çıkışta/temizlemede düşer.
 */

type Kind = 'agency' | 'person';

const kinds = new Map<string, Kind>();
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
};

export function isAgencyAccount(userId: string | null | undefined): boolean {
  if (!userId) return false;
  return kinds.get(userId) === 'agency';
}

/** Sunucu henüz bir şey söylemediyse null; rozet bu durumda çizilmez. */
export function knownAgencyKind(userId: string): Kind | null {
  return kinds.get(userId) ?? null;
}

export function useIsAgencyAccount(userId: string | null | undefined): boolean {
  const snapshot = useCallback(
    () => (userId ? kinds.get(userId) === 'agency' : false),
    [userId]
  );
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/**
 * account_kind RPC'si ile toplu tür okur. Fonksiyon yoksa (göç henüz
 * uygulanmamış) sessizce boş küme döner; akış bozulmaz.
 */
export async function fetchAgencyAccountIds(userIds: string[]): Promise<Set<string>> {
  const ids = Array.from(new Set(userIds.filter(Boolean))).slice(0, 200);
  if (!ids.length) return new Set();

  const { data, error } = await supabase.rpc('account_kind', { p_ids: ids });
  if (error || !Array.isArray(data)) return new Set();

  const agencyIds = new Set<string>();
  (data as { user_id: string; kind: string }[]).forEach((row) => {
    if (!row?.user_id) return;
    const kind: Kind = row.kind === 'agency' ? 'agency' : 'person';
    if (kinds.get(row.user_id) !== kind) kinds.set(row.user_id, kind);
    if (kind === 'agency') agencyIds.add(row.user_id);
  });
  if (agencyIds.size) notify();
  return agencyIds;
}

export function resetAgencyAccountCache(): void {
  if (!kinds.size) return;
  kinds.clear();
  notify();
}
