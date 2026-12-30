import { Ionicons } from '@expo/vector-icons';
import { Pressable } from 'react-native';
import { colors, radius } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Avatar yanında duran küçük "Hesabına gir" düğmesi (sessiz geçiş).
 *
 * Geçiş ayrı bir oturumla yapılır: kullanıcıya bildirim/e-posta GİTMEZ ve
 * kullanıcının kendi cihazındaki oturumu kapanmaz. Yönetici işini bitirince
 * üstteki şeritten "Yönetici hesabına dön" ile çıkar.
 */
export function ImpersonateIconButton({ onPress }: { onPress: () => void }) {
  const { t } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('impersonation.enterA11y')}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 32,
        height: 32,
        borderRadius: radius.full,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pressed ? colors.accentSoft : colors.surface,
      })}
    >
      <Ionicons name="log-in-outline" size={17} color={colors.accent} />
    </Pressable>
  );
}
