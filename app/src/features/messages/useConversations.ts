import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import {
  deleteConversations,
  fetchLastMessageStatuses,
  hydrateConversationIdentities,
  listConversations,
  markConversationUnread,
  markMessagesDelivered,
  restoreConversations,
  setConversationFlags,
} from './api';
import {
  conversationsVersion,
  subscribeConversationsChanged,
} from './conversationsSignal';
import {
  hasPendingConversationReads,
  subscribeConversationReads,
  takePendingConversationReads,
} from './readSignal';
import type {
  ChatPeer,
  ChatRoom,
  ConversationSummary,
  MessageKind,
  MessageStatus,
} from './types';

/** İki sohbet eşi aynı içerikte mi? (Rozet tazelemesi yalnız değişeni değiştirir.) */
function samePeer(a: ChatPeer, b: ChatPeer): boolean {
  return (
    a.id === b.id &&
    a.username === b.username &&
    a.firstName === b.firstName &&
    a.lastName === b.lastName &&
    a.avatarUrl === b.avatarUrl &&
    a.countryCode === b.countryCode &&
    a.identityVerified === b.identityVerified &&
    a.identityGender === b.identityGender &&
    (a.pricePerMinute ?? null) === (b.pricePerMinute ?? null) &&
    (a.supporterTier ?? null) === (b.supporterTier ?? null) &&
    a.language === b.language
  );
}

/** Sunucudan gelen satır mevcut satırla birebir aynı mı? */
function sameConversation(a: ConversationSummary, b: ConversationSummary): boolean {
  if (a === b) return true;
  if (
    a.id !== b.id ||
    a.kind !== b.kind ||
    a.online !== b.online ||
    a.lastSeenAt !== b.lastSeenAt ||
    a.unreadCount !== b.unreadCount ||
    a.pinned !== b.pinned ||
    a.archived !== b.archived ||
    a.muted !== b.muted ||
    a.lastReadAt !== b.lastReadAt ||
    a.lastMessageAt !== b.lastMessageAt ||
    a.lastMessagePreview !== b.lastMessagePreview ||
    a.lastMessageKind !== b.lastMessageKind ||
    (a.lastMessageStatus ?? null) !== (b.lastMessageStatus ?? null) ||
    (a.firstUnreadAt ?? null) !== (b.firstUnreadAt ?? null) ||
    (a.muteUntil ?? null) !== (b.muteUntil ?? null) ||
    (a.notifMode ?? null) !== (b.notifMode ?? null) ||
    !samePeer(a.peer, b.peer)
  ) {
    return false;
  }
  if (a.room === b.room) return true;
  if (!a.room || !b.room) return false;
  return JSON.stringify(a.room) === JSON.stringify(b.room);
}

/**
 * Sessiz tazelemelerde değişmeyen satırlar ÖNCEKİ nesne referansını korur.
 * Satırlar memo'ludur (ConversationRow); böylece her realtime tazelemesinde
 * tüm satırlar yeniden çizilip liste zıplamaz. Hiçbir şey değişmediyse aynı
 * dizi döner ve React güncellemeyi tamamen atlar.
 */
function reconcileConversations(
  prev: ConversationSummary[],
  next: ConversationSummary[]
): ConversationSummary[] {
  if (prev.length === 0) return next;
  const prevById = new Map(prev.map((item) => [item.id, item]));
  let changed = prev.length !== next.length;
  const merged = next.map((item, index) => {
    const before = prevById.get(item.id);
    if (before && sameConversation(before, item)) {
      if (prev[index] !== before) changed = true;
      return before;
    }
    changed = true;
    return item;
  });
  return changed ? merged : prev;
}

interface LoadOptions {
  silent?: boolean;
  refresh?: boolean;
}

export interface ConversationsCacheEntry {
  items: ConversationSummary[];
  loadedAt: number;
  /** Önbellek yazıldığı andaki değişiklik sinyali sürümü. */
  version: number;
}

// Sohbet listesi önbellekten anında çizilir; rozetler ve bayat veri arkada tamamlanır.
const conversationsCache = new Map<string, ConversationsCacheEntry>();

const CONVERSATIONS_PERSIST_VERSION = 1;
const CONVERSATIONS_PERSIST_PREFIX = 'sigo.conversations.v1.';
const CONVERSATIONS_PERSIST_DEBOUNCE_MS = 350;

