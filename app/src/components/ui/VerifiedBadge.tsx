import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { View } from 'react-native';
import { colors } from '@/constants/theme';
import { useI18n } from '@/i18n';

export type BadgeGender = 'male' | 'female' | null;

/**
 * Tik rengini belirleyen cinsiyet. Kullanıcı profilindeki cinsiyet değişince tik
 * de onu izler; cinsiyet seçilmemişse doğrulanan kimlikteki cinsiyete düşer.
 */
export function resolveBadgeGender(
  gender?: string | null,
  identityGender?: string | null
): BadgeGender {
  if (gender === 'female' || gender === 'male') return gender;
  return identityGender === 'female' || identityGender === 'male' ? identityGender : null;
}

/** Kimlik doğrulaması onaylı kullanıcıların adının yanında gösterilen tik. */
export const VerifiedBadge = memo(function VerifiedBadge({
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
});
