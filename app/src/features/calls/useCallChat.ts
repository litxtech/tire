import * as Crypto from 'expo-crypto';
import { ConnectionState, RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CallGiftEvent } from '@/features/gifts/types';
import { bytesToUtf8, utf8ToBytes } from '@/features/gifts/encoding';
import { translateText } from '@/features/messages/api';
import { logCallChatMessage } from './api';

/** Görüşme içi sohbet paketleri hediye kanalından ayrı bir konuyla taşınır. */
export const CALL_CHAT_TOPIC = 'sigo.callchat';

const MAX_MESSAGES = 80;
const MAX_BODY_LENGTH = 600;
// Sohbet kartı kapalıyken gelen mesajın videoda baloncuk olarak kalma süresi
// (CallChatOverlay'deki soluklaşma süresiyle aynı olmalı).
const PEEK_DURATION_MS = 3600;

export interface CallChatMessage {
  id: string;
  kind: 'text' | 'gift';
  senderId: string;
  body: string;
  createdAt: string;
  gift: CallGiftEvent | null;
  /** İstemcide tutulur; görüşme bitince kaybolur (kalıcı mesaj değildir). */
  translations: Record<string, string>;
  failed: boolean;
}

interface WireMessage {
  v?: unknown;
  id?: unknown;
  call_id?: unknown;
  sender_id?: unknown;
  body?: unknown;
  lang?: unknown;
  created_at?: unknown;
}

interface UseCallChatOptions {
  callId: string | null;
  room: Room | null;
  viewerId: string | null;
  /** Görüntüleyenin uygulama dili; gelen mesajlar bu dile çevrilir. */
  language: string;
  /** Sohbet paneli açık mı? Kapalıyken gelen mesajlar rozet sayacını artırır. */
  open: boolean;
  /**
   * Mesajlar çağrı denetim kaydına (`log_call_chat_message`) yazılsın mı?
   * Görüşmelerde açık; çağrı kimliği olmayan sesli odalarda kapatılır.
   */
  audit?: boolean;
}

interface UseCallChatResult {
  messages: CallChatMessage[];
  unread: number;
  /** Sohbet kapalıyken gelen son mesajın kimliği; kısa süre sonra temizlenir. */
  peekId: string | null;
  peerLanguage: string | null;
  translatingIds: Set<string>;
  send: (text: string) => void;
  retry: (id: string) => void;
  appendGift: (event: CallGiftEvent) => void;
  markRead: () => void;
}

function parseWire(raw: unknown): {
  id: string;
  callId: string;
  senderId: string;
  body: string;
  lang: string;
  createdAt: string;
} | null {
  if (!raw || typeof raw !== 'object') return null;
  const wire = raw as WireMessage;
  const id = typeof wire.id === 'string' ? wire.id : '';
  const callId = typeof wire.call_id === 'string' ? wire.call_id : '';
  const senderId = typeof wire.sender_id === 'string' ? wire.sender_id : '';
  const body = typeof wire.body === 'string' ? wire.body.trim() : '';
  if (!id || !callId || !senderId || !body) return null;
  return {
    id,
    callId,
    senderId,
    body: body.slice(0, MAX_BODY_LENGTH),
    lang: typeof wire.lang === 'string' ? wire.lang.toLowerCase() : '',
    createdAt: typeof wire.created_at === 'string' ? wire.created_at : new Date().toISOString(),
  };
}

/**
 * Görüşmeye özel, kalıcı olmayan sohbet.
 *
 * Normal sohbetten tamamen ayrıdır: mesajlar veritabanına yazılmaz, yalnızca
 * LiveKit Data Channel üzerinden taşınır ve her yeni çağrıda (bileşen çağrı
 * kimliğiyle yeniden bağlandığı için) sıfırdan başlar. Böylece geçmiş
 * yazışmalar görüşme sohbetine sızmaz.
 */
