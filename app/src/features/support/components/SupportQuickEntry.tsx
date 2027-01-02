import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import { openWhatsAppSupport } from '@/features/support/whatsapp';

/**
 * Mesajlar listesi başlığındaki modern "Destek" düğmesi. Gradyan ve beyaz
 * ikon/yazı, başlıktaki nötr yuvarlak düğmelerden ayrışır; dokununca hızlı
 * destek bildirim ekranı açılır.
 */
export function SupportQuickButton() {
  const router = useRouter();
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('support.quick.button')}
      hitSlop={6}
      onPress={() => router.push('/help/report')}
      style={({ pressed }) => ({
        opacity: pressed ? 0.85 : 1,
        borderRadius: radius.full,
        shadowColor: SIGO_BRAND.shadow,
        shadowOpacity: 0.35,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 3 },
        elevation: 3,
      })}
    >
      <LinearGradient
        colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 5,
          paddingHorizontal: spacing.md,
          height: 34,
          borderRadius: radius.full,
        }}
      >
        <Ionicons name="chatbubble-ellipses" size={14} color="#FFFFFF" />
        <AppText variant="caption" color="#FFFFFF" style={{ fontWeight: '700' }}>
          {t('support.quick.button')}
        </AppText>
      </LinearGradient>
    </Pressable>
  );
}

/**
 * Keşfet başlığındaki SIGO STAR düğmesinin yanında duran yuvarlak destek
 * simgesi. Marka gradyanı ve beyaz kulaklık ikonuyla başlık kısayollarıyla
 * uyumludur; dokununca hızlı destek bildirim ekranını açar.
 */
export function SupportQuickIconButton({
  accessibilityLabel,
  style,
}: {
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const enabled = useFeature('support.quick');
  if (!enabled) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t('support.quick.button')}
      hitSlop={8}
      onPress={() => router.push('/help/report')}
      style={({ pressed }) => [styles.iconButton, pressed ? { opacity: 0.82 } : null, style]}
    >
      <LinearGradient
        colors={[SIGO_BRAND.primary, SIGO_BRAND.secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.iconFill}
        pointerEvents="none"
      >
        <Ionicons name="headset" size={18} color="#FFFFFF" />
      </LinearGradient>
    </Pressable>
  );
}


/**
 * Keşfet başlığındaki destek simgesinin hemen yanında duran yeşil WhatsApp
 * düğmesi; bölge sorumlusu hattını hazır mesajla açar.
 */
export function SupportWhatsAppIconButton({
  accessibilityLabel,
  style,
}: {
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useI18n();
  const { whatsappNumber } = useSupportChannels();
  const enabled = useFeature('support.whatsapp');
  if (!enabled) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? t('support.whatsappButton')}
      hitSlop={8}
      onPress={() => openWhatsAppSupport(t('support.whatsappPrefill'), whatsappNumber)}
      style={({ pressed }) => [styles.iconButton, pressed ? { opacity: 0.82 } : null, style]}
    >
      <LinearGradient
        colors={['#25D366', '#128C7E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.iconFill}
        pointerEvents="none"
      >
        <Ionicons name="logo-whatsapp" size={19} color="#FFFFFF" />
      </LinearGradient>
    </Pressable>
  );
}

const styles = {
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    shadowColor: SIGO_BRAND.shadow,
    shadowOpacity: 0.35,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  iconFill: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 18,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
  },
};
