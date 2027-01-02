import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { useFeature } from '@/features/featureControls';
import { UserName } from '@/features/nameBadges/components/UserName';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { useVipStatusState } from '@/features/vip/statusStore';
import { useVipTenure } from '@/features/vip/tenureCache';
import { VipWindowFrame } from '@/features/vip/components/VipWindowFrame';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { useI18n } from '@/i18n';
import { fetchDiscoverVipProfiles, type VipShowcaseProfile } from '../api';
import { DISCOVER_CARD_ASPECT } from './DiscoverCard';

/**
 * "VIP Vitrini" rayı: Keşfet listesinin üstünde VIP üyeleri öne çıkaran
 * altın temalı yatay şerit. Görünürlük Özellik Kontrolü `discover.vip_showcase`
 * anahtarıyla kapatılır. Üye olmayanlara başlıkta "Sen de VIP ol" daveti
 * gösterilir; davet dokunuşu VIP satış sayfasına götürür.
 */
const CARD_WIDTH_MIN = 140;
const CARD_WIDTH_MAX = 168;
const MAX_RAIL_ITEMS = 12;
const NAME_ROW_GAP = 5;

const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.18)', 'rgba(0,0,0,0.9)'] as const;
const SCRIM_LOCATIONS = [0, 0.42, 1] as const;
const SHEEN_COLORS = [
  'rgba(255,255,255,0.13)',
  'rgba(255,255,255,0.04)',
  'rgba(255,255,255,0)',
] as const;

function coverColors(seed: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  const hue = (hash * 7) % 360;
  return [`hsl(${hue}, 46%, 28%)`, `hsl(${(hue + 46) % 360}, 50%, 10%)`];
}

let vipShowcaseCache: VipShowcaseProfile[] = [];
let showcaseDiskLoaded = false;
const SHOWCASE_CACHE_KEY = 'sigo.discover.vip-showcase.v1';

function parseShowcaseCache(raw: string): VipShowcaseProfile[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is VipShowcaseProfile => {
      if (!entry || typeof entry !== 'object') return false;
      const row = entry as Partial<VipShowcaseProfile>;
      return typeof row.id === 'string' && typeof row.username === 'string';
    });
  } catch {
    return [];
  }
}

function sameShowcaseItems(a: VipShowcaseProfile[], b: VipShowcaseProfile[]): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index] as unknown as Record<string, unknown>;
    const right = b[index] as unknown as Record<string, unknown>;
    if (left === right) continue;
    for (const key of Object.keys(right)) {
      if (left[key] !== right[key]) return false;
    }
  }
  return true;
}

interface VipShowcaseRailProps {
  style?: StyleProp<ViewStyle>;
  onCall?: (userId: string) => void;
}

export function VipShowcaseRail({ style, onCall }: VipShowcaseRailProps) {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const featureOn = useFeature('discover.vip_showcase');
  const vipScreenOn = useFeature('vip.screen');
  const { snapshot } = useVipStatusState();
  const isVip = Boolean(snapshot?.isVip);
  const active = featureOn;
  const [items, setItems] = useState<VipShowcaseProfile[]>(() => vipShowcaseCache);
  const [reveal] = useState(() => new Animated.Value(vipShowcaseCache.length > 0 ? 1 : 0));
  const revealedRef = useRef(vipShowcaseCache.length > 0);

  const cardWidth = Math.min(
    CARD_WIDTH_MAX,
    Math.max(CARD_WIDTH_MIN, Math.round(windowWidth * 0.42))
  );

  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      let cancelled = false;
      const applyRows = (rows: VipShowcaseProfile[]) => {
        if (cancelled) return;
        if (rows.length === 0 && vipShowcaseCache.length > 0) return;
        if (sameShowcaseItems(vipShowcaseCache, rows)) return;
        vipShowcaseCache = rows;
        setItems(rows);
      };
      if (!showcaseDiskLoaded) {
        showcaseDiskLoaded = true;
        void AsyncStorage.getItem(SHOWCASE_CACHE_KEY)
          .then((raw) => {
            if (!raw) return;
            const cachedRows = parseShowcaseCache(raw);
            if (cachedRows.length > 0) applyRows(cachedRows);
          })
          .catch(() => undefined);
      }
      void fetchDiscoverVipProfiles(MAX_RAIL_ITEMS).then((rows) => {
        if (cancelled) return;
        if (rows.length === 0 && vipShowcaseCache.length > 0) return;
        if (sameShowcaseItems(vipShowcaseCache, rows)) return;
        vipShowcaseCache = rows;
        setItems(rows);
        if (rows.length > 0) {
          void AsyncStorage.setItem(SHOWCASE_CACHE_KEY, JSON.stringify(rows)).catch(() => undefined);
        }
      });
      return () => {
        cancelled = true;
      };
    }, [active])
  );

  const hasItems = items.length > 0;

  useEffect(() => {
    if (!active || !hasItems || revealedRef.current) return undefined;
    revealedRef.current = true;
    reveal.setValue(0);
    const animation = Animated.timing(reveal, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [active, hasItems, reveal]);

  const renderItem = useCallback(
    ({ item }: { item: VipShowcaseProfile }) => (
      <VipShowcaseTile profile={item} width={cardWidth} onCall={onCall} />
    ),
    [cardWidth, onCall]
  );

  if (!active || items.length === 0) return null;

  return (
    <Animated.View
      style={[
        styles.root,
        style,
        {
          opacity: reveal,
          transform: [
            { translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        },
      ]}
    >
      <View style={styles.head}>
        <View style={styles.headIcon}>
          <MaterialCommunityIcons name="crown" size={15} color={VIP_COLORS.gold} />
        </View>
        <View style={styles.headText}>
          <AppText variant="caption" color={colors.text} numberOfLines={1} style={styles.title}>
            {t('discover.vipShowcase.title')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('discover.vipShowcase.subtitle')}
          </AppText>
        </View>
        {!isVip && vipScreenOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discover.vipShowcase.cta')}
            hitSlop={6}
            onPress={() => router.push('/vip')}
            style={({ pressed }) => [styles.headerCta, pressed ? { opacity: 0.85 } : null]}
          >
            <MaterialCommunityIcons name="crown-outline" size={12} color={VIP_COLORS.goldInk} />
            <AppText style={styles.headerCtaText}>{t('discover.vipShowcase.cta')}</AppText>
            <Ionicons
              name={isRTL ? 'chevron-back' : 'chevron-forward'}
              size={12}
              color={VIP_COLORS.goldInk}
            />
          </Pressable>
        ) : null}
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(profile) => profile.id}
        renderItem={renderItem}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railContent}
        initialNumToRender={4}
        maxToRenderPerBatch={4}
        windowSize={3}
      />
    </Animated.View>
  );
}

