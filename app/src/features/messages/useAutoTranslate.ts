import { useCallback, useEffect, useRef, useState } from 'react';
import { putTranslation, translateText } from './api';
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
}

interface SeedState {
  baseline: string | null;
  seeded: boolean;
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

/**
 * Karşı tarafın mesajlarını butonsuz, otomatik olarak görüntüleyenin diline çevirir.
 * - Açılışta yalnızca en yeni `initialLimit` mesaj çevrilir; geçmiş kaydırıldıkça
 *   günlük çeviri kotası tükenmesin diye eskiler çevrilmez.
 * - Açılıştan sonra gelen yeni mesajlar her zaman otomatik çevrilir.
 * - `peerLanguage` verilirse aynı mantık kullanıcının kendi giden mesajları için de
 *   karşı tarafın dilinde uygulanır (en fazla `outgoingLimit` geçmiş mesaj).
 */
export function useAutoTranslate({
  conversationId,
  messages,
  viewerId,
  language,
  addTranslation,
  peerLanguage = null,
  initialLimit = 12,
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

  const processEntry = useCallback(
    async ({ message, language: target }: QueueEntry) => {
      const key = translationKey(message.id, target);
      setTranslatingIds((prev) => new Set(prev).add(message.id));
      try {
        const translation = await translateText(message.body ?? '', target);
        await putTranslation(message.id, target, translation);
        addTranslation(message.id, target, translation);
        attemptedRef.current.add(key);
      } catch {
        // Sessizce geç: orijinal mesaj görünür kalır, otomatik deneme döngüye girmez.
        attemptedRef.current.add(key);
      } finally {
        queuedRef.current.delete(key);
        setTranslatingIds((prev) => {
          const next = new Set(prev);
          next.delete(message.id);
          return next;
        });
      }
    },
    [addTranslation]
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

    const plan = (
      candidates: ChatMessage[],
      target: string,
      state: SeedState,
      limit: number
    ): QueueEntry[] => {
      const pending = candidates.filter((message) => !message.translations[target]);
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
      return targets.map((message) => ({ message, language: target }));
    };

    const peer = (peerLanguage ?? '').toLowerCase();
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
                // çeviri sunucuda kaydedilemez, kotayı boşa harcamayalım.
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

  return { translatingIds };
}
