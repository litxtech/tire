import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { fetchInCallUserIds } from '@/features/discover/api';
import { fetchPublicProfilesByIds } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import { supabase } from '@/services/supabase';

/** Keşfet pencerelerinin sıralaması ve rozetleri için yazar sinyalleri. */
export interface FeedAuthorSignal {
  countryCode: string | null;
  pricePerMinute: number;
  /** Keşif cinsiyeti kadın mı (kadın/trans kadın). */
  isFemale: boolean;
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

/**
 * Şu anda görüşmede olan yazarlar. Yalnızca pencereleri çizen bileşen
 * kullanır; ekran açıkken periyodik tazelenir, arka planda yoklama yapılmaz.
 */
export function useFeedLiveAuthors(authorIds: string[]): ReadonlySet<string> {
  const key = authorKey(authorIds);
  const ids = useMemo(() => (key ? key.split('|') : []), [key]);
  const [liveIds, setLiveIds] = useState<ReadonlySet<string>>(() => EMPTY_SET);

  useEffect(() => {
    if (ids.length === 0) return;
    let active = true;
    const sync = (live: ReadonlySet<string>) => {
      if (active) setLiveIds(live);
    };
    void fetchInCallUserIds(ids).then(sync);
    return () => {
      active = false;
    };
  }, [ids]);

  // Ekran açıkken rozetler periyodik tazelenir; uygulama arka planda yoklama yapmaz.
  useFocusEffect(
    useCallback(() => {
      if (ids.length === 0) return;
      let active = true;
      const sync = (live: ReadonlySet<string>) => {
        if (active) setLiveIds(live);
      };
      const timer = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        void fetchInCallUserIds(ids).then(sync);
      }, LIVE_REFRESH_MS);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [ids])
  );

  return liveIds;
}
