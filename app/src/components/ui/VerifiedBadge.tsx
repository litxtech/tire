import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { useI18n } from '@/i18n';

/** Kimlik doğrulaması onaylı kullanıcıların adının yanında gösterilen tik. */
export function VerifiedBadge({
  gender,
  size = 14,
}: {
  gender?: 'male' | 'female' | null;
  size?: number;
}) {
  const { t } = useI18n();
  return (
    <View style={{ flexShrink: 0 }}>
      <Ionicons
        name="checkmark-circle"
        size={size}
        color={gender === 'female' ? '#EC4899' : gender === 'male' ? '#3B82F6' : colors.accent}
        accessibilityLabel={t('profile.identityVerified')}
      />
    </View>
  );
}
