import { Ionicons } from '@expo/vector-icons';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';

/** Hoş geldin kartı altın tonu (görüşme ekranındaki hoş geldin satırıyla aynı). */
export const WELCOME_CARD_GOLD = '#F5C45C';

/**
 * Hoş geldin (2 dk) kartı rozeti: kart sahibi yeni üyenin yanında gösterilen
 * küçük altın kart simgesi.
 *  - `media`: foto/video üzerine binen yarı saydam koyu hap (Keşfet kişi
 *    kartları, canlı yayın pencereleri).
 *  - `surface`: uygulama zemini üzerine binen açık hap (Yeni üyeler listesi).
 */
export function WelcomeCardBadge({
  size = 12,
  tone = 'media',
  style,
}: {
  /** Simge boyu (dp). */
  size?: number;
  tone?: 'media' | 'surface';
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const media = tone === 'media';
  const pad = Math.max(3, Math.round(size * 0.34));
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('calls.welcomeCardBadge')}
      style={[
        {
          width: size + pad * 2,
          height: size + pad * 2,
          borderRadius: radius.full,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: media ? 'rgba(0,0,0,0.55)' : colors.coinSoft,
          borderWidth: 1,
          borderColor: media ? 'rgba(245,196,92,0.55)' : 'rgba(184,134,11,0.35)',
        },
        style,
      ]}
    >
      <Ionicons name="card" size={size} color={media ? WELCOME_CARD_GOLD : colors.coin} />
    </View>
  );
}
