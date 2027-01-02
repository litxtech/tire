import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { RoomMusicPlayer } from './RoomMusicPlayer';
import { useMusicAudiblePreference } from './musicAudible';
import {
  closeMusicVideoWindow,
  useMusicVideoWindowVisible,
  useRoomMusicPlaybackSnapshot,
} from './roomMusicPlayback';
import { formatMusicTime, useRoomMusicProgress } from './useRoomMusicProgress';

const emptyPosition = () => 0;
const overlayDark = 'rgba(0,0,0,0.55)';

/**
 * Kök grup müziği oynatıcısı.
 *
 * Uygulama açılırken bir kez gizli WebView kurulur ve YouTube IFrame API'si
 * önden hazırlanır. Grup sohbetine, sesli salona veya video penceresine
 * geçildiğinde aynı WebView kullanılır; böylece müzik geç başlamaz ve video
 * gizlenip gösterildiğinde ses kesilmez. Gruptan çıkıldığında müzik hemen
 * durdurulur. YouTube videosu istenirse üstteki görünür pencerede gösterilir;
 * pencereyi gizlemek sesi durdurmaz.
 */
export function RoomMusicHost() {
  const { t } = useI18n();
  const active = useRoomMusicPlaybackSnapshot();
  const videoWindowVisible = useMusicVideoWindowVisible();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [transparentWindow, setTransparentWindow] = useState(true);
  const [seekWidth, setSeekWidth] = useState(0);

  const conversationId = active?.conversationId ?? null;
  const state = active?.state ?? null;
  const { audible } = useMusicAudiblePreference(conversationId, state?.listeners_revision);

  const hasTrack = Boolean(state?.video_id);
  const playing = state?.is_playing === true && hasTrack;
  const showVideo = videoWindowVisible && hasTrack && active !== null;
  const positionMs = active?.positionMs ?? emptyPosition;
  const progress = useRoomMusicProgress(positionMs, state, hasTrack);

  const control = active?.control ?? null;
  const canControl = active?.canControl === true && control !== null;
  const busy = active?.actionBusy != null;
  const currentIndex = state?.current_index ?? -1;
  const playlistCount = state?.playlist_count ?? 0;
  const positionLabel =
    hasTrack && currentIndex >= 0 && playlistCount > 0
      ? t('roomMusic.trackPosition', { index: currentIndex + 1, total: playlistCount })
      : '';

  // Çalan parça yoksa video penceresini kendiliğinden kapat.
  useEffect(() => {
    if (videoWindowVisible && !hasTrack) closeMusicVideoWindow();
  }, [videoWindowVisible, hasTrack]);

  const expandedWindowWidth = Math.min(windowWidth - 8, 900);
  const expandedVideoWidth = Math.min(windowWidth - 16, 860);
  const expandedVideoHeight = Math.min(
    Math.round((expandedVideoWidth * 9) / 16),
    Math.round(windowHeight * 0.66)
  );

  const progressPercent =
    progress.durationMs && progress.durationMs > 0
      ? Math.max(0, Math.min(100, (progress.positionMs / progress.durationMs) * 100))
      : 0;

  const handleSeekPress = (event: GestureResponderEvent) => {
    if (!canControl || busy || !hasTrack || !progress.durationMs || seekWidth <= 0) return;
    const x = event.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, x / seekWidth));
    void control('seek', { positionMs: Math.round(ratio * progress.durationMs) });
  };

  return (
    <View pointerEvents="box-none" style={styles.hostRoot}>
      {showVideo ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomMusic.hideVideo')}
          onPress={closeMusicVideoWindow}
          style={styles.modalBackdrop}
        />
      ) : null}
      <View
        pointerEvents={showVideo ? 'auto' : 'none'}
        style={
          showVideo
            ? [
                styles.expandedWindow,
                { width: expandedWindowWidth },
                transparentWindow ? styles.expandedTransparent : styles.expandedSolid,
              ]
            : styles.hiddenDock
        }
      >
        {showVideo ? (
          <View style={styles.expandedHeader}>
            <View style={styles.flex}>
              <AppText
                variant="caption"
                color={colors.lobbyText}
                numberOfLines={1}
                style={styles.badgeText}
              >
                {positionLabel ? `${positionLabel} · ` : ''}
                {playing ? t('roomMusic.nowPlaying') : t('roomMusic.paused')}
              </AppText>
              <AppText variant="small" color={colors.lobbyTextSecondary} numberOfLines={1}>
                {state?.title}
                {state?.author ? ` · ${state.author}` : ''}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                transparentWindow ? t('roomMusic.transparentOff') : t('roomMusic.transparent')
              }
              hitSlop={6}
              onPress={() => setTransparentWindow((value) => !value)}
              style={({ pressed }) => [
                styles.expandedHeaderButton,
                transparentWindow ? styles.expandedHeaderButtonActive : null,
                pressed ? styles.pressed : null,
              ]}
            >
              <Ionicons name="contrast-outline" size={17} color={colors.lobbyText} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('roomMusic.hideVideo')}
              hitSlop={6}
              onPress={closeMusicVideoWindow}
              style={({ pressed }) => [
                styles.expandedHeaderButton,
                pressed ? styles.pressed : null,
              ]}
            >
              <Ionicons name="contract-outline" size={17} color={colors.lobbyText} />
            </Pressable>
          </View>
        ) : null}

        <View
          style={
            showVideo
              ? [styles.expandedVideo, { height: expandedVideoHeight }]
              : styles.hiddenVideoBox
          }
        >
          <RoomMusicPlayer
            state={state}
            ducked={false}
            muted={active ? !audible : true}
            visible={showVideo}
            style={styles.playerFill}
            positionMs={positionMs}
            onEnded={() => active?.onEnded?.()}
            onPlaybackError={(code) => active?.onPlaybackError?.(code)}
          />
          {showVideo ? (
            <View pointerEvents="box-none" style={styles.expandedOverlay}>
              {canControl ? (
                <View pointerEvents="box-none" style={styles.overlayBottom}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('roomMusic.seek')}
                    disabled={busy || !progress.durationMs}
                    onPress={handleSeekPress}
                    onLayout={(event) => setSeekWidth(event.nativeEvent.layout.width)}
                    style={styles.seekHit}
                  >
                    <View style={styles.seekTrack}>
                      <View style={[styles.seekFill, { width: `${progressPercent}%` }]} />
                    </View>
                  </Pressable>
                  <View style={styles.overlayTimeRow}>
                    <AppText variant="small" color={colors.lobbyTextSecondary}>
                      {formatMusicTime(progress.positionMs)}
                    </AppText>
                    <AppText variant="small" color={colors.lobbyTextSecondary}>
                      {progress.durationMs ? formatMusicTime(progress.durationMs) : '--:--'}
                    </AppText>
                  </View>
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
                      <Ionicons name="play-skip-back" size={17} color={colors.lobbyText} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={playing ? t('roomMusic.pause') : t('roomMusic.resume')}
                      disabled={busy}
                      onPress={() => void control(playing ? 'pause' : 'resume')}
                      style={({ pressed }) => [
                        styles.transportButton,
                        styles.transportPrimary,
                        pressed ? styles.pressed : null,
                        busy ? styles.disabled : null,
                      ]}
                    >
                      {active?.actionBusy === 'pause' || active?.actionBusy === 'resume' ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <Ionicons
                          name={playing ? 'pause' : 'play'}
                          size={18}
                          color={colors.onPrimary}
                        />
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
                      <Ionicons name="play-skip-forward" size={17} color={colors.lobbyText} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('roomMusic.stop')}
                      disabled={busy}
                      onPress={() => void control('stop')}
                      style={({ pressed }) => [
                        styles.transportButton,
                        pressed ? styles.pressed : null,
                        busy ? styles.disabled : null,
                      ]}
                    >
                      <Ionicons name="stop" size={15} color={colors.lobbyText} />
                    </Pressable>
                  </View>
                </View>
              ) : active?.onJoinVoice ? (
                <View pointerEvents="box-none" style={styles.overlayBottom}>
                  <View style={styles.transportRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('roomMusic.joinVoice')}
                      onPress={() => {
                        closeMusicVideoWindow();
                        active.onJoinVoice?.();
                      }}
                      style={({ pressed }) => [
                        styles.joinPill,
                        pressed ? styles.pressed : null,
                      ]}
                    >
                      <Ionicons name="mic" size={13} color={colors.onPrimary} />
                      <AppText variant="small" color={colors.onPrimary} style={styles.joinText}>
                        {t('roomMusic.join')}
                      </AppText>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {showVideo && canControl && active?.onOpenSheet ? (
          <View style={styles.expandedFooter}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('roomMusic.openPlaylist')}
              onPress={() => {
                closeMusicVideoWindow();
                active.onOpenSheet?.();
              }}
              style={({ pressed }) => [styles.footerButton, pressed ? styles.pressed : null]}
            >
              <Ionicons name="list" size={15} color={colors.lobbyText} />
              <AppText variant="small" color={colors.lobbyText} style={styles.badgeText}>
                {t('roomMusic.playlist')}
                {playlistCount > 0 ? ` · ${playlistCount}` : ''}
              </AppText>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    hostRoot: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'center',
      justifyContent: 'center',
      // Sesli salon portalı (1000) ve çağrı katmanının üstünde kalır; video
      // penceresi salon açıkken de görünür olur.
      zIndex: 1100,
      elevation: 1100,
    },
    hiddenDock: {
      position: 'absolute',
      width: 2,
      height: 2,
      bottom: 0,
      end: 0,
      opacity: 0.01,
    },
    hiddenVideoBox: {
      width: 2,
      height: 2,
    },
    modalBackdrop: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0,0,0,0.25)',
    },
    expandedWindow: {
      maxHeight: '88%',
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: colors.lobbyBorder,
      padding: spacing.sm,
      gap: spacing.sm,
    },
    expandedTransparent: {
      backgroundColor: 'rgba(8,10,20,0.42)',
    },
    expandedSolid: {
      backgroundColor: colors.lobbyBackground,
    },
    expandedHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    expandedHeaderButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderWidth: 1,
      borderColor: colors.lobbyBorder,
    },
    expandedHeaderButtonActive: {
      backgroundColor: 'rgba(255,255,255,0.24)',
      borderColor: colors.lobbyText,
    },
    expandedVideo: {
      width: '100%',
      borderRadius: radius.lg,
      backgroundColor: '#000000',
      overflow: 'hidden',
    },
    expandedOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      justifyContent: 'flex-end',
    },
    overlayBottom: {
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.sm,
      paddingBottom: spacing.sm,
      backgroundColor: overlayDark,
      gap: 2,
    },
    overlayTimeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: -2,
    },
    playerFill: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
    },
    seekHit: {
      height: 22,
      justifyContent: 'center',
    },
    seekTrack: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      overflow: 'hidden',
    },
    seekFill: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.accent,
    },
    transportRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    transportButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: colors.lobbyBorder,
    },
    transportPrimary: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    joinPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      height: 34,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    joinText: {
      fontWeight: '800',
    },
    badgeText: {
      fontWeight: '800',
    },
    expandedFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
    },
    footerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      height: 34,
      borderRadius: radius.full,
      backgroundColor: 'rgba(255,255,255,0.14)',
      borderWidth: 1,
      borderColor: colors.lobbyBorder,
    },
    pressed: {
      opacity: 0.8,
    },
    disabled: {
      opacity: 0.45,
    },
  })
);
