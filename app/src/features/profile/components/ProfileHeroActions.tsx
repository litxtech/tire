import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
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
    <View style={{ flexDirection: 'row', gap: 10 }}>
      {editOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={onEdit}
          style={({ pressed }) => ({
            flex: 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            opacity: pressed ? 0.92 : 1,
          })}
        >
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
              overflow: 'hidden',
              shadowColor: '#FF1685',
              shadowOpacity: 0.34,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 5 },
              elevation: 5,
            }}
          >
            <LinearGradient
              colors={['rgba(255,255,255,0.24)', 'rgba(255,255,255,0)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              pointerEvents="none"
              style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60%' }}
            />
            <Ionicons name="pencil" size={15} color="#FFFFFF" />
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              style={{ fontSize: 14, fontWeight: '800', letterSpacing: 0.1 }}
            >
              {t('profile.edit')}
            </AppText>
          </LinearGradient>
        </Pressable>
      ) : null}

      {friendsOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={onFriends}
          style={({ pressed }) => ({
            flex: 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            opacity: pressed ? 0.88 : 1,
          })}
        >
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
              shadowColor: '#000000',
              shadowOpacity: 0.06,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <Ionicons name="people-outline" size={16} color={colors.text} />
            <AppText numberOfLines={1} style={{ fontSize: 14, fontWeight: '800' }}>
              {t('friends.title')}
            </AppText>
          </View>
        </Pressable>
      ) : null}
    </View>
  );
}
