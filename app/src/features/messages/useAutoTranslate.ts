import { useCallback, useEffect, useRef, useState } from 'react';
import { isSellerMessageLocalizedFor } from '@/features/sellers/localized';
import {
  putTranslation,
  translateText,
  TranslationUnavailableError,
} from './api';
import {
  isTranslationPaused,
  isTranslationSuppressed,
  markTranslationFailure,
  pauseTranslationQueue,
  TRANSLATION_OUTAGE_PAUSE_MS,
} from './translationBackoff';
import type { ChatMessage } from './types';
import { isLocalId } from './utils';

interface UseAutoTranslateOptions {
  conversationId: string;
  messages: ChatMessage[];
  viewerId: string | null;
  language: string;
  addTranslation: (messageId: string, language: string, body: string) => void;
  /**
   * Karşı tarafın uygulama dili. Verilirse kullanıcının kendi gönderdiği
   * mesajlar da bu dile çevrilir; böylece yazan kişi mesajının karşı tarafta
   * nasıl okunacağını görebilir. Kendi diliyle aynıysa çeviri yapılmaz.
   */
  peerLanguage?: string | null;
  /** Açılışta en yeni kaç çevrilmemiş gelen mesaj çevrilsin? */
  initialLimit?: number;
  /** Açılışta en yeni kaç giden mesaj karşı tarafın diline çevrilsin? */
  outgoingLimit?: number;
  enabled?: boolean;
}

interface QueueEntry {
  message: ChatMessage;
  language: string;
  /** Bu mesajdan hemen önceki satırlar; kısa/belirsiz mesajların doğru çevrilmesi için. */
  context: string[];
}

interface SeedState {
  baseline: string | null;
  seeded: boolean;
}

/** Manuel çeviri isteğinin sonucu; hata çağırana `error` ile döner. */
export interface TranslationResult {
  ok: boolean;
  error?: unknown;
}

const CONCURRENCY = 2;

function translationKey(messageId: string, language: string): string {
  return `${messageId}:${language}`;
}

function isTranslatable(message: ChatMessage): boolean {
  return Boolean(message.body) && !message.deletedForAll && !message.deletedAt;
}

function latestTimestamp(messages: ChatMessage[]): string {
  return messages.reduce<string>(
    (latest, message) => (message.createdAt > latest ? message.createdAt : latest),
    ''
  );
}

const CONTEXT_ITEMS = 5;
const CONTEXT_BODY_MAX_CHARS = 220;

/**
 * Çevrilecek mesajdan hemen önceki en fazla CONTEXT_ITEMS satır (eskiden yeniye).
 * "Geldi." gibi kısa mesajlar bağlamsız yanlış çevriliyor; satır başına yazanın
 * uygulama dili eklenir ki model zamiri ve kime seslenildiğini karıştırmasın.
 */
function translationContext(
  messages: ChatMessage[],
  message: ChatMessage,
  viewerId: string | null,
  viewerLanguage: string,
  peerLanguage: string | null
): string[] {
  const older = messages
    .filter((entry) => entry.id !== message.id && entry.createdAt < message.createdAt)
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
    .slice(-CONTEXT_ITEMS)
    .filter(isTranslatable);

  return older
    .map((entry) => {
      const body = (entry.body ?? '').replace(/\s+/g, ' ').trim().slice(0, CONTEXT_BODY_MAX_CHARS);
      if (!body) return '';
      const code = (entry.senderId === viewerId ? viewerLanguage : peerLanguage ?? '')
        .toLowerCase()
        .slice(0, 2);
      return code ? `${code}: ${body}` : body;
    })
    .filter(Boolean);
}

/**
 * Karşı tarafın mesajlarını butonsuz, otomatik olarak görüntüleyenin diline çevirir.
 * - Açılışta yalnızca en yeni `initialLimit` mesaj çevrilir; geçmiş kaydırıldıkça
 *   eskiler gereksiz çeviri isteği oluşmasın diye otomatik çevrilmez.
 * - Açılıştan sonra gelen yeni mesajlar her zaman otomatik çevrilir.
 * - `peerLanguage` verilirse aynı mantık kullanıcının kendi giden mesajları için de
 *   karşı tarafın dilinde uygulanır (en fazla `outgoingLimit` geçmiş mesaj).
 * - Çevrilemeyen mesaj 30 dakika tekrar denenmez; sağlayıcıların hepsi kapalıysa
 *   kuyruk `TRANSLATION_OUTAGE_PAUSE_MS` kadar durur (translationBackoff).
 */
