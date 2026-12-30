import type { FeedAuthorSignal } from './authorSignals';
import type { FeedPost } from './types';

/** Tazelik bonusunun sıfırlandığı yaş (saat). */
const FRESH_WINDOW_HOURS = 48;
/** Tazelik bonusunun tam değerine ulaştığı görüntülenme sayısı. */
const FRESH_VIEW_TARGET = 20;
/** Sıralamayı tek bir gönderinin domine etmemesi için tavanlar. */
const MAX_ENGAGEMENT_SIGNAL = 320;
const MAX_VIEW_SIGNAL = 500;
const MAX_SEARCH_SIGNAL = 150;

/**
 * Keşfet pencerelerinin sıralama puanı. Yüksek puan listede yukarıdır.
 *
 * - Beğeni ve yorum: en çok beğenilen ve yorum alan pencereler biraz öne
 *   çıkar; tavanlı olduğu için tek bir eski gönderi listenin başını kilitlemez.
 * - Görüntülenme: izlenen pencere öne geçer.
 * - Aranan profil: yazarının profili son günlerde çok ziyaret edilenler öne
 *   geçer; kadın profilleri tam ağırlık, diğerleri yarım ağırlık alır.
 * - Yeni paylaşım: yeni gönderi görüntülenmesi oranında yukarıda kalır; hiç
 *   izlenmeyen yeni gönderi eski popüler gönderilerin üstüne çıkmaz.
 */
export function feedRankScore(
  post: FeedPost,
  signal: FeedAuthorSignal | undefined,
  now: number
): number {
  const createdAt = new Date(post.createdAt).getTime();
  const ageHours = Number.isFinite(createdAt) ? Math.max(0, (now - createdAt) / 3_600_000) : 0;

  const engagement =
    Math.min(
      post.likeCount * 3 + post.commentCount * 4 + post.starRatingCount * 4,
      MAX_ENGAGEMENT_SIGNAL
    );
  const views = Math.min(post.viewCount, MAX_VIEW_SIGNAL) * 0.5;
  const search =
    Math.min(signal?.profileViews ?? 0, MAX_SEARCH_SIGNAL) * (signal?.isFemale ? 1.2 : 0.5);
  const freshness =
    Math.max(0, 1 - ageHours / FRESH_WINDOW_HOURS) *
    24 *
    Math.min(1, post.viewCount / FRESH_VIEW_TARGET);

  return engagement + views + search + freshness;
}

/**
 * Yüklenen pencereleri puana göre sıralar. Eşitlikte önce yeni gönderi, sonra
 * kimlik gelir; böylece liste her açılışta aynı, temiz sırayı üretir.
 *
 * `onlineIds` verilirse yazarı çevrimiçi olan pencereler — resimli/resimsiz
 * ayrımı yapılmadan — listenin en üstünde durur (Keşfet kişi listesindeki
 * çevrimiçi önceliğiyle aynı kural); iki grup kendi içinde puana göre dizilir.
 */
export function rankFeedPosts(
  posts: FeedPost[],
  signals: ReadonlyMap<string, FeedAuthorSignal>,
  onlineIds?: ReadonlySet<string>
): FeedPost[] {
  const now = Date.now();
  return posts
    .map((post) => ({
      post,
      online: onlineIds?.has(post.userId) ? 1 : 0,
      score: feedRankScore(post, signals.get(post.userId), now),
    }))
    .sort(
      (a, b) =>
        b.online - a.online ||
        b.score - a.score ||
        b.post.createdAt.localeCompare(a.post.createdAt) ||
        b.post.id.localeCompare(a.post.id)
    )
    .map((entry) => entry.post);
}
