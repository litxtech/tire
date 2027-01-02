import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { RoomMusicBar } from './RoomMusicBar';
import { RoomMusicSheet } from './RoomMusicSheet';
import { useRoomVoiceSession } from './RoomVoiceSession';
import { useMusicAudiblePreference } from './musicAudible';
import {
  closeMusicVideoWindow,
  openMusicVideoWindow,
  toggleMusicVideoWindow,
  useMusicVideoWindowVisible,
  useRoomMusicPlaybackPublisher,
} from './roomMusicPlayback';
import { useRoomMusic } from './useRoomMusic';
import { formatMusicTime, useRoomMusicProgress } from './useRoomMusicProgress';

interface RoomMusicGroupBarProps {
  conversationId: string;
  onJoinVoice: () => void;
  /** Müzik paneli açılıp kapandığında üst ekrana bildirilir. */
  onSheetOpenChange?: (open: boolean) => void;
}

/**
 * Grup sohbeti ekranındaki müzik şeridi ve sabitlenen "şimdi çalıyor" kartı.
 *
 * - Şerit kapak resmi, çalan parça, ilerleme ve hızlı kontrolleri gösterir.
 * - "Sohbete sabitle" düğmesi kapak resimli oynatıcı kartını sohbetin üstüne
 *   sabitler; mesajlar altından kaymaya devam eder.
 * - "Büyüt" düğmesi kök müzik oynatıcısının video penceresini açar; kapatmak
 *   sesi durdurmaz (aynı WebView gizli moda döner).
 * - Ses kökteki tek oynatıcıdan gelir; sohbet ekranı bu oynatıcıya durumu
 *   bildirir. Sesli salondayken salon önceliklidir, çift ses oluşmaz.
 */
