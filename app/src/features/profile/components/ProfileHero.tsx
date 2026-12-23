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
import { RichBadge } from '@/components/ui/RichBadge';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { VIP_PROFILE_PALETTES } from '@/features/vip/vipTheme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';
import { profileVisuals } from '../profileVisuals';
import { genderOption } from '../genders';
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
  iconBg,
}: {
  icon: 'videocam' | 'eye' | 'call';
  value: string;
  label: string;
  iconBg: string;
}) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: iconBg,
        }}
      >
        <Ionicons name={icon} size={15} color={SIGO_BRAND.primary} />
      </View>
      <AppText
        style={{ fontSize: 18, lineHeight: 22, fontWeight: '800', letterSpacing: -0.3 }}
        numberOfLines={1}
      >
        {value}
      </AppText>
      <AppText
        style={{ fontSize: 10.5, lineHeight: 14, fontWeight: '600', color: colors.muted }}
        numberOfLines={1}
      >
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
  const profileGenderMeta = genderOption(profile.gender);
  const visual = profileVisuals(mode);
  const flags = useVipFlags(profile.id);
  const equippedFrame = useAvatarFrame(profile.id);
  const vipPalette =
    flags.isVip && flags.profileTheme ? VIP_PROFILE_PALETTES[flags.profileTheme] : null;
  const [copied, setCopied] = useState(false);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [coverOpen, setCoverOpen] = useState(false);
  const coverUri = flags.isVip && flags.coverUrl ? flags.coverUrl : null;
  const statIconBg = mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.78)';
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

      <View style={{ alignItems: 'center', marginTop: -(RING_SIZE / 2 + 4), paddingHorizontal: spacing.lg }}>
        <View
          style={{
            width: RING_SIZE,
            height: RING_SIZE,
            shadowColor: '#FF1685',
            shadowOpacity: 0.24,
            shadowRadius: 14,
            shadowOffset: { width: 0, height: 6 },
            elevation: 8,
          }}
        >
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
            gap: 6,
            marginTop: 10,
            alignSelf: 'stretch',
          }}
        >
          <AppText
            numberOfLines={1}
            style={{ fontSize: 25, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 }}
          >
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

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: 6,
            marginTop: 6,
          }}
        >
          <AppText
            variant="caption"
            color={colors.textSecondary}
            numberOfLines={1}
            style={{ fontSize: 13.5, fontWeight: '600' }}
          >
            @{profile.username}
          </AppText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('profile.copyId')}
            hitSlop={8}
            onPress={() => void handleCopyId()}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 9,
              paddingVertical: 4,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <AppText
              variant="small"
              color={colors.textSecondary}
              style={{ fontSize: 11, fontWeight: '700' }}
            >
              {t('profile.idLabel')} {profile.publicId}
            </AppText>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={12}
              color={copied ? colors.success : colors.muted}
            />
          </Pressable>
        </View>

        {profileGenderMeta || meta ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 6,
              marginTop: 8,
            }}
          >
            {profileGenderMeta ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: radius.full,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Ionicons name={profileGenderMeta.icon} size={12} color={colors.muted} />
                <AppText
                  variant="small"
                  color={colors.textSecondary}
                  style={{ fontWeight: '600' }}
                >
                  {t(profileGenderMeta.labelKey)}
                </AppText>
              </View>
            ) : null}
            {meta}
          </View>
        ) : null}

        {profile.bio ? (
          <AppText
            style={{
              marginTop: 10,
              textAlign: 'center',
              fontSize: 13.5,
              lineHeight: 19,
              color: colors.textSecondary,
            }}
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
            gap: 7,
            marginTop: spacing.md,
          }}
        >
          {vipPalette && flags.profileTheme ? (
            <View
              style={{
                height: 30,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 11,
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
          <LinearGradient
            colors={['#FFF4C7', '#FFD34D', '#F2A400']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              height: 30,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: 11,
              borderRadius: radius.full,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.7)',
              shadowColor: '#FFB300',
              shadowOpacity: 0.45,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Ionicons name="logo-bitcoin" size={12} color="#3A2200" />
            <AppText
              style={{ fontSize: 11.5, fontWeight: '800', color: '#3A2200' }}
            >
              {profile.pricePerMinute} {t('profile.statsPrice')}
            </AppText>
          </LinearGradient>
          {profile.isRich ? <RichBadge size="sm" /> : null}
          {completion !== null && completion !== undefined ? (
            <View
              style={{
                height: 30,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 11,
                borderRadius: radius.full,
                backgroundColor: visual.brandSoft,
                borderWidth: 1,
                borderColor: visual.brandBorder,
              }}
            >
              <Ionicons name="flash" size={12} color={SIGO_BRAND.primary} />
              <AppText
                style={{ fontSize: 11.5, fontWeight: '800', color: SIGO_BRAND.primary }}
              >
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
            paddingVertical: 11,
            paddingHorizontal: 4,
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
            iconBg={statIconBg}
          />
          <View
            style={{
              width: 1,
              alignSelf: 'stretch',
              marginVertical: 6,
              backgroundColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
            }}
          />
          <Stat
            icon="eye"
            value={stats ? compact(stats.views) : '—'}
            label={t('profile.statsViews')}
            iconBg={statIconBg}
          />
          <View
            style={{
              width: 1,
              alignSelf: 'stretch',
              marginVertical: 6,
              backgroundColor: vipPalette ? vipPalette.accentBorder : visual.statBorder,
            }}
          />
          <Stat
            icon="call"
            value={stats ? compact(stats.calls) : '—'}
            label={t('profile.statsCalls')}
            iconBg={statIconBg}
          />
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
