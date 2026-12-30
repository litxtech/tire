import { Ionicons } from '@expo/vector-icons';
import { router, useIsFocused } from 'expo-router';
import { memo, useCallback, useEffect, useMemo } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import { useI18n } from '@/i18n';
import { openLive } from './goLive';
import { loadLiveDirectory, subscribeLiveDirectory, useLiveDirectory } from './liveStore';
import type { LiveRoom } from './types';

/** "Canlı" işareti rengi (tema fark etmez: anlamı canlı). */
const LIVE_RED = '#F43F5E';
/** Hikâye halkası 76'dır; canlı avatar ondan bir tık küçük durur. */
const RING_SIZE = 62;
/** Halkanın içindeki avatar: 62 − 2×(kenarlık 2.5 + iç boşluk 2.5). */
const AVATAR_SIZE = 52;
const ITEM_WIDTH = 68;
const LABEL_HEIGHT = 16;
const ITEM_GAP = 4;
const TRAY_PADDING_V = spacing.xs;
const ITEM_HEIGHT = RING_SIZE + ITEM_GAP + LABEL_HEIGHT;
/** Raya en çok kaç yayın dizilir; gerisi "Tüm yayınları gör"e kalır. */
const MAX_RAIL_ROOMS = 12;

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

const labelStyle = {
  width: ITEM_WIDTH,
  height: LABEL_HEIGHT,
  lineHeight: LABEL_HEIGHT,
  fontSize: 11,
  textAlign: 'center' as const,
  // Android'de yazı tipi dolgusu 16dp'lik kutuda satırı alta itmesin.
  includeFontPadding: false,
};

function hostLabel(room: LiveRoom, fallback: string): string {
  const name = room.host?.displayName?.trim();
  if (name) return name;
  const username = room.host?.username?.trim();
  return username ? `@${username}` : fallback;
}

/** Raya giren yayınlar en çok hediye/izleyici alana göre sıralanır. */
function byRailRank(a: LiveRoom, b: LiveRoom): number {
  return (
    b.giftCoins - a.giftCoins ||
    b.viewerCount - a.viewerCount ||
    b.giftCount - a.giftCount ||
    b.startedAt.localeCompare(a.startedAt)
  );
}

function railKey(room: LiveRoom): string {
  return room.liveId;
}

/**
 * Kişi listesinin üstündeki (En Sevilenler rayının hemen üstünde) canlı yayın
 * avatar rayı.
 *
 * Yayınlar pencere olarak değil, hikâye avatarlarına benzeyen ama onlardan
 * biraz küçük yuvarlak avatarlar olarak dizilir: kırmızı canlı halkası ve
 * "CANLI" rozetiyle. Yönetici `live.people_rail` anahtarını açtığında görünür.
 *
 * Performans: video önizlemesi bağlanmaz, token istenmez, akış açılmaz; kapak
 * degradesi/animasyon yoktur. Veri uygulamanın zaten dinlediği canlı yayın
 * dizininden (liveStore) gelir, ek istek atılmaz. Avatar hücresi yalnızca
 * yayıncı kimliği/görseli değişince yeniden çizilir; izleyici/hediye sayacı
 * güncellemeleri kartı yeniden çizmez. Akışa girmek için avatara dokunulur
 * (tek yayın için anahtar o an alınır).
 */
export function LivePeopleRail({ style }: { style?: StyleProp<ViewStyle> }) {
  const { t } = useI18n();
  const railOn = useFeature('live.people_rail');
  const directoryOn = useFeature('live.directory');
  const active = railOn && directoryOn;
  const { items } = useLiveDirectory();
  // Ray yalnızca Keşfet sekmesi odaktayken canlı dizine abone olur; başka
  // sekmedeyken 45 sn'lik dizin yoklaması ve realtime dinleyicisi durur.
  const focused = useIsFocused();

  useEffect(() => {
    if (!active || !focused) return undefined;
    void loadLiveDirectory();
    return subscribeLiveDirectory();
  }, [active, focused]);

  const rooms = useMemo(
    () =>
      items
        .filter((room) => room.status === 'live' && !room.isHost)
        .sort(byRailRank)
        .slice(0, MAX_RAIL_ROOMS),
    [items]
  );

  const renderItem = useCallback(
    ({ item }: { item: LiveRoom }) => <PeopleLiveAvatar room={item} />,
    []
  );

  if (!active || rooms.length === 0) return null;

  return (
    <View style={[styles.root, style]}>
      <View style={styles.head}>
        <View style={styles.pulse}>
          <View style={styles.pulseDot} />
          <View style={styles.pulseRing} />
        </View>
        <View style={styles.headText}>
          <AppText variant="caption" color={colors.text} numberOfLines={1} style={styles.title}>
            {t('discover.live.title')}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('discover.live.count', { count: rooms.length })}
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('live.seeAllLive')}
          onPress={() => router.push('/live')}
          style={({ pressed }) => [styles.seeAll, pressed ? { opacity: 0.82 } : null]}
        >
          <Ionicons name="tv-outline" size={14} color={colors.accent} />
          <AppText variant="small" color={colors.accent} style={styles.seeAllText}>
            {t('live.seeAllLive')}
          </AppText>
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={rooms}
        keyExtractor={railKey}
        renderItem={renderItem}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.railContent}
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={3}
      />
    </View>
  );
}

