import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import type { MasonryInsertion } from '@/features/feed/components/ExploreMasonry';
import { useI18n } from '@/i18n';
import { LivePreview } from './LivePreview';
import {
  loadLiveDirectory,
  loadMyLive,
  subscribeLiveDirectory,
  useLiveDirectory,
  useMyLive,
} from './liveStore';
import { openGoLive, openLive } from './goLive';
import type { LiveRoom } from './types';

/** Keşfet ızgarasına düşen yayın penceresi sayısı: en çok dört yayın yan yana dizilir. */
const MAX_FEED_LIVES = 4;
/** Izgara pencereleriyle aynı yumuşak köşe yarıçapı. */
const TILE_RADIUS = 20;

const FILL = { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 } as const;

/**
 * Kategori rayının içindeki küçük "Yayın aç" (ya da açık yayın varsa
 * "Yayınım") düğmesi. Rayda "Tümü" çipinin hemen yanında durur, kaydırınca
 * çiplerle birlikte akar; ızgarada yer kaplamaz.
 */
export function LiveGoLiveChip() {
  const { t } = useI18n();
  const directoryOn = useFeature('live.directory');
  const chipOn = useFeature('discover.live_chip');
  const startOn = useFeature('live.start');
  const myLive = useMyLive();

  if (!directoryOn || !chipOn) return null;
  if (!myLive && !startOn) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={myLive ? t('live.myLive') : t('live.goLive')}
      onPress={() => {
        if (myLive) {
          openLive(myLive);
          return;
        }
        openGoLive();
      }}
      style={({ pressed }) => [styles.goLiveChip, pressed ? { opacity: 0.86 } : null]}
    >
      <LinearGradient
        colors={['#7C3AED', '#DB2777']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Ionicons name={myLive ? 'play' : 'videocam'} size={14} color="#FFFFFF" />
      <AppText color="#FFFFFF" numberOfLines={1} style={styles.goLiveText}>
        {myLive ? t('live.myLive') : t('live.goLive')}
      </AppText>
    </Pressable>
  );
}

/**
 * Canlı yayınlar varsa kategori rayının sağında duran küçük "Tüm yayınları
 * gör" düğmesi. Izgarada pencere kaplamaz, yayın listesini açar.
 */
export function LiveSeeAllButton() {
  const { t } = useI18n();
  const directoryOn = useFeature('live.directory');
  const seeAllOn = useFeature('discover.live_see_all');
  const { items } = useLiveDirectory();

  const liveCount = useMemo(
    () => items.filter((room) => room.status === 'live' && !room.isHost).length,
    [items]
  );

  if (!directoryOn || !seeAllOn || liveCount === 0) return null;

  return (
    <View style={styles.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('live.seeAllLive')}
        onPress={() => router.push('/live')}
        style={({ pressed }) => [
          styles.seeAllButton,
          { backgroundColor: colors.accentSoft, borderColor: colors.accent },
          pressed ? { opacity: 0.82 } : null,
        ]}
      >
        <Ionicons name="tv-outline" size={16} color={colors.accent} />
      </Pressable>
    </View>
  );
}

/**
 * Keşfet ızgarasında canlı yayın pencereleri.
 *
 * Yalnızca canlı yayınlar penceredir: ızgaranın en başına (slot 0) en çok
 * hediye ve izleyici alan yayınlar dizilir. "Yayın aç" ve "Tüm yayınları gör"
 * düğmeleri araç çubuğundaki küçük düğmelerdir (bkz. LiveGoLiveChip), böylece
 * ızgarada büyük bir "Yayın aç" penceresi kaplamaz.
 *
 * İlk yayın penceresi, ekran odaktayken sessiz önizleme oynatır (yalnızca
 * `live.preview` açıksa); diğer pencereler kapak degradeleriyle kalır.
 */
