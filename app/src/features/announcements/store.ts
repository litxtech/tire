import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  fetchAnnouncementArchive,
  fetchAnnouncements,
  fetchAnnouncementUnread,
  markAnnouncementsRead,
  trackAnnouncementEvent,
} from './api';
import type {
  AnnouncementCard,
  AnnouncementEvent,
  AnnouncementPresentation,
  AnnouncementReadSource,
} from './types';

/**
 * Cache-first kasa (kampanya bannerları deseni):
 *   * ilk çizim AsyncStorage'daki son bilinenden yapılır,
 *   * ağdan gelen snapshot'ı yazar ve aboneleri uyandırır,
 *   * eşzamanlı çağrılar tek istekte birleşir, zorlamada 90 sn soğuma vardır,
 *   * uygulama öne gelince tazelenir.
 *
 * Dil değişince önbellek ESKİDİR: snapshot'ı gösteririz ama derhal force çekeriz.
 * Sunucu yanıt vermezse (uçak modu) çevrimdışı kopya kullanılmaya devam eder.
 */

const STORAGE_KEY = 'sigo.announcements.v1';
const FETCH_COOLDOWN_MS = 90_000;
/** Banner şeridi için üst sınır; sunucu max_banner_items ile zaten kırpıyor. */
const BANNER_LIMIT = 6;
const CENTER_LIMIT = 40;
const ARCHIVE_LIMIT = 30;

export interface AnnouncementSnapshot {
  banner: AnnouncementCard[];
  center: AnnouncementCard[];
  archive: AnnouncementCard[];
  unread: number;
  total: number;
  presentation: AnnouncementPresentation | null;
  locale: string;
  loadedAt: number | null;
}

const EMPTY: AnnouncementSnapshot = {
  banner: [],
  center: [],
  archive: [],
  unread: 0,
  total: 0,
  presentation: null,
  locale: '',
  loadedAt: null,
};

let snapshot: AnnouncementSnapshot = EMPTY;
let hydrated = false;
let hydrating: Promise<void> | null = null;
let inflight: Promise<void> | null = null;
/** Oturum başına tek ölçüm: (id|olay|çip) anahtarları. */
const eventSeen = new Set<string>();
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function isCard(value: unknown): value is AnnouncementCard {
  if (!value || typeof value !== 'object') return false;
  const card = value as Partial<AnnouncementCard>;
  return typeof card.id === 'string' && typeof card.title === 'string';
}

function cardsOf(value: unknown): AnnouncementCard[] {
  return Array.isArray(value) ? value.filter(isCard) : [];
}

function readNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalize(raw: unknown): AnnouncementSnapshot {
  const value = (raw ?? {}) as Partial<AnnouncementSnapshot>;
  return {
    banner: cardsOf(value.banner),
    center: cardsOf(value.center),
    archive: cardsOf(value.archive),
    unread: readNumber(value.unread),
    total: readNumber(value.total),
    presentation: value.presentation && typeof value.presentation === 'object' ? value.presentation : null,
    locale: typeof value.locale === 'string' ? value.locale : '',
    loadedAt: readNumber(value.loadedAt) || null,
  };
}

async function persist(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Depolama yazması kullanıcıya görünür bir hata üretmez.
  }
}

export function hydrateAnnouncements(): Promise<void> {
  if (hydrated) return Promise.resolve();
  if (hydrating) return hydrating;
  hydrating = (async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);
      if (stored) {
        snapshot = normalize(JSON.parse(stored));
        emit();
      }
    } catch {
      // bozuk önbellek sessizce yok sayılır; ağdan gelen onu ezer
    } finally {
      hydrated = true;
      hydrating = null;
    }
  })();
  return hydrating;
}

/**
 * Sunucudan canlı listeleri çeker. `locale` boşsa sunucu hesap/cihaz zincirini
 * kendisi çözer; istemci çözdüğü dili vermeyi tercih eder (i18n context).
 */
