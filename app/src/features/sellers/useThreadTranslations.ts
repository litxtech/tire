import { useCallback, useEffect, useRef, useState } from 'react';
import { translateText } from '@/features/messages/api';
import { isSellerMessageLocalizedFor, normalizeFastcoinLang } from './localized';
import type { SellerThreadMessage } from './team';

/**
 * Fastcoin ekip gelen kutusu için oturum bazlı çeviri.
 *
 * Ekip üyesi sohbetin katılımcısı değildir (mesajlar satıcı hesabına aittir),
 * bu yüzden normal sohbetteki `message_translations` yazımı RLS'e takılır.
 * Çeviriler burada bellekte tutulur; aynı oturumda ekran kapatılıp açılınca
 * aynı çeviriler yeniden istenmez.
 */
const memoryCache = new Map<string, string>();
const MEMORY_LIMIT = 400;

const CONCURRENCY = 2;
const CONTEXT_ITEMS = 5;
const CONTEXT_BODY_MAX_CHARS = 220;
/** Açılışta en yeni kaç balon çevrilsin; eskiler "Çevir" düğmesiyle gelir. */
const INITIAL_LIMIT = 12;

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

function cachedFor(language: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, body] of memoryCache) {
    const split = key.lastIndexOf(':');
    if (split <= 0 || key.slice(split + 1) !== language) continue;
    out[key.slice(0, split)] = body;
  }
  return out;
}

/**
 * Çevrilecek balonlar:
 * - Gelen (kullanıcıdan) mesajlar her zaman.
 * - Satıcı hesabından çıkanlar yalnızca kart/system mesajları; sunucu bu
 *   metinleri alıcının dilinde üretir, ekip okuyamaz. Ekipten çıkan serbest
 *   metin zaten ekibin dilindedir.
 * - Sunucu hedef dilde üretmişse (payload.lang) istek atılmaz.
 */
export function isThreadMessageTranslatable(
  message: SellerThreadMessage,
  language: string
): boolean {
  if (message.deletedForAll) return false;
  if (!(message.body ?? '').trim()) return false;
  if (isSellerMessageLocalizedFor(message, language)) return false;
  if (message.isFromSeller && !message.sellerOffer) return false;
  return true;
}

/** Kartlardaki `lang` etiketi alıcının hesap dilidir; ekip tarafında dil ipucu olarak kullanılır. */
function detectPeerLanguage(messages: SellerThreadMessage[], language: string): string | null {
  const mine = normalizeFastcoinLang(language);
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const raw = messages[index].sellerOffer?.lang;
    if (!raw) continue;
    const code = normalizeFastcoinLang(raw);
    if (code && code !== mine) return code;
  }
  return null;
}

/**
 * Çevrilecek mesajdan hemen önceki satırlar (eskiden yeniye), yazanın dili
 * etiketli. "ok" / "sipariş verdim" gibi kısa mesajlar bağlamsız yanlış
 * çevriliyor; satıcı mı kullanıcı mı olduğu model için belirleyici.
 */
function contextLines(
  messages: SellerThreadMessage[],
  message: SellerThreadMessage,
  language: string,
  peerLanguage: string | null
): string[] {
  return messages
    .filter(
      (entry) =>
        entry.messageId !== message.messageId &&
        entry.createdAt < message.createdAt &&
        Boolean((entry.body ?? '').trim())
    )
    .slice(-CONTEXT_ITEMS)
    .map((entry) => {
      const body = (entry.body ?? '').replace(/\s+/g, ' ').trim().slice(0, CONTEXT_BODY_MAX_CHARS);
      if (!body) return '';
      const code = entry.isFromSeller
        ? normalizeFastcoinLang(language)
        : (peerLanguage ?? '');
      return code ? `${code}: ${body}` : body;
    })
    .filter(Boolean);
}

const EMPTY: Record<string, string> = {};

interface UseThreadTranslationsOptions {
  /** Sohbeti ayıran anahtar (satıcı + konuşma); değişince çeviriler temizlenir. */
  threadKey: string;
  /** Kronolojik sıra (eski → yeni). */
  messages: SellerThreadMessage[];
  /** Ekip üyesinin uygulama dili. */
  language: string;
  enabled?: boolean;
}

/**
 * Fastcoin ekip sohbetindeki kullanıcı mesajlarını ve alıcının dilinde üretilmiş
 * teklif/sipariş kartlarını, ekip üyesinin uygulama diline otomatik çevirir.
 *
 * - Açılışta en yeni INITIAL_LIMIT balon çevrilir, sonradan gelenler her zaman.
 * - Hata sessizdir: orijinal metin okunmaya devam eder, aynı balon tekrar denenmez.
 * - `translateMessage` geçmiş balonlar için elle çeviri imkânı verir.
 */
