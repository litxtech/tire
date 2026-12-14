import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ConnectionState,
  RoomEvent,
  type RemoteParticipant,
  type Room,
} from 'livekit-client';
import { DataError } from '@/services/dataErrors';
import {
  fetchCallGiftEvents,
  GIFT_DATA_TOPIC,
  giftEventToWire,
  mapGiftEvent,
  sendCallGiftWithRetry,
} from './api';
import { bytesToUtf8, utf8ToBytes } from './encoding';
import type { CallGiftEvent } from './types';

const MAX_QUEUED_GIFTS = 6;
/** Yeniden bağlanmada yalnızca taze hediyeler oynatılır; eski akış atlanır. */
const CATCH_UP_MAX_AGE_MS = 20_000;

interface UseCallGiftsOptions {
  callId: string | null;
  room: Room | null;
  /** LiveKit oda yayını hazır olduğunda true; her yeniden bağlanmada tekrar çalışır. */
  connected: boolean;
}

interface UseCallGiftsResult {
  current: CallGiftEvent | null;
  queueLength: number;
  sendGift: (giftId: string, quantity: number) => Promise<CallGiftEvent>;
  dismiss: () => void;
}

/**
 * Çağrı içi hediyelerin tek gerçek kaynağı sunucudur. İstemci, Data Channel
 * paketini oynatmadan önce `get_call_gift_events` ile teyit eder; paket
 * sahte/tekrarlıysa sessizce düşer. Böylece koordinatör olmadan iki taraf
 * aynı olayı aynı sırayla görür.
 */
export function useCallGifts({
  callId,
  room,
  connected,
}: UseCallGiftsOptions): UseCallGiftsResult {
  const [queue, setQueue] = useState<CallGiftEvent[]>([]);
  const seenRef = useRef<Set<string>>(new Set());
  const lastSequenceRef = useRef(0);
  const callIdRef = useRef(callId);
  const inFlightRef = useRef<Promise<CallGiftEvent> | null>(null);

  useEffect(() => {
    if (callIdRef.current === callId) return;
    callIdRef.current = callId;
    seenRef.current.clear();
    lastSequenceRef.current = 0;
    setQueue([]);
  }, [callId]);

  const absorb = useCallback((events: CallGiftEvent[], recentOnly: boolean) => {
    const now = Date.now();
    const fresh: CallGiftEvent[] = [];
    for (const event of events) {
      if (seenRef.current.has(event.eventId)) continue;
      seenRef.current.add(event.eventId);
      lastSequenceRef.current = Math.max(lastSequenceRef.current, event.serverSequence);
      if (recentOnly) {
        const age = now - Date.parse(event.createdAt);
        if (!Number.isFinite(age) || age > CATCH_UP_MAX_AGE_MS || age < -60_000) continue;
      }
      fresh.push(event);
    }
    if (fresh.length === 0) return;
    setQueue((prev) =>
      prev.length >= MAX_QUEUED_GIFTS ? prev : [...prev, ...fresh].slice(0, MAX_QUEUED_GIFTS)
    );
  }, []);

  // Girişte ve yeniden bağlanmada kaçırılan olayları yakala.
  useEffect(() => {
    if (!connected || !callId) return;
    let cancelled = false;
    const catchUp = async () => {
      try {
        const events = await fetchCallGiftEvents(callId, lastSequenceRef.current, 50);
        if (!cancelled) absorb(events, true);
      } catch {
        // Senkron en iyi çabadır; canlı paketler akışı sürdürür.
      }
    };
    void catchUp();
    return () => {
      cancelled = true;
    };
  }, [absorb, callId, connected]);

  // Data Channel: yalnızca doğrulanmış olaylar kuyruğa girer.
  useEffect(() => {
    if (!room || !callId) return;

    const verify = async (event: CallGiftEvent) => {
      // Tam olarak bu olayın sırasını sor: 50'den fazla hediyeli uzun
      // çağrılarda eski pencereye düşüp doğrulamanın kaçmasını engeller.
      const after = Math.max(0, event.serverSequence - 1);
      try {
        const events = await fetchCallGiftEvents(callId, after, 50);
        const confirmed = events.some((row) => row.eventId === event.eventId);
        if (!confirmed) return;
        absorb(events, true);
      } catch {
        // Doğrulanamayan paket oynatılmaz.
      }
    };

    const onData = (
      payload: Uint8Array,
      participant?: RemoteParticipant,
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic && topic !== GIFT_DATA_TOPIC) return;
      if (!participant) return;
      try {
        const parsed = mapGiftEvent(JSON.parse(bytesToUtf8(payload)));
        if (!parsed) return;
        if (parsed.callId !== callId) return;
        if (parsed.senderId !== participant.identity) return;
        void verify(parsed);
      } catch {
        // Bozuk paket yok sayılır.
      }
    };

    room.on(RoomEvent.DataReceived, onData);
    return () => {
      room.off(RoomEvent.DataReceived, onData);
    };
  }, [absorb, callId, room]);

  const sendGift = useCallback(
    (giftId: string, quantity: number) => {
      // Hızlı çift dokunuşta iki RPC gitmesin: uçuştaki istek aynen döner.
      if (inFlightRef.current) return inFlightRef.current;
      const request = (async () => {
        if (!callId) throw new DataError('gifts.error.callEnded');
        const event = await sendCallGiftWithRetry(callId, giftId, quantity);

        // Kendi hediyem anında görünür; Data Channel yayını en iyi çabadır.
        seenRef.current.add(event.eventId);
        lastSequenceRef.current = Math.max(lastSequenceRef.current, event.serverSequence);
        setQueue((prev) =>
          prev.length >= MAX_QUEUED_GIFTS ? prev : [...prev, event].slice(0, MAX_QUEUED_GIFTS)
        );

        if (room && room.state === ConnectionState.Connected) {
          const payload = utf8ToBytes(JSON.stringify(giftEventToWire(event)));
          try {
            await room.localParticipant.publishData(payload, {
              reliable: true,
              topic: GIFT_DATA_TOPIC,
            });
          } catch {
            // Yayın düşse de karşı taraf yeniden bağlandığında senkrondan alır.
          }
        }

        return event;
      })().finally(() => {
        inFlightRef.current = null;
      });
      inFlightRef.current = request;
      return request;
    },
    [callId, room]
  );

  const dismiss = useCallback(() => {
    setQueue((prev) => prev.slice(1));
  }, []);

  return {
    current: queue[0] ?? null,
    queueLength: queue.length,
    sendGift,
    dismiss,
  };
}
