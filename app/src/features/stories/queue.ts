import type { Story, StoryMedia } from './types';

/**
 * İzleme kuyruğu. Instagram'ın akışı "yazar → parça" değil "parça"
 * düzleminde akar; bir yazarın birden çok hikâyesi ve her hikâyenin birden
 * çok parçası olabilir. Buradaki düz liste, izleyicideki tek bir index
 * üzerinden kaydırmayı yönetmeyi mümkün kılar.
 */

/** Bir parçanın ekranda kalacağı süre. */
export function shardLifetimeMs(media: StoryMedia, imageMs: number): number {
  const fallback = Math.max(1000, imageMs);
  if (media.kind !== 'video') return fallback;
  // Video süresi okunamamışsa resim varsayılanına düşer; 0 ms'lık parça
  // kuyrukta görünmez bir sıçrama yaratırdı.
  const duration = media.durationMs ?? 0;
  return duration > 0 ? duration : fallback;
}

export interface StoryShard {
  /** React anahtarı ve ilerleme çubuğu kimliği. */
  key: string;
  storyId: string;
  authorId: string;
  /** Yazarın kuyruğundaki hikâye sırası (0'dan). */
  storyIndex: number;
  /** Hikâyenin içindeki parça sırası (0'dan). */
  mediaIndex: number;
  /** Yazarın tüm kuyruğu içindeki sıra; ilerleme çubukları bunu sayar. */
  shardIndex: number;
  media: StoryMedia;
  lifetimeMs: number;
  /** Aynı hikâyenin son parçası mı; grup ilerleme çubuğu buna göre sıfırlanır. */
  lastOfStory: boolean;
  /** Yazarın son parçası mı; bitince şeride dönülür. */
  lastOfAuthor: boolean;
}

export interface AuthorQueue {
  authorId: string;
  shards: StoryShard[];
  totalMs: number;
}

/** Eskiden yeniye sıralı hikâye listasını parça düzlemine yayar. */
export function buildAuthorQueue(stories: Story[], imageMs: number): AuthorQueue {
  const shards: StoryShard[] = [];
  let totalMs = 0;
  for (let storyIndex = 0; storyIndex < stories.length; storyIndex += 1) {
    const story = stories[storyIndex];
    for (let mediaIndex = 0; mediaIndex < story.media.length; mediaIndex += 1) {
      const media = story.media[mediaIndex];
      const lifetimeMs = shardLifetimeMs(media, imageMs);
      totalMs += lifetimeMs;
      shards.push({
        key: `${story.id}:${mediaIndex}`,
        storyId: story.id,
        authorId: story.userId,
        storyIndex,
        mediaIndex,
        shardIndex: shards.length,
        media,
        lifetimeMs,
        lastOfStory: mediaIndex === story.media.length - 1,
        lastOfAuthor: storyIndex === stories.length - 1 && mediaIndex === story.media.length - 1,
      });
    }
  }
  return { authorId: stories[0]?.userId ?? '', shards, totalMs };
}

/** Kuyrukta bir hikâyenin ilk parçasına atlar. */
export function firstShardOfStory(queue: AuthorQueue, storyId: string): number {
  const index = queue.shards.findIndex((shard) => shard.storyId === storyId);
  return index < 0 ? 0 : index;
}

/**
 * Bir hikâyenin kuyruktaki parça aralığı `[start, end)`. Kuyruk hikâye hikâye
 * kurulduğu için bir hikâyenin parçaları hep bitişiktir; aralık böylece iki
 * sayıyla anlatılır. Hikâye kuyrukta yoksa null.
 */
export function storyShardSpan(
  queue: AuthorQueue,
  storyId: string
): { start: number; end: number } | null {
  let start = -1;
  let end = 0;
  for (let position = 0; position < queue.shards.length; position += 1) {
    if (queue.shards[position].storyId !== storyId) continue;
    if (start < 0) start = position;
    end = position + 1;
  }
  return start < 0 ? null : { start, end };
}

/**
 * Hikâye silinince izlenecek parça sırası. Soru SİLME ÖNCESİ kuyruğa sorulur,
 * cevap SİLME SONRASİ kuyruk için geçerlidir; böylece çağıran, bellek
 * güncellenmeden önce tek adımda doğru konuma oturur:
 *
 *   * sonra hikâye varsa → SONRAKİ hikâyenin ilk parçası. Silinen parçalar
 *     listeden düşünce arkadaki hikâye persin, tam `start` konumuna kayar.
 *   * sonra hikâye yoksa → ÖNCEKİ hikâyenin son parçası (`start - 1`), yani
 *     iz bir adım geri sarılır; izleyici boş ekrana düşmez.
 *   * iki komşu da yoksa → yazarın kuyruğu tükenmiştir, null döner.
 *
 * Hikâye kuyrukta değilse de null döner: o durumda silme görünümü değiştirmez
 * ve çağıran kendi düşme yolunu (kapanış) kullanır.
 */
export function indexAfterStoryRemoval(queue: AuthorQueue, storyId: string): number | null {
  const span = storyShardSpan(queue, storyId);
  if (!span) return null;
  if (span.end < queue.shards.length) return span.start;
  return span.start > 0 ? span.start - 1 : null;
}

/** Bir parçadan sonraki farklı hikâyeye ait ilk parça (ileri sararken atlanır). */
export function nextShardAfter(queue: AuthorQueue, index: number): number {
  return index + 1 < queue.shards.length ? index + 1 : -1;
}

export function shardAt(queue: AuthorQueue, index: number): StoryShard | null {
  return queue.shards[index] ?? null;
}

/**
 * Bir yazarın kuyruğunu izlenmiş saymak için gereken hikâye kimlikleri.
 * Sunucu görüntülemeyi hikâye düzeyinde kaydettiği için parça değil hikâye
 * listesi gönderilir; tek RPC'de toplu yazılır.
 */
export function storyIdsOfShards(shards: StoryShard[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const shard of shards) {
    if (!shard.storyId || seen.has(shard.storyId)) continue;
    seen.add(shard.storyId);
    out.push(shard.storyId);
  }
  return out;
}

/** Kalan sürenin gösterimi için "2s" / "1d 4s" biçimi. */
export function formatRemaining(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return `${safe}s`;
}
