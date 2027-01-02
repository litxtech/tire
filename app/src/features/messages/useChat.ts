import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type { TranslationKey } from '@/i18n';
import { useAuth } from '@/contexts/AuthContext';
import { DataError } from '@/services/dataErrors';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import {
  deleteMessage as deleteMessageApi,
  deleteMessages as deleteMessagesApi,
  editMessage as editMessageApi,
  fetchConversation,
  fetchMessage,
  fetchMessages,
  hydrateConversationIdentities,
  markMessagesDelivered,
  markMessagesRead,
  resolveStatus,
  restoreMessage as restoreMessageApi,
  sendMessage,
  setConversationFlags,
  toggleReaction as toggleReactionApi,
  undoMessageEdit as undoMessageEditApi,
} from './api';
import { enqueueMessage, flushQueue, queuedForConversation, removeQueuedMessage } from './queue';
import type {
  AgencyAuthorStamp,
  ChatMessage,
  ConversationSummary,
  MessageKind,
  OutgoingAttachment,
  QueuedMessage,
} from './types';
import { isLocalId, localMessageId, newClientId } from './utils';
import { removeViewOnceAttachment as removeViewOnceFromMessages } from './viewOnce';

interface SendOptions {
  replyToId?: string | null;
  attachment?: OutgoingAttachment | null;
  /** Aynı mesajda gönderilecek fotoğraf/video grubu. */
  attachments?: OutgoingAttachment[] | null;
  kind?: MessageKind;
}

export interface SendResult {
  errorKey: TranslationKey | null;
  clientId: string;
}

function outgoingAttachments(options: SendOptions): OutgoingAttachment[] {
  if (options.attachments && options.attachments.length > 0) return options.attachments;
  return options.attachment ? [options.attachment] : [];
}

function withStatus(message: ChatMessage, viewerId: string | null): ChatMessage {
  return { ...message, status: resolveStatus(message, viewerId) };
}

function sortNewestFirst(items: ChatMessage[]): ChatMessage[] {
  return [...items].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Sunucu yedeklemesi (realtime sonrası yeniden çekilen satır) bazen bilinen
 * çeviriyi taşımaz; balon önce çeviriyi gösterip sonra kaybediyordu. Gövde
 * aynıysa elde kalan çeviriler korunur, gövde değiştiyse eskisi geçersizdir.
 */
function keepKnownTranslations(previous: ChatMessage, incoming: ChatMessage): ChatMessage {
  if (previous.body !== incoming.body || Object.keys(previous.translations).length === 0) {
    return incoming;
  }
  return { ...incoming, translations: { ...previous.translations, ...incoming.translations } };
}

function mergeUnique(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) {
    const previous = byId.get(message.id);
    byId.set(message.id, previous ? keepKnownTranslations(previous, message) : message);
  }
  const byClient = new Map<string, ChatMessage>();
  for (const message of byId.values()) {
    const current = byClient.get(message.clientId);
    if (!current || isLocalId(current.id)) byClient.set(message.clientId, message);
  }
  return sortNewestFirst([...byClient.values()]);
}

/**
 * Kuyruktaki/iyimser mesajı balona çevirir. Oda ekranı (`app/rooms/[id].tsx`)
 * aynı biçimi kullansın diye dışa açıktır; tek kaynak burada kalsın.
 *
 * `agency` doluysa mesaj ajans kimliğiyle yazılmıştır: sunucu da satırı ajans
 * hesabına yazar, bu yüzden balon kişinin kendisine değil ajansın damgasına
 * dayanmalıdır — aksi halde gönderim anında kendi adımız/logomuz görünür ve
 * sunucu yanıtı gelince balon bir anda karşı tarafa (sohbetin soluna) geçer.
 */
export function buildLocalMessage(
  item: QueuedMessage,
  viewerId: string,
  agency?: AgencyAuthorStamp | null
): ChatMessage {
  const outgoing =
    item.attachments && item.attachments.length > 0
      ? item.attachments
      : item.attachment
        ? [item.attachment]
        : [];
  const authorId = agency?.id || viewerId;
  return {
    id: localMessageId(item.clientId),
    conversationId: item.conversationId,
    senderId: authorId,
    clientId: item.clientId,
    body: item.body,
    kind: item.kind,
    replyToId: item.replyToId,
    editedAt: null,
    deletedAt: null,
    deletedForAll: false,
    createdAt: item.createdAt,
    sender: {
      id: authorId,
      username: agency ? (agency.username ?? '') : '',
      firstName: agency ? (agency.name ?? null) : null,
      lastName: null,
      avatarUrl: agency ? agency.logoUrl : null,
      countryCode: null,
      identityVerified: false,
      identityGender: null,
      language: null,
    },
    asAgency: agency ?? null,
    gift: null,
    call: null,
    sellerOffer: null,
    attachments: outgoing.map((attachment, index) => ({
      id: `${item.clientId}:${index}`,
      kind: attachment.kind,
      url: attachment.url,
      fileName: attachment.fileName ?? null,
      contentType: attachment.contentType ?? null,
      sizeBytes: attachment.sizeBytes ?? null,
      durationMs: attachment.durationMs ?? null,
      width: attachment.width ?? null,
      height: attachment.height ?? null,
      metadata: attachment.metadata ?? null,
      sticker: attachment.sticker ?? null,
      viewOnce: Boolean(attachment.viewOnce),
      preview: attachment.viewOnce ? (attachment.preview ?? null) : null,
      viewed: attachment.viewOnce ? false : null,
    })),
    reactions: [],
    receipts: [],
    translations: {},
    status: 'sending',
  };
}

