import { useCallback, useEffect, useRef, useState } from 'react';
import { DataError } from '@/services/dataErrors';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import {
  fetchLiveGiftEvents,
  parseLiveGiftEvent,
  sendLiveGiftWithRetry,
} from './api';
import type { LiveGiftEvent } from './types';

const MAX_QUEUED_GIFTS = 6;
/** Yeniden bağlanmada yalnızca taze hediyeler oynatılır; eski akış atlanır. */
const CATCH_UP_MAX_AGE_MS = 20_000;
/** Aynı kişiden aynı hediye bu süre içinde gelirse tek rozette çarpana döner. */
const COMBO_WINDOW_MS = 4_000;

interface UseLiveGiftsOptions {
  liveId: string | null;
  /** PK sürerken rakip odanın canlı kimliği; hediyeler iki odadan da dinlenir. */
  relayLiveId?: string | null;
  /** Yayın sahnesi bağlıysa true; her yeniden bağlanmada senkron tazelenir. */
  connected: boolean;
  /** Kuyruğa düşen her olay sohbet baloncuğuna da yazılır. */
  onGift?: (event: LiveGiftEvent) => void;
}

interface UseLiveGiftsResult {
  current: LiveGiftEvent | null;
  /** Oynayan hediyenin çarpanı: 1 normal, 2+ kombo. */
  combo: number;
  queueLength: number;
  sending: boolean;
  /** Hedef null ise sunucu ödülü ekrandaki yüzler arasında yarı yarıya böler. */
  sendGift: (giftId: string, quantity: number, targetHostId?: string | null) => Promise<LiveGiftEvent>;
  dismiss: () => void;
}

interface QueuedGift {
  event: LiveGiftEvent;
  combo: number;
  /** Kombo penceresini ölçen son eklenme zamanı. */
  at: number;
}

/**
 * Canlı yayında hediye oyunun tek gerçek kaynağı veritabanıdır: satır
 * sunucuda yazılır, gövde Realtime ile odayı izleyen herkese ulaşır.
 * İstemci üretimi paket hiçbir zaman kanıt sayılmaz, bu yüzden çağrıdaki
 * gibi doğrulama turu gerekmez.
 */
