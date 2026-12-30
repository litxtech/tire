import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { PulseDot } from '@/components/ui/PulseDot';
import { radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import type { LiveRoom } from './types';

const SHELL = '#0B0D10';

/**
 * Yayına giriş adımları. Her adım ekranda tek satır olarak görünür; hangi
 * işin sürdüğü yükleme simgesiyle değil, adımı anlatan metinle söylenir.
 */
export type LivePrepStep = 'room' | 'link' | 'camera' | 'watch' | 'video';

const STEP_ORDER: Record<'host' | 'viewer', LivePrepStep[]> = {
  host: ['room', 'link', 'camera'],
  viewer: ['room', 'watch'],
};

const STEP_KEYS: Record<LivePrepStep, TranslationKey> = {
  room: 'live.prep.room',
  link: 'live.prep.link',
  camera: 'live.prep.camera',
  watch: 'live.prep.watch',
  video: 'live.prep.video',
};

export interface LivePrepNotice {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  /** 'wait' bildirim beklenir, 'fail' bir şey ters gitti. */
  tone?: 'wait' | 'fail';
}

interface LivePrepScreenProps {
  room: LiveRoom | null;
  isHost: boolean;
  step: LivePrepStep;
  notice?: LivePrepNotice;
  onExit: () => void;
  insetsTop: number;
  /** Oda daha elimize geçmediyse (yayın yeni açılıyor) kimlik buradan gelir. */
  host?: { name: string | null; avatarUrl: string | null; userId: string | null } | null;
}

/**
 * Yayına giriş ekranı. Sahne bağlanırken tek bir kare bile boş durmaz:
 * yayıncının kimliği, yayın başlığı ve adım listesi hemen çizilir; görüntü
 * geldiğinde ekran kendiliğinden kalkar. Yükleme simgesi yoktur — Bunun
 * yerine nabız atan yayın işareti ve ilerleyen bir şerit kullanılır.
 */
export function LivePrepScreen({ room, isHost, step, notice, onExit, insetsTop, host }: LivePrepScreenProps) {
  const { t } = useI18n();
  const steps = STEP_ORDER[isHost ? 'host' : 'viewer'];
  const activeIndex = Math.max(0, steps.indexOf(step));
  const hostName = room?.host?.displayName ?? host?.name ?? t('common.user');
  const title = notice?.title ?? (isHost ? t('live.prep.youTitle') : t('live.prep.joinTitle'));
  const hint = notice?.body ?? (isHost ? t('live.prep.youHint') : t('live.prep.joinHint'));

  return (
    <View style={styles.shell}>
      <LinearGradient
        colors={['#2A1B4C', '#0B0D10']}
        start={{ x: 0.1, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onExit}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        style={[styles.close, { top: insetsTop + spacing.md }]}
      >
        <Ionicons name="close" size={22} color="#FFFFFF" />
      </Pressable>

      <View style={[styles.body, { paddingTop: insetsTop + spacing.xxl }]}>
        <View style={styles.hero}>
          <PulseRing color="#EF4444" size={96}>
            <Avatar
              uri={room?.host?.avatarUrl ?? host?.avatarUrl ?? null}
              name={hostName}
              userId={room?.hostId ?? host?.userId ?? null}
              size={86}
            />
          </PulseRing>
          <View style={styles.badge}>
            <View style={styles.badgeDot} />
            <AppText variant="small" color="#FFFFFF" style={styles.badgeText}>
              {t('live.badge')}
            </AppText>
          </View>
        </View>

        <AppText variant="title" color="#FFFFFF" style={styles.title}>
          {title}
        </AppText>
        {room?.title ? (
          <AppText variant="body" color="rgba(255,255,255,0.86)" numberOfLines={1} style={styles.streamTitle}>
            {room.title}
          </AppText>
        ) : null}
        <AppText variant="caption" color="rgba(255,255,255,0.62)" style={styles.hint}>
          {hint}
        </AppText>

        {notice?.actionLabel && notice.onAction ? (
          <Pressable
            accessibilityRole="button"
            onPress={notice.onAction}
            style={({ pressed }) => [styles.action, pressed ? { opacity: 0.88 } : null]}
          >
            <LinearGradient
              colors={['#7C3AED', '#DB2777']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={StyleSheet.absoluteFill}
            />
            <Ionicons name="refresh" size={17} color="#FFFFFF" />
            <AppText variant="body" color="#FFFFFF" style={styles.actionText}>
              {notice.actionLabel}
            </AppText>
          </Pressable>
        ) : (
          <View style={styles.steps}>
            {steps.map((entry, index) => {
              const done = index < activeIndex;
              const active = index === activeIndex;
              return (
                <View key={entry} style={styles.stepRow}>
                  {done ? (
                    <Ionicons name="checkmark-circle" size={16} color="#7BE38A" />
                  ) : active ? (
                    <PulseDot size={8} color="#F6E3B4" />
                  ) : (
                    <View style={styles.stepIdle} />
                  )}
                  <AppText
                    variant="caption"
                    color={done ? 'rgba(123,227,138,0.92)' : active ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
                    style={active || done ? styles.stepStrong : null}
                  >
                    {t(STEP_KEYS[entry])}
                  </AppText>
                </View>
              );
            })}
            {notice?.tone === 'fail' ? null : <ProgressBar />}
          </View>
        )}
      </View>
    </View>
  );
}

/** Sahne içindeki kısa uyarı şeridi: yükleme simgesi değil, nabız + metin. */
export function LiveStatusChip({ label, tone = 'wait' }: { label: string; tone?: 'wait' | 'warn' | 'idle' }) {
  return (
    <View
      style={[
        styles.chip,
        tone === 'warn' ? styles.chipWarn : null,
        tone === 'idle' ? styles.chipIdle : null,
      ]}
    >
      {tone === 'idle' ? (
        <View style={styles.chipStill} />
      ) : (
        <PulseDot size={7} color={tone === 'warn' ? '#FCA5A5' : '#FFFFFF'} />
      )}
      <AppText variant="caption" color="#FFFFFF" style={styles.chipText}>
        {label}
      </AppText>
    </View>
  );
}

/** Avatarsın etrafında nefes alan halka; bağlantının sürdüğünü gösterir. */
export function PulseRing({
  children,
  color = '#FFFFFF',
  size = 96,
}: {
  children: ReactNode;
  color?: string;
  size?: number;
}) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 1600,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(progress, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: color,
            opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0] }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) }],
          },
        ]}
      />
      {children}
    </View>
  );
}