export function useCallChat({
  callId,
  room,
  viewerId,
  language,
  open,
  audit = true,
}: UseCallChatOptions): UseCallChatResult {
  const [messages, setMessages] = useState<CallChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [peekId, setPeekId] = useState<string | null>(null);
  const [peerLanguage, setPeerLanguage] = useState<string | null>(null);
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());

  const seenRef = useRef<Set<string>>(new Set());
  const attemptedRef = useRef<Set<string>>(new Set());
  const callIdRef = useRef(callId);
  const openRef = useRef(open);
  const auditRef = useRef(audit);
  const peekTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<CallChatMessage[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    auditRef.current = audit;
  }, [audit]);

  const markRead = useCallback(() => {
    setUnread(0);
    // Kart açılınca mesaj listede görünür; bekleyen baloncuk/timer temizlenir.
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

  const append = useCallback((message: CallChatMessage) => {
    if (seenRef.current.has(message.id)) return;
    seenRef.current.add(message.id);
    setMessages((prev) => [message, ...prev].slice(0, MAX_MESSAGES));
  }, []);

  /** Çeviriyi yalnızca isteğe bağlı olarak başlatır; sonuç oturum içinde tutulur. */
  const translateMessage = useCallback((message: CallChatMessage, target: string | null) => {
    if (!target || message.kind !== 'text' || !message.body) return;
    const key = `${message.id}:${target}`;
    if (attemptedRef.current.has(key)) return;
    attemptedRef.current.add(key);
    const runCallId = callIdRef.current;
    setTranslatingIds((prev) => new Set(prev).add(message.id));
    void translateText(message.body, target)
      .then((translation) => {
        if (callIdRef.current !== runCallId) return;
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
        if (callIdRef.current !== runCallId) return;
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });
      });
  }, []);

  // Gelen metin paketleri: yalnızca odadaki karşı taraf ve aynı çağrı kabul edilir.
  useEffect(() => {
    if (!room || !callId) return;

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic && topic !== CALL_CHAT_TOPIC) return;
      if (!participant) return;
      let parsed: ReturnType<typeof parseWire> = null;
      try {
        parsed = parseWire(JSON.parse(bytesToUtf8(payload)));
      } catch {
        return;
      }
      if (!parsed) return;
      if (parsed.callId !== callIdRef.current) return;
      if (parsed.senderId !== participant.identity) return;
      if (parsed.senderId === viewerId) return;

      if (parsed.lang) {
        setPeerLanguage(parsed.lang);
        // Karşı tarafın dili öğrenilince daha önce gönderdiklerimiz de
        // onun dilinde çevrilebilir hale gelir.
        if (parsed.lang !== language) {
          for (const item of messagesRef.current) {
            if (item.kind === 'text' && item.senderId === viewerId) {
              translateMessage(item, parsed.lang);
            }
          }
        }
      }

      const message: CallChatMessage = {
        id: parsed.id,
        kind: 'text',
        senderId: parsed.senderId,
        body: parsed.body,
        createdAt: parsed.createdAt,
        gift: null,
        translations: {},
        failed: false,
      };
      append(message);
      translateMessage(message, language);
      // Karşı taraf eski sürümdeyse bile metin denetim kaydına düşsün diye
      // alınan mesaj da bildirilir; sunucu aynı kimliği ikinci kez yazmaz.
      if (auditRef.current) {
        logCallChatMessage(callId, message.id, message.senderId, message.body);
      }
      if (!openRef.current) {
        setUnread((value) => value + 1);
        // Sohbet kartı kapalıyken gelen mesaj videoda kısa süreli bir baloncuk
        // olarak belirir; süre dolunca kaybolur, kart açıksa listede zaten var.
        setPeekId(message.id);
        if (peekTimerRef.current) clearTimeout(peekTimerRef.current);
        peekTimerRef.current = setTimeout(() => {
          peekTimerRef.current = null;
          setPeekId((current) => (current === message.id ? null : current));
        }, PEEK_DURATION_MS);
      }
    };

    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [append, callId, language, room, translateMessage, viewerId]);

  const publish = useCallback(
    async (id: string, body: string, createdAt: string) => {
      if (!room || room.state !== ConnectionState.Connected) throw new Error('not_connected');
      if (!callId || !viewerId) throw new Error('not_ready');
      const payload: WireMessage = {
        v: 1,
        id,
        call_id: callId,
        sender_id: viewerId,
        body,
        lang: language,
        created_at: createdAt,
      };
      await room.localParticipant.publishData(utf8ToBytes(JSON.stringify(payload)), {
        reliable: true,
        topic: CALL_CHAT_TOPIC,
      });
    },
    [callId, language, room, viewerId]
  );

  const send = useCallback(
    (text: string) => {
      const body = text.trim().slice(0, MAX_BODY_LENGTH);
      if (!body || !callId || !viewerId) return;
      const id = Crypto.randomUUID();
      const createdAt = new Date().toISOString();
      const message: CallChatMessage = {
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
      // Platform dışı davet denetimi: sunucuya arka planda bildirilir, görüşme
      // akışını beklemez ve hata olsa bile gönderimi etkilemez.
      if (auditRef.current) {
        logCallChatMessage(callId, id, viewerId, body);
      }
      const target = peerLanguage && peerLanguage !== language ? peerLanguage : null;
      translateMessage(message, target);
      void publish(id, body, createdAt).catch(() => {
        setMessages((prev) =>
          prev.map((item) => (item.id === id ? { ...item, failed: true } : item))
        );
      });
    },
    [append, callId, language, peerLanguage, publish, translateMessage, viewerId]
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

  /** Doğrulanmış hediye olayı sohbete aynı listede düşer. */
  const appendGift = useCallback(
    (event: CallGiftEvent) => {
      if (event.callId !== callIdRef.current) return;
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
    [append]
  );

  return {
    messages,
    unread,
    peekId,
    peerLanguage,
    translatingIds,
    send,
    retry,
    appendGift,
    markRead,
  };
}
