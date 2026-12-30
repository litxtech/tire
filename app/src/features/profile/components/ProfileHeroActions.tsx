import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { profileVisuals } from '../profileVisuals';

const PILL_HEIGHT = 46;
const PILL_RADIUS = radius.full;
const ROW_GAP = 8;

/**
 * Kendi profilimdeki eşit genişlikli üçlü: "Profili düzenle", "Arkadaşlar" ve
 * "Cüzdan". Hepsi aynı hap yüksekliğinde ve satırı eşit paylaşır; cüzdan da
 * diğerleri gibi simge + yazı taşıyan bir hap olduğu için hangi düğme olduğu
 * yazıdan okunur. Uzun çeviriler taşmak yerine hafifçe küçülerek sığar.
 */
export function ProfileHeroActions({
  onEdit,
  onFriends,
  wallet,
}: {
  onEdit: () => void;
  onFriends: () => void;
  /** Yönetici özelliği kapattıysa null; etiket Yerleşim Stüdyosundan gelebilir. */
  wallet?: { label: string; onPress: () => void } | null;
}) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const visual = profileVisuals(mode);
  const editOn = useFeature('profile.edit');
  const friendsOn = useFeature('profile.friends');
  if (!editOn && !friendsOn && !wallet) return null;

  return (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', gap: ROW_GAP }}>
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
              height: PILL_HEIGHT,
              borderRadius: PILL_RADIUS,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingHorizontal: 8,
              overflow: 'hidden',
              // Bastığında biriken renkli gölge kaldırıldı (kullanıcı isteği); geri
              // bildirim Pressable tarafındaki ölçek + opaklık ile veriliyor.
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
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={{ fontSize: 13, fontWeight: '800', letterSpacing: 0.1, flexShrink: 1 }}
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
              height: PILL_HEIGHT,
              borderRadius: PILL_RADIUS,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingHorizontal: 8,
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
            <AppText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={{ fontSize: 13, fontWeight: '800', flexShrink: 1 }}
            >
              {t('friends.title')}
            </AppText>
          </View>
        </Pressable>
      ) : null}

      {wallet ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={wallet.label}
          onPress={wallet.onPress}
          style={({ pressed }) => ({
            flex: 1,
            transform: [{ scale: pressed ? 0.97 : 1 }],
            opacity: pressed ? 0.9 : 1,
          })}
        >
          <LinearGradient
            colors={dark ? ['#F6CE6B', '#C98F22'] : ['#FFE08A', '#D19A2A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: PILL_HEIGHT,
              borderRadius: PILL_RADIUS,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
              paddingHorizontal: 8,
              borderWidth: 1,
              borderColor: dark ? 'rgba(246,206,107,0.42)' : 'rgba(209,154,42,0.3)',
              shadowColor: '#C98F22',
              shadowOpacity: 0.24,
              shadowRadius: 7,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <Ionicons name="wallet" size={15} color={dark ? '#2B1700' : '#5C3A00'} />
            <AppText
              color={dark ? '#2B1700' : '#5C3A00'}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={{ fontSize: 13, fontWeight: '800', letterSpacing: 0.1, flexShrink: 1 }}
            >
              {wallet.label}
            </AppText>
          </LinearGradient>
        </Pressable>
      ) : null}
    </View>
  );
}