export function useAutoTranslate({
  conversationId,
  messages,
  viewerId,
  language,
  addTranslation,
  peerLanguage = null,
  initialLimit = 6,
  outgoingLimit = 3,
  enabled = true,
}: UseAutoTranslateOptions) {
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(() => new Set());
  const attemptedRef = useRef(new Set<string>());
  const queuedRef = useRef(new Set<string>());
  const queueRef = useRef<QueueEntry[]>([]);
  const drainingRef = useRef(false);
  const incomingSeedRef = useRef<SeedState>({ baseline: null, seeded: false });
  const outgoingSeedRef = useRef<SeedState>({ baseline: null, seeded: false });
  const contextRef = useRef<{
    conversationId: string;
    language: string;
    peerLanguage: string;
  } | null>(null);

  // Sohbet, dil veya karşı tarafın dili değişince "açılış" sınırı yeniden başlar.
  useEffect(() => {
    const peer = (peerLanguage ?? '').toLowerCase();
    const current = contextRef.current;
    if (
      current?.conversationId === conversationId &&
      current.language === language &&
      current.peerLanguage === peer
    ) {
      return;
    }
    contextRef.current = { conversationId, language, peerLanguage: peer };
    incomingSeedRef.current = { baseline: null, seeded: false };
    outgoingSeedRef.current = { baseline: null, seeded: false };
  }, [conversationId, language, peerLanguage]);

  /**
   * Sağlayıcıların hepsi kapandı: kuyruğu boşalt, bekleyen her satırı başarısız
   * işaretle ve kısa süre boyunca hiçbir yeni deneme başlatma. Bunu yapmazsak
   * kesinti sırasında her sohbet açılışı aynı 6+ mesajı ölü uç noktalara yollar.
   */
  const stopForOutage = useCallback((pending: QueueEntry[]) => {
    pauseTranslationQueue(TRANSLATION_OUTAGE_PAUSE_MS);
    for (const entry of pending) {
      const key = translationKey(entry.message.id, entry.language);
      markTranslationFailure(key);
      queuedRef.current.delete(key);
    }
    queueRef.current = [];
  }, []);

  const processEntry = useCallback(
    async (
      { message, language: target, context }: QueueEntry,
      manual = false
    ): Promise<TranslationResult> => {
      const key = translationKey(message.id, target);
      setTranslatingIds((prev) => new Set(prev).add(message.id));
      try {
        const translation = await translateText(message.body ?? '', target, context, {
          force: manual,
        });
        await putTranslation(message.id, target, translation);
        addTranslation(message.id, target, translation);
        attemptedRef.current.add(key);
        return { ok: true };
      } catch (error) {
        // Otomatik denemede sessizce geç: orijinal mesaj görünür kalır, döngüye girmez.
        attemptedRef.current.add(key);
        markTranslationFailure(key);
        if (error instanceof TranslationUnavailableError) {
          stopForOutage(queueRef.current);
        }
        return { ok: false, error };
      } finally {
        queuedRef.current.delete(key);
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });
      }
    },
    [addTranslation, stopForOutage]
  );

  const drain = useCallback(() => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    void (async () => {
      try {
        while (queueRef.current.length > 0) {
          const batch = queueRef.current.splice(0, CONCURRENCY);
          await Promise.all(batch.map((entry) => processEntry(entry)));
        }
      } finally {
        drainingRef.current = false;
        if (queueRef.current.length > 0) drain();
      }
    })();
  }, [processEntry]);

  useEffect(() => {
    if (!enabled) return;
    // Kesinti geri çekilmesi sürüyor: yeni otomatik deneme sıraya alınmaz.
    // Kullanıcının "Çevir" dokunuşu bundan etkilenmez (aşağıda `manual`).
    if (isTranslationPaused()) return;

    const peer = (peerLanguage ?? '').toLowerCase();

    const plan = (
      candidates: ChatMessage[],
      target: string,
      state: SeedState,
      limit: number
    ): QueueEntry[] => {
      // Sunucunun hedef dilde ürettiği Fastcoin mesajları çevrilmez; gövde
      // zaten görüntüleyenin dilinde olduğundan LLM'e tekrar gönderilmez.
      // Son 30 dakikada çevrilememiş satırlar da sıraya girmez.
      const pending = candidates.filter(
        (message) =>
          !message.translations[target] &&
          !isSellerMessageLocalizedFor(message, target) &&
          !isTranslationSuppressed(translationKey(message.id, target))
      );
      if (pending.length === 0) return [];

      let targets: ChatMessage[];
      if (!state.seeded) {
        targets = pending.slice(0, limit);
        // Açılıştaki en yeni sunucu zamanını sınır al; sonradan gelen mesajlar
        // (cihaz saati kaymasından etkilenmeden) bu sınırın ilerisinde olur.
        state.baseline = latestTimestamp(messages);
        state.seeded = true;
      } else {
        const baseline = state.baseline ?? '';
        // Açılıştan sonra gelen taze mesajlar; geçmişe kaydırılanlar atlanır.
        targets = pending.filter((message) => message.createdAt > baseline);
      }
      return targets.map((message) => ({
        message,
        language: target,
        context: translationContext(messages, message, viewerId, language, peer || null),
      }));
    };

    const entries: QueueEntry[] = [
      ...plan(
        messages.filter(
          (message) => message.senderId !== viewerId && isTranslatable(message)
        ),
        language,
        incomingSeedRef.current,
        initialLimit
      ),
      ...(peer && peer !== language
        ? plan(
            messages.filter(
              (message) =>
                message.senderId === viewerId &&
                // İyimser (henüz sunucuya gitmemiş) mesajın kimliği UUID değil;
                // çeviri sunucuda kaydedilemez, boşuna istek atmayalım.
                !isLocalId(message.id) &&
                isTranslatable(message)
            ),
            peer,
            outgoingSeedRef.current,
            outgoingLimit
          )
        : []),
    ];

    if (entries.length === 0) return;

    let enqueued = 0;
    for (const entry of entries) {
      const key = translationKey(entry.message.id, entry.language);
      if (attemptedRef.current.has(key) || queuedRef.current.has(key)) continue;
      queuedRef.current.add(key);
      queueRef.current.push(entry);
      enqueued += 1;
    }
    if (enqueued > 0) drain();
  }, [
    messages,
    viewerId,
    language,
    peerLanguage,
    enabled,
    initialLimit,
    outgoingLimit,
    drain,
  ]);

  /**
   * Kullanıcının "Çevir" düğmesiyle istediği mesajı hemen görüntüleyenin diline
   * çevirir. Çeviri zaten varsa ya da otomatik kuyrukta bekliyorsa yeni istek
   * atmaz; başarısızlık sessizce yutulmaz, sonuç çağırana döner.
   *
   * Bu yol `manual` gider: geri çekilme kaydı ve kesinti duraklaması dinlenmez,
   * sunucudaki önbellekler kırılır (force) ve taze çeviri satırın üstüne yazılır.
   */
  const translateMessage = useCallback(
    async (message: ChatMessage): Promise<TranslationResult> => {
      if (!isTranslatable(message)) return { ok: false };
      const target = language;
      // Mesaj sunucuda zaten hedef dilde yazıldıysa yeni istek atılmaz.
      if (isSellerMessageLocalizedFor(message, target)) return { ok: true };
      if (message.translations[target]) return { ok: true };
      const key = translationKey(message.id, target);
      if (queuedRef.current.has(key)) return { ok: true };
      queuedRef.current.add(key);
      return processEntry(
        {
          message,
          language: target,
          context: translationContext(
            messages,
            message,
            viewerId,
            language,
            (peerLanguage ?? '').toLowerCase() || null
          ),
        },
        true
      );
    },
    [language, messages, peerLanguage, processEntry, viewerId]
  );

  return { translatingIds, translateMessage };
}
