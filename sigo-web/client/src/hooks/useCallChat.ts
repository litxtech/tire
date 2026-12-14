import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomEvent, type RemoteParticipant, type Room } from 'livekit-client';
import { translateText } from '@/lib/api';

/** In-call chat travels over the same LiveKit data channel as the mobile app. */
export const CALL_CHAT_TOPIC = 'sigo.callchat';

const MAX_MESSAGES = 80;
const MAX_BODY_LENGTH = 600;

export interface CallChatMessage {
  id: string;
  senderId: string;
  body: string;
  createdAt: string;
  /** Client-side translations for the current call only. */
  translations: Record<string, string>;
  failed: boolean;
  pending: boolean;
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

interface ParsedWire {
  id: string;
  callId: string;
  senderId: string;
  body: string;
  lang: string;
  createdAt: string;
}

function parseWire(raw: unknown): ParsedWire | null {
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

function decodePayload(payload: Uint8Array): string {
  return new TextDecoder().decode(payload);
}

interface UseCallChatOptions {
  callId: string;
  room: Room | null;
  viewerId: string | null;
  /** The viewer's app language; incoming messages are translated into it. */
  language: string;
  /** True while the chat sheet is visible; keeps unread at zero. */
  open: boolean;
  enabled: boolean;
}

export function useCallChat({
  callId,
  room,
  viewerId,
  language,
  open,
  enabled,
}: UseCallChatOptions) {
  const [messages, setMessages] = useState<CallChatMessage[]>([]);
  const [unread, setUnread] = useState(0);
  const [peerLanguage, setPeerLanguage] = useState<string | null>(null);
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());

  const seenRef = useRef<Set<string>>(new Set());
  const attemptedRef = useRef<Set<string>>(new Set());
  const messagesRef = useRef<CallChatMessage[]>([]);
  const openRef = useRef(open);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    openRef.current = open;
    if (open) setUnread(0);
  }, [open]);

  const markRead = useCallback(() => setUnread(0), []);

  const append = useCallback((message: CallChatMessage) => {
    if (seenRef.current.has(message.id)) return;
    seenRef.current.add(message.id);
    setMessages((previous) => [message, ...previous].slice(0, MAX_MESSAGES));
  }, []);

  const translateMessage = useCallback((message: CallChatMessage, target: string | null) => {
    if (!target || !message.body) return;
    const key = `${message.id}:${target}`;
    if (attemptedRef.current.has(key)) return;
    attemptedRef.current.add(key);
    setTranslatingIds((previous) => new Set(previous).add(message.id));
    void translateText(message.body, target)
      .then((translation) => {
        const value = translation.trim();
        if (!value || value === message.body.trim()) return;
        setMessages((previous) =>
          previous.map((item) =>
            item.id === message.id
              ? { ...item, translations: { ...item.translations, [target]: value } }
              : item,
          ),
        );
      })
      .catch(() => undefined)
      .finally(() => {
        setTranslatingIds((previous) => {
          const next = new Set(previous);
          next.delete(message.id);
          return next;
        });
      });
  }, []);

  useEffect(() => {
    if (!room || !enabled) return undefined;

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string,
    ) => {
      if (topic && topic !== CALL_CHAT_TOPIC) return;
      if (!participant) return;
      let parsed: ParsedWire | null = null;
      try {
        parsed = parseWire(JSON.parse(decodePayload(payload)));
      } catch {
        return;
      }
      if (!parsed) return;
      if (parsed.callId !== callId) return;
      if (parsed.senderId !== participant.identity) return;
      if (parsed.senderId === viewerId) return;

      if (parsed.lang) {
        setPeerLanguage(parsed.lang);
        if (parsed.lang !== language) {
          for (const item of messagesRef.current) {
            if (item.senderId === viewerId) translateMessage(item, parsed.lang);
          }
        }
      }

      const message: CallChatMessage = {
        id: parsed.id,
        senderId: parsed.senderId,
        body: parsed.body,
        createdAt: parsed.createdAt,
        translations: {},
        failed: false,
        pending: false,
      };
      append(message);
      translateMessage(message, language);
      if (!openRef.current) setUnread((value) => value + 1);
    };

    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [append, callId, enabled, language, room, translateMessage, viewerId]);

  const publish = useCallback(
    async (id: string, body: string, createdAt: string) => {
      if (!room) throw new Error('not_connected');
      if (!viewerId) throw new Error('not_ready');
      const wire: WireMessage = {
        v: 1,
        id,
        call_id: callId,
        sender_id: viewerId,
        body,
        lang: language,
        created_at: createdAt,
      };
      await room.localParticipant.publishData(
        new TextEncoder().encode(JSON.stringify(wire)),
        { reliable: true, topic: CALL_CHAT_TOPIC },
      );
    },
    [callId, language, room, viewerId],
  );

  const send = useCallback(
    (text: string) => {
      const body = text.trim().slice(0, MAX_BODY_LENGTH);
      if (!body || !viewerId || !enabled) return;
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const createdAt = new Date().toISOString();
      const message: CallChatMessage = {
        id,
        senderId: viewerId,
        body,
        createdAt,
        translations: {},
        failed: false,
        pending: true,
      };
      // Show the bubble immediately; the data packet is published in the background.
      append(message);
      const target = peerLanguage && peerLanguage !== language ? peerLanguage : null;
      if (target) translateMessage(message, target);
      void publish(id, body, createdAt)
        .then(() => {
          setMessages((previous) =>
            previous.map((item) => (item.id === id ? { ...item, pending: false } : item)),
          );
        })
        .catch(() => {
          setMessages((previous) =>
            previous.map((item) =>
              item.id === id ? { ...item, pending: false, failed: true } : item,
            ),
          );
        });
    },
    [append, enabled, language, peerLanguage, publish, translateMessage, viewerId],
  );

  const retry = useCallback(
    (id: string) => {
      const message = messagesRef.current.find((item) => item.id === id);
      if (!message) return;
      setMessages((previous) =>
        previous.map((item) =>
          item.id === id ? { ...item, failed: false, pending: true } : item,
        ),
      );
      void publish(message.id, message.body, message.createdAt)
        .then(() => {
          setMessages((previous) =>
            previous.map((item) => (item.id === id ? { ...item, pending: false } : item)),
          );
        })
        .catch(() => {
          setMessages((previous) =>
            previous.map((item) =>
              item.id === id ? { ...item, pending: false, failed: true } : item,
            ),
          );
        });
    },
    [publish],
  );

  return {
    messages,
    unread,
    peerLanguage,
    translatingIds,
    send,
    retry,
    markRead,
  };
}
