/**
 * Destekçi seviyesi: son 30 gündeki hediye harcamasına göre kademe.
 * Tam coin bakiyesi hiçbir yerde gösterilmez; yalnızca bu kademe rozeti
 * (kadın görüntüleyen → erkek profil) ve "arayabilir" evet/hayır göstergesi
 * sunucudan döner. Sunucu kapısı kapanmışsa alan gelmez / null olur.
 */
export type SupporterTier = 'bronze' | 'silver' | 'gold' | 'diamond';

/** Profilde gösterilen "arayabilir" göstergesi (bakiyenin kendisi değil). */
export interface CallAffordance {
  canAfford: boolean;
  /**
   * Karşı taraf yeni üye ve hoş geldin dakikası hakkı var: bakiyesi yetmese de
   * ilk dakikaların bedelini platform karşılar.
   */
  welcomeCall: boolean;
}

const SUPPORTER_TIERS: readonly SupporterTier[] = ['bronze', 'silver', 'gold', 'diamond'];

export function parseSupporterTier(value: unknown): SupporterTier | null {
  return typeof value === 'string' && (SUPPORTER_TIERS as readonly string[]).includes(value)
    ? (value as SupporterTier)
    : null;
}