export function useThreadTranslations({
  threadKey,
  messages,
  language,
  enabled = true,
}: UseThreadTranslationsOptions) {
  const slot = `${threadKey}|${language}`;
  const [store, setStore] = useState<{ slot: string; map: Record<string, string> }>({
    slot: '',
    map: EMPTY,
  });
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());
  const queueRef = useRef<{ message: SellerThreadMessage; context: string[] }[]>([]);
  const queuedRef = useRef(new Set<string>());
  const attemptedRef = useRef(new Set<string>());
  const drainingRef = useRef(false);
  const seededRef = useRef(false);
  const baselineRef = useRef<string | null>(null);
  const contextRef = useRef<{ threadKey: string; language: string } | null>(null);
  const messagesRef = useRef(messages);

  const translations = store.slot === slot ? store.map : EMPTY;
  const peerLanguage = language ? detectPeerLanguage(messages, language) : null;

  const merge = useCallback((target: string, incoming: Record<string, string>) => {
    if (Object.keys(incoming).length === 0) return;
    setStore((prev) => ({
      slot: target,
      map: { ...(prev.slot === target ? prev.map : EMPTY), ...incoming },
    }));
  }, []);

  // Kuyruk ve elle çeviri, ekrandaki en güncel listeyi bağlam olarak kullanır.
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Sohbet veya dil değişince açılış penceresi ve deneme kayıtları sıfırlanır.
  useEffect(() => {
    const current = contextRef.current;
    if (current?.threadKey === threadKey && current.language === language) return;
    contextRef.current = { threadKey, language };
    seededRef.current = false;
    baselineRef.current = null;
    attemptedRef.current = new Set();
    queuedRef.current = new Set();
    queueRef.current = [];
  }, [threadKey, language]);

  // Oturum belleğindeki hazır çevirileri hemen göster.
  useEffect(() => {
    if (!enabled || !language) return;
    void Promise.resolve().then(() => merge(slot, cachedFor(language)));
  }, [enabled, language, slot, merge]);

  const processEntry = useCallback(
    async (
      message: SellerThreadMessage,
      target: string,
      targetSlot: string,
      context: string[]
    ) => {
      setTranslatingIds((prev) => new Set(prev).add(message.messageId));
      try {
        const translation = await translateText(message.body ?? '', target, context);
        remember(message.messageId, target, translation);
        merge(targetSlot, { [message.messageId]: translation });
        attemptedRef.current.add(cacheKey(message.messageId, target));
        return { ok: true } as const;
      } catch {
        attemptedRef.current.add(cacheKey(message.messageId, target));
        return { ok: false } as const;
      } finally {
        queuedRef.current.delete(cacheKey(message.messageId, target));
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.messageId);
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
        while (queueRef.current.length > 0) {
          const batch = queueRef.current.splice(0, CONCURRENCY);
          await Promise.all(
            batch.map((entry) =>
              processEntry(
                entry.message,
                contextRef.current?.language ?? '',
                `${contextRef.current?.threadKey ?? ''}|${contextRef.current?.language ?? ''}`,
                entry.context
              )
            )
          );
        }
      } finally {
        drainingRef.current = false;
        if (queueRef.current.length > 0) drain();
      }
    })();
  }, [processEntry]);

  useEffect(() => {
    if (!enabled || !language || !threadKey) return;

    const pending = messages.filter(
      (message) => isThreadMessageTranslatable(message, language) && !translations[message.messageId]
    );
    if (pending.length === 0) return;

    let targets: SellerThreadMessage[];
    if (!seededRef.current) {
      targets = pending.slice(-INITIAL_LIMIT);
      // Cihaz saati kaymasından etkilenmemek için açılıştaki en yeni sunucu
      // zamanını sınır al; sonraki taze balonlar bu sınırın ilerisinde olur.
      baselineRef.current = messages.reduce<string>(
        (latest, message) => (message.createdAt > latest ? message.createdAt : latest),
        ''
      );
      seededRef.current = true;
    } else {
      const baseline = baselineRef.current ?? '';
      targets = pending.filter((message) => message.createdAt > baseline);
    }

    let enqueued = 0;
    for (const message of targets) {
      const key = cacheKey(message.messageId, language);
      if (attemptedRef.current.has(key) || queuedRef.current.has(key)) continue;
      queuedRef.current.add(key);
      queueRef.current.push({
        message,
        context: contextLines(
          messagesRef.current,
          message,
          language,
          detectPeerLanguage(messagesRef.current, language)
        ),
      });
      enqueued += 1;
    }
    if (enqueued > 0) drain();
  }, [messages, threadKey, language, enabled, translations, drain]);

  /** Geçmişte kalan bir balonu elle çevirir; sonuç yoksa { ok: false } döner. */
  const translateMessage = useCallback(
    async (message: SellerThreadMessage): Promise<{ ok: boolean }> => {
      if (!language || !threadKey) return { ok: false };
      if (translations[message.messageId]) return { ok: true };
      const key = cacheKey(message.messageId, language);
      if (queuedRef.current.has(key)) return { ok: true };
      if (!isThreadMessageTranslatable(message, language)) return { ok: false };
      queuedRef.current.add(key);
      return processEntry(
        message,
        language,
        slot,
        contextLines(messagesRef.current, message, language, peerLanguage)
      );
    },
    [language, peerLanguage, processEntry, slot, threadKey, translations]
  );

  return { translations, translatingIds, translateMessage, peerLanguage };
}
