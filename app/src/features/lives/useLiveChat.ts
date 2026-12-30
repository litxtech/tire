import * as Crypto from 'expo-crypto';
import { ConnectionState, RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { bytesToUtf8, utf8ToBytes } from '@/features/gifts/encoding';
import { translateText } from '@/features/messages/api';
import { LIVE_CHAT_TOPIC, LIVE_WIRE_VERSION } from './api';
import type { LiveGiftEvent } from './types';

const MAX_MESSAGES = 120;
const MAX_BODY_LENGTH = 400;
// Odakta yüzlerce kişi yazabilir; aynı kişiden gelen balonlar arasında eşik.
const MIN_SEND_INTERVAL_MS = 700;
// Sohbet kartı kapalıyken gelen mesajın videoda baloncuk olarak kalma süresi
// (LiveChatOverlay'deki soluklaşma süresiyle aynı olmalı).
const PEEK_DURATION_MS = 3600;
// Sohbet kartı açılınca çevirisi istenen en yeni mesaj sayısı; kart zaten
// yalnızca son 40 balonu çizer. Kapalıyken gelen her mesaj için çeviri
// çağırmak (mesaj × izleyici) ciddi sunucu maliyeti ve cihaz yükü demekti.
const MAX_TRANSLATE_VISIBLE = 40;

/** İki dil etiketi aynı dili mi işaret ediyor (tr / tr-TR gibi)? */
function sameLanguage(a: string, b: string): boolean {
  const left = a.trim().toLowerCase().slice(0, 2);
  const right = b.trim().toLowerCase().slice(0, 2);
  return !!left && left === right;
}

export interface LiveChatProfile {
  name: string;
  avatarUrl: string | null;
}

export interface LiveChatMessage {
  id: string;
  kind: 'text' | 'gift';
  senderId: string;
  body: string;
  createdAt: string;
  gift: LiveGiftEvent | null;
  /** Yalnızca oturum boyunca tutulur; yayın kapanınca kaybolur. */
  translations: Record<string, string>;
  failed: boolean;
}

interface WireMessage {
  v?: unknown;
  id?: unknown;
  live_id?: unknown;
  sender_id?: unknown;
  sender_name?: unknown;
  sender_avatar?: unknown;
  body?: unknown;
  lang?: unknown;
  created_at?: unknown;
}

interface UseLiveChatOptions {
  liveId: string | null;
  room: Room | null;
  /** PK sürerken rakip odaya açılan ikinci izleyici bağlantısı. */
  relayRoom?: Room | null;
  /** Rakip odanın canlı kimliği; sohbet çifti bu kimlikle eşleşir. */
  relayLiveId?: string | null;
  viewerId: string | null;
  viewerName: string;
  viewerAvatarUrl: string | null;
  /** Görüntüleyenin uygulama dili; gelen mesajlar bu dile çevrilir. */
  language: string;
  /** Sohbet kartı açık mı? Kapalıyken gelen mesajlar rozet sayacını artırır. */
  open: boolean;
}

type UseLiveChatResult = {
  messages: LiveChatMessage[];
  profiles: Record<string, LiveChatProfile>;
  unread: number;
  /** Sohbet kapalıyken gelen son mesajın kimliği; kısa süre sonra temizlenir. */
  peekId: string | null;
  translatingIds: Set<string>;
  send: (text: string) => void;
  retry: (id: string) => void;
  appendGift: (event: LiveGiftEvent) => void;
  markRead: () => void;
};

function parseWire(raw: unknown): {
  id: string;
  liveId: string;
  senderId: string;
  senderName: string;
  senderAvatar: string | null;
  body: string;
  lang: string;
  createdAt: string;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const wire = raw as WireMessage;
  if (Number(wire.v ?? LIVE_WIRE_VERSION) !== LIVE_WIRE_VERSION) return null;
  const id = typeof wire.id === 'string' ? wire.id : '';
  const liveId = typeof wire.live_id === 'string' ? wire.live_id : '';
  const senderId = typeof wire.sender_id === 'string' ? wire.sender_id : '';
  const body = typeof wire.body === 'string' ? wire.body.trim() : '';
  if (!id || !liveId || !senderId || !body) return null;
  return {
    id,
    liveId,
    senderId,
    senderName:
      typeof wire.sender_name === 'string' && wire.sender_name.trim()
        ? wire.sender_name.trim().slice(0, 40)
        : 'SIGO',
    senderAvatar: typeof wire.sender_avatar === 'string' && wire.sender_avatar ? wire.sender_avatar : null,
    body: body.slice(0, MAX_BODY_LENGTH),
    lang: typeof wire.lang === 'string' ? wire.lang.toLowerCase() : '',
    createdAt: typeof wire.created_at === 'string' ? wire.created_at : new Date().toISOString(),
  };
}

/**
 * Yayına özel, kalıcı olmayan sohbet. Baloncuklar, girintiler ve çeviri
 * davranışı görüntülü görüşme sohbetiyle birebir aynıdır; tek fark çok
 * göndericilidir: her balon yazarının avatarı ve adıyla gelir.
 */
export function useLiveChat({
  liveId,
  room,
  relayRoom = null,
  relayLiveId = null,
  viewerId,
  viewerName,
  viewerAvatarUrl,
  language,
  open,
}: UseLiveChatOptions): UseLiveChatResult {
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [profiles, setProfiles] = useState<Record<string, LiveChatProfile>>({});
  const [unread, setUnread] = useState(0);
  const [peekId, setPeekId] = useState<string | null>(null);
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());

  const seenRef = useRef<Set<string>>(new Set());
  const attemptedRef = useRef<Set<string>>(new Set());
  const liveIdRef = useRef(liveId);
  const relayLiveIdRef = useRef(relayLiveId);
  const openRef = useRef(open);
  const lastSentRef = useRef(0);
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<LiveChatMessage[]>([]);
  /** Mesajın gönderildiği dil; aynı dildeki balon boşuna çevrilmez. */
  const langByIdRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    liveIdRef.current = liveId;
  }, [liveId]);

  useEffect(() => {
    relayLiveIdRef.current = relayLiveId;
  }, [relayLiveId]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const markRead = useCallback(() => {
    setUnread(0);
    setPeekId(null);
    if (peekTimerRef.current) {
      clearTimeout(peekTimerRef.current);
      peekTimerRef.current = null;
    }
  }, []);

  useEffect(
    () => () => {
      if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
    },
    []
  );

  const rememberProfile = useCallback((senderId: string, name: string, avatarUrl: string | null) => {
    setProfiles((prev) =>
      prev[senderId]?.name === name && prev[senderId]?.avatarUrl === avatarUrl
        ? prev
        : { ...prev, [senderId]: { name, avatarUrl } }
    );
  }, []);

  const append = useCallback((message: LiveChatMessage): boolean => {
    if (seenRef.current.has(message.id)) return false;
    seenRef.current.add(message.id);
    setMessages((prev) => [message, ...prev].slice(0, MAX_MESSAGES));
    return true;
  }, []);

  /** Çeviriyi yalnızca isteğe bağlı olarak başlatır; sonuç oturum içinde tutulur. */
  const translateMessage = useCallback((message: LiveChatMessage, target: string | null) => {
    if (!target || message.kind !== 'text' || !message.body) return;
    const key = `${message.id}:${target}`;
    if (attemptedRef.current.has(key)) return;
    attemptedRef.current.add(key);
    const runLiveId = liveIdRef.current;
    setTranslatingIds((prev) => new Set(prev).add(message.id));
    void translateText(message.body, target)
      .then((translation) => {
        if (liveIdRef.current !== runLiveId) return;
        const value = translation.trim();
        if (!value || value === message.body.trim()) return;
        setMessages((prev) =>
          prev.map((item) =>
            item.id === message.id
              ? { ...item, translations: { ...item.translations, [target]: value } }
              : item
          )
        );
      })
      .catch(() => undefined)
      .finally(() => {
        if (liveIdRef.current !== runLiveId) return;
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });
      });
  }, []);

  // Kart açıldığında görünen son balonların çevirisi tamamlanır; kapalıyken
  // biriken çeviriler tek seferde istenir (daha önce denenenler atlanır).
  useEffect(() => {
    if (!open) return undefined;
    const recent = messagesRef.current.slice(0, MAX_TRANSLATE_VISIBLE);
    for (const message of recent) {
      if (message.kind !== 'text' || message.senderId === viewerId) continue;
      const senderLang = langByIdRef.current.get(message.id) ?? '';
      if (sameLanguage(senderLang, language)) continue;
      translateMessage(message, language);
    }
    return undefined;
  }, [language, open, translateMessage, viewerId]);

  // Ortak alım: aynı yayına ve gerçekten odadaki bir katılımcıya ait olmayan
  // paketler sessizce düşer. PK'da hem kendi odamız hem rakip oda dinlenir;
  // her iki odanın sohbeti tek listede birleşir.
  const receive = useCallback(
    (parsed: NonNullable<ReturnType<typeof parseWire>>, identity: string) => {
      if (parsed.senderId !== identity) return;
      if (parsed.senderId === viewerId) return;
      rememberProfile(parsed.senderId, parsed.senderName, parsed.senderAvatar);
      const message: LiveChatMessage = {
        id: parsed.id,
        kind: 'text',
        senderId: parsed.senderId,
        body: parsed.body,
        createdAt: parsed.createdAt,
        gift: null,
        translations: {},
        failed: false,
      };
      langByIdRef.current.set(message.id, parsed.lang);
      const added = append(message);
      // Çeviri yalnızca sohbet kartı açıkken ve farklı dildeki mesaj için
      // istenir; kapalı kartta gösterilmeyen çeviri için çağrı atılmaz.
      if (openRef.current) {
        translateMessage(message, sameLanguage(parsed.lang, language) ? null : language);
      }
      if (added && !openRef.current) {
        setUnread((value) => value + 1);
        setPeekId(message.id);
        if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
        peekTimerRef.current = setTimeout(() => {
          peekTimerRef.current = null;
          setPeekId((current) => (current === message.id ? null : current));
        }, PEEK_DURATION_MS);
      }
    },
    [append, language, rememberProfile, translateMessage, viewerId]
  );

  useEffect(() => {
    if (!room || !liveId) return;

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic && topic !== LIVE_CHAT_TOPIC) return;
      if (!participant) return;
      let parsed: ReturnType<typeof parseWire> = null;
      try {
        parsed = parseWire(JSON.parse(bytesToUtf8(payload)));
      } catch {
        return;
      }
      if (!parsed || parsed.liveId !== liveIdRef.current) return;
      receive(parsed, participant.identity);
    };

    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [liveId, receive, room]);

  // PK eşi: rakip odadaki herkesin sohbeti de aynı listeye düşer. Gönderim
  // yine kendi odamıza yapılır; bu bağlantı yalnızca dinler.
  useEffect(() => {
    if (!relayRoom || !relayLiveId || relayRoom === room) return;

    const onRelayData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic && topic !== LIVE_CHAT_TOPIC) return;
      if (!participant) return;
      let parsed: ReturnType<typeof parseWire> = null;
      try {
        parsed = parseWire(JSON.parse(bytesToUtf8(payload)));
      } catch {
        return;
      }
      if (!parsed || parsed.liveId !== relayLiveIdRef.current) return;
      receive(parsed, participant.identity);
    };

    relayRoom.on(RoomEvent.DataReceived, onRelayData);
    return () => {
      relayRoom.off(RoomEvent.DataReceived, onRelayData);
    };
  }, [receive, relayLiveId, relayRoom, room]);

  const publish = useCallback(
    async (id: string, body: string, createdAt: string) => {
      if (!room || room.state !== ConnectionState.Connected) throw new Error('not_connected');
      if (!liveId || !viewerId) throw new Error('not_ready');
      const payload: WireMessage = {
        v: LIVE_WIRE_VERSION,
        id,
        live_id: liveId,
        sender_id: viewerId,
        sender_name: viewerName,
        sender_avatar: viewerAvatarUrl,
        body,
        lang: language,
        created_at: createdAt,
      };
      await room.localParticipant.publishData(utf8ToBytes(JSON.stringify(payload)), {
        reliable: true,
        topic: LIVE_CHAT_TOPIC,
      });
    },
    [language, liveId, room, viewerAvatarUrl, viewerId, viewerName]
  );

  const send = useCallback(
    (text: string) => {
      const body = text.trim().slice(0, MAX_BODY_LENGTH);
      if (!body || !liveId || !viewerId) return;
      const now = Date.now();
      if (now - lastSentRef.current < MIN_SEND_INTERVAL_MS) return;
      lastSentRef.current = now;
      const id = Crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const message: LiveChatMessage = {
        id,
        kind: 'text',
        senderId: viewerId,
        body,
        createdAt,
        gift: null,
        translations: {},
        failed: false,
      };
      // Kendi mesajım hemen görünür; Data Channel gönderimi arka planda yapılır.
      append(message);
      void publish(id, body, createdAt).catch(() => {
        setMessages((prev) =>
          prev.map((item) => (item.id === id ? { ...item, failed: true } : item))
        );
      });
    },
    [append, liveId, publish, viewerId]
  );

  const retry = useCallback(
    (id: string) => {
      const message = messagesRef.current.find((item) => item.id === id);
      if (!message || message.kind !== 'text') return;
      setMessages((prev) =>
        prev.map((item) => (item.id === id ? { ...item, failed: false } : item))
      );
      void publish(message.id, message.body, message.createdAt).catch(() => {
        setMessages((prev) =>
          prev.map((item) => (item.id === id ? { ...item, failed: true } : item))
        );
      });
    },
    [publish]
  );

  /** Sunucudan doğrulanmış hediye olayı sohbete aynı listede düşer. */
  const appendGift = useCallback(
    (event: LiveGiftEvent) => {
      // PK aynası rakip odanın kimliğiyle gelebilir; ikisi de aynı sohbete yazılır.
      if (event.liveId !== liveIdRef.current && event.liveId !== relayLiveIdRef.current) return;
      rememberProfile(event.senderId, event.senderDisplayName, null);
      append({
        id: `gift:${event.eventId}`,
        kind: 'gift',
        senderId: event.senderId,
        body: '',
        createdAt: event.createdAt,
        gift: event,
        translations: {},
        failed: false,
      });
    },
    [append, rememberProfile]
  );

  return {
    messages,
    profiles,
    unread,
    peekId,
    translatingIds,
    send,
    retry,
    appendGift,
    markRead,
  };
}
