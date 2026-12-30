import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Ionicons } from '@expo/vector-icons';
import { radius } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface ConnectionChipProps {
  /** Kullanıcının kendi cihazından ölçtüğü API gidiş-dönüş süresi (ms). */
  pingMs: number;
  /**
   * Yalnızca mesafenin zaten hesaplı geldiği yüzeylerde (yakımda listesi)
   * verilir; Kişiler kartlarında gönderilmez ve ek sorgu doğurmaz.
   */
  distanceKm?: number | null;
}

/** Bağlantı kalitesinin üç kademesi: yeşil / sarı / kırmızı. */
export type ConnectionTier = 'good' | 'medium' | 'weak';

const TIER_COLOR: Record<ConnectionTier, string> = {
  good: '#3DDC84',
  medium: '#F5C451',
  weak: '#FF6B6B',
};

/**
 * Bağlantı kalitesi eşikleri. Ölçülen değer kullanıcının kendi internet
 * yoludur; LiveKit akış kalitesinin birebir ölçüsü değil, dürüst bir
 * ön göstergesidir. Görüntülü görüşme için 120 ms altı iyi, 300 ms altı
 * orta, üzeri zayıf kabul edilir. Renk hem sinyal çubuklarına hem sayıya
 * uygulanır; bir kademe bir renge karşılık gelir.
 */
export function connectionQuality(pingMs: number): {
  bars: number;
  color: string;
  tier: ConnectionTier;
} {
  if (pingMs <= 120) return { bars: 4, color: TIER_COLOR.good, tier: 'good' };
  if (pingMs <= 300) return { bars: 2, color: TIER_COLOR.medium, tier: 'medium' };
  return { bars: 1, color: TIER_COLOR.weak, tier: 'weak' };
}

const BAR_HEIGHTS = [4, 6.5, 9, 11] as const;
const BAR_WIDTH = 2.5;
const BAR_GAP = 1.6;

function SignalBars({ bars, color }: { bars: number; color: string }) {
  return (
    <View style={styles.bars} accessible={false}>
      {BAR_HEIGHTS.map((height, index) => (
        <View
          key={height}
          style={{
            width: BAR_WIDTH,
            height,
            borderRadius: 1.25,
            backgroundColor: index < bars ? color : 'rgba(255,255,255,0.28)',
          }}
        />
      ))}
    </View>
  );
}

/**
 * Kartın üst kenarına oturan (pencere dışı) küçük canlı bağlantı rozeti:
 * ölçülen ms değeri kalite rengiyle (yeşil/sarı/kırmızı), aynı renkteki
 * sinyal çubukları ve (veriliyorsa) mesafe. Değer gerçek ölçüm değilse
 * bileşen hiç çizilmez — çağıran taraf null geldiğinde koşulu kendisi kurar.
 */
export function ConnectionChip({ pingMs, distanceKm = null }: ConnectionChipProps) {
  const { t } = useI18n();
  const quality = connectionQuality(pingMs);
  const label = distanceKm
    ? `${t('discover.pingA11y', { ms: pingMs })}, ${t('discover.nearA11y', { km: distanceKm })}`
    : t('discover.pingA11y', { ms: pingMs });
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={label}
      // Kenarlık da kalite renginin yarı saydam hâliyle boyanır; rozet
      // koyu zemin üzerinde hangi kademede olduğunu bir bakışta söyler.
      style={[styles.chip, { borderColor: `${quality.color}A6` }]}
    >
      <SignalBars bars={quality.bars} color={quality.color} />
      <AppText style={[styles.text, { color: quality.color }]}>{`${pingMs} ms`}</AppText>
      {distanceKm ? (
        <View style={styles.distanceRow}>
          <View style={styles.divider} />
          <Ionicons name="location-outline" size={9} color="rgba(255,255,255,0.85)" />
          <AppText style={styles.text}>{distanceKm} km</AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
    paddingHorizontal: 8,
    borderRadius: radius.full,
    backgroundColor: 'rgba(10,10,14,0.82)',
    borderWidth: 1,
    shadowColor: '#000000',
    shadowOpacity: 0.32,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  bars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: BAR_GAP,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  distanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  divider: {
    width: 1,
    height: 10,
    backgroundColor: 'rgba(255,255,255,0.24)',
    marginHorizontal: 1,
  },
});
