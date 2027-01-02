import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { useI18n, type TranslationKey } from '@/i18n';
import { formatMusicTime, useRoomMusicProgress } from './useRoomMusicProgress';
import {
  closeMusicVideoWindow,
  openMusicVideoWindow,
  useMusicVideoWindowVisible,
} from './roomMusicPlayback';
import type { UseRoomMusicResult } from './useRoomMusic';
import type { RoomMusicTrack } from './musicApi';

interface RoomMusicSheetProps {
  visible: boolean;
  onClose: () => void;
  music: UseRoomMusicResult;
  /** Lider kendi cihazında oynatma başlattığında çağrılır: sesi de aç. */
  onLocalPlaybackStarted?: () => void;
}

type SheetTab = 'playlist' | 'search';

const SEARCH_SUGGESTIONS = ['Türkçe pop', 'Arabesk', 'Rap', 'Slow', 'LVBEL C5', 'Kejoo Beats'];

function formatDuration(seconds: number | null): string {
  if (!seconds || seconds <= 0) return '';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Grup müziği alt paneli: kapak resimli "şimdi çalıyor" kartı, çalma listesi
 * ve YouTube araması sekmeleri. Panel ekranın altına yapışır (üstte boşluk
 * kalmaz). Lider/moderatör bir parçayı oynattığında panel kendiliğinden
 * kapanır ve kullanıcı sohbete döner; ekleme/çıkarma ve sıralama işlemleri
 * listede kalır. Kontrol yetkisi sunucudan gelen `can_control` alanına göre
 * açılır; dinleyiciler yalnızca çalanı ve listeyi görür.
 */
export function RoomMusicSheet({
  visible,
  onClose,
  music,
  onLocalPlaybackStarted,
}: RoomMusicSheetProps) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [seekWidth, setSeekWidth] = useState(0);
  const [tab, setTab] = useState<SheetTab>('playlist');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const autoSearchRef = useRef<string | null>(null);
  const videoWindowVisible = useMusicVideoWindowVisible();
  // Android 15+ (API 35) edge-to-edge: pencere klavye için küçülmüyor. Panel
  // BottomSheet ile aynı şekilde klavye yüksekliği kadar yukarı taşınır ve
  // kalan alana sığacak şekilde kısaltılır; arama alanı klavyenin altında
  // kalmaz. iOS'ta da aynı kaldırma kullanılır (çift kaydırma olmaması için
  // KeyboardAvoidingView kaldırıldı).
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    nativeDriver: true,
  });
  const { height: windowHeight } = useWindowDimensions();
  const baseMaxHeight = Math.round(windowHeight * 0.94);
  const keyboardOpen = keyboardHeight > 0;
  const sheetMaxHeight =
    keyboardOpen
      ? Math.max(240, Math.min(baseMaxHeight, windowHeight - keyboardHeight - insets.top))
      : baseMaxHeight;
  const sheetMinHeight = Math.min(Math.round(windowHeight * 0.68), sheetMaxHeight);
  const {
    state,
    canControl,
    actionBusy,
    searchLoading,
    searchErrorKey,
    searchResults,
    searchSource,
    searchQuery,
    playlist,
    playlistLoading,
    playlistErrorKey,
    search,
    control,
  } = music;

  const hasTrack = Boolean(state?.video_id);
  const playing = state?.is_playing === true && hasTrack;
  const progress = useRoomMusicProgress(music.positionMs, state, visible && hasTrack);
  const busy = actionBusy !== null;

  // Yazmaya başlayınca klavyeyi kapat beklemeden, kısa bir gecikmeyle
  // otomatik arama yapılır; sonuçlar yazarken daralmış alanda beklemek
  // yerine panelde dolmaya başlar.
  useEffect(() => {
    const clean = query.trim();
    if (clean.length < 2 || clean === autoSearchRef.current) return;
    const timer = setTimeout(() => {
      autoSearchRef.current = clean;
      void search(clean);
    }, 500);
    return () => clearTimeout(timer);
  }, [query, search]);

  if (!visible) return null;
  // Yetki anlık olarak düşerse (rol sorgusu takılması) kart YOK olmaz; panel
  // dinleyici görünümüyle açık kalır, yetki geri gelince arama/liste döner.

  const handleClose = () => {
    Keyboard.dismiss();
    autoSearchRef.current = null;
    setQuery('');
    setTab('playlist');
    setAddingId(null);
    setPlayingId(null);
    setAddedIds({});
    music.clearSearch();
    onClose();
  };

  const playTrack = async (track: RoomMusicTrack) => {
    if (!canControl || busy) return;
    setPlayingId(track.video_id);
    try {
      const ok = await control('play', {
        videoId: track.video_id,
        title: track.title,
        author: track.author,
        durationSeconds: track.duration_seconds,
      });
      if (ok) {
        onLocalPlaybackStarted?.();
        handleClose();
      }
    } finally {
      setPlayingId(null);
    }
  };

  const playIndex = async (index: number) => {
    if (!canControl || busy) return;
    const ok = await control('play_index', { index });
    if (ok) {
      onLocalPlaybackStarted?.();
      handleClose();
    }
  };

  const playAll = async () => {
    if (!canControl || busy) return;
    const ok = await control('play_index', { index: 0 });
    if (ok) {
      onLocalPlaybackStarted?.();
      handleClose();
    }
  };

  const addTrack = async (track: RoomMusicTrack) => {
    if (!canControl || busy || addingId) return;
    if (playlist.some((item) => item.video_id === track.video_id)) return;
    if (addedIds[track.video_id]) return;
    setAddingId(track.video_id);
    try {
      const ok = await control('playlist_add', {
        videoId: track.video_id,
        title: track.title,
        author: track.author,
        durationSeconds: track.duration_seconds,
      });
      if (ok) {
        setAddedIds((prev) => ({ ...prev, [track.video_id]: true }));
      }
    } finally {
      setAddingId(null);
    }
  };

  const togglePlayback = async () => {
    if (!canControl || !hasTrack || busy) return;
    const ok = await control(playing ? 'pause' : 'resume');
    if (ok && !playing) onLocalPlaybackStarted?.();
  };

  const stopPlayback = async () => {
    if (!canControl || !hasTrack || busy) return;
    await control('stop');
  };

  const repeatOn = state?.repeat === true;
  const toggleRepeat = async () => {
    if (!canControl || busy) return;
    await control('set_repeat', { enabled: !repeatOn });
  };

  const enableForAll = async () => {
    if (!canControl || busy) return;
    await control('enable_for_all');
  };

  const submitSearch = () => {
    const clean = query.trim();
    if (clean.length < 2) return;
    autoSearchRef.current = clean;
    Keyboard.dismiss();
    void search(clean);
  };

  const runSuggestion = (value: string) => {
    setQuery(value);
    Keyboard.dismiss();
    void search(value);
  };

  const clearSearchInput = () => {
    autoSearchRef.current = null;
    setQuery('');
    music.clearSearch();
  };

  const handleSeekPress = (event: GestureResponderEvent) => {
    if (!canControl || busy || !hasTrack || !progress.durationMs || seekWidth <= 0) return;
    const x = event.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, x / seekWidth));
    void control('seek', { positionMs: Math.round(ratio * progress.durationMs) });
  };

  const progressPercent =
    progress.durationMs && progress.durationMs > 0
      ? Math.max(0, Math.min(100, (progress.positionMs / progress.durationMs) * 100))
      : 0;

  const errorKey = music.errorKey ?? playlistErrorKey ?? searchErrorKey;
  const errorText = errorKey ? t(errorKey as TranslationKey) : null;
  const playlistCount = playlist.length || state?.playlist_count || 0;
  const currentIndex = state?.current_index ?? -1;
  const currentVideoId = state?.video_id ?? null;
  const sourceRow =
    canControl && (searchSource || music.apiConnected) ? (
      <View style={styles.sourceRow}>
        <Ionicons
          name={
            searchSource === 'fallback' || !music.apiConnected
              ? 'globe-outline'
              : 'checkmark-circle'
          }
          size={13}
          color={
            searchSource === 'fallback' || !music.apiConnected ? colors.muted : colors.success
          }
        />
        <AppText variant="small" color={colors.muted} style={styles.flex}>
          {searchSource === 'fallback' || !music.apiConnected
            ? t('roomMusic.sourceFallback')
            : t('roomMusic.sourceApi')}
        </AppText>
      </View>
    ) : null;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={handleClose}
      onShow={() => {
        void music.loadPlaylist(false);
      }}
    >
      <View style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomMusic.close')}
          onPress={handleClose}
          style={styles.backdrop}
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              maxHeight: sheetMaxHeight,
              minHeight: Math.min(sheetMinHeight, sheetMaxHeight),
              paddingBottom: keyboardHeight > 0 ? spacing.md : Math.max(insets.bottom, spacing.md),
              transform: [
                {
                  translateY: keyboardLift.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -1],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Klavye açıkken panel küçülür; çalan parça kartı ve seçenek
              pill'leri gizlenip tüm yükseklik arama/liste sonuçlarına kalır. */}
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerIcon}>
              <Ionicons name="musical-notes" size={18} color={colors.accent} />
            </View>
            <View style={styles.flex}>
              <AppText variant="heading" numberOfLines={1}>
                {t('roomMusic.title')}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {canControl ? t('roomMusic.leaderHint') : t('roomMusic.listenerHint')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('roomMusic.backToChat')}
              hitSlop={6}
              onPress={handleClose}
              style={({ pressed }) => [styles.backButton, pressed ? styles.pressed : null]}
            >
              <Ionicons name="chevron-down" size={16} color={colors.accent} />
              <AppText variant="small" color={colors.accent} style={styles.backButtonText}>
                {t('roomMusic.backToChat')}
              </AppText>
            </Pressable>
          </View>

          {hasTrack && state && !keyboardOpen ? (
            <LinearGradient
              colors={[colors.accentSoft, colors.surfaceStrong]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.hero}
            >
              <View style={styles.heroTop}>
                <View style={styles.heroCoverWrap}>
                  {state.thumbnail ? (
                    <Image
                      source={{ uri: state.thumbnail }}
                      style={styles.heroCover}
                      contentFit="cover"
                      transition={150}
                    />
                  ) : (
                    <View style={styles.coverPlaceholder}>
                      <Ionicons name="musical-notes" size={20} color={colors.accent} />
                    </View>
                  )}
                  <View style={styles.coverBadge}>
                    <Ionicons
                      name={playing ? 'volume-high' : 'pause'}
                      size={9}
                      color={colors.onPrimary}
                    />
                  </View>
                </View>
                <View style={styles.heroTexts}>
                  <View style={styles.heroBadgeRow}>
                    <View style={styles.heroChip}>
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: playing ? colors.success : colors.muted },
                        ]}
                      />
                      <AppText variant="small" color={colors.text} style={styles.heroChipText}>
                        {playing ? t('roomMusic.nowPlaying') : t('roomMusic.paused')}
                      </AppText>
                    </View>
                    {currentIndex >= 0 && playlistCount > 0 ? (
                      <View style={styles.heroChip}>
                        <AppText variant="small" color={colors.textSecondary} style={styles.heroChipText}>
                          {t('roomMusic.trackPosition', {
                            index: currentIndex + 1,
                            total: playlistCount,
                          })}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="heading" numberOfLines={1} style={styles.heroTitle}>
                    {state.title}
                  </AppText>
                  <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                    {state.author || t('roomMusic.youtube')}
                  </AppText>
                </View>
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('roomMusic.seek')}
                disabled={!canControl || busy || !progress.durationMs}
                onPress={handleSeekPress}
                onLayout={(event) => setSeekWidth(event.nativeEvent.layout.width)}
                style={styles.seekBar}
              >
                <View style={styles.seekTrack}>
                  <View style={[styles.seekFill, { width: `${progressPercent}%` }]} />
                </View>
              </Pressable>
              <View style={styles.timeRow}>
                <AppText variant="small" color={colors.textSecondary}>
                  {formatMusicTime(progress.positionMs)}
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  {progress.durationMs ? formatMusicTime(progress.durationMs) : '--:--'}
                </AppText>
              </View>

              {canControl ? (
                <View style={styles.transportRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.prev')}
                    disabled={busy || playlistCount === 0}
                    onPress={() => void control('prev')}
                    style={({ pressed }) => [
                      styles.transportButton,
                      pressed ? styles.pressed : null,
                      busy || playlistCount === 0 ? styles.disabled : null,
                    ]}
                  >
                    <Ionicons name="play-skip-back" size={16} color={colors.text} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={playing ? t('roomMusic.pause') : t('roomMusic.resume')}
                    disabled={busy}
                    onPress={() => void togglePlayback()}
                    style={({ pressed }) => [
                      styles.transportButton,
                      styles.transportPrimary,
                      pressed ? styles.pressed : null,
                      busy ? styles.disabled : null,
                    ]}
                  >
                    {actionBusy === 'pause' || actionBusy === 'resume' ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Ionicons name={playing ? 'pause' : 'play'} size={19} color={colors.onPrimary} />
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.next')}
                    disabled={busy || playlistCount === 0}
                    onPress={() => void control('next')}
                    style={({ pressed }) => [
                      styles.transportButton,
                      pressed ? styles.pressed : null,
                      busy || playlistCount === 0 ? styles.disabled : null,
                    ]}
                  >
                    <Ionicons name="play-skip-forward" size={16} color={colors.text} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.stop')}
                    disabled={busy}
                    onPress={() => void stopPlayback()}
                    style={({ pressed }) => [
                      styles.transportButton,
                      styles.transportSubtle,
                      pressed ? styles.pressed : null,
                      busy ? styles.disabled : null,
                    ]}
                  >
                    <Ionicons name="stop" size={13} color={colors.textSecondary} />
                  </Pressable>
                </View>
              ) : null}
            </LinearGradient>
          ) : !canControl ? (
            <View style={styles.listenerBanner}>
              <View style={styles.emptyIcon}>
                <Ionicons name="musical-notes-outline" size={22} color={colors.accent} />
              </View>
              <AppText variant="small" color={colors.textSecondary} style={styles.flex}>
                {t('roomMusic.listenerEmpty')}
              </AppText>
            </View>
          ) : null}

          <View style={styles.tabs}>
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === 'playlist' }}
              onPress={() => setTab('playlist')}
              style={[styles.tab, tab === 'playlist' ? styles.tabActive : null]}
            >
              <Ionicons
                name="list"
                size={15}
                color={tab === 'playlist' ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="small"
                color={tab === 'playlist' ? colors.onPrimary : colors.textSecondary}
                style={styles.tabText}
              >
                {t('roomMusic.playlist')}
                {playlistCount > 0 ? ` · ${playlistCount}` : ''}
              </AppText>
            </Pressable>
            {canControl ? (
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === 'search' }}
                onPress={() => setTab('search')}
                style={[styles.tab, tab === 'search' ? styles.tabActive : null]}
              >
                <Ionicons
                  name="search"
                  size={15}
                  color={tab === 'search' ? colors.onPrimary : colors.textSecondary}
                />
                <AppText
                  variant="small"
                  color={tab === 'search' ? colors.onPrimary : colors.textSecondary}
                  style={styles.tabText}
                >
                  {t('roomMusic.searchTab')}
                </AppText>
              </Pressable>
            ) : null}
          </View>

          {canControl && !keyboardOpen && (hasTrack || playlistCount > 0) ? (
            <View style={styles.optionsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: repeatOn }}
                accessibilityLabel={repeatOn ? t('roomMusic.repeatOn') : t('roomMusic.repeatOff')}
                disabled={busy}
                onPress={() => void toggleRepeat()}
                style={({ pressed }) => [
                  styles.optionPill,
                  repeatOn ? styles.optionPillActive : null,
                  pressed ? styles.pressed : null,
                  busy ? styles.disabled : null,
                ]}
              >
                <Ionicons
                  name="repeat"
                  size={13}
                  color={repeatOn ? colors.onPrimary : colors.accent}
                />
                <AppText
                  variant="small"
                  color={repeatOn ? colors.onPrimary : colors.accent}
                  style={styles.optionPillText}
                >
                  {repeatOn ? t('roomMusic.repeatOn') : t('roomMusic.repeatOff')}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('roomMusic.enableForAll')}
                disabled={busy}
                onPress={() => void enableForAll()}
                style={({ pressed }) => [
                  styles.optionPill,
                  styles.optionPillAccent,
                  pressed ? styles.pressed : null,
                  busy ? styles.disabled : null,
                ]}
              >
                <Ionicons name="volume-high" size={13} color={colors.accent} />
                <AppText variant="small" color={colors.accent} style={styles.optionPillText}>
                  {t('roomMusic.enableForAll')}
                </AppText>
              </Pressable>
              {hasTrack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: videoWindowVisible }}
                  accessibilityLabel={
                    videoWindowVisible ? t('roomMusic.hideVideo') : t('roomMusic.showVideo')
                  }
                  onPress={() => {
                    const nextVisible = !videoWindowVisible;
                    handleClose();
                    if (nextVisible) openMusicVideoWindow();
                    else closeMusicVideoWindow();
                  }}
                  style={({ pressed }) => [
                    styles.optionPill,
                    videoWindowVisible ? styles.optionPillActive : null,
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Ionicons
                    name={videoWindowVisible ? 'videocam' : 'videocam-outline'}
                    size={13}
                    color={videoWindowVisible ? colors.onPrimary : colors.accent}
                  />
                  <AppText
                    variant="small"
                    color={videoWindowVisible ? colors.onPrimary : colors.accent}
                    style={styles.optionPillText}
                  >
                    {videoWindowVisible ? t('roomMusic.hideVideo') : t('roomMusic.showVideo')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {errorText ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={15} color={colors.danger} />
              <AppText variant="small" color={colors.danger} style={styles.flex}>
                {errorText}
              </AppText>
            </View>
          ) : null}

          {!canControl ? (
            <View style={styles.permissionNote}>
              <Ionicons name="lock-closed-outline" size={13} color={colors.muted} />
              <AppText variant="small" color={colors.muted} style={styles.flex}>
                {t('roomMusic.onlyLeaders')}
              </AppText>
            </View>
          ) : null}

          {tab === 'playlist' ? (
            <ScrollView
              style={styles.results}
              contentContainerStyle={styles.resultsContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {canControl ? (
                <View style={styles.discoverActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.loadCurated')}
                    disabled={busy}
                    onPress={() => void control('playlist_load_curated')}
                    style={({ pressed }) => [
                      styles.discoverButton,
                      pressed ? styles.pressed : null,
                      busy ? styles.disabled : null,
                    ]}
                  >
                    <Ionicons name="sparkles-outline" size={14} color={colors.accent} />
                    <AppText variant="small" color={colors.accent} style={styles.discoverButtonText}>
                      {t('roomMusic.loadCurated')}
                    </AppText>
                  </Pressable>
                  {playlistCount > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('roomMusic.playAll')}
                      disabled={busy}
                      onPress={() => void playAll()}
                      style={({ pressed }) => [
                        styles.discoverButton,
                        styles.discoverButtonPrimary,
                        pressed ? styles.pressed : null,
                        busy ? styles.disabled : null,
                      ]}
                    >
                      <Ionicons name="play" size={13} color={colors.onPrimary} />
                      <AppText
                        variant="small"
                        color={colors.onPrimary}
                        style={styles.discoverButtonText}
                      >
                        {t('roomMusic.playAll')}
                      </AppText>
                    </Pressable>
                  ) : null}
                  {playlistLoading ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : null}
                </View>
              ) : null}

              {playlist.length === 0 ? (
                !canControl ? null : (
                  <View style={styles.emptyBlock}>
                    <View style={styles.emptyIcon}>
                      <Ionicons name="musical-notes-outline" size={26} color={colors.accent} />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary} style={styles.emptyText}>
                      {playlistLoading
                        ? `${t('roomMusic.search')}...`
                        : t('roomMusic.playlistEmpty')}
                    </AppText>
                    {!playlistLoading ? (
                      <AppText variant="small" color={colors.muted} style={styles.emptyText}>
                        {t('roomMusic.searchHint')}
                      </AppText>
                    ) : null}
                  </View>
                )
              ) : (
                playlist.map((track, index) => {
                  const isCurrent = currentVideoId === track.video_id;
                  const duration = formatDuration(track.duration_seconds);
                  return (
                    <Pressable
                      key={`pl-${track.video_id}`}
                      accessibilityRole="button"
                      accessibilityLabel={t('roomMusic.playTrack', { title: track.title })}
                      disabled={!canControl || busy}
                      onPress={() => void playIndex(index)}
                      style={({ pressed }) => [
                        styles.row,
                        isCurrent ? styles.rowCurrent : null,
                        pressed && canControl ? styles.pressed : null,
                      ]}
                    >
                      <View style={styles.thumbWrap}>
                        <Image
                          source={{ uri: track.thumbnail }}
                          style={styles.thumb}
                          contentFit="cover"
                          transition={100}
                        />
                        <View
                          style={[
                            styles.thumbIndex,
                            isCurrent ? styles.thumbIndexActive : null,
                          ]}
                        >
                          {isCurrent ? (
                            <Ionicons
                              name={playing ? 'volume-high' : 'pause'}
                              size={10}
                              color={colors.onPrimary}
                            />
                          ) : (
                            <AppText variant="small" color={colors.lobbyText} style={styles.indexText}>
                              {index + 1}
                            </AppText>
                          )}
                        </View>
                      </View>
                      <View style={styles.flex}>
                        <AppText variant="body" numberOfLines={1} style={styles.trackTitle}>
                          {track.title}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {track.author}
                          {duration ? ` · ${duration}` : ''}
                        </AppText>
                      </View>
                      {canControl ? (
                        <View style={styles.rowActions}>
                          <View style={styles.moveColumn}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t('roomMusic.moveUp')}
                              disabled={busy || index === 0}
                              hitSlop={4}
                              onPress={() =>
                                void control('playlist_move', {
                                  fromIndex: index,
                                  toIndex: index - 1,
                                })
                              }
                              style={({ pressed }) => [
                                styles.moveButton,
                                pressed ? styles.pressed : null,
                                busy || index === 0 ? styles.disabled : null,
                              ]}
                            >
                              <Ionicons name="chevron-up" size={14} color={colors.textSecondary} />
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={t('roomMusic.moveDown')}
                              disabled={busy || index >= playlist.length - 1}
                              hitSlop={4}
                              onPress={() =>
                                void control('playlist_move', {
                                  fromIndex: index,
                                  toIndex: index + 1,
                                })
                              }
                              style={({ pressed }) => [
                                styles.moveButton,
                                pressed ? styles.pressed : null,
                                busy || index >= playlist.length - 1 ? styles.disabled : null,
                              ]}
                            >
                              <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
                            </Pressable>
                          </View>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('roomMusic.remove')}
                            disabled={busy}
                            hitSlop={4}
                            onPress={() => {
                              setAddedIds((prev) => {
                                if (!prev[track.video_id]) return prev;
                                const next = { ...prev };
                                delete next[track.video_id];
                                return next;
                              });
                              void control('playlist_remove', { index });
                            }}
                            style={({ pressed }) => [
                              styles.removeButton,
                              pressed ? styles.pressed : null,
                              busy ? styles.disabled : null,
                            ]}
                          >
                            <Ionicons name="trash-outline" size={15} color={colors.danger} />
                          </Pressable>
                        </View>
                      ) : null}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
          ) : (
            <>
              <View style={styles.searchRow}>
                <View style={styles.searchBox}>
                  <Ionicons name="search" size={16} color={colors.muted} />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder={t('roomMusic.searchPlaceholder')}
                    placeholderTextColor={colors.muted}
                    returnKeyType="search"
                    autoCorrect={false}
                    autoCapitalize="none"
                    onSubmitEditing={submitSearch}
                    style={styles.searchInput}
                  />
                  {query.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('roomMusic.clearSearch')}
                      hitSlop={8}
                      onPress={clearSearchInput}
                    >
                      <Ionicons name="close-circle" size={18} color={colors.muted} />
                    </Pressable>
                  ) : null}
                  {/* Gönder düğmesi kutunun içinde: yazı alanı tüm genişliği alır. */}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.searchButton')}
                    disabled={query.trim().length < 2}
                    onPress={submitSearch}
                    style={({ pressed }) => [
                      styles.searchSubmit,
                      query.trim().length < 2 ? styles.disabled : null,
                      pressed ? styles.pressed : null,
                    ]}
                  >
                    {searchLoading ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Ionicons name="search" size={15} color={colors.onPrimary} />
                    )}
                  </Pressable>
                </View>
              </View>

              <ScrollView
                style={styles.results}
                contentContainerStyle={styles.resultsContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {searchQuery ? (
                  <View style={styles.resultsHeader}>
                    <AppText
                      variant="small"
                      color={colors.textSecondary}
                      style={styles.flex}
                      numberOfLines={1}
                    >
                      {t('roomMusic.resultsFor', { query: searchQuery })}
                    </AppText>
                    {!searchLoading && searchResults.length > 0 ? (
                      <View style={styles.resultsCount}>
                        <AppText variant="small" color={colors.accent} style={styles.resultsCountText}>
                          {searchResults.length}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {!searchQuery && !searchLoading ? (
                  <View style={styles.suggestSection}>
                    <AppText variant="small" color={colors.muted} style={styles.sectionLabel}>
                      {t('roomMusic.popularSearches')}
                    </AppText>
                    <View style={styles.chipsWrap}>
                      {SEARCH_SUGGESTIONS.map((item) => (
                        <Pressable
                          key={item}
                          accessibilityRole="button"
                          accessibilityLabel={item}
                          onPress={() => runSuggestion(item)}
                          style={({ pressed }) => [styles.chip, pressed ? styles.pressed : null]}
                        >
                          <Ionicons name="search-outline" size={12} color={colors.accent} />
                          <AppText variant="small" color={colors.accent} style={styles.chipText}>
                            {item}
                          </AppText>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {searchLoading && searchResults.length === 0 ? (
                  <View style={styles.loadingBlock}>
                    <ActivityIndicator size="small" color={colors.accent} />
                    <AppText variant="small" color={colors.muted}>
                      {t('roomMusic.searching')}
                    </AppText>
                  </View>
                ) : null}

                {searchResults.map((track) => {
                  const isCurrent = currentVideoId === track.video_id;
                  const inPlaylist =
                    playlist.some((item) => item.video_id === track.video_id) ||
                    Boolean(addedIds[track.video_id]);
                  const duration = formatDuration(track.duration_seconds);
                  const isAdding = addingId === track.video_id;
                  const isStarting = playingId === track.video_id;
                  return (
                    <View
                      key={`sr-${track.video_id}`}
                      style={[styles.resultCard, isCurrent ? styles.rowCurrent : null]}
                    >
                      <View style={styles.resultThumbWrap}>
                        <Image
                          source={{ uri: track.thumbnail }}
                          style={styles.thumb}
                          contentFit="cover"
                          transition={150}
                        />
                        {duration ? (
                          <View style={styles.resultDurationBadge}>
                            <AppText
                              variant="small"
                              color={colors.lobbyText}
                              style={styles.resultDurationText}
                            >
                              {duration}
                            </AppText>
                          </View>
                        ) : null}
                        {isCurrent ? (
                          <View style={styles.resultCurrentBadge}>
                            <Ionicons name="volume-high" size={12} color={colors.onPrimary} />
                          </View>
                        ) : null}
                        {/* Düğmeler kapak üstünde: kart yüksekliği küçülür,
                            video kapağı panelde tam görünür. */}
                        <View style={styles.resultThumbActions}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={
                              inPlaylist ? t('roomMusic.added') : t('roomMusic.addToPlaylist')
                            }
                            disabled={busy || inPlaylist}
                            onPress={() => void addTrack(track)}
                            style={({ pressed }) => [
                              styles.resultMiniButton,
                              inPlaylist ? styles.resultMiniButtonDone : null,
                              pressed ? styles.pressed : null,
                              busy && !inPlaylist && !isAdding ? styles.disabled : null,
                            ]}
                          >
                            {isAdding ? (
                              <ActivityIndicator size="small" color={colors.onPrimary} />
                            ) : (
                              <Ionicons
                                name={inPlaylist ? 'checkmark-circle' : 'add-circle-outline'}
                                size={16}
                                color={inPlaylist ? colors.success : colors.onPrimary}
                              />
                            )}
                            <AppText
                              variant="small"
                              color={inPlaylist ? colors.success : colors.onPrimary}
                              style={styles.resultActionText}
                            >
                              {inPlaylist ? t('roomMusic.addedShort') : t('roomMusic.add')}
                            </AppText>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('roomMusic.playTrack', { title: track.title })}
                            disabled={busy}
                            onPress={() => void playTrack(track)}
                            style={({ pressed }) => [
                              styles.resultMiniButton,
                              styles.resultMiniButtonPrimary,
                              pressed ? styles.pressed : null,
                              busy && !isStarting ? styles.disabled : null,
                            ]}
                          >
                            {isStarting ? (
                              <ActivityIndicator size="small" color={colors.onPrimary} />
                            ) : (
                              <Ionicons name="play" size={15} color={colors.onPrimary} />
                            )}
                            <AppText
                              variant="small"
                              color={colors.onPrimary}
                              style={styles.resultActionText}
                            >
                              {t('roomMusic.playNow')}
                            </AppText>
                          </Pressable>
                        </View>
                      </View>
                      <View style={styles.resultInfo}>
                        <AppText variant="body" numberOfLines={2} style={styles.resultTitle}>
                          {track.title}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {track.author}
                        </AppText>
                      </View>
                    </View>
                  );
                })}

                {!searchLoading &&
                searchQuery &&
                searchResults.length === 0 &&
                !searchErrorKey ? (
                  <View style={styles.emptyBlock}>
                    <View style={styles.emptyIcon}>
                      <Ionicons name="sad-outline" size={24} color={colors.muted} />
                    </View>
                    <AppText variant="small" color={colors.muted} style={styles.emptyText}>
                      {t('roomMusic.noResults')}
                    </AppText>
                  </View>
                ) : null}

                {!searchQuery && searchResults.length === 0 && !searchLoading ? (
                  <View style={styles.emptyBlock}>
                    <View style={styles.emptyIconLarge}>
                      <Ionicons name="search" size={30} color={colors.accent} />
                    </View>
                    <AppText variant="caption" color={colors.textSecondary} style={styles.emptyText}>
                      {t('roomMusic.searchEmptyHint')}
                    </AppText>
                  </View>
                ) : null}
              </ScrollView>
              {sourceRow}
            </>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    root: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.55)',
    },
    sheet: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      maxHeight: '94%',
      minHeight: '68%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: colors.border,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    handle: {
      alignSelf: 'center',
      width: 42,
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.borderStrong,
      marginBottom: 2,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    headerIcon: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 30,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    backButtonText: {
      fontWeight: '800',
    },
    hero: {
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.sm,
      marginBottom: spacing.xs,
      gap: 1,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: 2,
    },
    heroCoverWrap: {
      width: 54,
      height: 54,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    heroCover: {
      width: '100%',
      height: '100%',
      backgroundColor: colors.surfaceStrong,
    },
    coverPlaceholder: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
    },
    coverBadge: {
      position: 'absolute',
      end: 3,
      bottom: 3,
      width: 16,
      height: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    heroTexts: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    heroBadgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 5,
    },
    heroChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    heroChipText: {
      fontWeight: '800',
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    heroTitle: {
      fontWeight: '800',
    },
    seekBar: {
      height: 18,
      justifyContent: 'center',
      marginTop: 2,
    },
    seekTrack: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    seekFill: {
      height: 5,
      borderRadius: 3,
      backgroundColor: colors.accent,
    },
    timeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: -2,
    },
    transportRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      marginTop: 4,
    },
    transportButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    transportPrimary: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    transportSubtle: {
      width: 30,
      height: 30,
      borderRadius: 15,
    },
    listenerBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.lg,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.md,
    },
    tabs: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      padding: 3,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: spacing.xs,
    },
    tab: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      height: 34,
      borderRadius: radius.full,
    },
    tabActive: {
      backgroundColor: colors.accent,
    },
    tabText: {
      fontWeight: '800',
    },
    optionsRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    optionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 28,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    optionPillActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    optionPillAccent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    optionPillText: {
      fontWeight: '800',
    },
    errorBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.sm,
      backgroundColor: colors.dangerSoft,
      marginBottom: spacing.sm,
    },
    permissionNote: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: spacing.xs,
      paddingHorizontal: 2,
    },
    results: {
      flexGrow: 1,
      flexShrink: 1,
      marginTop: 2,
    },
    resultsContent: {
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    discoverActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    discoverButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.md,
      height: 34,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    discoverButtonPrimary: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    discoverButtonText: {
      fontWeight: '800',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: 10,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowCurrent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    thumbWrap: {
      width: 52,
      height: 52,
      borderRadius: 12,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    thumb: {
      width: '100%',
      height: '100%',
      backgroundColor: colors.surfaceStrong,
    },
    thumbIndex: {
      position: 'absolute',
      start: 4,
      bottom: 4,
      minWidth: 20,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.62)',
    },
    thumbIndexActive: {
      backgroundColor: colors.accent,
      borderWidth: 1,
      borderColor: colors.onPrimary,
    },
    indexText: {
      fontWeight: '800',
    },
    trackTitle: {
      fontWeight: '700',
    },
    rowActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    moveColumn: {
      alignItems: 'center',
      justifyContent: 'center',
      gap: 1,
    },
    moveButton: {
      width: 24,
      height: 22,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
    },
    removeButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.dangerSoft,
    },
    resultsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: 2,
      paddingTop: 2,
    },
    resultsCount: {
      minWidth: 24,
      height: 22,
      paddingHorizontal: 7,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    resultsCountText: {
      fontWeight: '800',
    },
    suggestSection: {
      gap: spacing.sm,
      paddingBottom: spacing.xs,
    },
    sectionLabel: {
      fontWeight: '800',
      letterSpacing: 0.2,
      paddingHorizontal: 2,
    },
    chipsWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 42,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    chipText: {
      fontWeight: '800',
    },
    loadingBlock: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.lg,
    },
    resultCard: {
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radius.lg,
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resultThumbWrap: {
      width: '100%',
      aspectRatio: 16 / 9,
      borderRadius: radius.md,
      overflow: 'hidden',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resultDurationBadge: {
      position: 'absolute',
      end: spacing.xs,
      top: spacing.xs,
      paddingHorizontal: spacing.xs + 2,
      paddingVertical: 2,
      borderRadius: 6,
      backgroundColor: 'rgba(0,0,0,0.72)',
    },
    resultDurationText: {
      fontWeight: '800',
    },
    resultCurrentBadge: {
      position: 'absolute',
      start: spacing.xs,
      top: spacing.xs,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
      borderWidth: 1,
      borderColor: colors.onPrimary,
    },
    resultInfo: {
      gap: 2,
      paddingHorizontal: spacing.xs,
    },
    resultTitle: {
      fontWeight: '800',
    },
    resultThumbActions: {
      position: 'absolute',
      start: spacing.xs,
      end: spacing.xs,
      bottom: spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    resultMiniButton: {
      flex: 1,
      height: 30,
      borderRadius: radius.full,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    resultMiniButtonDone: {
      backgroundColor: 'rgba(0,0,0,0.58)',
      borderColor: colors.success,
    },
    resultMiniButtonPrimary: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    resultActionText: {
      fontWeight: '800',
    },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.xs,
    },
    searchBox: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      height: 46,
      paddingLeft: spacing.sm,
      paddingRight: 4,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    searchInput: {
      flex: 1,
      color: colors.text,
      fontSize: 16,
      paddingVertical: 0,
    },
    searchSubmit: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    emptyBlock: {
      alignItems: 'center',
      paddingVertical: spacing.xl,
      gap: spacing.sm,
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: 26,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyIconLarge: {
      width: 68,
      height: 68,
      borderRadius: 34,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    emptyText: {
      textAlign: 'center',
      paddingHorizontal: spacing.lg,
    },
    sourceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingTop: spacing.sm,
    },
    pressed: {
      opacity: 0.8,
    },
    disabled: {
      opacity: 0.5,
    },
  })
);