/** Yayıncı görünümü değişmedikçe avatar hücresi yeniden çizilmez. */
function sameHost(a: LiveRoom, b: LiveRoom): boolean {
  return (
    a.liveId === b.liveId &&
    a.hostId === b.hostId &&
    (a.host?.avatarUrl ?? null) === (b.host?.avatarUrl ?? null) &&
    (a.host?.displayName ?? null) === (b.host?.displayName ?? null) &&
    (a.host?.username ?? null) === (b.host?.username ?? null)
  );
}

const PeopleLiveAvatar = memo(
  function PeopleLiveAvatar({ room }: { room: LiveRoom }) {
    const { t } = useI18n();
    const hostName = hostLabel(room, t('common.user'));
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${t('live.title')} · ${hostName}`}
        onPress={() => openLive(room)}
        style={({ pressed }) => [styles.item, pressed ? { opacity: 0.86 } : null]}
      >
        <View style={styles.ring}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={hostName}
            userId={room.hostId}
            size={AVATAR_SIZE}
          />
          {/* Halkanın alt kenarına oturan canlı rozeti; taşma serbest. */}
          <View pointerEvents="none" style={styles.liveBadge}>
            <View style={styles.liveDot} />
            <AppText color="#FFFFFF" numberOfLines={1} maxFontSizeMultiplier={1.2} style={styles.liveBadgeText}>
              {t('live.badge')}
            </AppText>
          </View>
        </View>
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          style={labelStyle}
        >
          {hostName}
        </AppText>
      </Pressable>
    );
  },
  (prev, next) => sameHost(prev.room, next.room)
);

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
    pulse: {
      width: 28,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },
    pulseDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: LIVE_RED,
      zIndex: 2,
    },
    pulseRing: {
      position: 'absolute',
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: 'rgba(244,63,94,0.16)',
      borderWidth: 1,
      borderColor: 'rgba(244,63,94,0.42)',
    },
    headText: {
      flex: 1,
      gap: 0,
    },
    title: {
      fontWeight: '800',
    },
    seeAll: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    seeAllText: {
      fontWeight: '800',
      fontSize: 10.5,
      lineHeight: 13,
    },
    railContent: {
      gap: spacing.sm,
      paddingVertical: TRAY_PADDING_V,
    },
    item: {
      width: ITEM_WIDTH,
      height: ITEM_HEIGHT,
      alignItems: 'center',
      gap: ITEM_GAP,
    },
    // Hikâye halkası gibi yuvarlak çerçeve; burada degrade/animasyon yerine
    // tek düz renk durur (her hücrede ek katman açmadan hafif kalır).
    ring: {
      width: RING_SIZE,
      height: RING_SIZE,
      borderRadius: radius.full,
      borderWidth: 2.5,
      borderColor: LIVE_RED,
      padding: 2.5,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      overflow: 'visible',
    },
    liveBadge: {
      ...FILL,
      top: undefined,
      bottom: -7,
      left: 12,
      right: 12,
      height: 15,
      borderRadius: radius.full,
      backgroundColor: LIVE_RED,
      borderWidth: 1,
      borderColor: '#FFFFFF',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2.5,
    },
    liveDot: {
      width: 3.5,
      height: 3.5,
      borderRadius: 2,
      backgroundColor: '#FFFFFF',
    },
    liveBadgeText: {
      fontSize: 7.5,
      lineHeight: 10,
      fontWeight: '900',
      letterSpacing: 0.4,
    },
  })
);