interface ChatState {
  messages: ChatMessage[];
  conversation: ConversationSummary | null;
  loading: boolean;
  error: TranslationKey | null;
  hasMore: boolean;
  loadingMore: boolean;
  typing: boolean;
}

interface ChatSnapshot {
  messages: ChatMessage[];
  conversation: ConversationSummary | null;
  hasMore: boolean;
}

// Sohbet tekrar açıldığında ağ beklemeden anında göstermek için oturum içi önbellek.
const chatCache = new Map<string, ChatSnapshot>();
const conversationSeed = new Map<string, ConversationSummary>();
const CHAT_CACHE_LIMIT = 24;

function chatCacheKey(viewerId: string | null, conversationId: string): string {
  return `${viewerId ?? 'anon'}:${conversationId}`;
}

export function primeChatConversation(viewerId: string | null, conversation: ConversationSummary) {
  if (!conversation.id) return;
  const key = chatCacheKey(viewerId, conversation.id);
  conversationSeed.delete(key);
  conversationSeed.set(key, conversation);
  while (conversationSeed.size > CHAT_CACHE_LIMIT) {
    const oldest = conversationSeed.keys().next().value;
    if (!oldest) break;
    conversationSeed.delete(oldest);
  }
}

function writeChatCache(key: string, snapshot: ChatSnapshot) {
  if (!key) return;
  chatCache.delete(key);
  chatCache.set(key, snapshot);
  while (chatCache.size > CHAT_CACHE_LIMIT) {
    const oldest = chatCache.keys().next().value;
    if (!oldest) break;
    chatCache.delete(oldest);
  }
}

/**
 * Sunucu yanıtı rozet alanı olmadan geldiğinde aynı eşe ait önceki doğrulama
 * rozetini ve dakikalık fiyatını korur; rozet ayrı istekle gelince güncellenir.
 * Böylece sohbet açılışı ek rozet sorgusunu beklemez ve tazelemede tik kaybolup
 * yeniden belirmez, fiyat göstergesi de bir an için kaybolmaz.
 */
function keepKnownIdentity(
  incoming: ConversationSummary | null,
  previous: ConversationSummary | null
): ConversationSummary | null {
  if (!incoming || !previous || incoming.peer.id !== previous.peer.id) return incoming;
  const knownPrice = previous.peer.pricePerMinute ?? null;
  const hadIdentity = previous.peer.identityVerified || Boolean(previous.peer.identityGender);
  const incomingHasIdentity =
    incoming.peer.identityVerified || Boolean(incoming.peer.identityGender);
  if (!hadIdentity && knownPrice === null) return incoming;
  if (incomingHasIdentity && typeof incoming.peer.pricePerMinute === 'number') return incoming;
  if (incomingHasIdentity) {
    // Rozetler sunucudan geldi, fiyat henüz boş: önceki bilinen fiyatı koru.
    return { ...incoming, peer: { ...incoming.peer, pricePerMinute: knownPrice } };
  }
  return {
    ...incoming,
    peer: {
      ...incoming.peer,
      identityVerified: previous.peer.identityVerified,
      identityGender: previous.peer.identityGender,
      pricePerMinute: incoming.peer.pricePerMinute ?? knownPrice,
    },
  };
}

// realtime-js aynı topic'teki kanalı yeniden kullanır ve abone edilmiş (joined)
// bir kanala `postgres_changes` callback eklemek istisna fırlatır. Ayrıca
// `removeChannel` asenkron olduğundan hızlı çıkış/girişte eski kanal hâlâ
// istemcinin listesinde ('leaving') kalır; aynı topic ile yeni abonelik o ölü
// kanalı devralır ve hiç olay almaz — mesajlar sohbetten çıkıp girilene kadar
// görünmezdi. Bu yüzden: kanal konuşma başına modül düzeyinde TEK tutulur, her
// (yeniden) bağlanma benzersiz topic alır, son dinleyiciden sonra kısa bir
// bekleme payı bırakılır ve kanal hatası/kapanmasında otomatik yeniden
// bağlanılır. Gelen olaylar JS seviyesinde tüm dinleyicilere dağıtılır; kanal
// her bağlandığında (SUBSCRIBED) dinleyicilere 'resync' yayını gider ki
// abonelik kurulmadan hemen önce veya bağlantı kopukluğunda kaçan mesajlar
// son sayfa tazelenerek yakalansın.
type ChatChannelEvent =
  | {
      kind: 'pg';
      event: 'INSERT' | 'UPDATE' | 'DELETE' | '*';
      table: 'messages' | 'message_receipts' | 'message_reactions' | 'message_translations';
      payload: RealtimePostgresChangesPayload<Record<string, unknown>>;
    }
  | { kind: 'typing'; userId: string }
  | { kind: 'resync' };

