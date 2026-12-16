import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { resolveBadgeGender, VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { VIP_PROFILE_PALETTES } from '@/features/vip/vipTheme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';
import { profileVisuals } from '../profileVisuals';
import type { ProfileStats, PublicProfile } from '../types';
import { displayName } from '../utils';

interface ProfileHeroProps {
  profile: PublicProfile;
  stats?: ProfileStats | null;
  postCount?: number | null;
  /** Profil tamamlanma yüzdesi; verilirse fiyat rozetinin yanında gösterilir. */
  completion?: number | null;
  /** Adın yanındaki doğrulama işareti. */
  verified?: boolean;
  /** Çevrimiçi noktası; varsayılan açık. */
  online?: boolean;
  /** Kullanıcı adının altında gösterilecek ek bilgi (ülke, çevrimiçi, katılım). */
  meta?: ReactNode;
  /** Fiyat rozetlerinin yanına eklenen küçük rozetler (seviye vb.). */
  badges?: ReactNode;
  /** Kapak fotoğrafının üzerinde duran başlık satırı (kendi profilim). */
  header?: ReactNode;
  /** Kapak köşeleri kart gibi yuvarlatılsın mı (ziyaret edilen profil). */
  rounded?: boolean;
  children?: ReactNode;
}

const COVER_HEIGHT = 228;
const RING_SIZE = 108;

function compact(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}K`;
  return String(value);
}

function Stat({
  icon,
  value,
  label,
}: {
  icon: 'videocam' | 'eye' | 'call';
  value: string;
  label: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Ionicons name={icon} size={17} color={SIGO_BRAND.primary} />
      <AppText style={{ fontSize: 17, fontWeight: '800' }} numberOfLines={1}>
        {value}
      </AppText>
      <AppText variant="small" color={colors.muted} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

/** Profilin üst blokları: kapak fotoğrafı, seviye halkası, kimlik ve istatistikler. */
export function ProfileHero({
  profile,
  stats,
  postCount,
  completion,
  verified = false,
  online = true,
  meta,
  badges,
  header,
  rounded = false,
  children,
}: ProfileHeroProps) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const visual = profileVisuals(mode);
  const flags = useVipFlags(profile.id);
  const equippedFrame = useAvatarFrame(profile.id);
  const vipPalette =
    flags.isVip && flags.profileTheme ? VIP_PROFILE_PALETTES[flags.profileTheme] : null;
  const [copied, setCopied] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const coverUri = flags.isVip && flags.coverUrl ? flags.coverUrl : null;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  async function handleCopyId() {
    try {
      await Clipboard.setStringAsync(profile.publicId);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1600);
    } catch {
      // pano erişimi yoksa ID görünür kalır
    }
  }

  return (
    <View style={{ overflow: 'visible' }}>
      <View
        style={{
          height: COVER_HEIGHT,
          overflow: 'hidden',
          borderTopLeftRadius: rounded ? radius.xl : 0,
          borderTopRightRadius: rounded ? radius.xl : 0,
        }}
      >
        <Image
          source={coverUri ? { uri: coverUri } : visual.cover}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          contentFit="cover"
          contentPosition="center"
          cachePolicy="memory-disk"
          transition={180}
        />
        {coverUri ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('vip.cover.view')}
            onPress={() => setCoverOpen(true)}
            style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          />
        ) : null}
        <LinearGradient
          colors={[visual.coverScrim, 'rgba(0,0,0,0)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 128 }}
        />
        {vipPalette ? (
          <LinearGradient
            colors={vipPalette.coverOverlay}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            pointerEvents="none"
            style={{ position: 'absolute', top: 0, left: 0, right: 0, height: COVER_HEIGHT }}
          />
        ) : null}
        <LinearGradient
          colors={visual.coverFade}
          locations={visual.coverFadeLocations}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
        {header ? (
          <SafeAreaView
            edges={['top']}
            style={{ position: 'absolute', top: 0, left: 0, right: 0 }}
          >
            {header}
          </SafeAreaView>
        ) : null}
      </View>

      <View style={{ alignItems: 'center', marginTop: -(RING_SIZE / 2 + 4), paddingHorizontal: spacing.xl }}>
        <View style={{ width: RING_SIZE, height: RING_SIZE }}>
          {equippedFrame ? (
            <Avatar
              uri={profile.avatarUrl}
              name={displayName(profile)}
              size={RING_SIZE}
              frame={equippedFrame}
              onPress={profile.avatarUrl ? () => setPhotoOpen(true) : undefined}
              accessibilityLabel={t('profile.avatar.view')}
            />
          ) : (
            <LinearGradient
              colors={vipPalette ? vipPalette.ringGradient : visual.ringGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ flex: 1, borderRadius: RING_SIZE / 2, padding: 3 }}
            >
              <View
                style={{
                  flex: 1,
                  borderRadius: RING_SIZE / 2,
                  backgroundColor: colors.background,
                  padding: 3,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Avatar
                  uri={profile.avatarUrl}
                  name={displayName(profile)}
                  size={RING_SIZE - 14}
                  frame={null}
                  onPress={profile.avatarUrl ? () => setPhotoOpen(true) : undefined}
                  accessibilityLabel={t('profile.avatar.view')}
                />
              </View>
            </LinearGradient>
          )}

          {flags.showBadge ? (
            <LinearGradient
              colors={['#FFE08A', '#D19A2A']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                position: 'absolute',
                top: -4,
                right: -2,
                width: 28,
                height: 28,
                borderRadius: 14,
                borderWidth: 2,
                borderColor: colors.background,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <MaterialCommunityIcons name="crown" size={15} color="#5C3A00" />
            </LinearGradient>
          ) : null}

          {online ? (
            <View
              style={{
                position: 'absolute',
                bottom: 5,
                right: 3,
                width: 16,
                height: 16,
                borderRadius: 8,
                backgroundColor: '#3EDC81',
                borderWidth: 3,
                borderColor: colors.background,
              }}
            />
          ) : null}
        </View>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            marginTop: spacing.sm,
            alignSelf: 'stretch',
          }}
        >
          <AppText numberOfLines={1} style={{ fontSize: 24, fontWeight: '800', flexShrink: 1 }}>
            {displayName(profile)}
          </AppText>
          {verified ? (
            <VerifiedBadge
              size={18}
              gender={resolveBadgeGender(profile.gender, profile.identityGender)}
            />
          ) : null}
          {flags.showBadge ? <VipBadge size="sm" animated /> : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            @{profile.username}
          </AppText>
          <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: colors.muted }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.copyId')}
            hitSlop={8}
            onPress={() => void handleCopyId()}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
          >
            <AppText variant="caption" color={colors.muted}>
              {t('profile.idLabel')} {profile.publicId}
            </AppText>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={13}
              color={copied ? colors.success : colors.muted}
            />
          </Pressable>
        </View>

        {profile.gender ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}>
            <Ionicons
              name={
                profile.gender === 'female' ? 'female' : profile.gender === 'male' ? 'male' : 'male-female'
              }
              size={12}
              color={colors.muted}
            />
            <AppText variant="small" color={colors.muted}>
              {t(`gender.${profile.gender}`)}
            </AppText>
          </View>
        ) : null}

        {meta ? <View style={{ marginTop: 4, alignItems: 'center' }}>{meta}</View> : null}

        {profile.bio ? (
          <AppText
            variant="caption"
            color={colors.textSecondary}
            style={{ marginTop: spacing.sm, textAlign: 'center' }}
            numberOfLines={3}
          >
            {profile.bio}
          </AppText>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            marginTop: spacing.md,
          }}
        >
          {vipPalette && flags.profileTheme ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: radius.full,
                backgroundColor: vipPalette.accentSoft,
                borderWidth: 1,
                borderColor: vipPalette.accentBorder,
              }}
            >
              <Ionicons name="color-palette-outline" size={12} color={vipPalette.accentText} />
              <AppText variant="small" color={vipPalette.accentText} style={{ fontWeight: '700' }}>
                {t(`vip.theme.${flags.profileTheme}` as TranslationKey)}
              </AppText>
            </View>
          ) : null}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: radius.full,
              backgroundColor: colors.coinSoft,
            }}
          >
            <Ionicons name="logo-bitcoin" size={13} color={colors.coin} />
            <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
              {profile.pricePerMinute} {t('profile.statsPrice')}
            </AppText>
          </View>
          {completion !== null && completion !== undefined ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 5,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: radius.full,
                backgroundColor: visual.brandSoft,
              }}
            >
              <Ionicons name="flash" size={12} color={SIGO_BRAND.primary} />
              <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
                {completion}%
              </AppText>
            </View>
          ) : null}
          {badges}
        </View>

        <View
          style={{
            alignSelf: 'stretch',
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: spacing.md,
            paddingVertical: spacing.sm,
            borderRadius: radius.lg,
            backgroundColor: vipPalette ? vipPalette.accentSoft : visual.statSurface,
            borderWidth: 1,
            borderColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
          }}
        >
          <Stat
            icon="videocam"
            value={postCount === null || postCount === undefined ? '—' : compact(postCount)}
            label={t('feed.posts')}
          />
          <Stat icon="eye" value={stats ? compact(stats.views) : '—'} label={t('profile.statsViews')} />
          <Stat icon="call" value={stats ? compact(stats.calls) : '—'} label={t('profile.statsCalls')} />
        </View>

        {children ? (
          <View style={{ alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md }}>{children}</View>
        ) : null}
      </View>

      <FullscreenImageModal
        visible={photoOpen}
        uri={profile.avatarUrl}
        onClose={() => setPhotoOpen(false)}
      />
      <FullscreenImageModal
        visible={coverOpen}
        uri={coverUri}
        onClose={() => setCoverOpen(false)}
      />
    </View>
  );
}