export function RoomMusicGroupBar({
  conversationId,
  onJoinVoice,
  onSheetOpenChange,
}: RoomMusicGroupBarProps) {
  const { t } = useI18n();
  const focused = useIsFocused();
  const { session } = useRoomVoiceSession();
  const joined = session?.conversationId === conversationId;
  const music = useRoomMusic({ conversationId, enabled: focused });
  const [sheetOpen, setSheetOpen] = useState(false);
  useEffect(() => {
    onSheetOpenChange?.(sheetOpen);
  }, [sheetOpen, onSheetOpenChange]);
  useEffect(
    () => () => {
      onSheetOpenChange?.(false);
    },
    [onSheetOpenChange]
  );
  const [pinned, setPinned] = useState(false);
  const [seekWidth, setSeekWidth] = useState(0);
  const [playbackErrorFor, setPlaybackErrorFor] = useState<string | null>(null);
  const musicVideoVisible = useMusicVideoWindowVisible();

  const { state, canControl, actionBusy } = music;
  const hasTrack = Boolean(state?.video_id && state);
  const playing = state?.is_playing === true && hasTrack;
  const busy = actionBusy !== null;
  const progress = useRoomMusicProgress(music.positionMs, state, focused && hasTrack);
  // Tercih varsayılan olarak açıktır; kullanıcı üstteki hoparlör düğmesiyle
  // kapatırsa gruptan çıkıp yeniden girse de kendisi açana kadar bu sohbette
  // sessiz kalır.
  const { audible, enable: enableAudible, toggle: toggleAudible } = useMusicAudiblePreference(
    conversationId,
    music.state?.listeners_revision
  );

  useRoomMusicPlaybackPublisher({
    conversationId,
    enabled: focused && state !== null,
    state,
    positionMs: music.positionMs,
    canControl,
    actionBusy,
    control: music.control,
    priority: 1,
    onEnded: canControl
      ? () => {
          const current = music.state;
          if (!current?.video_id) return;
          void music.control('next', {
            fromVideoId: current.video_id,
            fromRevision: current.revision,
          });
        }
      : undefined,
    onPlaybackError: canControl
      ? () => setPlaybackErrorFor(music.state?.video_id ?? null)
      : undefined,
    onOpenSheet: canControl ? () => setSheetOpen(true) : undefined,
    onJoinVoice: joined ? undefined : onJoinVoice,
  });

  if (music.errorKey && !state) return null;

  // Lider/moderatör dışındaki üyeler yalnızca üstte kayan şarkı adını, video
  // görünürlüğü ve hoparlör düğmesini görür; oynatma, arama, listeye ekleme ve
  // panel düğmeleri onlara hiç çizilmez.
  if (!canControl) {
    return (
      <>
        <RoomMusicBar
          music={music}
          onOpen={() => undefined}
          audible={audible}
          onToggleAudible={toggleAudible}
          videoVisible={musicVideoVisible}
          onToggleVideo={hasTrack ? toggleMusicVideoWindow : undefined}
        />
        {/* Panel açıkken yetki anlık düşerse kart sökülmesin; dinleyici
            görünümüyle açık kalır, yetki geri gelince arama/liste döner. */}
        <RoomMusicSheet
          visible={sheetOpen}
          onClose={() => setSheetOpen(false)}
          music={music}
          onLocalPlaybackStarted={enableAudible}
        />
      </>
    );
  }

  const videoId = state?.video_id ?? null;
  const playbackError = playbackErrorFor !== null && playbackErrorFor === videoId;
  const actionErrorText = music.errorKey && state ? t(music.errorKey) : null;
  const currentIndex = state?.current_index ?? -1;
  const playlistCount = state?.playlist_count ?? 0;
  const positionLabel =
    hasTrack && currentIndex >= 0 && playlistCount > 0
      ? t('roomMusic.trackPosition', { index: currentIndex + 1, total: playlistCount })
      : '';

  const togglePin = () => {
    if (pinned) {
      setPinned(false);
    } else {
      setPinned(true);
    }
  };

  const togglePlayback = async () => {
    if (!canControl || !hasTrack || busy) return;
    await music.control(playing ? 'pause' : 'resume');
  };

  const stopPlayback = async () => {
    if (!canControl || !hasTrack || busy) return;
    await music.control('stop');
  };

  const handleSeekPress = (event: GestureResponderEvent) => {
    if (!canControl || busy || !hasTrack || !progress.durationMs || seekWidth <= 0) return;
    const x = event.nativeEvent.locationX;
    const ratio = Math.max(0, Math.min(1, x / seekWidth));
    void music.control('seek', { positionMs: Math.round(ratio * progress.durationMs) });
  };

  const progressPercent =
    progress.durationMs && progress.durationMs > 0
      ? Math.max(0, Math.min(100, (progress.positionMs / progress.durationMs) * 100))
      : 0;

  const seekBar = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('roomMusic.seek')}
      disabled={!canControl || busy || !progress.durationMs}
      onPress={handleSeekPress}
      onLayout={(event) => setSeekWidth(event.nativeEvent.layout.width)}
      style={styles.seekHit}
    >
      <View style={styles.seekTrack}>
        <View style={[styles.seekFill, { width: `${progressPercent}%` }]} />
      </View>
    </Pressable>
  );

  // Sabitlenen karttaki (açık tema) kontrol düğmeleri.
  const cardTransport = (
    <View style={styles.cardControls}>
      {canControl ? (
        <View style={styles.cardTransportRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roomMusic.prev')}
            disabled={busy || playlistCount === 0}
            hitSlop={4}
            onPress={() => void music.control('prev')}
            style={({ pressed }) => [
              styles.cardSideButton,
              pressed ? styles.pressed : null,
              busy || playlistCount === 0 ? styles.disabled : null,
            ]}
          >
            <Ionicons name="play-skip-back" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('roomMusic.pause') : t('roomMusic.resume')}
            disabled={busy}
            onPress={() => void togglePlayback()}
            style={({ pressed }) => [
              styles.cardPlayButton,
              pressed ? styles.pressed : null,
              busy ? styles.disabled : null,
            ]}
          >
            {actionBusy === 'pause' || actionBusy === 'resume' ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Ionicons name={playing ? 'pause' : 'play'} size={22} color={colors.onPrimary} />
            )}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roomMusic.next')}
            disabled={busy || playlistCount === 0}
            hitSlop={4}
            onPress={() => void music.control('next')}
            style={({ pressed }) => [
              styles.cardSideButton,
              pressed ? styles.pressed : null,
              busy || playlistCount === 0 ? styles.disabled : null,
            ]}
          >
            <Ionicons name="play-skip-forward" size={18} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roomMusic.stop')}
            disabled={busy}
            hitSlop={4}
            onPress={() => void stopPlayback()}
            style={({ pressed }) => [
              styles.cardSideButton,
              pressed ? styles.pressed : null,
              busy ? styles.disabled : null,
            ]}
          >
            <Ionicons name="stop" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      ) : !joined ? (
        <View style={styles.cardTransportRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roomMusic.joinVoice')}
            onPress={onJoinVoice}
            style={({ pressed }) => [styles.joinPill, pressed ? styles.pressed : null]}
          >
            <Ionicons name="mic" size={13} color={colors.onPrimary} />
            <AppText variant="small" color={colors.onPrimary} style={styles.joinText}>
              {t('roomMusic.join')}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <View style={styles.cardTransportRow} />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          musicVideoVisible ? t('roomMusic.hideVideo') : t('roomMusic.showVideo')
        }
        hitSlop={6}
        onPress={() => (musicVideoVisible ? closeMusicVideoWindow() : openMusicVideoWindow())}
        style={({ pressed }) => [
          styles.cardSideButton,
          musicVideoVisible ? styles.cardIconButtonActive : null,
          pressed ? styles.pressed : null,
        ]}
      >
        <Ionicons
          name={musicVideoVisible ? 'videocam' : 'videocam-outline'}
          size={17}
          color={musicVideoVisible ? colors.accent : colors.text}
        />
      </Pressable>
    </View>
  );

  const errorText = playbackError ? t('roomMusic.errorPlayback') : actionErrorText;

  return (
    <>
      {!(hasTrack && pinned) ? (
        <RoomMusicBar
          music={music}
          onOpen={() => setSheetOpen(true)}
          showJoin={!joined}
          onJoinVoice={onJoinVoice}
          onPin={hasTrack ? togglePin : undefined}
          pinned={pinned}
          audible={audible}
          onToggleAudible={toggleAudible}
          videoVisible={musicVideoVisible}
          onToggleVideo={hasTrack ? toggleMusicVideoWindow : undefined}
        />
      ) : pinned && state ? (
        <View style={styles.pinnedCard}>
          <View style={styles.cardTop}>
            <View style={styles.coverWrap}>
              {state.thumbnail ? (
                <Image
                  source={{ uri: state.thumbnail }}
                  style={styles.cover}
                  contentFit="cover"
                  transition={150}
                />
              ) : (
                <View style={styles.coverPlaceholder}>
                  <Ionicons name="musical-notes" size={24} color={colors.accent} />
                </View>
              )}
              <View style={styles.coverBadge}>
                <Ionicons
                  name={playing ? 'volume-high' : 'pause'}
                  size={11}
                  color={colors.onPrimary}
                />
              </View>
            </View>
            <View style={styles.cardTexts}>
              <View style={styles.cardStatusRow}>
                <View style={[styles.statusDot, playing ? styles.statusDotOn : styles.statusDotOff]} />
                <AppText
                  variant="small"
                  color={colors.accent}
                  numberOfLines={1}
                  style={styles.cardStatusText}
                >
                  {positionLabel ? `${positionLabel} · ` : ''}
                  {playing ? t('roomMusic.nowPlaying') : t('roomMusic.paused')}
                </AppText>
              </View>
              <AppText variant="body" numberOfLines={1} style={styles.cardTitle}>
                {state.title}
              </AppText>
              <AppText variant="small" color={colors.muted} numberOfLines={1}>
                {state.author || t('roomMusic.youtube')}
              </AppText>
            </View>
            <View style={styles.cardTopActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('roomMusic.openPlaylist')}
                hitSlop={6}
                onPress={() => setSheetOpen(true)}
                style={({ pressed }) => [
                  styles.cardIconButton,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Ionicons name="list" size={17} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('roomMusic.unpin')}
                hitSlop={6}
                onPress={togglePin}
                style={({ pressed }) => [
                  styles.cardIconButton,
                  styles.cardIconButtonActive,
                  pressed ? styles.pressed : null,
                ]}
              >
                <Ionicons name="pin" size={16} color={colors.accent} />
              </Pressable>
            </View>
          </View>

          <View style={styles.cardSeekRow}>
            {seekBar}
            <View style={styles.timeRow}>
              <AppText variant="small" color={colors.muted}>
                {formatMusicTime(progress.positionMs)}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {progress.durationMs ? formatMusicTime(progress.durationMs) : '--:--'}
              </AppText>
            </View>
          </View>

          {cardTransport}
        </View>
      ) : null}

      {errorText ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle-outline" size={14} color={colors.warning} />
          <AppText variant="small" color={colors.warning} style={styles.errorText}>
            {errorText}
          </AppText>
        </View>
      ) : null}

      <RoomMusicSheet
        visible={sheetOpen}
        onClose={() => setSheetOpen(false)}
        music={music}
        onLocalPlaybackStarted={enableAudible}
      />
    </>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    flex: { flex: 1 },
    pinnedCard: {
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      padding: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      gap: spacing.sm,
    },
    cardTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    coverWrap: {
      width: 58,
      height: 58,
      borderRadius: 16,
      overflow: 'hidden',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cover: {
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
      end: 4,
      bottom: 4,
      width: 18,
      height: 18,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    cardTexts: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    cardStatusRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    statusDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    statusDotOn: {
      backgroundColor: colors.success,
    },
    statusDotOff: {
      backgroundColor: colors.muted,
    },
    cardStatusText: {
      fontWeight: '800',
      flex: 1,
    },
    cardTitle: {
      fontWeight: '800',
    },
    cardTopActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    cardIconButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardIconButtonActive: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    cardSeekRow: {
      marginTop: -2,
    },
    timeRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: -4,
    },
    cardControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    cardTransportRow: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
    },
    cardPlayButton: {
      width: 46,
      height: 46,
      borderRadius: 23,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    cardSideButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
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
    errorRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    errorText: {
      flexShrink: 1,
      textAlign: 'center',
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
    pressed: {
      opacity: 0.8,
    },
    disabled: {
      opacity: 0.45,
    },
  })
);
