import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { profileVisuals } from '../profileVisuals';

/** Kendi profilimdeki "Profilimi düzenle" ve "Arkadaşlar" buton çifti. */
export function ProfileHeroActions({
  onEdit,
  onFriends,
}: {
  onEdit: () => void;
  onFriends: () => void;
}) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const editOn = useFeature('profile.edit');
  const friendsOn = useFeature('profile.friends');
  if (!editOn && !friendsOn) return null;

  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {editOn ? (
      <Pressable accessibilityRole="button" onPress={onEdit} style={{ flex: 1 }}>
        {({ pressed }) => (
          <LinearGradient
            colors={visual.brandGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 46,
              borderRadius: radius.full,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              opacity: pressed ? 0.88 : 1,
              shadowColor: '#FF1685',
              shadowOpacity: 0.24,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 5 },
              elevation: 3,
            }}
          >
            <Ionicons name="pencil" size={16} color="#FFFFFF" />
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              style={{ fontSize: 15, fontWeight: '700' }}
            >
              {t('profile.edit')}
            </AppText>
          </LinearGradient>
        )}
      </Pressable>
      ) : null}

      {friendsOn ? (
      <Pressable accessibilityRole="button" onPress={onFriends} style={{ flex: 1 }}>
        {({ pressed }) => (
          <View
            style={{
              height: 46,
              borderRadius: radius.full,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: visual.brandSoft,
              borderWidth: 1,
              borderColor: visual.brandBorder,
              opacity: pressed ? 0.85 : 1,
            }}
          >
            <Ionicons name="people-outline" size={17} color={colors.text} />
            <AppText numberOfLines={1} style={{ fontSize: 15, fontWeight: '700' }}>
              {t('friends.title')}
            </AppText>
          </View>
        )}
      </Pressable>
      ) : null}
    </View>
  );
}
