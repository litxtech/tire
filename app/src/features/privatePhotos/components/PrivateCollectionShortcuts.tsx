import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { PRIVATE_BADGE_GRADIENT, PRIVATE_PINK } from '../tokens';

function CollectionCard({
  title,
  subtitle,
  icon,
  watermark,
  gradient,
  borderColor,
  dark,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  watermark: ReactNode;
  gradient: [string, string];
  borderColor: string;
  dark: boolean;
  onPress: () => void;
}) {
  const iconBg = dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.82)';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        transform: [{ scale: pressed ? 0.97 : 1 }],
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height: 64,
          borderRadius: radius.lg - 2,
          borderWidth: 1,
          borderColor,
          paddingHorizontal: 10,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          overflow: 'hidden',
          shadowColor: '#000000',
          shadowOpacity: 0.06,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
        }}
      >
        <View pointerEvents="none" style={{ position: 'absolute', end: -6, bottom: -12, opacity: 0.09 }}>
          {watermark}
        </View>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 10,
            backgroundColor: iconBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
          <AppText style={{ fontSize: 13, fontWeight: '800' }} numberOfLines={1}>
            {title}
          </AppText>
          <AppText
            variant="small"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ fontSize: 10.5, lineHeight: 13 }}
          >
            {subtitle}
          </AppText>
        </View>
      </LinearGradient>
    </Pressable>
  );
}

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
  const collectionIcon = dark ? '#FF5EA8' : PRIVATE_PINK;
  const sectionOn = useFeature('profile.private_photos');
  const newOn = useFeature('private_photos.new');
  const collectionOn = useFeature('private_photos.collection');
  const salesOn = useFeature('private_photos.sales');
  if (!sectionOn || (!newOn && !collectionOn && !salesOn)) return null;

  return (
    <View style={{ gap: 8, marginTop: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1, minWidth: 0 }}>
          <View
            style={{
              width: 26,
              height: 26,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: dark ? 'rgba(255,255,255,0.08)' : '#FFE4F1',
            }}
          >
            <Ionicons name="lock-closed" size={13} color={PRIVATE_PINK} />
          </View>
          <AppText style={{ flex: 1, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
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
                paddingHorizontal: 13,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                shadowColor: PRIVATE_PINK,
                shadowOpacity: 0.3,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                elevation: 3,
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
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {collectionOn ? (
            <CollectionCard
              title={t('privatePhotos.collection.title')}
              subtitle={t('privatePhotos.collection.shortSubtitle')}
              icon={<Ionicons name="albums" size={15} color={collectionIcon} />}
              watermark={<Ionicons name="lock-closed" size={56} color={collectionIcon} />}
              gradient={collectionGradient}
              borderColor={collectionBorder}
              dark={dark}
              onPress={() => router.push('/private-photos/collection')}
            />
          ) : null}

          {salesOn ? (
            <CollectionCard
              title={t('privatePhotos.sales.title')}
              subtitle={t('privatePhotos.sales.shortSubtitle')}
              icon={<MaterialCommunityIcons name="hand-coin" size={15} color={colors.coin} />}
              watermark={<MaterialCommunityIcons name="hand-coin" size={56} color={colors.coin} />}
              gradient={salesGradient}
              borderColor={salesBorder}
              dark={dark}
              onPress={() => router.push('/private-photos/sales')}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