export function useLiveGifts({
  liveId,
  relayLiveId = null,
  connected,
  onGift,
}: UseLiveGiftsOptions): UseLiveGiftsResult {
  const [queue, setQueue] = useState<QueuedGift[]>([]);
  const [sending, setSending] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());
  const lastSequenceRef = useRef(0);
  const liveIdRef = useRef(liveId);
  const relayLiveIdRef = useRef(relayLiveId);
  const onGiftRef = useRef(onGift);
  const inFlightRef = useRef<Promise<LiveGiftEvent> | null>(null);
  const inFlightKeyRef = useRef<string | null>(null);

  useEffect(() => {
    onGiftRef.current = onGift;
  }, [onGift]);

  useEffect(() => {
    relayLiveIdRef.current = relayLiveId;
  }, [relayLiveId]);

  useEffect(() => {
    if (liveIdRef.current === liveId) return;
    liveIdRef.current = liveId;
    seenRef.current.clear();
    lastSequenceRef.current = 0;
    setQueue([]);
  }, [liveId]);

  /**
   * Kuyruğa ekler. Aynı göndericinin aynı hediyesi kısa süre içinde tekrar
   * gelirse son kart yenilenmez; çarpan bir artar (TikTok kombosu).
   */
  const enqueue = useCallback((event: LiveGiftEvent) => {
    const now = Date.now();
    setQueue((prev) => {
      const last = prev[prev.length - 1];
      if (
        last &&
        last.event.senderId === event.senderId &&
        last.event.giftId === event.giftId &&
        now - last.at <= COMBO_WINDOW_MS
      ) {
        return [...prev.slice(0, -1), { event: last.event, combo: last.combo + 1, at: now }];
      }
      if (prev.length >= MAX_QUEUED_GIFTS) return prev;
      return [...prev, { event, combo: 1, at: now }];
    });
  }, []);

  const absorb = useCallback(
    (events: LiveGiftEvent[], recentOnly: boolean, local: boolean) => {
      const now = Date.now();
      const fresh: LiveGiftEvent[] = [];
      for (const event of events) {
        if (seenRef.current.has(event.eventId)) continue;
        seenRef.current.add(event.eventId);
        // Yalnızca kendi odanın sırası yakalama imleci için anlamlıdır; PK
        // aynası rakip odanın sırasını taşır, imleci ileri sıçratmamalı.
        if (local) lastSequenceRef.current = Math.max(lastSequenceRef.current, event.serverSequence);
        if (recentOnly) {
          const age = now - Date.parse(event.createdAt);
          if (!Number.isFinite(age) || age > CATCH_UP_MAX_AGE_MS || age < -60_000) continue;
        }
        fresh.push(event);
      }
      if (fresh.length === 0) return;
      for (const event of fresh) {
        enqueue(event);
        onGiftRef.current?.(event);
      }
    },
    [enqueue]
  );

  // Girişte ve yeniden bağlanmada kaçırılan olayları yakala.
  useEffect(() => {
    if (!connected || !liveId) return;
    let cancelled = false;
    void fetchLiveGiftEvents(liveId, lastSequenceRef.current, 30)
      .then((events) => {
        if (!cancelled) absorb(events, true, true);
      })
      .catch(() => {
        // Senkron en iyi çabadır; Realtime akışı sürdürür.
      });
    return () => {
      cancelled = true;
    };
  }, [absorb, connected, liveId]);

  // Realtime: sunucu imzalı olay gövdesi doğrudan oynatılır. PK sürerken
  // ikinci odanın akışı da dinlenir; aynı olay iki kanaldan gelse bile
  // görüldü kümesi tekrarı eler.
  useEffect(() => {
    const rooms = [liveId, relayLiveId].filter(
      (roomId, index, all): roomId is string => !!roomId && all.indexOf(roomId) === index
    );
    if (rooms.length === 0) return undefined;
    const channels = rooms.map((roomId) =>
      supabase
        .channel(realtimeTopic(`live-gifts:${roomId}`))
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'live_gift_events',
            filter: `live_room_id=eq.${roomId}`,
          },
          (payload) => {
            const row = payload.new as Record<string, unknown> | null;
            const event = parseLiveGiftEvent(row?.payload);
            if (!event) return;
            if (event.liveId !== liveIdRef.current && event.liveId !== relayLiveIdRef.current) return;
            absorb([event], false, roomId === liveIdRef.current);
          }
        )
        .subscribe()
    );

    return () => {
      channels.forEach((channel) => void supabase.removeChannel(channel));
    };
  }, [absorb, liveId, relayLiveId]);

  const sendGift = useCallback(
    (giftId: string, quantity: number, targetHostId: string | null = null) => {
      // Hızlı çift dokunuşta iki RPC gitmesin: uçuştaki istek aynen döner.
      // Anahtar hedefi de taşır; aynı hediyeyi diğer yüze göndermek bekler.
      const key = `${giftId}:${quantity}:${targetHostId ?? 'split'}`;
      if (inFlightRef.current && inFlightKeyRef.current === key) return inFlightRef.current;
      setSending(true);
      const request = (async () => {
        if (!liveId) throw new DataError('live.error.ended');
        const event = await sendLiveGiftWithRetry(liveId, giftId, quantity, targetHostId);
        // Kendi hediyem anında görünür; Realtime aynı olayı görünce düşer.
        seenRef.current.add(event.eventId);
        lastSequenceRef.current = Math.max(lastSequenceRef.current, event.serverSequence);
        enqueue(event);
        onGiftRef.current?.(event);
        return event;
      })().finally(() => {
        if (inFlightKeyRef.current === key) {
          inFlightRef.current = null;
          inFlightKeyRef.current = null;
        }
        setSending(false);
      });
      inFlightRef.current = request;
      inFlightKeyRef.current = key;
      return request;
    },
    [enqueue, liveId]
  );

  const dismiss = useCallback(() => {
    setQueue((prev) => prev.slice(1));
  }, []);

  return {
    current: queue[0]?.event ?? null,
    combo: queue[0]?.combo ?? 0,
    queueLength: queue.length,
    sending,
    sendGift,
    dismiss,
  };
}