export function refreshAnnouncements(locale?: string | null, force = false): Promise<void> {
  if (inflight) return inflight;
  const want = (locale ?? '').trim().toLowerCase() || snapshot.locale || 'en';
  const staleLocale = snapshot.locale !== want;
  if (!force && !staleLocale && snapshot.loadedAt && Date.now() - snapshot.loadedAt < FETCH_COOLDOWN_MS) {
    return Promise.resolve();
  }

  inflight = (async () => {
    try {
      const [banner, center, unread] = await Promise.all([
        fetchAnnouncements('banner', want, BANNER_LIMIT).catch(() => null),
        fetchAnnouncements('center', want, CENTER_LIMIT).catch(() => null),
        fetchAnnouncementUnread(want).catch(() => null),
      ]);
      // Üçü de düştüyse önbelleği koru: boş liste, erişilemezlikten iyidir.
      if (!banner && !center && !unread) return;

      snapshot = {
        banner: banner ? banner.items : snapshot.banner,
        center: center ? center.items : snapshot.center,
        // Arşiv ana akış değildir; merkez açıldığında çekilir (ensureAnnouncementArchive).
        archive: snapshot.archive,
        unread: unread ? unread.unread : snapshot.unread,
        total: unread ? unread.total : snapshot.total,
        presentation: banner?.presentation ?? center?.presentation ?? snapshot.presentation,
        locale: want,
        loadedAt: Date.now(),
      };
      hydrated = true;
      persist();
      emit();
    } catch {
      // çevrimdışı: mevcut snapshot kullanılmaya devam eder
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Arşiv sekmesi ilk açılışta çekilir; soğuma uygulaması banner/merkezle aynıdır. */
export async function ensureAnnouncementArchive(locale?: string | null): Promise<AnnouncementCard[]> {
  const want = (locale ?? snapshot.locale ?? 'en').toLowerCase();
  try {
    const archive = await fetchAnnouncementArchive(want, ARCHIVE_LIMIT);
    snapshot = { ...snapshot, archive: archive.items, locale: snapshot.locale || want };
    persist();
    emit();
  } catch {
    // arşiv erişilemezse boş sekme gösterilir, kullanıcı hata görmez
  }
  return snapshot.archive;
}

/** Yönetici yayını değiştirince veya dil değişince çağrılır. */
export function invalidateAnnouncements(): void {
  snapshot = { ...snapshot, loadedAt: null };
}

export function getAnnouncementSnapshot(): AnnouncementSnapshot {
  return snapshot;
}

export function getAnnouncementBanner(): AnnouncementCard[] {
  return snapshot.banner;
}

export function getAnnouncementUnreadCount(): number {
  return snapshot.unread;
}

export function findAnnouncement(id: string): AnnouncementCard | null {
  const byId = (list: AnnouncementCard[]) => list.find((item) => item.id === id) ?? null;
  return byId(snapshot.center) ?? byId(snapshot.banner) ?? byId(snapshot.archive);
}

export function subscribeAnnouncements(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Ölçüm tekilleştirmesi. Sunucu da kullanıcı+gün+olay bazında tekilleştirir;
 * buradaki set yalnızca gereksiz istek açmamak içindir (11. bölüm: yapay şişirme yok).
 */
export function noteAnnouncementEvent(
  card: AnnouncementCard,
  event: AnnouncementEvent,
  options: { linkId?: string | null; targetKey?: string | null; locale?: string | null } = {}
): void {
  const key = `${card.id}|${event}|${options.linkId ?? options.targetKey ?? ''}`;
  if (eventSeen.has(key)) return;
  eventSeen.add(key);
  void trackAnnouncementEvent(card.id, event, {
    linkId: options.linkId ?? null,
    targetKey: options.targetKey ?? null,
    locale: options.locale ?? snapshot.locale ?? null,
  }).catch(() => {
    eventSeen.delete(key);
  });
}

/** Okundu işareti geri alınamaz; sunucu yalnızca görülebilir satırları işaretler. */
export async function markAnnouncementRead(
  ids: string[] | null,
  source: AnnouncementReadSource,
  locale?: string | null
): Promise<void> {
  try {
    const next = await markAnnouncementsRead(ids, source, locale ?? snapshot.locale ?? null);
    snapshot = { ...snapshot, unread: next.unread, total: next.total || snapshot.total };
    if (ids && ids.length) {
      const read = new Set(ids);
      const paint = (list: AnnouncementCard[]) =>
        list.map((card) => (read.has(card.id) ? { ...card, is_read: true } : card));
      snapshot = { ...snapshot, center: paint(snapshot.center), banner: paint(snapshot.banner) };
    }
    persist();
    emit();
  } catch {
    // sayaç olduğ yerde kalır; kullanıcıya hata göstermeyiz
  }
}

function useAnnouncementSnapshot(locale?: string | null): AnnouncementSnapshot {
  const [revision, setRevision] = useState(0);
  const want = (locale ?? '').trim().toLowerCase();

  useEffect(() => {
    let mounted = true;
    const bump = () => {
      if (mounted) setRevision((value) => value + 1);
    };
    const unsubscribe = subscribeAnnouncements(bump);

    void hydrateAnnouncements().then(() => refreshAnnouncements(want || null));
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshAnnouncements(want || null);
    });

    return () => {
      mounted = false;
      unsubscribe();
      subscription.remove();
    };
  }, [want]);

  return useMemo(() => {
    void revision;
    return snapshot;
  }, [revision]);
}

/** Keşfet banner şeridinin abonesi. */
export function useAnnouncementBanner(locale?: string | null): AnnouncementCard[] {
  return useAnnouncementSnapshot(locale).banner;
}

/** Duyuru Merkezi listesinin abonesi. */
export function useAnnouncementCenter(locale?: string | null): AnnouncementCard[] {
  return useAnnouncementSnapshot(locale).center;
}

export function useAnnouncementArchive(locale?: string | null): AnnouncementCard[] {
  const value = useAnnouncementSnapshot(locale);
  useEffect(() => {
    if (!value.archive.length) void ensureAnnouncementArchive(locale);
  }, [locale, value.archive.length]);
  return value.archive;
}

/** Sekme/zil rozeti için okunmamış sayısı. */
export function useAnnouncementUnread(locale?: string | null): { unread: number; total: number } {
  const value = useAnnouncementSnapshot(locale);
  return useMemo(() => ({ unread: value.unread, total: value.total }), [value.unread, value.total]);
}

export function useAnnouncementPresentation(locale?: string | null): AnnouncementPresentation {
  return useAnnouncementSnapshot(locale).presentation ?? {};
}
