/**
 * Kullanıcı puanlama (saygı değerlendirmesi) ve cevap verme olasılığı tipleri.
 * Sayılar sunucuda (`get_user_reputation` / `submit_user_rating`) hesaplanır;
 * istemci yalnız hazır değerleri gösterir, eşik altındaki değerler null gelir.
 */

/** Değerlendirme yönü: 1 = Saygılı, 0 = Normal, -1 = Saygısız. */
export type RespectValue = -1 | 0 | 1;

export type ReputationVerdict = 'respectful' | 'mixed' | 'disrespectful';

/** Sunucunun kabul ettiği etiket sözlüğü (yön ile çelişenler sunucuda atılır). */
export type ReputationTag =
  | 'polite'
  | 'friendly'
  | 'good_chat'
  | 'funny'
  | 'rude'
  | 'spam'
  | 'fake';

export const POSITIVE_TAGS: readonly ReputationTag[] = ['polite', 'friendly', 'good_chat', 'funny'];
export const NEGATIVE_TAGS: readonly ReputationTag[] = ['rude', 'spam', 'fake'];

export interface UserReputationReply {
  /** Birleşik cevap verme olasılığı (0-100); örnek azsa null. */
  rate: number | null;
  /** Toplam örnek: son 30 günün gelen aramaları + yanıtlanan sohbetleri. */
  sample: number;
  answered: number;
  callRate: number | null;
  callSample: number;
  messageRate: number | null;
  messageSample: number;
}

export interface UserReputationTagCount {
  tag: ReputationTag;
  count: number;
}

export interface UserReputationRespect {
  /** Değerlendirmelerin saygılı yüzdesi (0-100); yetersiz oyda null. */
  pct: number | null;
  verdict: ReputationVerdict | null;
  total: number;
  respectful: number;
  neutral: number;
  disrespectful: number;
  tags: UserReputationTagCount[];
}

export interface UserReputationViewer {
  /** Kartı açan kişi bu kullanıcıyı değerlendirebilir mi (son 30 günde etkileşim). */
  canRate: boolean;
  /** Kartı açan kişinin daha önce verdiği oy (yoksa null). */
  respect: RespectValue | null;
  tags: ReputationTag[];
}

export interface UserReputation {
  userId: string;
  minSample: number;
  reply: UserReputationReply;
  respect: UserReputationRespect;
  viewer: UserReputationViewer;
  computedAt: string;
}

export type RatingSubmitError = 'not_eligible' | 'invalid' | 'failed';

export type RatingSubmitResult =
  | { ok: true; respect: RespectValue; tags: ReputationTag[] }
  | { ok: false; error: RatingSubmitError };
