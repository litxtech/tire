import { useCallback, useEffect, useRef, useState } from 'react';
import { translateText } from '@/features/messages/api';
import { getTicketTranslations, putTicketTranslation, type SupportMessage } from './api';

/**
 * Çeviriler sunucuda da saklanır; ayrıca oturum içinde burada tutulur ki
 * migration henüz uygulanmamışken ya da yazma başarısızken ekranı kapatıp
 * açmak aynı çevirileri yeniden istemesin.
 */
const memoryCache = new Map<string, string>();
const MEMORY_LIMIT = 400;

function cacheKey(messageId: string, language: string): string {
  return `${messageId}:${language}`;
}

function remember(messageId: string, language: string, body: string) {
  const key = cacheKey(messageId, language);
  if (memoryCache.size >= MEMORY_LIMIT) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  memoryCache.set(key, body);
}

/** Bu oturumda, bu dilde birikmiş tüm hazır çeviriler. */
function cachedFor(language: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, body] of memoryCache) {
    const split = key.lastIndexOf(':');
    if (split <= 0 || key.slice(split + 1) !== language) continue;
    out[key.slice(0, split)] = body;
  }
  return out;
}

const EMPTY: Record<string, string> = {};

interface UseTicketTranslationsOptions {
  ticketId: string;
  messages: SupportMessage[];
  /** Görüntüleyenin hesap/uygulama dili. */
  language: string;
  /** Açılışta en yeni kaç yönetici balonu çevrilsin? */
  initialLimit?: number;
  enabled?: boolean;
}

const CONCURRENCY = 2;

function latestTimestamp(messages: SupportMessage[]): string {
  return messages.reduce<string>(
    (latest, message) => (message.createdAt > latest ? message.createdAt : latest),
    ''
  );
}

/**
 * Destek talebi balonlarını, uygulamadaki sohbet çevirisiyle aynı davranışla
 * otomatik çevirir: buton yok, yöneticinin yazdığı mesajlar kullanıcının hesap
 * diline çevrilir ve sonuç balonun içinde gösterilir.
 *
 * - Açılışta yalnızca en yeni `initialLimit` balon çevrilir; daha eskiler
 *   gereksiz çeviri isteği oluşmasın diye otomatik çevrilmez.
 * - Açılıştan sonra gelen taze yanıtlar her zaman çevrilir.
 * - Hata sessizdir: orijinal metin okunmaya devam eder ve aynı balon tekrar
 *   tekrar denenmez.
 *
 * `messages` kronolojik (eski → yeni) sıralı gelmelidir; get_my_support_ticket
 * öyle döner.
 */
export function useTicketTranslations({
  ticketId,
  messages,
  language,
  initialLimit = 12,
  enabled = true,
}: UseTicketTranslationsOptions) {
  // slot: talep + dili birlikte taşır; değişince eski çeviriler kendiliğinden
  // görünmez olur (efekt içinde state temizlemeye gerek kalmaz).
  const slot = `${ticketId}|${language}`;
  const [store, setStore] = useState<{ slot: string; map: Record<string, string> }>({
    slot: '',
    map: EMPTY,
  });
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());
  const queueRef = useRef<SupportMessage[]>([]);
  const queuedRef = useRef(new Set<string>());
  const attemptedRef = useRef(new Set<string>());
  const drainingRef = useRef(false);
  const seededRef = useRef(false);
  const baselineRef = useRef<string | null>(null);
  const contextRef = useRef<{ ticketId: string; language: string } | null>(null);

  const translations = store.slot === slot ? store.map : EMPTY;

  const merge = useCallback((target: string, incoming: Record<string, string>) => {
    if (Object.keys(incoming).length === 0) return;
    setStore((prev) => ({
      slot: target,
      map: { ...(prev.slot === target ? prev.map : EMPTY), ...incoming },
    }));
  }, []);

  // Talep veya dil değişince "açılış" sınırı ve deneme kayıtları sıfırlanır.
  useEffect(() => {
    const current = contextRef.current;
    if (current?.ticketId === ticketId && current.language === language) return;
    contextRef.current = { ticketId, language };
    seededRef.current = false;
    baselineRef.current = null;
    attemptedRef.current = new Set();
    queuedRef.current = new Set();
    queueRef.current = [];
  }, [ticketId, language]);

  // Hazır çeviriler: önce oturum belleği, sonra sunucu önbelleği.
  useEffect(() => {
    if (!enabled || !language) return;
    let alive = true;
    void (async () => {
      merge(slot, cachedFor(language));
      try {
        const cached = await getTicketTranslations(ticketId, language);
        if (!alive) return;
        for (const [id, body] of Object.entries(cached)) remember(id, language, body);
        merge(slot, cached);
      } catch {
        // Sunucu önbelleği yoksa (migration henüz uygulanmamış) çeviri yine yapılır.
      }
    })();
    return () => {
      alive = false;
    };
  }, [ticketId, language, enabled, slot, merge]);

  const processEntry = useCallback(
    async (message: SupportMessage, target: string, targetSlot: string) => {
      setTranslatingIds((prev) => new Set(prev).add(message.id));
      try {
        const translation = await translateText(message.body ?? '', target);
        remember(message.id, target, translation);
        merge(targetSlot, { [message.id]: translation });
        attemptedRef.current.add(cacheKey(message.id, target));
        await putTicketTranslation(message.id, target, translation).catch(() => {
          // Kalıcı yazılamazsa çeviri yalnızca bu oturumda geçerli olur.
        });
      } catch {
        attemptedRef.current.add(cacheKey(message.id, target));
      } finally {
        queuedRef.current.delete(cacheKey(message.id, target));
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });
      }
    },
    [merge]
  );

  const drain = useCallback(() => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    void (async () => {
      try {
        const target = contextRef.current?.language ?? '';
        const targetSlot = `${contextRef.current?.ticketId ?? ''}|${target}`;
        while (queueRef.current.length > 0) {
          const batch = queueRef.current.splice(0, CONCURRENCY);
          await Promise.all(batch.map((message) => processEntry(message, target, targetSlot)));
        }
      } finally {
        drainingRef.current = false;
        if (queueRef.current.length > 0) drain();
      }
    })();
  }, [processEntry]);

  useEffect(() => {
    if (!enabled || !language) return;

    const pending = messages.filter(
      (message) =>
        message.authorRole === 'admin' &&
        !message.deletedForAll &&
        message.body.trim().length > 0 &&
        !translations[message.id]
    );
    if (pending.length === 0) return;

    let targets: SupportMessage[];
    if (!seededRef.current) {
      targets = pending.slice(-initialLimit);
      // Açılıştaki en yeni sunucu zamanını sınır al; sonra gelen taze yanıtlar
      // (cihaz saati kaymasından etkilenmeden) bu sınırın ilerisinde olur.
      baselineRef.current = latestTimestamp(messages);
      seededRef.current = true;
    } else {
      const baseline = baselineRef.current ?? '';
      targets = pending.filter((message) => message.createdAt > baseline);
    }

    let enqueued = 0;
    for (const message of targets) {
      const key = cacheKey(message.id, language);
      if (attemptedRef.current.has(key) || queuedRef.current.has(key)) continue;
      queuedRef.current.add(key);
      queueRef.current.push(message);
      enqueued += 1;
    }
    if (enqueued > 0) drain();
  }, [messages, language, enabled, initialLimit, translations, drain]);

  return { translations, translatingIds };
}
