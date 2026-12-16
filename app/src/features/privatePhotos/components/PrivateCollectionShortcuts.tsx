import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { PRIVATE_BADGE_GRADIENT, PRIVATE_PINK } from '../tokens';

/** Profildeki Özel Koleksiyon girişi: koleksiyonum, paylaşımlarım ve yeni paylaşım. */
export function PrivateCollectionShortcuts() {
  const { t } = useI18n();
  const { mode } = useTheme();
  const router = useRouter();
  const dark = isDarkTheme(mode);

  const collectionGradient: [string, string] = dark
    ? ['#3B0E29', '#1E0715']
    : ['#FFE9F4', '#FFD4E7'];
  const collectionBorder = dark ? 'rgba(255,22,133,0.34)' : '#FFC2DB';
  const salesGradient: [string, string] = dark
    ? ['#2D2111', '#171007']
    : ['#FFFAEC', '#FFECC4'];
  const salesBorder = dark ? 'rgba(245,197,66,0.3)' : '#F4D58D';
  const iconBg = dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.78)';
  const collectionIcon = dark ? '#FF5EA8' : PRIVATE_PINK;
  const sectionOn = useFeature('profile.private_photos');
  const newOn = useFeature('private_photos.new');
  const collectionOn = useFeature('private_photos.collection');
  const salesOn = useFeature('private_photos.sales');
  if (!sectionOn || (!newOn && !collectionOn && !salesOn)) return null;

  return (
    <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          <Ionicons name="lock-closed" size={14} color={PRIVATE_PINK} />
          <AppText style={{ flex: 1, fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
            {t('privatePhotos.profile.section')}
          </AppText>
        </View>
        {newOn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('privatePhotos.sell.cta')}
          onPress={() => router.push('/private-photos/new')}
          style={({ pressed }) => ({ opacity: pressed ? 0.86 : 1 })}
        >
          <LinearGradient
            colors={PRIVATE_BADGE_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 30,
              borderRadius: radius.full,
              paddingHorizontal: 11,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              shadowColor: '#FF1685',
              shadowOpacity: 0.26,
              shadowRadius: 9,
              shadowOffset: { width: 0, height: 3 },
              elevation: 2,
            }}
          >
            <Ionicons name="add" size={15} color="#FFFFFF" />
            <AppText color="#FFFFFF" numberOfLines={1} style={{ fontSize: 12, fontWeight: '800' }}>
              {t('privatePhotos.sell.short')}
            </AppText>
          </LinearGradient>
        </Pressable>
        ) : null}
      </View>

      {collectionOn || salesOn ? (
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {collectionOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/private-photos/collection')}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, opacity: pressed ? 0.86 : 1 })}
        >
          <LinearGradient
            colors={collectionGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 86,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: collectionBorder,
              padding: spacing.md,
              justifyContent: 'space-between',
              overflow: 'hidden',
            }}
          >
            <View pointerEvents="none" style={{ position: 'absolute', end: -8, bottom: -14, opacity: 0.1 }}>
              <Ionicons name="lock-closed" size={72} color={collectionIcon} />
            </View>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: iconBg,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="albums" size={16} color={collectionIcon} />
            </View>
            <View style={{ gap: 1 }}>
              <AppText style={{ fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                {t('privatePhotos.collection.title')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {t('privatePhotos.collection.shortSubtitle')}
              </AppText>
            </View>
          </LinearGradient>
        </Pressable>
        ) : null}

        {salesOn ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/private-photos/sales')}
          style={({ pressed }) => ({ flex: 1, minWidth: 0, opacity: pressed ? 0.86 : 1 })}
        >
          <LinearGradient
            colors={salesGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 86,
              borderRadius: radius.lg,
              borderWidth: 1,
              borderColor: salesBorder,
              padding: spacing.md,
              justifyContent: 'space-between',
              overflow: 'hidden',
            }}
          >
            <View pointerEvents="none" style={{ position: 'absolute', end: -8, bottom: -14, opacity: 0.12 }}>
              <MaterialCommunityIcons name="hand-coin" size={72} color={colors.coin} />
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 4,
              }}
            >
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 16,
                  backgroundColor: iconBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <MaterialCommunityIcons name="hand-coin" size={17} color={colors.coin} />
              </View>
              <View
                style={{
                  paddingHorizontal: 6,
                  height: 18,
                  borderRadius: radius.full,
                  backgroundColor: colors.coinSoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText style={{ fontSize: 9.5, fontWeight: '800', color: colors.coin }}>
                  %60 · %40
                </AppText>
              </View>
            </View>
            <View style={{ gap: 1 }}>
              <AppText style={{ fontSize: 14.5, fontWeight: '800' }} numberOfLines={1}>
                {t('privatePhotos.sales.title')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                {t('privatePhotos.sales.shortSubtitle')}
              </AppText>
            </View>
          </LinearGradient>
        </Pressable>
        ) : null}
      </View>
      ) : null}
    </View>
  );
}