const conversationsPersistTimers = new Map<string, ReturnType<typeof setTimeout>>();
const conversationsLastPersisted = new Map<string, string>();
const conversationsHydrating = new Map<string, Promise<ConversationsCacheEntry | null>>();
const conversationsHydratedListeners = new Set<
  (userId: string, entry: ConversationsCacheEntry) => void
>();
const conversationsBaseRequests = new Map<string, Promise<ConversationSummary[]>>();
const conversationsPrefetchRequests = new Map<string, Promise<void>>();

function conversationsPersistedKey(userId: string): string {
  return `${CONVERSATIONS_PERSIST_PREFIX}${userId}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function parsePersistedPeer(value: unknown): ChatPeer | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== 'string' || typeof value.username !== 'string') return null;
  const gender = value.identityGender;
  if (gender !== 'male' && gender !== 'female' && gender !== null && gender !== undefined) {
    return null;
  }
  const tier = value.supporterTier;
  const supporterTier =
    tier === 'bronze' || tier === 'silver' || tier === 'gold' || tier === 'diamond'
      ? tier
      : null;
  const price = value.pricePerMinute;
  return {
    id: value.id,
    username: value.username,
    firstName: optionalString(value.firstName),
    lastName: optionalString(value.lastName),
    avatarUrl: optionalString(value.avatarUrl),
    countryCode: optionalString(value.countryCode),
    identityVerified: value.identityVerified === true,
    identityGender: gender === 'male' || gender === 'female' ? gender : null,
    pricePerMinute: typeof price === 'number' && Number.isFinite(price) ? price : null,
    language: optionalString(value.language),
    supporterTier: tier === undefined ? undefined : supporterTier,
  };
}

function isPersistedRoom(value: unknown): value is ChatRoom {
  if (!isRecord(value)) return false;
  if (typeof value.conversationId !== 'string' || typeof value.title !== 'string') return false;
  if (value.kind !== 'group' && value.kind !== 'agency') return false;
  if (!isRecord(value.settings)) return false;
  if (typeof value.memberCount !== 'number' || typeof value.memberLimit !== 'number') return false;
  return true;
}

function parsePersistedConversation(value: unknown): ConversationSummary | null {
  if (!isRecord(value)) return null;
  const { id, kind } = value;
  if (typeof id !== 'string' || id.length === 0) return null;
  if (kind !== 'direct' && kind !== 'group' && kind !== 'agency') return null;
  const peer = parsePersistedPeer(value.peer);
  if (!peer) return null;
  let room: ChatRoom | null = null;
  if (value.room !== null && value.room !== undefined) {
    if (!isPersistedRoom(value.room)) return null;
    room = value.room;
  } else if (kind !== 'direct') {
    return null;
  }
  const status = value.lastMessageStatus;
  const lastMessageStatus: MessageStatus | null =
    status === 'queued' ||
    status === 'sending' ||
    status === 'sent' ||
    status === 'delivered' ||
    status === 'read' ||
    status === 'failed'
      ? status
      : null;
  const notifMode =
    value.notifMode === 'all' || value.notifMode === 'mentions' || value.notifMode === 'mute'
      ? value.notifMode
      : undefined;
  const unreadCount =
    typeof value.unreadCount === 'number' && Number.isFinite(value.unreadCount)
      ? Math.max(0, Math.floor(value.unreadCount))
      : 0;
  return {
    id,
    kind,
    peer,
    room,
    firstUnreadAt: optionalString(value.firstUnreadAt),
    ...(notifMode ? { notifMode } : {}),
    muteUntil: optionalString(value.muteUntil),
    online: value.online === true,
    lastSeenAt: optionalString(value.lastSeenAt),
    unreadCount,
    pinned: value.pinned === true,
    archived: value.archived === true,
    muted: value.muted === true,
    lastReadAt: optionalString(value.lastReadAt),
    lastMessageAt: optionalString(value.lastMessageAt),
    lastMessagePreview: optionalString(value.lastMessagePreview),
    lastMessageKind:
      typeof value.lastMessageKind === 'string' ? (value.lastMessageKind as MessageKind) : null,
    lastMessageStatus,
    systemRoom: value.systemRoom === 'publishers' ? 'publishers' : null,
  };
}

function storeConversationsCacheEntry(userId: string, entry: ConversationsCacheEntry): void {
  conversationsCache.delete(userId);
  conversationsCache.set(userId, entry);
  while (conversationsCache.size > 4) {
    const oldest = conversationsCache.keys().next().value;
    if (!oldest) break;
    conversationsCache.delete(oldest);
  }
}

function notifyConversationsHydrated(userId: string, entry: ConversationsCacheEntry): void {
  for (const listener of [...conversationsHydratedListeners]) {
    listener(userId, entry);
  }
}

function queuePersistConversations(userId: string): void {
  const pending = conversationsPersistTimers.get(userId);
  if (pending) clearTimeout(pending);
  conversationsPersistTimers.set(
    userId,
    setTimeout(() => {
      conversationsPersistTimers.delete(userId);
      const current = conversationsCache.get(userId);
      if (!current || current.loadedAt <= 0) return;
      let raw: string;
      try {
        raw = JSON.stringify({ v: CONVERSATIONS_PERSIST_VERSION, items: current.items });
      } catch {
        return;
      }
      if (conversationsLastPersisted.get(userId) === raw) return;
      conversationsLastPersisted.set(userId, raw);
      void AsyncStorage.setItem(conversationsPersistedKey(userId), raw).catch(() => {
        conversationsLastPersisted.delete(userId);
      });
    }, CONVERSATIONS_PERSIST_DEBOUNCE_MS)
  );
}

function writeConversationsCache(
  userId: string,
  items: ConversationSummary[],
  loadedAt: number
): void {
  storeConversationsCacheEntry(userId, {
    items,
    loadedAt,
    version: conversationsVersion(),
  });
  if (loadedAt > 0) queuePersistConversations(userId);
}

function parsePersistedConversations(raw: string): ConversationsCacheEntry | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.v !== CONVERSATIONS_PERSIST_VERSION) return null;
  if (!Array.isArray(parsed.items)) return null;
  const items: ConversationSummary[] = [];
  for (const value of parsed.items) {
    const item = parsePersistedConversation(value);
    if (item) items.push(item);
  }
  // Diskten gelen liste ilk karede gösterilir; bayat kabul edilip arkada tazelenir.
  return {
    items,
    loadedAt: 0,
    version: conversationsVersion(),
  };
}

/**
 * Kaydedilmiş son sohbet listesini belleğe alır. Sekme düzeni oturum açılır
 * açılmaz çağırır; Mesajlar sekmesi ilk açıldığında liste hazırdır ve
 * güncel veri arka planda sessizce tazelenir.
 */
export function hydrateConversationsCache(
  userId: string | null | undefined
): Promise<ConversationsCacheEntry | null> {
  if (!userId) return Promise.resolve(null);
  const existing = conversationsCache.get(userId);
  if (existing) return Promise.resolve(existing);
  const inFlight = conversationsHydrating.get(userId);
  if (inFlight) return inFlight;

  const request = AsyncStorage.getItem(conversationsPersistedKey(userId))
    .then((raw) => {
      if (!raw) return null;
      // Bu arada ağdan taze liste yazıldıysa veya başka hidrasyon bitirdiyse üzerine yazma.
      const current = conversationsCache.get(userId);
      if (current) return current;
      const entry = parsePersistedConversations(raw);
      if (!entry) return null;
      storeConversationsCacheEntry(userId, entry);
      notifyConversationsHydrated(userId, entry);
      return entry;
    })
    .catch(() => null)
    .finally(() => {
      conversationsHydrating.delete(userId);
    });
  conversationsHydrating.set(userId, request);
  return request;
}

export function subscribeConversationsHydrated(
  listener: (userId: string, entry: ConversationsCacheEntry) => void
): () => void {
  conversationsHydratedListeners.add(listener);
  return () => {
    conversationsHydratedListeners.delete(listener);
  };
}

/**
 * Sekme açılmadan önce sohbet listesini arka planda ısıtır. Yalnızca önbellek
 * boşken/bayatken çalışır; aynı kullanıcı için tek uçuşludur ve başarısızlık
 * sekme açılışını etkilemez.
 */
export function prefetchConversations(userId: string | null | undefined): Promise<void> {
  if (!userId) return Promise.resolve();
  const cached = conversationsCache.get(userId);
  if (cached && cached.loadedAt > 0) return Promise.resolve();
  const existing = conversationsPrefetchRequests.get(userId);
  if (existing) return existing;

  const request = (async () => {
    try {
      await hydrateConversationsCache(userId);
      const hydrated = conversationsCache.get(userId);
      if (hydrated && hydrated.loadedAt > 0) return;
      const base = await fetchConversationsBase(userId);
      const afterBase = conversationsCache.get(userId);
      // Bu arada ekran kendi tazelemesini tamamladıysa eski veriyle üzerine yazma.
      if (afterBase && afterBase.loadedAt > 0) return;
      let statuses: Awaited<ReturnType<typeof fetchLastMessageStatuses>> = new Map();
      try {
        statuses = await fetchLastMessageStatuses(base, userId);
      } catch {
        statuses = new Map();
      }
      let enriched: ConversationSummary[] = base.map((item) => ({
        ...item,
        lastMessageStatus: statuses.get(item.id) ?? null,
      }));
      try {
        enriched = await hydrateConversationIdentities(enriched);
      } catch {
        // Rozetler ikincildir; liste yine de hazır kalır.
      }
      const again = conversationsCache.get(userId);
      if (again && again.loadedAt > 0) return;
      const entry: ConversationsCacheEntry = {
        items: enriched,
        loadedAt: Date.now(),
        version: conversationsVersion(),
      };
      storeConversationsCacheEntry(userId, entry);
      queuePersistConversations(userId);
      notifyConversationsHydrated(userId, entry);
    } catch {
      // Ön ısıtma başarısız olursa sekme açılışında normal yükleme devralır.
    }
  })();
  conversationsPrefetchRequests.set(userId, request);
  void request
    .finally(() => {
      if (conversationsPrefetchRequests.get(userId) === request) {
        conversationsPrefetchRequests.delete(userId);
      }
    })
    .catch(() => undefined);
  return request;
}

/** Aynı kullanıcı için eşzamanlı liste isteklerini tek uçuşta birleştirir. */
function fetchConversationsBase(userId: string): Promise<ConversationSummary[]> {
  const existing = conversationsBaseRequests.get(userId);
  if (existing) return existing;
  const request = listConversations(undefined, { includeBadges: false });
  conversationsBaseRequests.set(userId, request);
  void request
    .finally(() => {
      if (conversationsBaseRequests.get(userId) === request) {
        conversationsBaseRequests.delete(userId);
      }
    })
    .catch(() => undefined);
  return request;
}

// Sekmeye her dönüşte ağ isteği atılmaz; liste bu süre tazeyse korunur.
const CONVERSATIONS_REVALIDATE_MS = 15_000;

type MessageChangePayload = RealtimePostgresChangesPayload<{
  id: string;
  conversation_id?: string;
  sender_id?: string;
  message_id?: string;
}>;

// realtime-js aynı topic'li kanalı YENİDEN KULLANIR ve joined/joining durumdaki
// bir kanala `postgres_changes` callback eklemek istisna fırlatır. `removeChannel`
// asenkron olduğu için (sunucudan "leave" onayı beklenir) efekt her yeniden
// çalıştığında — kullanıcı nesnesi tazelendiğinde, ekrandan çıkılıp dönüldüğünde,
// Fast Refresh'te — eski kanal hâlâ yaşıyor olur ve `channel('conversations:list')`
// o kanalı döndürüp çökertirdi. Bu yüzden: kanal modül düzeyinde TEK tutulur,
// olaylar JS seviyesinde dinleyicilere dağıtılır ve her yeni nesil benzersiz
// topic alır; böylece canlı bir kanalın üzerine asla callback eklenmez.
const conversationsListeners = new Set<(payload: MessageChangePayload) => void>();
let conversationsChannel: ReturnType<typeof supabase.channel> | null = null;
let conversationsTeardown: ReturnType<typeof setTimeout> | null = null;

/** Son dinleyici sonrası bekleme payı: art arda remount'larda kanal churn'ünü keser. */
const CONVERSATIONS_CHANNEL_GRACE_MS = 1_500;

function subscribeConversationsChanges(
  listener: (payload: MessageChangePayload) => void
): () => void {
  conversationsListeners.add(listener);
  if (conversationsTeardown) {
    clearTimeout(conversationsTeardown);
    conversationsTeardown = null;
  }

  if (!conversationsChannel) {
    const topic = realtimeTopic('conversations:list');
    const channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages' },
        (payload: MessageChangePayload) => {
          for (const entry of conversationsListeners) entry(payload);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'message_receipts' },
        (payload: MessageChangePayload) => {
          for (const entry of conversationsListeners) entry(payload);
        }
      )
      .subscribe();
    conversationsChannel = channel;
  }

  return () => {
    conversationsListeners.delete(listener);
    if (conversationsListeners.size > 0 || conversationsTeardown) return;
    conversationsTeardown = setTimeout(() => {
      conversationsTeardown = null;
      const channel = conversationsChannel;
      conversationsChannel = null;
      if (channel) void supabase.removeChannel(channel);
    }, CONVERSATIONS_CHANNEL_GRACE_MS);
  };
}

export function useConversations() {
  const { user } = useAuth();
  const initialEntry = user ? conversationsCache.get(user.id) ?? null : null;
  const [items, setItems] = useState<ConversationSummary[]>(initialEntry?.items ?? []);
  const [loadedAt, setLoadedAt] = useState(initialEntry?.loadedAt ?? 0);
  const [loading, setLoading] = useState(!initialEntry);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const mountedRef = useRef(true);
  const itemsRef = useRef<ConversationSummary[]>(initialEntry?.items ?? []);
  const lastLoadedAtRef = useRef(initialEntry?.loadedAt ?? 0);
  const userRef = useRef(user);
  const requestRef = useRef(0);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hesap değişince önceki hesabın listesi gösterilmez; yeni hesabın önbelleği varsa anında çizilir.
  const currentUserId = user?.id ?? null;
  const [cacheUserId, setCacheUserId] = useState<string | null>(currentUserId);
  if (cacheUserId !== currentUserId) {
    const next = currentUserId ? conversationsCache.get(currentUserId) ?? null : null;
    setCacheUserId(currentUserId);
    setItems(next?.items ?? []);
    setLoadedAt(next?.loadedAt ?? 0);
    setLoading(!next);
    setRefreshing(false);
    setError(null);
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Ref'leri ve önbelleği tek yerde güncelle; iyimser değişiklikler de önbelleğe yansır.
  useEffect(() => {
    itemsRef.current = items;
    lastLoadedAtRef.current = loadedAt;
    userRef.current = user;
    if (user?.id && loadedAt > 0) {
      writeConversationsCache(user.id, items, loadedAt);
    }
  }, [items, loadedAt, user]);

  const load = useCallback(
    async (options: LoadOptions = {}) => {
      if (!user) {
        setLoading(false);
        return;
      }
      const loadUserId = user.id;
      const requestId = ++requestRef.current;
      const live = () =>
        mountedRef.current &&
        requestRef.current === requestId &&
        userRef.current?.id === loadUserId;
      if (options.refresh) setRefreshing(true);
      try {
        // Liste satırları hemen gelir; tikler ve kimlik rozetleri arkada birleşir.
        // İlk boyama ikinci bir ağ turunu beklemez.
        const base = await fetchConversationsBase(loadUserId);
        if (!live()) return;
        const previousById = new Map(itemsRef.current.map((item) => [item.id, item]));
        const withPreviousStatus = base.map((item) => {
          const previous = previousById.get(item.id);
          const keepStatus =
            previous &&
            previous.lastMessageAt === item.lastMessageAt &&
            previous.lastMessageStatus != null;
          return {
            ...item,
            lastMessageStatus: keepStatus ? previous.lastMessageStatus ?? null : null,
          };
        });
        const merged = reconcileConversations(itemsRef.current, withPreviousStatus);
        const refreshedAt = Date.now();
        itemsRef.current = merged;
        lastLoadedAtRef.current = refreshedAt;
        setItems(merged);
        setLoadedAt(refreshedAt);
        setError(null);
        setLoading(false);
        setRefreshing(false);
        writeConversationsCache(loadUserId, merged, refreshedAt);

        void (async () => {
          try {
            // Son mesajın tik durumu (gitti/okundu) listeye hemen yansısın.
            let statuses: Awaited<ReturnType<typeof fetchLastMessageStatuses>> = new Map();
            try {
              statuses = await fetchLastMessageStatuses(base, loadUserId);
            } catch {
              statuses = new Map();
            }
            if (!live()) return;
            const baseById = new Map(base.map((item) => [item.id, item]));
            setItems((prev) => {
              let changed = false;
              const next = prev.map((item) => {
                const expected = baseById.get(item.id);
                if (!expected || expected.lastMessageAt !== item.lastMessageAt) return item;
                const status = statuses.get(item.id) ?? null;
                if ((item.lastMessageStatus ?? null) === status) return item;
                changed = true;
                return { ...item, lastMessageStatus: status };
              });
              return changed ? next : prev;
            });
          } catch {
            // Tikler ikincil bilgidir; liste zaten görünür durumda.
          }
          try {
            const hydrated = await hydrateConversationIdentities(base);
            if (!live() || hydrated === base) return;
            const peers = new Map(hydrated.map((item) => [item.id, item.peer]));
            setItems((prev) => {
              let changed = false;
              const next = prev.map((item) => {
                const peer = peers.get(item.id);
                if (!peer) return item;
                if (
                  item.peer.identityVerified === peer.identityVerified &&
                  item.peer.identityGender === peer.identityGender &&
                  (item.peer.pricePerMinute ?? null) === (peer.pricePerMinute ?? null)
                ) {
                  return item;
                }
                changed = true;
                return { ...item, peer };
              });
              return changed ? next : prev;
            });
          } catch {
            // Rozetler ikincildir.
          }
        })();
      } catch (loadError) {
        if (!live()) return;
        if (!options.silent) {
          setError(loadError instanceof DataError ? loadError.messageKey : 'errors.loadFailed');
        }
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user]
  );

  useFocusEffect(
    useCallback(() => {
      if (!user) return;
      const cachedEntry = conversationsCache.get(user.id) ?? null;
      if (cachedEntry) {
        // Önbellekte liste varsa (boş olsa bile) simge göstermeden yalnızca
        // bayat veri tazelenir. Grup kurma/katılma/ayrılma sinyali geldiyse
        // süre dolmasa bile yeniden yüklenir.
        if (
          Date.now() - cachedEntry.loadedAt > CONVERSATIONS_REVALIDATE_MS ||
          cachedEntry.version !== conversationsVersion()
        ) {
          void load({ silent: true });
        }
        return;
      }
      void load({ silent: false });
    }, [load, user])
  );

  // Diskten veya ön ısıtıcıdan gelen liste anında uygulanır: sekme açılırken
  // iskelet beklenmez; güncel veri ardından sessizce tazelenir.
  useEffect(() => {
    const cacheUserId = currentUserId;
    if (!cacheUserId) return undefined;
    let active = true;
    const applyEntry = (entry: ConversationsCacheEntry) => {
      if (!active || !mountedRef.current) return;
      if (userRef.current?.id !== cacheUserId) return;
      if (entry.loadedAt === 0 && lastLoadedAtRef.current > 0) return;
      if (entry.loadedAt > 0 && entry.loadedAt < lastLoadedAtRef.current) return;
      setItems((prev) => reconcileConversations(prev, entry.items));
      if (entry.loadedAt > 0) {
        lastLoadedAtRef.current = entry.loadedAt;
        setLoadedAt(entry.loadedAt);
      }
      setError(null);
      setLoading(false);
    };
    const unsubscribe = subscribeConversationsHydrated((changedUserId, entry) => {
      if (changedUserId !== cacheUserId) return;
      applyEntry(entry);
    });
    void hydrateConversationsCache(cacheUserId).then((entry) => {
      if (entry) applyEntry(entry);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [currentUserId]);

  // Grup kurma/katılma/ayrılma gibi messages tablosuna yazmayan işlemlerden
  // sonra liste ekranda açıksa hemen tazelenir. Ekran kapalıyken sinyal
  // sürümü önbellekte saklanır ve bir sonraki odaklanmada tazeleme yapılır.
  useEffect(() => {
    if (!user) return undefined;
    return subscribeConversationsChanged(() => {
      void load({ silent: true });
    });
  }, [load, user]);

  // Uygulama arka plandan dönünce kaçırılan Realtime olayları sessizce telafi edilir.
  useEffect(() => {
    if (!user) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (
        state === 'active' &&
        lastLoadedAtRef.current > 0 &&
        Date.now() - lastLoadedAtRef.current > CONVERSATIONS_REVALIDATE_MS
      ) {
        void load({ silent: true });
      }
    });
    return () => subscription.remove();
  }, [load, user]);

  useEffect(() => {
    if (!user) return;
    const selfId = user.id;

    const scheduleReload = () => {
      if (refreshTimerRef.current) return;
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void load({ silent: true });
      }, 600);
    };

    const unsubscribe = subscribeConversationsChanges((payload) => {
      if (
        payload.eventType === 'INSERT' &&
        payload.new &&
        (payload.new as { sender_id?: string }).sender_id !== selfId
      ) {
        const conversationId = (payload.new as { conversation_id?: string }).conversation_id;
        if (conversationId) {
          void markMessagesDelivered(conversationId).catch(() => undefined);
        }
      }
      scheduleReload();
    });

    return () => {
      unsubscribe();
      if (refreshTimerRef.current) {
        clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
    };
  }, [load, user]);

  // Okunan sohbetin rozeti anında sıfırlanır: sohbet ekranı okumayı bildirir,
  // liste sunucunun bir sonraki tazelemesini beklemeden "okundu" gösterir.
  useEffect(() => {
    const readerId = currentUserId;
    if (!readerId) return undefined;
    const applyReads = () => {
      const ids = takePendingConversationReads(readerId);
      if (ids.length === 0) return;
      const readIds = new Set(ids);
      const readAt = new Date().toISOString();
      setItems((prev) => {
        let changed = false;
        const next = prev.map((item) => {
          if (!readIds.has(item.id)) return item;
          if (item.unreadCount === 0 && item.firstUnreadAt == null) return item;
          changed = true;
          return { ...item, unreadCount: 0, firstUnreadAt: null, lastReadAt: readAt };
        });
        return changed ? next : prev;
      });
    };
    const unsubscribe = subscribeConversationReads((changedUserId) => {
      if (changedUserId === readerId) applyReads();
    });
    if (hasPendingConversationReads(readerId)) {
      // Lint kuralı: efekt gövdesinde doğrudan setState yerine mikro-görevde uygula.
      void Promise.resolve().then(applyReads);
    }
    return unsubscribe;
  }, [currentUserId]);

  const setFlags = useCallback(
    async (conversationId: string, flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === conversationId
            ? {
                ...item,
                pinned: flags.pinned ?? item.pinned,
                archived: flags.archived ?? item.archived,
                muted: flags.muted ?? item.muted,
              }
            : item
        )
      );
      try {
        await setConversationFlags(conversationId, flags);
      } catch {
        await load({ silent: true });
      }
    },
    [load]
  );

  const markUnread = useCallback(
    async (conversationId: string) => {
      setItems((prev) =>
        prev.map((item) =>
          item.id === conversationId ? { ...item, unreadCount: Math.max(1, item.unreadCount) } : item
        )
      );
      try {
        await markConversationUnread(conversationId);
      } catch {
        await load({ silent: true });
      }
    },
    [load]
  );

  // Sohbeti yalnızca bu kullanıcı için siler; karşı tarafın geçmişi korunur.
  // Yeni bir mesaj gelirse sunucu sohbeti yeniden listeler.
  const deleteMany = useCallback(
    async (conversationIds: string[]) => {
      const ids = [...new Set(conversationIds)];
      if (!ids.length) return;
      setItems((prev) => prev.filter((item) => !ids.includes(item.id)));
      try {
        await deleteConversations(ids);
      } catch (error) {
        await load({ silent: true });
        throw error;
      }
    },
    [load]
  );

  const restoreMany = useCallback(
    async (conversationIds: string[]) => {
      if (!conversationIds.length) return;
      await restoreConversations(conversationIds);
      await load({ silent: true });
    },
    [load]
  );

  return {
    items,
    loading,
    refreshing,
    error,
    refresh: () => load({ refresh: true }),
    reload: () => load({ silent: false }),
    setFlags,
    markUnread,
    deleteMany,
    restoreMany,
  };
}