interface ChatChannelHub {
  conversationId: string;
  channel: ReturnType<typeof supabase.channel> | null;
  listeners: Set<(event: ChatChannelEvent) => void>;
  refs: number;
  disposed: boolean;
  teardown: ReturnType<typeof setTimeout> | null;
  reconnect: ReturnType<typeof setTimeout> | null;
}

const chatChannelHubs = new Map<string, ChatChannelHub>();
/** Son dinleyici sonrası bekleme payı: hızlı çıkış/girişte kanal churn'ü olmaz. */
const CHAT_CHANNEL_GRACE_MS = 1_500;
/** Kanal hatası/zaman aşımı/kapanmasında yeniden bağlanma gecikmesi. */
const CHAT_CHANNEL_RETRY_MS = 1_500;

function connectChatChannel(hub: ChatChannelHub) {
  if (hub.disposed || hub.refs <= 0) return;
  const conversationId = hub.conversationId;
  const topic = realtimeTopic(`chat:${conversationId}`);
  const dispatch = (event: ChatChannelEvent) => {
    for (const listener of hub.listeners) listener(event);
  };

  const scheduleReconnect = (failed: ReturnType<typeof supabase.channel>) => {
    if (hub.disposed || hub.refs <= 0 || hub.reconnect) return;
    if (hub.channel && hub.channel !== failed) return;
    hub.reconnect = setTimeout(() => {
      hub.reconnect = null;
      if (hub.disposed || hub.refs <= 0) return;
      if (hub.channel !== failed) return;
      hub.channel = null;
      void supabase.removeChannel(failed);
      connectChatChannel(hub);
    }, CHAT_CHANNEL_RETRY_MS);
  };

  const channel = supabase
    .channel(topic, { config: { broadcast: { self: false } } })
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: 'INSERT', table: 'messages', payload })
    )
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversationId}`,
      },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: 'UPDATE', table: 'messages', payload })
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'message_receipts' },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: '*', table: 'message_receipts', payload })
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'message_reactions' },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: 'INSERT', table: 'message_reactions', payload })
    )
    .on(
      'postgres_changes',
      { event: 'DELETE', schema: 'public', table: 'message_reactions' },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: 'DELETE', table: 'message_reactions', payload })
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'message_translations' },
      (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) =>
        dispatch({ kind: 'pg', event: '*', table: 'message_translations', payload })
    )
    .on(
      'broadcast',
      { event: 'typing' },
      (event: { payload?: { userId?: string } }) =>
        dispatch({ kind: 'typing', userId: event.payload?.userId ?? '' })
    )
    .subscribe((status) => {
      // Eski/kapalı kanaldan gecikmiş durum bildirimi yeni bağlantıyı etkilemesin.
      if (hub.disposed || hub.channel !== channel) return;
      const state = String(status);
      if (state === 'SUBSCRIBED') {
        // İlk bağlanma ve yeniden bağlanmalar: son sayfa tazelenerek abonelik
        // aktif olmadan hemen önce düşen mesajlar da yakalanır.
        dispatch({ kind: 'resync' });
        return;
      }
      if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT' || state === 'CLOSED') {
        scheduleReconnect(channel);
      }
    });

  hub.channel = channel;
}

function subscribeChatChannel(
  conversationId: string,
  listener: (event: ChatChannelEvent) => void
): {
  getChannel: () => ReturnType<typeof supabase.channel> | null;
  unsubscribe: () => void;
} {
  let hub = chatChannelHubs.get(conversationId);
  if (hub?.disposed) hub = undefined;

  if (!hub) {
    hub = {
      conversationId,
      channel: null,
      listeners: new Set(),
      refs: 0,
      disposed: false,
      teardown: null,
      reconnect: null,
    };
    chatChannelHubs.set(conversationId, hub);
    hub.listeners.add(listener);
    hub.refs = 1;
    connectChatChannel(hub);
  } else {
    if (hub.teardown) {
      clearTimeout(hub.teardown);
      hub.teardown = null;
    }
    hub.listeners.add(listener);
    hub.refs += 1;
  }

  const currentHub = hub;
  return {
    getChannel: () => (currentHub.disposed ? null : currentHub.channel),
    unsubscribe: () => {
      if (!currentHub.listeners.delete(listener)) return;
      currentHub.refs = Math.max(0, currentHub.refs - 1);
      if (currentHub.refs > 0 || currentHub.disposed || currentHub.teardown) return;
      currentHub.teardown = setTimeout(() => {
        currentHub.teardown = null;
        if (currentHub.refs > 0 || currentHub.disposed) return;
        currentHub.disposed = true;
        if (currentHub.reconnect) {
          clearTimeout(currentHub.reconnect);
          currentHub.reconnect = null;
        }
        if (chatChannelHubs.get(conversationId) === currentHub) {
          chatChannelHubs.delete(conversationId);
        }
        const channel = currentHub.channel;
        currentHub.channel = null;
        if (channel) void supabase.removeChannel(channel);
      }, CHAT_CHANNEL_GRACE_MS);
    },
  };
}

export function useChat(conversationId: string) {
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  // Sohbet ekranı üstüne başka sayfa açıldığında (ör. profil) ekran ağaçta
  // mounted kalır; görünürlük yoklaması odak dışındayken çalışmaz.
  const focused = useIsFocused();

  const [state, setState] = useState<ChatState>(() => {
    const key = chatCacheKey(viewerId, conversationId);
    const cached = conversationId ? chatCache.get(key) : undefined;
    const seed = conversationId ? conversationSeed.get(key) ?? null : null;
    if (!cached) {
      return {
        messages: [],
        conversation: seed,
        loading: true,
        error: null,
        hasMore: false,
        loadingMore: false,
        typing: false,
      };
    }
    return {
      messages: cached.messages,
      conversation: cached.conversation ?? seed,
      loading: false,
      error: null,
      hasMore: cached.hasMore,
      loadingMore: false,
      typing: false,
    };
  });

  const messagesRef = useRef<ChatMessage[]>([]);
  const channelGetterRef = useRef<
    (() => ReturnType<typeof supabase.channel> | null) | null
  >(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef(0);
  const lastReadCallRef = useRef(0);
  const readRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingResyncRef = useRef(false);
  const loadingRef = useRef(state.loading);
  const firstFocusRef = useRef(true);
  const mountedRef = useRef(true);

  useEffect(() => {
    loadingRef.current = state.loading;
  }, [state.loading]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    messagesRef.current = state.messages;
  }, [state.messages]);

  useEffect(() => {
    if (!conversationId || state.loading) return;
    writeChatCache(chatCacheKey(viewerId, conversationId), {
      messages: state.messages,
      conversation: state.conversation,
      hasMore: state.hasMore,
    });
  }, [conversationId, state.loading, state.messages, state.conversation, state.hasMore, viewerId]);

  const applyServerMessage = useCallback(
    (incoming: ChatMessage) => {
      const next = withStatus(incoming, viewerId);
      setState((prev) => {
        if (next.viewOnceConsumed) {
          return {
            ...prev,
            messages: prev.messages.filter(
              (message) => message.id !== next.id && message.clientId !== next.clientId
            ),
          };
        }
        const existing = prev.messages.findIndex(
          (message) => message.id === next.id || message.clientId === next.clientId
        );
        if (existing >= 0) {
          const messages = [...prev.messages];
          messages[existing] = keepKnownTranslations(prev.messages[existing], next);
          return { ...prev, messages };
        }
        return { ...prev, messages: sortNewestFirst([next, ...prev.messages]) };
      });
    },
    [viewerId]
  );

  const markReadSoon = useCallback(() => {
    const fire = () => {
      lastReadCallRef.current = Date.now();
      void markMessagesDelivered(conversationId).catch(() => undefined);
      void markMessagesRead(conversationId).catch(() => undefined);
    };
    const elapsed = Date.now() - lastReadCallRef.current;
    if (elapsed < 1200) {
      // Kısıtlama penceresindeki çağrı kaybolmaz: pencere bitince bir kez daha
      // okundu işaretlenir; aksi hâlde art arda gelen son mesajlar okunmadı
      // kalır ve gönderen tarafında "okunmadı" görünürdü.
      if (readRetryRef.current) return;
      readRetryRef.current = setTimeout(() => {
        readRetryRef.current = null;
        fire();
      }, 1200 - elapsed);
      return;
    }
    fire();
  }, [conversationId]);

  // Son sayfayı tazeleyip mevcut listeyle birleştirir. Realtime kanalı her
  // bağlandığında, uygulama öne gelince, sohbet odağına dönünce ve odaktayken
  // periyodik olarak çağrılır; böylece abonelik kurulmadan önce veya bağlantı
  // kopukluğunda düşen mesajlar sohbetten çıkmadan görünür.
  const syncLatest = useCallback(async () => {
    if (!conversationId) return;
    if (loadingRef.current) {
      // İlk yükleme sürüyor: tamamlanınca tazeleme yeniden denenir.
      pendingResyncRef.current = true;
      return;
    }
    try {
      const page = await fetchMessages(conversationId, null);
      if (!mountedRef.current || loadingRef.current) return;
      const knownIds = new Set(messagesRef.current.map((message) => message.id));
      const hasNewIncoming = page.messages.some(
        (message) => message.senderId !== viewerId && !knownIds.has(message.id)
      );
      setState((prev) => {
        if (prev.loading) return prev;
        const known = new Map(prev.messages.map((message) => [message.id, message]));
        const incoming = page.messages.map((message) => {
          const next = withStatus(message, viewerId);
          const older = known.get(message.id);
          return older ? keepKnownTranslations(older, next) : next;
        });
        return { ...prev, messages: mergeUnique(prev.messages, incoming) };
      });
      if (hasNewIncoming) markReadSoon();
    } catch {
      // Ağ dalgalanması: sonraki tetikleyici (odak/aralık/realtime) yeniden dener.
    }
  }, [conversationId, markReadSoon, viewerId]);

  const deliver = useCallback(
    async (item: QueuedMessage): Promise<TranslationKey | null> => {
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.clientId === item.clientId
            ? { ...message, status: 'sending', errorKey: undefined }
            : message
        ),
      }));

      try {
        const server = await sendMessage(item);
        await removeQueuedMessage(item.conversationId, item.clientId);
        applyServerMessage(server);
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((message) =>
            message.clientId === item.clientId && message.id !== server.id
              ? { ...server, status: resolveStatus(server, viewerId) }
              : message
          ),
        }));
        return null;
      } catch (error) {
        const key = error instanceof DataError ? error.messageKey : 'messages.sendFailed';
        // Yetersiz bakiye kuyrukta kalırsa otomatik yeniden deneme her 15
        // saniyede aynı hatayı üretir; kullanıcı coin alana kadar bekletilmez.
        if (key === 'messages.insufficientCoins') {
          await removeQueuedMessage(item.conversationId, item.clientId);
        }
        setState((prev) => ({
          ...prev,
          messages: prev.messages.map((message) =>
            // Realtime mesajı bu arada doğruladıysa (sunucu kaydı geldiyse) geç
            // gelen bir istek hatası onu "başarısız"a çevirmesin: kullanıcı
            // gönderilmiş mesajda gereksiz "tekrar dene" görüyordu.
            message.clientId === item.clientId && isLocalId(message.id)
              ? { ...message, status: 'failed', errorKey: key }
              : message
          ),
        }));
        return key;
      }
    },
    [applyServerMessage, viewerId]
  );

  const runFlush = useCallback(async () => {
    const result = await flushQueue(async (item) => {
      try {
        const server = await sendMessage(item);
        applyServerMessage(server);
        return server;
      } catch (error) {
        const key = error instanceof DataError ? error.messageKey : null;
        if (key === 'messages.insufficientCoins') {
          await removeQueuedMessage(item.conversationId, item.clientId);
        }
        throw error;
      }
    });

    if (result.failed.length > 0 && mountedRef.current) {
      const failures = new Map(
        result.failed.map((entry) => [
          entry.item.clientId,
          entry.error instanceof DataError ? entry.error.messageKey : ('messages.sendFailed' as const),
        ])
      );
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) => {
          const key = failures.get(message.clientId);
          if (!key || message.status === 'failed' || !isLocalId(message.id)) return message;
          return { ...message, status: 'failed', errorKey: key };
        }),
      }));
    }
  }, [applyServerMessage]);

  // İlk yükleme + çevrimdışı kuyruğun birleştirilmesi.
  useEffect(() => {
    let cancelled = false;
    pendingResyncRef.current = false;
    loadingRef.current = true;

    (async () => {
      try {
        const [page, fetchedConversation, queued] = await Promise.all([
          fetchMessages(conversationId, null),
          fetchConversation(conversationId, { includeBadges: false }),
          queuedForConversation(conversationId),
        ]);
        if (cancelled || !mountedRef.current) return;

        const locals = queued.map((item) => buildLocalMessage(item, viewerId ?? ''));
        setState((prev) => {
          // get_messages çevirileri döndürmüyor: önbellekteki balonların çevirisi
          // sunucu sayfasıyla ezilince önce görünüp sonra kayboluyordu.
          const known = new Map(prev.messages.map((message) => [message.id, message]));
          const fresh = page.messages.map((message) => {
            const next = withStatus(message, viewerId);
            const older = known.get(message.id);
            return older ? keepKnownTranslations(older, next) : next;
          });
          return {
            messages: mergeUnique(fresh, locals),
            conversation: keepKnownIdentity(fetchedConversation, prev.conversation),
            loading: false,
            error: null,
            hasMore: page.hasMore,
            loadingMore: false,
            typing: prev.typing,
          };
        });
        loadingRef.current = false;
        if (pendingResyncRef.current) {
          pendingResyncRef.current = false;
          void syncLatest();
        }

        // Kimlik rozetleri sohbeti bekletmeden ayrı istekte birleşir.
        if (fetchedConversation) {
          void hydrateConversationIdentities([fetchedConversation])
            .then(([hydrated]) => {
              if (
                cancelled ||
                !mountedRef.current ||
                !hydrated ||
                hydrated.peer === fetchedConversation.peer
              ) {
                return;
              }
              setState((prev) => {
                if (!prev.conversation || prev.conversation.id !== hydrated.id) return prev;
                if (prev.conversation.peer.id !== hydrated.peer.id) return prev;
                return {
                  ...prev,
                  conversation: {
                    ...prev.conversation,
                    peer: {
                      ...prev.conversation.peer,
                      identityVerified: hydrated.peer.identityVerified,
                      identityGender: hydrated.peer.identityGender,
                      pricePerMinute: hydrated.peer.pricePerMinute ?? null,
                    },
                  },
                };
              });
            })
            .catch(() => undefined);
        }

        markReadSoon();
        void runFlush();
      } catch (error) {
        if (cancelled || !mountedRef.current) return;
        loadingRef.current = false;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: error instanceof DataError ? error.messageKey : 'errors.loadFailed',
        }));
        if (pendingResyncRef.current) {
          pendingResyncRef.current = false;
          void syncLatest();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, markReadSoon, runFlush, syncLatest, viewerId]);

  // Presence son görülme bilgisini taze tut. Arka planda (Android'de arka plan
  // sesiyle JS çalışmaya devam etse bile) yoklama yapılmaz.
  useEffect(() => {
    if (!focused) return undefined;
    const interval = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void fetchConversation(conversationId, { includeBadges: false })
        .then((conversation) => {
          if (mountedRef.current) {
            setState((prev) => ({
              ...prev,
              conversation: keepKnownIdentity(conversation, prev.conversation),
            }));
          }
        })
        .catch(() => undefined);
    }, 30_000);
    return () => clearInterval(interval);
  }, [conversationId, focused]);

  // Sohbet görünürken son sayfayı düzenli tazele: realtime soketi sessizce
  // ölmüş olsa bile yeni mesajlar en geç birkaç saniye içinde düşer. Önceki
  // ekrandan dönüşte de anında tazelenir.
  useEffect(() => {
    if (!focused || !conversationId) return undefined;
    if (firstFocusRef.current) {
      firstFocusRef.current = false;
    } else {
      void syncLatest();
    }
    const interval = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void syncLatest();
    }, 10_000);
    return () => clearInterval(interval);
  }, [conversationId, focused, syncLatest]);

  // Bekleyen kuyruğu periyodik ve uygulama öne gelince dene.
  useEffect(() => {
    const interval = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void runFlush();
    }, 15_000);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void runFlush();
        void syncLatest();
      }
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [runFlush, syncLatest]);

  // Realtime aboneliği. Kanal konuşma başına tek tutulur (bkz. subscribeChatChannel):
  // aynı konuşma çağrı içi sohbet + sohbet ekranında aynı anda açıkken realtime-js'in
  // "callback after subscribe" hatasını önler ve typing yayını iki tarafta da çalışır.
  useEffect(() => {
    if (!conversationId) return undefined;

    let disposed = false;
    const scheduleResync = (delay = 350) => {
      if (disposed) return;
      if (resyncTimerRef.current) clearTimeout(resyncTimerRef.current);
      resyncTimerRef.current = setTimeout(() => {
        resyncTimerRef.current = null;
        if (!disposed) void syncLatest();
      }, delay);
    };

    const handleEvent = (event: ChatChannelEvent) => {
      if (disposed) return;
      if (event.kind === 'typing') {
        const sender = event.userId;
        if (!sender || sender === viewerId) return;
        setState((prev) => ({ ...prev, typing: true }));
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        typingTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setState((prev) => ({ ...prev, typing: false }));
        }, 4000);
        return;
      }

      if (event.kind === 'resync') {
        // Kanal (yeniden) bağlandı: abonelik öncesi/sırasında kaçan mesajları
        // son sayfayı tazeleyerek yakala.
        scheduleResync(350);
        return;
      }

      const payload = event.payload;
      if (event.table === 'messages') {
        const id = (payload.new as { id?: string } | null)?.id;
        if (!id) return;
        void fetchMessage(id)
          .then((message) => {
            if (disposed) return;
            applyServerMessage(message);
            if (event.event === 'INSERT' && message.senderId !== viewerId) markReadSoon();
          })
          .catch(() => {
            // Satır bilgisi geldi ama ayrıntı çekilemedi (ağ dalgalanması):
            // mesaj kaybolmasın diye son sayfa kısa süre sonra tazelenir.
            scheduleResync(800);
          });
        return;
      }

      if (event.table === 'message_receipts') {
        const row = (payload.new ?? payload.old) as {
          message_id?: string;
          user_id?: string;
        };
        if (!row.message_id || !row.user_id) return;
        setState((prev) => {
          if (!prev.messages.some((message) => message.id === row.message_id)) return prev;
          return {
            ...prev,
            messages: prev.messages.map((message) => {
              if (message.id !== row.message_id) return message;
              const receipts = message.receipts.filter(
                (receipt) => receipt.userId !== row.user_id
              );
              if (payload.eventType !== 'DELETE') {
                receipts.push({
                  userId: row.user_id as string,
                  deliveredAt:
                    (payload.new as { delivered_at?: string | null } | null)?.delivered_at ?? null,
                  readAt:
                    (payload.new as { read_at?: string | null } | null)?.read_at ?? null,
                });
              }
              const next = { ...message, receipts };
              return { ...next, status: resolveStatus(next, viewerId) };
            }),
          };
        });
        return;
      }

      if (event.table === 'message_reactions') {
        const row = (payload.new ?? payload.old) as { message_id?: string } | null;
        if (!row?.message_id) return;
        void fetchMessage(row.message_id)
          .then((message) => {
            if (!disposed) applyServerMessage(message);
          })
          .catch(() => scheduleResync(800));
        return;
      }

      const row = payload.new as { message_id?: string; language?: string; body?: string } | null;
      if (!row?.message_id || !row?.language || payload.eventType === 'DELETE') return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((message) =>
          message.id === row.message_id
            ? {
                ...message,
                translations: {
                  ...message.translations,
                  [row.language as string]: row.body as string,
                },
              }
            : message
        ),
      }));
    };

    const subscription = subscribeChatChannel(conversationId, handleEvent);
    channelGetterRef.current = subscription.getChannel;

    return () => {
      disposed = true;
      channelGetterRef.current = null;
      if (resyncTimerRef.current) {
        clearTimeout(resyncTimerRef.current);
        resyncTimerRef.current = null;
      }
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (readRetryRef.current) {
        clearTimeout(readRetryRef.current);
        readRetryRef.current = null;
      }
      lastReadCallRef.current = 0;
      subscription.unsubscribe();
    };
  }, [applyServerMessage, conversationId, markReadSoon, syncLatest, viewerId]);

  const send = useCallback(
    async (body: string, options: SendOptions = {}): Promise<SendResult> => {
      if (!viewerId) return { errorKey: 'messages.sendFailed', clientId: '' };
      const attachments = outgoingAttachments(options);
      const kind = options.kind ?? attachments[0]?.kind ?? 'text';
      const trimmed = body.trim();
      if (kind === 'text' && !trimmed) {
        return { errorKey: 'messages.emptyMessage', clientId: '' };
      }

      const clientId = newClientId();
      const item: QueuedMessage = {
        conversationId,
        clientId,
        body: kind === 'text' ? trimmed : null,
        kind,
        replyToId: options.replyToId ?? null,
        attachments:
          attachments.length > 0
            ? attachments.map((attachment) => ({
                kind: attachment.kind,
                url: attachment.url,
                storageKey: attachment.storageKey,
                fileName: attachment.fileName ?? undefined,
                contentType: attachment.contentType ?? undefined,
                sizeBytes: attachment.sizeBytes ?? undefined,
                durationMs: attachment.durationMs ?? undefined,
                width: attachment.width ?? undefined,
                height: attachment.height ?? undefined,
                metadata: attachment.metadata ?? undefined,
                stickerId: attachment.stickerId,
                sticker: attachment.sticker ?? undefined,
                viewOnce: attachment.viewOnce || undefined,
                preview: attachment.preview,
              }))
            : undefined,
        createdAt: new Date().toISOString(),
        attempts: 0,
      };

      const local = buildLocalMessage(item, viewerId);
      setState((prev) => ({
        ...prev,
        messages: sortNewestFirst([local, ...prev.messages]),
      }));

      await enqueueMessage(item);
      const errorKey = await deliver(item);
      return { errorKey, clientId };
    },
    [conversationId, deliver, viewerId]
  );

  const retry = useCallback(
    async (message: ChatMessage): Promise<SendResult> => {
      const queued = (await queuedForConversation(conversationId)).find(
        (item) => item.clientId === message.clientId
      );
      const item: QueuedMessage =
        queued ?? {
          conversationId,
          clientId: message.clientId,
          body: message.body,
          kind: message.kind,
          replyToId: message.replyToId,
          attachments:
            message.attachments.length > 0
              ? message.attachments.map((attachment) => ({
                  kind: attachment.kind,
                  url: attachment.url,
                  fileName: attachment.fileName ?? undefined,
                  contentType: attachment.contentType ?? undefined,
                  sizeBytes: attachment.sizeBytes ?? undefined,
                  durationMs: attachment.durationMs ?? undefined,
                  width: attachment.width ?? undefined,
                  height: attachment.height ?? undefined,
                  metadata: attachment.metadata ?? undefined,
                  stickerId: attachment.sticker?.id,
                  sticker: attachment.sticker ?? undefined,
                  viewOnce: attachment.viewOnce || undefined,
                  preview: attachment.preview ?? undefined,
                }))
              : undefined,
          createdAt: new Date().toISOString(),
          attempts: message.id.startsWith('local:') ? 1 : 0,
        };

      if (!queued) await enqueueMessage(item);
      const errorKey = await deliver(item);
      return { errorKey, clientId: message.clientId };
    },
    [conversationId, deliver]
  );

  /** Yerel iyimser balonu ve kuyruk kaydını geri alır (ör. yetersiz bakiye). */
  const discardLocal = useCallback(
    (clientId: string) => {
      if (!clientId) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.filter(
          (message) => !(message.clientId === clientId && isLocalId(message.id))
        ),
      }));
      void removeQueuedMessage(conversationId, clientId);
    },
    [conversationId]
  );

  const loadOlder = useCallback(async () => {
    if (state.loadingMore || !state.hasMore) return;
    const serverMessages = messagesRef.current.filter((message) => !isLocalId(message.id));
    const oldest = serverMessages[serverMessages.length - 1];
    if (!oldest) return;

    setState((prev) => ({ ...prev, loadingMore: true }));
    try {
      const page = await fetchMessages(conversationId, oldest.createdAt);
      if (!mountedRef.current) return;
      setState((prev) => ({
        ...prev,
        messages: mergeUnique(
          prev.messages,
          page.messages.map((message) => withStatus(message, viewerId))
        ),
        hasMore: page.hasMore,
        loadingMore: false,
      }));
    } catch {
      if (mountedRef.current) setState((prev) => ({ ...prev, loadingMore: false }));
    }
  }, [conversationId, state.hasMore, state.loadingMore, viewerId]);

  const edit = useCallback(
    async (messageId: string, body: string) => {
      const updated = await editMessageApi(messageId, body);
      applyServerMessage(updated);
    },
    [applyServerMessage]
  );

  const remove = useCallback(async (message: ChatMessage, forAll: boolean) => {
    await deleteMessageApi(message.id, forAll);
    setState((prev) => {
      if (!forAll) {
        return { ...prev, messages: prev.messages.filter((entry) => entry.id !== message.id) };
      }
      return {
        ...prev,
        messages: prev.messages.map((entry) =>
          entry.id === message.id
            ? {
                ...entry,
                body: null,
                deletedAt: new Date().toISOString(),
                deletedForAll: true,
                attachments: [],
                reactions: [],
              }
            : entry
        ),
      };
    });
  }, []);

  const removeMany = useCallback(
    async (messageIds: string[]) => {
      if (!messageIds.length) return { forAll: 0, forMe: 0 };
      const now = new Date().toISOString();
      const result = await deleteMessagesApi(messageIds, true);
      const ids = new Set(messageIds);
      setState((prev) => ({
        ...prev,
        messages: prev.messages.flatMap((entry) => {
          if (!ids.has(entry.id)) return [entry];
          if (entry.senderId === viewerId) {
            return [
              {
                ...entry,
                body: null,
                deletedAt: now,
                deletedForAll: true,
                attachments: [],
                reactions: [],
                translations: {},
              },
            ];
          }
          return [];
        }),
      }));
      return result;
    },
    [viewerId]
  );

  const restoreByIds = useCallback(
    async (messageIds: string[]) => {
      const restored: ChatMessage[] = [];
      for (const id of messageIds) {
        try {
          restored.push(await restoreMessageApi(id));
        } catch {
          // Süresi dolan veya artık erişilemeyen mesajlar atlanır.
        }
      }
      if (restored.length) {
        setState((prev) => ({
          ...prev,
          messages: mergeUnique(
            prev.messages,
            restored.map((message) => withStatus(message, viewerId))
          ),
        }));
      }
      return restored.length;
    },
    [viewerId]
  );

  const undoEdit = useCallback(
    async (messageId: string) => {
      const updated = await undoMessageEditApi(messageId);
      applyServerMessage(updated);
      return updated;
    },
    [applyServerMessage]
  );

  const react = useCallback(
    async (message: ChatMessage, emoji: string) => {
      if (!viewerId) return;
      setState((prev) => ({
        ...prev,
        messages: prev.messages.map((entry) => {
          if (entry.id !== message.id) return entry;
          const active = entry.reactions.some(
            (reaction) => reaction.userId === viewerId && reaction.emoji === emoji
          );
          return {
            ...entry,
            reactions: active
              ? entry.reactions.filter(
                  (reaction) => !(reaction.userId === viewerId && reaction.emoji === emoji)
                )
              : [...entry.reactions, { userId: viewerId, emoji }],
          };
        }),
      }));
      try {
        await toggleReactionApi(message.id, emoji);
      } catch {
        // Realtime tam listeyi yeniden getireceği için yerel iyimser durum düzelir.
      }
    },
    [viewerId]
  );

  const notifyTyping = useCallback(() => {
    if (!viewerId) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current < 2200) return;
    lastTypingSentRef.current = now;
    try {
      const activeChannel = channelGetterRef.current?.();
      if (!activeChannel) return;
      const pending = activeChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId: viewerId },
      }) as Promise<unknown> | undefined;
      void pending?.catch(() => undefined);
    } catch {
      // Kanal geçici olarak bağlı değilse yazma göstergesi sessizce atlanır.
    }
  }, [viewerId]);

  const addTranslation = useCallback((messageId: string, language: string, body: string) => {
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((message) =>
        message.id === messageId
          ? { ...message, translations: { ...message.translations, [language]: body } }
          : message
      ),
    }));
  }, []);

  const updateFlags = useCallback(    async (flags: { pinned?: boolean; archived?: boolean; muted?: boolean }) => {
      setState((prev) => ({
        ...prev,
        conversation: prev.conversation ? { ...prev.conversation, ...flags } : prev.conversation,
      }));
      try {
        await setConversationFlags(conversationId, flags);
      } catch {
        // Liste yenilendiğinde sunucu değeri esas alınır.
      }
    },
    [conversationId]
  );

  /**
   * Tek kullanımlık ek açıldıktan sonra yerel mesajı günceller: URL artık
   * istemcide tutulmaz, ek "görüldü" işaretlenir. Sunucu da aynı durumu döner.
   */
  const markViewOnceOpened = useCallback((messageId: string, attachmentId: string) => {
    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((message) =>
        message.id !== messageId
          ? message
          : {
              ...message,
              attachments: message.attachments.map((attachment) =>
                attachment.id !== attachmentId
                  ? attachment
                  : { ...attachment, url: '', viewed: true }
              ),
            }
      ),
    }));
  }, []);

  /**
   * Alıcı görüntüleyiciyi kapatınca tek kullanımlık ek yerel listeden hemen
   * düşer; mesajın başka içeriği yoksa balon da kaldırılır. Sunucu tüketimi
   * ayrı RPC ile yapılır, bu adım iyimser arayüz içindir.
   */
  const dropViewOnceAttachment = useCallback((messageId: string, attachmentId: string) => {
    setState((prev) => ({
      ...prev,
      messages: removeViewOnceFromMessages(prev.messages, messageId, attachmentId),
    }));
  }, []);

  return {
    ...state,
    viewerId,
    peer: state.conversation?.peer ?? null,
    send,
    retry,
    discardLocal,
    loadOlder,
    edit,
    remove,
    removeMany,
    restoreByIds,
    undoEdit,
    react,
    notifyTyping,
    markReadSoon,
    updateFlags,
    addTranslation,
    applyServerMessage,
    markViewOnceOpened,
    dropViewOnceAttachment,
  };
}