export function useLiveFeedWindows(): MasonryInsertion[] {
  const directoryOn = useFeature('live.directory');
  const feedWindowsOn = useFeature('live.feed_windows');
  const previewOn = useFeature('live.preview');
  const { items } = useLiveDirectory();
  // Akış ızgarası sekme değişince ağaçta asılı kalır; canlı dizine abonelik ve
  // 45 sn'lik dizin yoklaması yalnızca Keşfet sekmesi odaktayken sürer, başka
  // sekmedeyken yayın sayaç olayları ızgarayı boşuna yeniden çizdirmez.
  const focused = useIsFocused();

  useEffect(() => {
    if (!directoryOn || !focused) return undefined;
    void loadLiveDirectory();
    void loadMyLive();
    return subscribeLiveDirectory();
  }, [directoryOn, focused]);

  const rooms = useMemo(
    () =>
      items
        .filter((room) => room.status === 'live' && !room.isHost)
        .sort(byLiveEngagement)
        .slice(0, MAX_FEED_LIVES),
    [items]
  );

  return useMemo<MasonryInsertion[]>(() => {
    // Canlı yayın listesi ya da ızgara pencereleri kapalıysa hiçbir yayın penceresi düşmez.
    if (!directoryOn || !feedWindowsOn) return [];
    const windows: MasonryInsertion[] = [];
    for (const [index, room] of rooms.entries()) {
      windows.push({
        key: `live-room-${room.liveId}`,
        slot: 0,
        layout: 'window' as const,
        render: ({ width, height }: { width: number; height: number }) => (
          <LiveRoomTile
            room={room}
            width={width}
            height={height}
            preview={previewOn && index === 0}
          />
        ),
      });
    }
    return windows;
  }, [directoryOn, feedWindowsOn, previewOn, rooms]);
}

/**
 * Sıralama: önce hediye ekonomisi (toplanan coin), sonra izleyici sayısı,
 * ardından hediye adedi. Eşitlikte yeni başlayan yayın üstte durur.
 */
function byLiveEngagement(a: LiveRoom, b: LiveRoom): number {
  return (
    b.giftCoins - a.giftCoins ||
    b.viewerCount - a.viewerCount ||
    b.giftCount - a.giftCount ||
    b.startedAt.localeCompare(a.startedAt)
  );
}

/**
 * İlk yayın penceresinin içindeki sessiz akış. Sekme odağı düşünce (yayına
 * geçiş, başka sekmeye geçiş) bağlantı sökülür; dönünce yeniden kurulur.
 */
function FeedLivePreview({ live }: { live: LiveRoom }) {
  const [active, setActive] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setActive(true);
      return () => setActive(false);
    }, [])
  );
  if (!active) return null;
  return <LivePreview live={live} active />;
}

/**
 * Canlı yayın penceresi. Önizleme yalnızca ilk yayın kartında ve ekran
 * odaktayken `LivePreview` ile bağlanır; kapak degradedi her zaman altında
 * durduğu için görüntü gelene dek boş siyah alan çizilmez.
 */
