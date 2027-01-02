import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import { memo, useCallback, useEffect, useRef, useState, type ComponentProps } from 'react';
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
import { useVipFlags } from '@/features/vip/flagsCache';
import { useVipTenure } from '@/features/vip/tenureCache';
import { VipWindowFrame } from '@/features/vip/components/VipWindowFrame';
import {
  isFemaleBroadcasterGender,
  useBroadcasterLevel,
} from '@/features/broadcasterLevels/cache';
import { BroadcasterWindowFrame } from '@/features/broadcasterLevels/BroadcasterWindowFrame';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useIsAgencyAccount } from '@/features/agencies/accountKind';
import { useLayoutLabel, useLayoutVariant } from '@/features/appLayout';
import { useCallableCallee } from '@/features/calls/calleePolicy';
import { countryName, flagEmoji, getCountry } from '@/features/countries/helpers';
import { useFeature } from '@/features/featureControls';
import { UserName } from '@/features/nameBadges/components/UserName';
import { fetchProfileAge } from '@/features/profile/preview';
import { isOfficialSigoAccount } from '@/features/profile/official';
import { useUserPreview } from '@/features/profile/UserPreviewProvider';
import { useI18n } from '@/i18n';
import { fetchMostSearchedProfiles, type MostSearchedProfile } from '../api';
import { DISCOVER_CARD_ASPECT } from './DiscoverCard';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * "En Sevilenler" rayı: Kişiler listesinin üstündeki yatay profil
 * pencere rayı. Sıralama kaynağı (aranma, coin kazancı, dakika) ve cinsiyet
 * filtresi yönetici ayarından gelir; görünürlük Özellik Kontrolü
 * `discover.most_searched` anahtarıyla kapatılır. Yönetici ayarına göre
 * kart rozeti ilgili ölçütü gösterir; henüz kaydı olmayan dolgu satırlarında
 * rozet çizilmez.
 *
 * Yönetici kontrolü iki katmanlıdır:
 *  - Özellik Kontrolü `discover.most_searched` anahtarı rayı tamamen kapatır.
 *  - Yerleşim Stüdyosu `discover.most_searched` düğümü başlığı yeniden
 *    adlandırır ve görünürlüğü belgeden yönetir.
 */
const CARD_WIDTH_MIN = 140;
const CARD_WIDTH_MAX = 168;
const MAX_RAIL_ITEMS = 12;
const NAME_ROW_GAP = 5;

const SCRIM_COLORS = ['rgba(0,0,0,0)', 'rgba(0,0,0,0.16)', 'rgba(0,0,0,0.88)'] as const;
const SCRIM_LOCATIONS = [0, 0.42, 1] as const;
const SHEEN_COLORS = [
  'rgba(255,255,255,0.13)',
  'rgba(255,255,255,0.04)',
  'rgba(255,255,255,0)',
] as const;

/** Profil kimliğinden türetilen kapak rengi; fotoğraf yoksa aynı kişi hep aynı renkte. */
function coverColors(seed: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  const hue = (hash * 7) % 360;
  return [`hsl(${hue}, 46%, 28%)`, `hsl(${(hue + 46) % 360}, 50%, 10%)`];
}

function railKey(profile: MostSearchedProfile): string {
  return profile.id;
}

/** Son başarılı ray içeriği: sekmeye dönüşte ray ilk kareden itibaren yerinde durur. */
let mostSearchedCache: MostSearchedProfile[] = [];
/** Disk önbelleği oturum başına bir kez okunur. */
let railDiskLoaded = false;
const RAIL_CACHE_KEY = 'sigo.discover.most-searched.v1';

/** Diskten okunan kaydı doğrular: bozuk/eksik satırlar rayı bozmaz. */
function parseRailCache(raw: string): MostSearchedProfile[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is MostSearchedProfile => {
      if (!entry || typeof entry !== 'object') return false;
      const row = entry as Partial<MostSearchedProfile>;
      return typeof row.id === 'string' && typeof row.username === 'string';
    });
  } catch {
    return [];
  }
}