const VipShowcaseTile = memo(function VipShowcaseTile({
  profile,
  width,
  onCall,
}: {
  profile: VipShowcaseProfile;
  width: number;
  onCall?: (userId: string) => void;
}) {
  const { t, language, formatNumber } = useI18n();
  const { user } = useAuth();
  const { openUserPreview } = useUserPreview();
  const vipTenure = useVipTenure(profile.id);
  const callEnabled = useFeature('discover.card_call');
  const canCallCallee = useCallableCallee();
  const isSelf = Boolean(user && user.id === profile.id);
  const isOfficialAccount = isOfficialSigoAccount(profile.id);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  const fallbackName = t('common.user');
  const displayName =
    profile.firstName?.trim() || (profile.username ? `@${profile.username}` : fallbackName);
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || displayName;
  const country = isOfficialAccount ? null : getCountry(profile.countryCode);
  const countryLabel = country ? countryName(country, language) : null;
  const rawImage = profile.coverUrl ?? profile.avatarUrl;
  const mainUri = rawImage && failedImageUrl !== rawImage ? rawImage : null;
  const priceLabel =
    !isOfficialAccount && profile.pricePerMinute > 0
      ? t('discover.pricePerMinute', { price: formatNumber(profile.pricePerMinute) })
      : null;

  const a11yLabel = [fullName, countryLabel, priceLabel, t('discover.vipShowcase.badge')]
    .filter(Boolean)
    .join(' · ');

  const open = () => {
    if (!profile.username) return;
    openUserPreview({
      id: profile.id,
      username: profile.username,
      firstName: profile.firstName,
      lastName: profile.lastName,
      bio: profile.bio,
      avatarUrl: profile.avatarUrl,
      countryCode: profile.countryCode,
      identityVerified: profile.identityVerified,
      identityGender: profile.identityGender,
      pricePerMinute: profile.pricePerMinute,
      isVip: true,
      isRich: profile.isRich,
      isOnline: profile.isOnline,
      inCall: profile.inCall,
    });
  };

  return (
    <VipWindowFrame
      enabled
      level={vipTenure.memberLevel ?? 'member'}
      radius={radius.lg}
      style={{ width }}
    >
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel || fullName}
      onPress={open}
      style={({ pressed }) => [styles.card, pressed ? { opacity: 0.94 } : null]}
    >
      <View style={styles.media}>
        {mainUri ? (
          <Image
            source={{ uri: mainUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            onError={() => setFailedImageUrl(mainUri)}
          />
        ) : (
          <>
            <LinearGradient
              colors={coverColors(profile.id)}
              start={{ x: 0, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.fallbackAvatar}>
              <View style={styles.avatarRing}>
                <Avatar uri={profile.avatarUrl} name={displayName} userId={profile.id} size={44} />
              </View>
            </View>
          </>
        )}

        <LinearGradient
          colors={SHEEN_COLORS}
          locations={[0, 0.42, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0.45, y: 1 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <LinearGradient
          colors={SCRIM_COLORS}
          locations={SCRIM_LOCATIONS}
          style={styles.scrim}
          pointerEvents="none"
        />

        {profile.isOnline || profile.inCall ? (
          <View style={styles.topLeftStack} pointerEvents="none">
            <View style={styles.statusPill}>
              {profile.inCall ? (
                <PulseDot size={6} color={colors.danger} />
              ) : (
                <View style={[styles.statusDot, { backgroundColor: colors.success }]} />
              )}
              <AppText variant="small" style={styles.statusText}>
                {profile.inCall ? t('discover.inCall') : t('discover.online')}
              </AppText>
            </View>
          </View>
        ) : null}

        <View style={styles.vipCorner} pointerEvents="none">
          <VipBadge size="xs" />
        </View>

        <View style={styles.overlay}>
          <View style={styles.bottomRow}>
            <View style={styles.infoColumn}>
              <View style={styles.nameRow}>
                <UserName
                  name={displayName}
                  userId={profile.id}
                  surface="list"
                  badgeSize="sm"
                  variant="body"
                  numberOfLines={1}
                  gap={NAME_ROW_GAP}
                  style={styles.nameText}
                  trailing={
                    profile.identityVerified ? (
                      <VerifiedBadge size={13} gender={profile.identityGender} />
                    ) : null
                  }
                />
              </View>
              <View style={styles.metaRow}>
                {country ? (
                  <AppText style={styles.flag}>{flagEmoji(country.code)}</AppText>
                ) : (
                  <Ionicons name="earth-outline" size={12} color="rgba(255,255,255,0.82)" />
                )}
                <AppText
                  variant="small"
                  color="rgba(255,255,255,0.92)"
                  numberOfLines={1}
                  style={styles.metaText}
                >
                  {country ? countryName(country, language) : '—'}
                </AppText>
              </View>
              {priceLabel ? (
                <View style={styles.priceRow}>
                  <Ionicons name="logo-bitcoin" size={11} color="#F6D48B" />
                  <AppText
                    variant="small"
                    color="#F6D48B"
                    numberOfLines={1}
                    style={styles.priceText}
                  >
                    {priceLabel}
                  </AppText>
                </View>
              ) : null}
            </View>
            {callEnabled && onCall && !isSelf && !isOfficialAccount && canCallCallee(profile.gender) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${t('discover.call')} · ${displayName}`}
                hitSlop={6}
                onPress={(event) => {
                  event.stopPropagation();
                  onCall(profile.id);
                }}
                style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
              >
                <Ionicons name="videocam" size={16} color={VIP_COLORS.goldInk} />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
    </VipWindowFrame>
  );
});

const styles = themedStyles(() =>
  StyleSheet.create({
    root: {
      gap: spacing.xs,
    },
    head: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: 2,
    },
    headIcon: {
      width: 28,
      height: 28,
      borderRadius: 10,
      backgroundColor: 'rgba(245,196,81,0.16)',
      borderWidth: 1,
      borderColor: 'rgba(245,196,81,0.35)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    headText: {
      flex: 1,
      gap: 0,
    },
    title: {
      fontWeight: '800',
    },
    headerCta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 28,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: VIP_COLORS.gold,
      flexShrink: 0,
    },
    headerCtaText: {
      fontSize: 11.5,
      fontWeight: '800',
      color: VIP_COLORS.goldInk,
    },
    railContent: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    card: {
      width: '100%',
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: 'rgba(245,196,81,0.38)',
      overflow: 'hidden',
    },
    media: {
      width: '100%',
      aspectRatio: DISCOVER_CARD_ASPECT,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    scrim: {
      position: 'absolute',
      start: 0,
      end: 0,
      bottom: 0,
      height: '68%',
    },
    fallbackAvatar: {
      position: 'absolute',
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarRing: {
      padding: 2.5,
      borderRadius: radius.full,
      borderWidth: 2,
      borderColor: 'rgba(245,196,81,0.55)',
      backgroundColor: 'rgba(0,0,0,0.22)',
    },
    topLeftStack: {
      position: 'absolute',
      top: spacing.sm,
      start: spacing.sm,
      alignItems: 'flex-start',
      gap: 4,
    },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusText: {
      color: '#FFFFFF',
      fontSize: 10,
      lineHeight: 12.5,
      fontWeight: '600',
    },
    vipCorner: {
      position: 'absolute',
      top: spacing.sm,
      end: spacing.sm,
    },
    overlay: {
      position: 'absolute',
      start: 10,
      end: 10,
      bottom: 10,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    infoColumn: {
      flex: 1,
      flexShrink: 1,
      gap: 1,
      paddingEnd: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: NAME_ROW_GAP,
    },
    nameText: {
      flexShrink: 1,
      color: '#FFFFFF',
      fontSize: 14.5,
      lineHeight: 18,
      fontWeight: '700',
      textShadowColor: 'rgba(0,0,0,0.55)',
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    flag: {
      fontSize: 11.5,
      lineHeight: 14,
    },
    metaText: {
      flexShrink: 1,
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '600',
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    priceText: {
      flexShrink: 1,
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '800',
    },
    callButton: {
      flexShrink: 0,
      width: 32,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: VIP_COLORS.gold,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