function LiveRoomTile({
  room,
  preview,
  width,
  height,
}: {
  room: LiveRoom;
  preview: boolean;
  width: number;
  height: number;
}) {
  const { t, formatNumber } = useI18n();
  const cohost = room.onCamera > 1 ? room.cohost : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={room.title?.trim() || t('live.watch')}
      onPress={() => openLive(room)}
      style={({ pressed }) => [styles.tile, { width, height }, pressed ? { opacity: 0.92 } : null]}
    >
      <LinearGradient
        colors={coverColors(room.liveId)}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {/* Önizleme gelene dek kapakta yayıncının profil resmi durur; akış
          bağlanınca video bu katmanın üstünü kaplar. */}
      <View pointerEvents="none" style={styles.coverBackdrop}>
        <View style={styles.coverAvatar}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={room.host?.displayName ?? null}
            userId={room.hostId}
            size={48}
          />
        </View>
      </View>
      {preview ? <FeedLivePreview live={room} /> : null}
      <LinearGradient
        colors={['rgba(8,10,16,0)', 'rgba(8,10,16,0.16)', 'rgba(8,10,16,0.82)']}
        locations={[0, 0.52, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View pointerEvents="none" style={styles.frame} />

      <View style={styles.topRow} pointerEvents="none">
        <View style={styles.badge}>
          <View style={styles.badgeDot} />
          <AppText color="#FFFFFF" style={styles.badgeText}>
            {t('live.badge')}
          </AppText>
        </View>
        <View style={styles.views}>
          <Ionicons name="eye" size={9} color="#FFFFFF" />
          <AppText color="#FFFFFF" style={styles.viewsText}>
            {formatNumber(room.viewerCount)}
          </AppText>
        </View>
      </View>

      {room.pkBattleId ? (
        <View pointerEvents="none" style={styles.pkFlag}>
          <Ionicons name="flash" size={9} color="#1B1030" />
        </View>
      ) : null}

      <View style={styles.hostRow} pointerEvents="none">
        <View style={styles.avatars}>
          <Avatar
            uri={room.host?.avatarUrl ?? null}
            name={room.host?.displayName ?? null}
            userId={room.hostId}
            size={20}
          />
          {cohost ? (
            <View style={styles.avatarSecond}>
              <Avatar
                uri={cohost.avatarUrl}
                name={cohost.displayName}
                userId={cohost.id}
                size={20}
              />
            </View>
          ) : null}
        </View>
        <AppText
          variant="small"
          color="rgba(255,255,255,0.95)"
          numberOfLines={1}
          style={styles.hostName}
        >
          {room.host?.displayName ?? t('common.user')}
        </AppText>
      </View>
    </Pressable>
  );
}

/**
 * Kapak rengi yayın kimliğinden türetilir: aynı yayın her yüzeyde aynı
 * görünür. Akış bağlanana dek pencerenin boş kalmasını önleyen tek şey bu
 * degradedir.
 */
function coverColors(seed: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) % 360;
  }
  const hue = (hash * 7) % 360;
  return [`hsl(${hue}, 42%, 26%)`, `hsl(${(hue + 46) % 360}, 48%, 9%)`];
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginStart: 6,
    marginEnd: 12,
  },
  goLiveChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    overflow: 'hidden',
    backgroundColor: '#7C3AED',
    shadowColor: '#5B21B6',
    shadowOpacity: 0.26,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  goLiveText: {
    fontSize: 12.5,
    lineHeight: 15,
    fontWeight: '700',
  },
  seeAllButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  tile: {
    borderRadius: TILE_RADIUS,
    overflow: 'hidden',
    backgroundColor: '#131620',
  },
  // İnce, yarı saydam perde: pencereyi ızgaranın geri kalanından ayırır.
  // Kenarlık yumuşak bırakılır; keskin beyaz çizgi gibi okunmaz.
  frame: {
    ...FILL,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: TILE_RADIUS,
  },
  coverBackdrop: {
    ...FILL,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverAvatar: {
    padding: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.28)',
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    padding: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 5.5,
    paddingVertical: 3,
    borderRadius: 9,
    backgroundColor: 'rgba(255,59,92,0.9)',
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#FFFFFF',
  },
  badgeText: {
    fontSize: 8.5,
    lineHeight: 10.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  views: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minWidth: 26,
    paddingHorizontal: 5,
    paddingVertical: 3,
    borderRadius: 9,
    justifyContent: 'center',
    backgroundColor: 'rgba(9,11,18,0.55)',
  },
  viewsText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '800',
  },
  pkFlag: {
    position: 'absolute',
    top: 32,
    left: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FDE68A',
  },
  hostRow: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  avatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarSecond: {
    marginLeft: -7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.55)',
    overflow: 'hidden',
  },
  hostName: {
    flex: 1,
    fontSize: 10.5,
    lineHeight: 13,
    fontWeight: '700',
  },
});