/** İki ray içeriği görünür alanlarda aynı mı; aynıysa ray gereksiz yeniden çizilmez. */
function sameRailItems(a: MostSearchedProfile[], b: MostSearchedProfile[]): boolean {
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

interface MostSearchedRailProps {
  style?: StyleProp<ViewStyle>;
  onCall?: (userId: string) => void;
}

export function MostSearchedRail({ style, onCall }: MostSearchedRailProps) {
  const { t } = useI18n();
  const { width: windowWidth } = useWindowDimensions();
  const featureOn = useFeature('discover.most_searched');
  const layout = useLayoutVariant('discover.most_searched');
  const title = useLayoutLabel('discover.most_searched', t('discover.mostSearched.title'));
  const active = featureOn && layout.visible;
  const [items, setItems] = useState<MostSearchedProfile[]>(() => mostSearchedCache);
  // Ray ilk kez dolduğunda kısa, yumuşak bir süzülmeyle yerini alır; sonraki
  // ziyaretlerde içerik zaten bellekte olduğundan animasyon tekrarlanmaz.
  const [reveal] = useState(() => new Animated.Value(mostSearchedCache.length > 0 ? 1 : 0));
  const revealedRef = useRef(mostSearchedCache.length > 0);

  const cardWidth = Math.min(
    CARD_WIDTH_MAX,
    Math.max(CARD_WIDTH_MIN, Math.round(windowWidth * 0.42))
  );

  // Ray göründüğü her odaklanmada tazelenir: kullanıcı arama yapıp bir
  // profili açtıktan sonra geri döndüğünde sıralama güncel olur. Elde duran
  // içerik aynıysa ray hiç yeniden çizilmez; ekran tazelenmiş gibi görünmez.
  // Açılışta son oturumun rayı diskten anında çizilir, ağ arkadan gelir.
  useFocusEffect(
    useCallback(() => {
      if (!active) return undefined;
      let cancelled = false;
      const applyRows = (rows: MostSearchedProfile[]) => {
        if (cancelled) return;
        // Geçici boş yanıt (ağ hatası vb.) elde duran rayı silmez.
        if (rows.length === 0 && mostSearchedCache.length > 0) return;
        if (sameRailItems(mostSearchedCache, rows)) return;
        mostSearchedCache = rows;
        setItems(rows);
      };
      if (!railDiskLoaded) {
        railDiskLoaded = true;
        void AsyncStorage.getItem(RAIL_CACHE_KEY)
          .then((raw) => {
            if (!raw) return;
            const cachedRows = parseRailCache(raw);
            if (cachedRows.length > 0) applyRows(cachedRows);
          })
          .catch(() => undefined);
      }
      void fetchMostSearchedProfiles(MAX_RAIL_ITEMS).then((rows) => {
        if (cancelled) return;
        if (rows.length === 0 && mostSearchedCache.length > 0) return;
        if (sameRailItems(mostSearchedCache, rows)) return;
        mostSearchedCache = rows;
        setItems(rows);
        void AsyncStorage.setItem(RAIL_CACHE_KEY, JSON.stringify(rows)).catch(() => undefined);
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
    ({ item, index }: { item: MostSearchedProfile; index: number }) => (
      <MostSearchedTile profile={item} rank={index} width={cardWidth} onCall={onCall} />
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
          <Ionicons name="search-outline" size={15} color={colors.accent} />
        </View>
        <View style={styles.headText}>
          <AppText variant="caption" color={colors.text} numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('discover.mostSearched.count', { count: items.length })}
          </AppText>
        </View>
      </View>
      <FlatList
        horizontal
        data={items}
        keyExtractor={railKey}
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

const MostSearchedTile = memo(function MostSearchedTile({
  profile,
  rank,
  width,
  onCall,
}: {
  profile: MostSearchedProfile;
  rank: number;
  width: number;
  onCall?: (userId: string) => void;
}) {
  const { t, language, formatNumber } = useI18n();
  const { user } = useAuth();
  const { openUserPreview } = useUserPreview();
  const callEnabled = useFeature('discover.card_call');
  // Arama düğmesi aranabilirlik kuralına uyar: aynı cinsiyet yasağı (kadın
  // kadını, erkek erkeği arayamaz) ve calls.women_only_callees.
  const canCallCallee = useCallableCallee();
  const agencyBadgeOn = useFeature('discover.agency_badge');
  const vipFlags = useVipFlags(profile.id);
  const vipTenure = useVipTenure(profile.id);
  const broadcasterHint = isFemaleBroadcasterGender(profile.gender);
  const broadcasterLevel = useBroadcasterLevel(profile.id, broadcasterHint);
  const broadcasterFrameLevel =
    broadcasterHint && broadcasterLevel?.isBroadcaster && broadcasterLevel.level
      ? broadcasterLevel.level.code
      : null;
  const isAgencyAccount = useIsAgencyAccount(profile.id);
  const isSelf = Boolean(user && user.id === profile.id);
  const [age, setAge] = useState<number | null>(null);
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchProfileAge(profile.id)
      .then((value) => {
        if (active) setAge(value);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [profile.id]);

  const fallbackName = t('common.user');
  const displayName =
    profile.firstName?.trim() || (profile.username ? `@${profile.username}` : fallbackName);
  const isOfficialAccount = isOfficialSigoAccount(profile.id);
  const fullName = [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() || displayName;
  const nameLabel =
    age === null || isOfficialAccount ? displayName : `${displayName}, ${age}`;
  const country = isOfficialAccount ? null : getCountry(profile.countryCode);
  const countryLabel = country ? countryName(country, language) : null;
  const rawImage = profile.coverUrl ?? profile.avatarUrl;
  const mainUri = rawImage && failedImageUrl !== rawImage ? rawImage : null;
  const showStats = profile.metricValue > 0;
  const showAgencyBadge = agencyBadgeOn && isAgencyAccount;
  const gender = profile.identityGender;
  const genderLabel =
    isOfficialAccount
      ? null
      : gender === 'female'
        ? t('discover.new.genderWomen')
        : gender === 'male'
          ? t('discover.new.genderMen')
          : null;
  const genderTint = gender === 'female' ? '#F472B6' : '#60A5FA';
  const genderIcon: IconName = gender === 'female' ? 'female' : 'male';
  const priceLabel =
    profile.pricePerMinute > 0 && !isOfficialAccount
      ? t('discover.pricePerMinute', { price: formatNumber(profile.pricePerMinute) })
      : null;
  const metricLabel =
    profile.metricKind === 'coins'
      ? t('discover.mostSearched.coins', { count: formatNumber(profile.metricValue) })
      : profile.metricKind === 'minutes'
        ? t('discover.mostSearched.minutes', { count: formatNumber(profile.metricValue) })
        : t('discover.mostSearched.searches', { count: formatNumber(profile.metricValue) });

  const a11yLabel = [
    nameLabel,
    genderLabel,
    countryLabel,
    priceLabel,
    showStats ? metricLabel : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const open = () => {
    if (!profile.username) return;
    openUserPreview({
      id: profile.id,
      username: profile.username,
      firstName: profile.firstName,
      lastName: profile.lastName,
      avatarUrl: profile.avatarUrl,
      countryCode: profile.countryCode,
      identityVerified: profile.identityVerified,
      identityGender: profile.identityGender,
      pricePerMinute: profile.pricePerMinute,
      isOnline: profile.isOnline,
      inCall: profile.inCall,
    });
  };

  const card = (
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

        {showStats || profile.inCall || profile.isOnline || showAgencyBadge ? (
          <View style={styles.topLeftStack} pointerEvents="none">
            {showStats ? (
              <View style={[styles.rankBadge, rank < 3 ? RANK_STYLES[rank] : null]}>
                <AppText color="#FFFFFF" style={styles.rankText}>
                  {rank + 1}
                </AppText>
              </View>
            ) : null}
            {profile.inCall || profile.isOnline ? (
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
            ) : null}
            {showAgencyBadge ? (
              <View style={styles.agencyPill}>
                <Ionicons name="business-outline" size={11} color="#FFFFFF" />
                <AppText variant="small" style={styles.statusText}>
                  {t('discover.agencyBadge')}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        {showStats || genderLabel ? (
          <View style={styles.topRightStack} pointerEvents="none">
            {showStats ? (
              <View style={styles.countChip}>
                <Ionicons
                  name={
                    profile.metricKind === 'coins'
                      ? 'logo-bitcoin'
                      : profile.metricKind === 'minutes'
                        ? 'time'
                        : 'search'
                  }
                  size={10}
                  color={profile.metricKind === 'coins' ? '#F6D48B' : '#FFFFFF'}
                />
                <AppText color="#FFFFFF" style={styles.countText}>
                  {formatNumber(profile.metricValue)}
                </AppText>
              </View>
            ) : null}
            {genderLabel ? (
              <View
                style={[
                  styles.genderPill,
                  gender === 'female' ? styles.genderPillFemale : styles.genderPillMale,
                ]}
              >
                <Ionicons name={genderIcon} size={10} color={genderTint} />
                <AppText color={genderTint} style={styles.genderText}>
                  {genderLabel}
                </AppText>
              </View>
            ) : null}
          </View>
        ) : null}

        <View style={styles.overlay}>
          <View style={styles.bottomRow}>
            <View style={styles.infoColumn}>
              <View style={styles.nameRow}>
                <UserName
                  name={nameLabel}
                  userId={profile.id}
                  surface="list"
                  badgeSize="sm"
                  variant="body"
                  numberOfLines={1}
                  gap={NAME_ROW_GAP}
                  style={styles.nameText}
                  trailing={
                    <>
                      {profile.identityVerified ? (
                        <VerifiedBadge size={13} gender={profile.identityGender} />
                      ) : null}
                      {vipFlags.showBadge ? <VipBadge size="xs" /> : null}
                    </>
                  }
                />
              </View>
              {!isOfficialAccount ? (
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
              ) : null}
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
                accessibilityLabel={`${t('discover.call')} · ${nameLabel}`}
                hitSlop={6}
                onPress={(event) => {
                  event.stopPropagation();
                  onCall(profile.id);
                }}
                style={({ pressed }) => [styles.callButton, pressed ? { opacity: 0.8 } : null]}
              >
                <Ionicons name="videocam" size={16} color="#FFFFFF" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Pressable>
  );

  return broadcasterFrameLevel ? (
    <BroadcasterWindowFrame level={broadcasterFrameLevel} radius={radius.lg} style={{ width }}>
      {card}
    </BroadcasterWindowFrame>
  ) : (
    <VipWindowFrame
      enabled={!broadcasterHint && vipFlags.isVip}
      level={vipTenure.memberLevel ?? 'member'}
      radius={radius.lg}
      style={{ width }}
    >
      {card}
    </VipWindowFrame>
  );
});

/** İlk üç sıra madalya tonunda: altın, gümüş, bronz. */
const RANK_STYLES = [
  { backgroundColor: '#D97706' },
  { backgroundColor: '#64748B' },
  { backgroundColor: '#B45309' },
] as const;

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
      backgroundColor: colors.accentSoft,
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
    railContent: {
      gap: spacing.sm,
      paddingVertical: spacing.xs,
    },
    card: {
      width: '100%',
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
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
      borderColor: 'rgba(255,255,255,0.3)',
      backgroundColor: 'rgba(0,0,0,0.22)',
    },
    topLeftStack: {
      position: 'absolute',
      top: spacing.sm,
      start: spacing.sm,
      alignItems: 'flex-start',
      gap: 4,
    },
    rankBadge: {
      minWidth: 22,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 6,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.62)',
    },
    rankText: {
      fontSize: 11,
      lineHeight: 14,
      fontWeight: '900',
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
    agencyPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.32)',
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
    topRightStack: {
      position: 'absolute',
      top: spacing.sm,
      end: spacing.sm,
      alignItems: 'flex-end',
      gap: 4,
    },
    countChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    countText: {
      fontSize: 10.5,
      lineHeight: 13,
      fontWeight: '800',
    },
    genderPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderWidth: 1,
    },
    genderPillFemale: {
      borderColor: 'rgba(244,114,182,0.68)',
    },
    genderPillMale: {
      borderColor: 'rgba(96,165,250,0.68)',
    },
    genderText: {
      fontSize: 10,
      lineHeight: 12.5,
      fontWeight: '700',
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
      backgroundColor: colors.accent,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1.5,
      borderColor: 'rgba(255,255,255,0.85)',
      shadowColor: '#000000',
      shadowOpacity: 0.3,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      elevation: 4,
    },
  })
);
