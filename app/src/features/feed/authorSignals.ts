import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { fetchPresenceSignals, type PresenceSignal } from '@/features/discover/api';
import { fetchPublicProfilesByIds } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import { supabase } from '@/services/supabase';

/** Keşfet pencerelerinin sıralaması ve rozetleri için yazar sinyalleri. */
export interface FeedAuthorSignal {
  countryCode: string | null;
  pricePerMinute: number;
  /** Keşif cinsiyeti kadın mı (kadın/trans kadın). */
  isFemale: boolean;
  /** Yazarın profil cinsiyeti; arama düğmesi aranabilirlik kuralında kullanılır. */
  gender: string | null;
  /** Son günlerde profile yapılan ziyaret sayısı; sunucu işlevi yoksa 0. */
  profileViews: number;
}

/** Canlı rozetleri ekran açıkken bu aralıkla tazelenir. */
const LIVE_REFRESH_MS = 30_000;
const EMPTY_SET: ReadonlySet<string> = new Set();
const EMPTY_SIGNALS: ReadonlyMap<string, FeedAuthorSignal> = new Map();

const cache = new Map<string, FeedAuthorSignal>();
const pending = new Set<string>();
const listeners = new Set<() => void>();
let cacheViewer: string | null = null;

function notify(): void {
  listeners.forEach((listener) => listener());
}

/**
 * Yazar listesinin kimliği. Sıra değişip aynı yazarlar kaldığında yeniden
 * sorgu açılmaması için adlar sıralanarak tek anahtar yapılır.
 */
function authorKey(authorIds: string[]): string {
  return authorIds.length === 0 ? '' : Array.from(authorIds).sort().join('|');
}

function isFemaleGender(gender: string | null | undefined): boolean {
  const value = (gender ?? '').toLowerCase();
  return value === 'female' || value === 'trans_woman';
}

/**
 * Yazarın son günlerdeki profil ziyareti sayısı. Sunucu işlevi henüz yoksa
 * sessizce boş döner; sıralama o zaman yalnızca beğeni/yorum/görüntülenme
 * ve tazelikle çalışır.
 */
async function fetchAuthorViewCounts(ids: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const { data, error } = await supabase.rpc('feed_author_popularity', {
    p_user_ids: ids,
    p_days: 7,
  });
  if (error || !data) return out;
  for (const row of data as { user_id?: string; view_count?: number | null }[]) {
    if (!row.user_id) continue;
    out.set(row.user_id, Number(row.view_count) || 0);
  }
  return out;
}

async function hydrate(ids: string[]): Promise<void> {
  const missing = ids.filter((id) => !cache.has(id) && !pending.has(id));
  if (missing.length === 0) return;
  missing.forEach((id) => pending.add(id));
  try {
    const [profiles, views] = await Promise.all([
      fetchPublicProfilesByIds(missing).catch(() => new Map<string, PublicProfile>()),
      fetchAuthorViewCounts(missing).catch(() => new Map<string, number>()),
    ]);
    let changed = false;
    for (const id of missing) {
      const profile = profiles.get(id);
      // RLS'in elediği (gizli/bloklu) yazarlar önbelleğe yazılmaz; böylece
      // görünürlük değişince bir sonraki turda yeniden denenir.
      if (!profile) continue;
      cache.set(id, {
        countryCode: profile.countryCode,
        pricePerMinute: profile.pricePerMinute,
        isFemale: isFemaleGender(profile.gender),
        gender: profile.gender ?? null,
        profileViews: views.get(id) ?? 0,
      });
      changed = true;
    }
    if (changed) notify();
  } finally {
    missing.forEach((id) => pending.delete(id));
  }
}

/** Hesap değişince önceki hesabın görebildiği yazar bilgisi düşürülür. */
function syncViewer(viewerId: string | null): void {
  if (cacheViewer === viewerId) return;
  cacheViewer = viewerId;
  if (cache.size === 0) return;
  cache.clear();
  notify();
}

/**
 * Verilen yazarlar için ülke, ücret, cinsiyet ve son günlerin profil ziyaret
 * sayısı. Veri tek önbellekte tutulur; aynı yazar ikinci kez sorgulanmaz ve
 * sıralama ile pencereler aynı yanıtları paylaşır.
 */
