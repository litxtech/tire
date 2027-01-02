import { Ionicons } from '@expo/vector-icons';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useSupportChannels } from '@/features/support/SupportChannelsProvider';
import { openWhatsAppSupport } from '@/features/support/whatsapp';
import { useI18n } from '@/i18n';

/**
 * Giriş ve kayıt formlarındaki WhatsApp destek hattı düğmesi. Cam yüzeyli
 * auth ekranlarına uyumlu yeşil çerçeveli hap; dokununca bölge sorumlusuna
 * hazır mesajla WhatsApp açılır. Yönetici "support.whatsapp" özelliğini
 * kapattığında görünmez.
 */
export function AuthWhatsAppSupport({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const { whatsappNumber, whatsappDisplay } = useSupportChannels();
  const enabled = useFeature('support.whatsapp');
  if (!enabled) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('support.whatsappTitle')} · ${whatsappDisplay}`}
      hitSlop={6}
      onPress={() => openWhatsAppSupport(t('support.whatsappPrefill'), whatsappNumber)}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          paddingVertical: 11,
          paddingHorizontal: 14,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: 'rgba(37,211,102,0.45)',
          backgroundColor: 'rgba(37,211,102,0.14)',
          opacity: pressed ? 0.78 : 1,
        },
        style,
      ]}
    >
      <Ionicons name="logo-whatsapp" size={18} color="#25D366" />
      <AppText variant="caption" color="#E6FFEF" style={{ fontWeight: '700' }}>
        {t('support.whatsappAction')}
      </AppText>
      <AppText variant="caption" color="rgba(230,255,239,0.62)">
        {whatsappDisplay}
      </AppText>
    </Pressable>
  );
}
