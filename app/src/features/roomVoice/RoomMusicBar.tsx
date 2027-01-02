import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { RoomMusicMarquee } from './RoomMusicMarquee';
import { useRoomMusicProgress } from './useRoomMusicProgress';
import type { UseRoomMusicResult } from './useRoomMusic';

interface RoomMusicBarProps {
  music: UseRoomMusicResult;
  onOpen: () => void;
  /** Grup sohbetinde: kullanıcı sesli odada değilse "Sesli sohbete katıl". */
  onJoinVoice?: () => void;
  showJoin?: boolean;
  /** Grup sohbetinde görüntüyü sabitleme düğmesi. */
  onPin?: () => void;
  pinned?: boolean;
  /** Bu cihazda müzik duyulsun mu? (varsayılan: açık — kullanıcı isterse kapatır) */
  audible?: boolean;
  /** Üstteki hoparlör düğmesi: müziği bu cihazda aç/kapat. */
  onToggleAudible?: () => void;
  /** YouTube video penceresi görünür mü? */
  videoVisible?: boolean;
  /** Dinleyici için video penceresini göster/gizle (ses devam eder). */
  onToggleVideo?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Grup müziği şeridi: kapak resmi, çalan parça, ilerleme ve hızlı kontroller.
 * Lider/moderatör için şeridin tamamına dokunmak şarkı panelini açar;
 * oynat/duraklat, sonraki, liste ve sabitleme düğmeleri vardır. Diğer üyeler
 * yalnızca üstte yatay kayan şarkı adını görür; hiçbir kontrol, arama, ekleme
 * veya panel düğmesi onlara çizilmez.
 */
export function RoomMusicBar({
  music,
  onOpen,
  onJoinVoice,
  showJoin,
  onPin,
  pinned,
  audible = false,
  onToggleAudible,
  videoVisible = false,
  onToggleVideo,
  style,
}: RoomMusicBarProps) {
  const { t } = useI18n();
  const { state, canControl, actionBusy, control } = music;

  const hasTrack = Boolean(state?.video_id && state);
  const playing = state?.is_playing === true && hasTrack;
  const progress = useRoomMusicProgress(music.positionMs, state, hasTrack && playing);

  if (music.errorKey && !state) return null;
  // Yetkisi olmayan üye yalnızca kayan şarkı adını görür; kontrol, listeye
  // ekleme, arama ve panel açma düğmeleri hiç çizilmez.
  if (!canControl) {
    if (!hasTrack || !state) return null;
    return (
      <View style={[styles.listenerBar, style]}>
        <RoomMusicMarquee title={state.title} style={styles.listenerMarquee} />
        {onToggleVideo ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={videoVisible ? t('roomMusic.hideVideo') : t('roomMusic.showVideo')}
            hitSlop={6}
            onPress={onToggleVideo}
            style={({ pressed }) => [
              styles.videoButton,
              videoVisible ? styles.videoButtonOn : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Ionicons
              name={videoVisible ? 'videocam' : 'videocam-outline'}
              size={15}
              color={videoVisible ? colors.onPrimary : colors.accent}
            />
          </Pressable>
        ) : null}
        {onToggleAudible ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={audible ? t('roomMusic.soundOff') : t('roomMusic.soundOn')}
            hitSlop={6}
            onPress={onToggleAudible}
            style={({ pressed }) => [
              styles.soundPill,
              audible ? styles.soundPillOn : null,
              pressed ? styles.pressed : null,
            ]}
          >
            <Ionicons
              name={audible ? 'volume-high' : 'volume-mute'}
              size={14}
              color={audible ? colors.onPrimary : colors.accent}
            />
            <AppText
              variant="small"
              color={audible ? colors.onPrimary : colors.accent}
              style={styles.soundPillText}
            >
              {audible ? t('roomMusic.soundOff') : t('roomMusic.soundOn')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    );
  }

  const busy = actionBusy !== null;
  const playlistCount = state?.playlist_count ?? 0;
  const currentIndex = state?.current_index ?? -1;
  const positionLabel =
    hasTrack && currentIndex >= 0 && playlistCount > 0
      ? t('roomMusic.trackPosition', { index: currentIndex + 1, total: playlistCount })
      : '';
  const progressPercent =
    progress.durationMs && progress.durationMs > 0
      ? Math.max(0, Math.min(100, (progress.positionMs / progress.durationMs) * 100))
      : 0;

  const togglePlayback = async () => {
    if (!canControl || !hasTrack || busy) return;
    await control(playing ? 'pause' : 'resume');
  };

  return (
    <View style={[styles.bar, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={hasTrack ? t('roomMusic.openNowPlaying') : t('roomMusic.open')}
        onPress={onOpen}
        style={({ pressed }) => [styles.info, pressed ? styles.pressed : null]}
      >
        <View style={styles.coverWrap}>
          {hasTrack && state?.thumbnail ? (
            <Image
              source={{ uri: state.thumbnail }}
              style={styles.cover}
              contentFit="cover"
              transition={150}
            />
          ) : (
            <View style={styles.coverPlaceholder}>
              <Ionicons name="musical-notes" size={20} color={colors.accent} />
            </View>
          )}
          {hasTrack ? (
            <View style={styles.coverBadge}>
              <Ionicons
                name={playing ? 'volume-high' : 'pause'}
                size={10}
                color={colors.onPrimary}
              />
            </View>
          ) : null}
        </View>
        <View style={styles.texts}>
          <AppText variant="caption" numberOfLines={1} style={styles.title}>
            {hasTrack && state ? state.title : t('roomMusic.title')}
          </AppText>
          <View style={styles.subRow}>
            {hasTrack ? (
              <View style={[styles.statusDot, playing ? styles.statusDotOn : styles.statusDotOff]} />
            ) : null}
            <AppText variant="small" color={colors.muted} numberOfLines={1} style={styles.subText}>
              {hasTrack && state
                ? `${playing ? t('roomMusic.nowPlaying') : t('roomMusic.paused')}${
                    positionLabel ? ` · ${positionLabel}` : ''
                  }${state.author ? ` · ${state.author}` : ''}`
                : t('roomMusic.pickSong')}
            </AppText>
          </View>
        </View>
      </Pressable>

      {canControl && onToggleAudible && (hasTrack || playlistCount > 0) ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={audible ? t('roomMusic.soundOff') : t('roomMusic.soundOn')}
          hitSlop={6}
          onPress={onToggleAudible}
          style={({ pressed }) => [
            styles.actionButton,
            audible ? styles.soundButtonOn : styles.actionAccent,
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons
            name={audible ? 'volume-high' : 'volume-mute'}
            size={16}
            color={audible ? colors.onPrimary : colors.accent}
          />
        </Pressable>
      ) : null}

      {canControl && hasTrack ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? t('roomMusic.pause') : t('roomMusic.resume')}
            disabled={busy}
            hitSlop={4}
            onPress={() => void togglePlayback()}
            style={({ pressed }) => [
              styles.playButton,
              pressed ? styles.pressed : null,
              busy ? styles.disabled : null,
            ]}
          >
            {actionBusy === 'pause' || actionBusy === 'resume' ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Ionicons name={playing ? 'pause' : 'play'} size={18} color={colors.onPrimary} />
            )}
          </Pressable>
          {playlistCount > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('roomMusic.next')}
              disabled={busy}
              hitSlop={4}
              onPress={() => void control('next')}
              style={({ pressed }) => [
                styles.actionButton,
                pressed ? styles.pressed : null,
                busy ? styles.disabled : null,
              ]}
            >
              <Ionicons name="play-skip-forward" size={15} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {canControl ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomMusic.openPlaylist')}
          hitSlop={6}
          onPress={onOpen}
          style={({ pressed }) => [
            styles.actionButton,
            !hasTrack ? styles.actionAccent : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons
            name={hasTrack ? 'list' : 'add'}
            size={hasTrack ? 17 : 20}
            color={hasTrack ? colors.text : colors.accent}
          />
        </Pressable>
      ) : null}

      {hasTrack && onPin ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={pinned ? t('roomMusic.unpin') : t('roomMusic.pinToChat')}
          hitSlop={6}
          onPress={onPin}
          style={({ pressed }) => [
            styles.actionButton,
            pinned ? styles.actionPinned : null,
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons name={pinned ? 'pin' : 'pin-outline'} size={16} color={colors.text} />
        </Pressable>
      ) : null}

      {!canControl && showJoin && onJoinVoice && hasTrack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('roomMusic.joinVoice')}
          onPress={onJoinVoice}
          style={({ pressed }) => [
            styles.joinButton,
            pressed ? styles.pressed : null,
          ]}
        >
          <Ionicons name="mic" size={13} color={colors.onPrimary} />
          <AppText variant="small" color={colors.onPrimary} style={styles.joinText}>
            {t('roomMusic.join')}
          </AppText>
        </Pressable>
      ) : null}

      {hasTrack ? (
        <View pointerEvents="none" style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
        </View>
      ) : null}
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    bar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      paddingStart: spacing.sm,
      paddingEnd: spacing.sm,
      paddingVertical: 8,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
      overflow: 'hidden',
    },
    listenerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      paddingStart: spacing.sm,
      paddingEnd: spacing.xs,
      height: 40,
      borderRadius: radius.full,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    listenerMarquee: {
      flex: 1,
      marginHorizontal: 0,
      marginTop: 0,
      height: 30,
      paddingHorizontal: spacing.xs,
      borderWidth: 0,
      backgroundColor: 'transparent',
    },
    soundPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      height: 30,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    videoButton: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accentSoft,
      borderWidth: 1,
      borderColor: colors.accent,
    },
    videoButtonOn: {
      backgroundColor: colors.accent,
    },
    soundPillOn: {
      backgroundColor: colors.accent,
    },
    soundPillText: {
      fontWeight: '800',
    },
    soundButtonOn: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    info: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minWidth: 0,
    },
    coverWrap: {
      width: 44,
      height: 44,
      borderRadius: 13,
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
      end: 3,
      bottom: 3,
      width: 16,
      height: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    texts: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    title: {
      fontWeight: '800',
    },
    subRow: {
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
    subText: {
      flex: 1,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    playButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accent,
    },
    actionButton: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surfaceStrong,
      borderWidth: 1,
      borderColor: colors.border,
    },
    actionAccent: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    actionPinned: {
      backgroundColor: colors.accentSoft,
      borderColor: colors.accent,
    },
    joinButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      height: 32,
      borderRadius: radius.full,
      backgroundColor: colors.accent,
    },
    joinText: {
      fontWeight: '800',
    },
    progressTrack: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: 3,
      backgroundColor: colors.border,
    },
    progressFill: {
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.accent,
    },
    pressed: {
      opacity: 0.8,
    },
    disabled: {
      opacity: 0.5,
    },
  })
);