/** Belirsiz ilerleme şeridi: tek noktadan kayan ışık, simge değil. */
function ProgressBar() {
  const [shift] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shift, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(shift, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [shift]);

  const translate = useMemo(
    () => shift.interpolate({ inputRange: [0, 1], outputRange: [-60, 60] }),
    [shift]
  );

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.trackGlow, { transform: [{ translateX: translate }] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
    backgroundColor: SHELL,
  },
  close: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    zIndex: 4,
  },
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.md,
  },
  ring: {
    position: 'absolute',
    borderWidth: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: '#EF4444',
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
  badgeText: {
    fontSize: 9,
    lineHeight: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  title: {
    fontWeight: '800',
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  streamTitle: {
    fontWeight: '700',
    maxWidth: '92%',
  },
  hint: {
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 18,
  },
  steps: {
    alignSelf: 'stretch',
    alignItems: 'flex-start',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 18,
  },
  stepIdle: {
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    marginLeft: 1,
  },
  stepStrong: {
    fontWeight: '700',
  },
  track: {
    alignSelf: 'stretch',
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  trackGlow: {
    width: 120,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(219,39,119,0.85)',
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minWidth: 190,
    height: 48,
    borderRadius: radius.full,
    overflow: 'hidden',
    marginTop: spacing.md,
  },
  actionText: {
    fontWeight: '800',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderRadius: radius.full,
    backgroundColor: 'rgba(11,13,16,0.74)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  chipWarn: {
    borderColor: 'rgba(252,165,165,0.4)',
    backgroundColor: 'rgba(69,10,10,0.7)',
  },
  chipIdle: {
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(11,13,16,0.6)',
  },
  chipStill: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  chipText: {
    fontWeight: '700',
  },
});