export function useFeedAuthorSignals(authorIds: string[]): ReadonlyMap<string, FeedAuthorSignal> {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const key = authorKey(authorIds);
  const ids = useMemo(() => (key ? key.split('|') : []), [key]);
  const [signals, setSignals] = useState<ReadonlyMap<string, FeedAuthorSignal>>(() => EMPTY_SIGNALS);

  useEffect(() => {
    syncViewer(viewerId);
  }, [viewerId]);

  useEffect(() => {
    if (ids.length === 0) return;
    const sync = () => {
      const out = new Map<string, FeedAuthorSignal>();
      for (const id of ids) {
        const signal = cache.get(id);
        if (signal) out.set(id, signal);
      }
      setSignals(out);
    };
    // Önbellek başka bir bileşenden dolarsa bu bileşen de haberdar olur.
    listeners.add(sync);
    void hydrate(ids).then(sync, sync);
    return () => {
      listeners.delete(sync);
    };
  }, [ids, viewerId]);

  return signals;
}

/** Yazarların anlık canlı durumu: görüşmede olanlar ve çevrimiçi olanlar. */
export interface FeedLivePresence {
  /** Şu anda başkasıyla görüşmede olan yazarlar; pencerede canlı rozeti çizer. */
  liveIds: ReadonlySet<string>;
  /** Son 2 dakika içinde çevrimiçi görünen yazarlar; akış sıralamasında öne çıkar. */
  onlineIds: ReadonlySet<string>;
}

const EMPTY_PRESENCE: FeedLivePresence = { liveIds: EMPTY_SET, onlineIds: EMPTY_SET };

function sameMembers(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a === b) return true;
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

/** Sunucu yanıtından iki kümeyi ayırır; izleyicinin kendisi çevrimiçi sayılmaz. */
function toLivePresence(
  signals: Map<string, PresenceSignal>,
  viewerId: string | null
): FeedLivePresence {
  const liveIds = new Set<string>();
  const onlineIds = new Set<string>();
  for (const [userId, signal] of signals) {
    if (signal.inCall) liveIds.add(userId);
    if (signal.isOnline && userId !== viewerId) onlineIds.add(userId);
  }
  return { liveIds, onlineIds };
}

/**
 * Şu anda görüşmede olan ve çevrimiçi olan yazarlar. Ekran açıkken periyodik
 * tazelenir, arka planda yoklama yapılmaz; tek RPC çağrısı (get_users_presence)
 * hem canlı rozeti hem çevrimiçi sıralamasını besler, ek istek doğurmaz.
 */
export function useFeedLivePresence(authorIds: string[]): FeedLivePresence {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const key = authorKey(authorIds);
  const ids = useMemo(() => (key ? key.split('|') : []), [key]);
  const [presence, setPresence] = useState<FeedLivePresence>(() => EMPTY_PRESENCE);

  useEffect(() => {
    if (ids.length === 0) return;
    let active = true;
    void fetchPresenceSignals(ids).then((signals) => {
      if (!active) return;
      const next = toLivePresence(signals, viewerId);
      setPresence((prev) =>
        sameMembers(prev.liveIds, next.liveIds) && sameMembers(prev.onlineIds, next.onlineIds)
          ? prev
          : next
      );
    });
    return () => {
      active = false;
    };
  }, [ids, viewerId]);

  // Ekran açıkken rozetler ve çevrimiçi sıralaması periyodik tazelenir;
  // uygulama arka planda yoklama yapmaz.
  useFocusEffect(
    useCallback(() => {
      if (ids.length === 0) return undefined;
      let active = true;
      const timer = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        void fetchPresenceSignals(ids).then((signals) => {
          if (!active) return;
          const next = toLivePresence(signals, viewerId);
          setPresence((prev) =>
            sameMembers(prev.liveIds, next.liveIds) &&
            sameMembers(prev.onlineIds, next.onlineIds)
              ? prev
              : next
          );
        });
      }, LIVE_REFRESH_MS);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [ids, viewerId])
  );

  return presence;
}
