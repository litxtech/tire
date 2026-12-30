import { Ionicons } from '@expo/vector-icons';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useEffect, useState, type ComponentProps } from 'react';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { localizedText, type TaskCondition, type TaskItem } from '../types';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Sunucu anına hizalı saniyelik tik. Yalnızca geri sayım yazan küçük
 * bileşenler bunu çağırır; böylece liste her saniye yeniden çizilmez.
 */
export function useServerClock(serverNow: string | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let anchor = Date.now();
    let base = serverNow ? Date.parse(serverNow) : anchor;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => setNow(base + (Date.now() - anchor)), 1000);
    };
    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = null;
    };
    // Arka planda saniyelik tik durur; öne dönünce sunucu anına göre yeniden hizalanır.
    if (AppState.currentState === 'active') start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        anchor = Date.now();
        base = serverNow ? Date.parse(serverNow) : anchor;
        start();
      } else {
        stop();
      }
    });
    return () => {
      stop();
      subscription.remove();
    };
  }, [serverNow]);

  return now;
}

export function formatCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, '0')).join(':');
}

/** Koşul türü → satır ikonu. Görsel eşleme istemcide; veritabanı ikonu idari amaçlı. */
const CONDITION_ICONS: Record<TaskCondition, IconName> = {
  login_day: 'log-in-outline',
  login_days: 'calendar-outline',
  login_streak: 'flame-outline',
  profile_complete: 'person-outline',
  email_verified: 'mail-outline',
  first_call: 'call-outline',
  profile_views: 'eye-outline',
  invite_verified: 'gift-outline',
  first_message: 'chatbubble-ellipses-outline',
  story_share: 'film-outline',
  feed_comment: 'chatbox-ellipses-outline',
  feed_like: 'heart-outline',
};

interface DailyTaskBoardProps {
  /** Panodaki tüm günlük satırlar (alınmış olanlar dahil), sort_order sırasıyla. */
  tasks: TaskItem[];
  /** Sunucudan gelen "şimdi"; geri sayım yerel saate güvenmez. */
  serverNow: string | undefined;
  /** Günlük periyodun bittiği an. */
  endsAt: string;
  /** Şu anda ödülü istenen görev; buton o satırda meşgul görünür. */
  claimingId: string | null;
  onClaim: (task: TaskItem) => void;
  onGo: (task: TaskItem) => void;
}

function ResetCountdown({ serverNow, endsAt }: { serverNow: string | undefined; endsAt: string }) {
  const now = useServerClock(serverNow);
  return <AppText style={styles.resetText}>{formatCountdown(Date.parse(endsAt) - now)}</AppText>;
}

/**
 * Günlük görev paneli: beş gerçek faaliyet (giriş, ilk mesaj, hikâye, yorum,
 * beğeni) tek kartta. İlerleme sunucudaki gerçek satırlardan ölçüldüğü için
 * burada sayaç veya "görevi tamamla" düğmesi yok — satır ya yapıldı ya değil.
 */
export function DailyTaskBoard({
  tasks,
  serverNow,
  endsAt,
  claimingId,
  onClaim,
  onGo,
}: DailyTaskBoardProps) {
  const { t, language, formatNumber } = useI18n();
  const possible = tasks.reduce((sum, task) => sum + task.rewardCoins, 0);
  const earned = tasks.filter((task) => task.claimed).reduce((sum, task) => sum + task.rewardCoins, 0);
  const ratio = possible > 0 ? Math.min(1, earned / possible) : 0;
  const doneCount = tasks.filter((task) => task.claimed).length;
  const allDone = tasks.length > 0 && tasks.every((task) => task.claimed);

  // Günlük satır yoksa (ör. idari olarak kapatılmış) panel hiç çizilmez.
  if (tasks.length === 0) return null;

  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.heading}>
        <Ionicons name="sunny-outline" size={16} color={colors.coin} />
        <AppText style={styles.headingText}>{t('tasks.daily')}</AppText>
        <AppText style={styles.headingCount}>
          {doneCount}/{tasks.length}
        </AppText>
      </View>

      <View style={styles.hero}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
          <View style={styles.heroBadge}>
            <Ionicons name="today-outline" size={19} color={colors.coin} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={styles.heroLabel}>{t('tasks.todayEarned')}</AppText>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
              <AppText style={styles.heroValue}>{formatNumber(earned)}</AppText>
              <AppText style={styles.heroTotal}>
                / {formatNumber(possible)} coin
              </AppText>
            </View>
          </View>
          <View style={styles.resetPill}>
            <Ionicons name="time-outline" size={12} color={colors.muted} />
            <ResetCountdown serverNow={serverNow} endsAt={endsAt} />
          </View>
        </View>

        <View style={styles.track}>
          <View
            style={[
              styles.trackFill,
              { width: `${Math.round(ratio * 100)}%`, backgroundColor: allDone ? colors.success : colors.coin },
            ]}
          />
        </View>
      </View>

      <View style={styles.card}>
        {tasks.map((task, index) => {
          const done = task.claimed;
          const ready = task.claimable && !task.claimed;
          const busy = claimingId === task.id;
          const title = localizedText(task.title, language, task.code);
          const description = localizedText(task.description, language, '');
          const tone = done ? colors.success : ready ? colors.coin : colors.textSecondary;
          return (
            <View key={task.id}>
              {index > 0 ? <View style={styles.hair} /> : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={title}
                disabled={done || busy}
                onPress={() => (ready ? onClaim(task) : onGo(task))}
                style={({ pressed }) => [styles.row, pressed && !done ? styles.rowPressed : null]}
              >
                <View
                  style={[
                    styles.tile,
                    {
                      backgroundColor: done
                        ? colors.successSoft
                        : ready
                          ? colors.coinSoft
                          : colors.surfaceStrong,
                    },
                  ]}
                >
                  <Ionicons
                    name={done ? 'checkmark' : ready ? 'gift-outline' : CONDITION_ICONS[task.conditionType]}
                    size={16}
                    color={tone}
                  />
                </View>

                <View style={styles.info}>
                  <AppText numberOfLines={1} style={[styles.rowTitle, done ? styles.rowTitleDone : null]}>
                    {title}
                  </AppText>
                  {description ? (
                    <AppText numberOfLines={1} style={styles.rowSub}>
                      {description}
                    </AppText>
                  ) : null}
                </View>

                {done ? (
                  <AppText style={styles.doneText}>{t('tasks.claimed')}</AppText>
                ) : (
                  <View style={{ alignItems: 'flex-end', gap: 3 }}>
                    <View style={styles.coinPill}>
                      <Ionicons name="ellipse" size={6} color={colors.coin} />
                      <AppText style={styles.coinText}>+{formatNumber(task.rewardCoins)}</AppText>
                    </View>
                    {ready ? (
                      <View style={styles.claimChip}>
                        <AppText style={styles.claimChipText}>
                          {busy ? t('common.loading') : t('tasks.claim')}
                        </AppText>
                      </View>
                    ) : (
                      <View style={styles.goRow}>
                        <AppText style={styles.goText}>{t('tasks.goDo')}</AppText>
                        <Ionicons name="chevron-forward" size={12} color={colors.muted} />
                      </View>
                    )}
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>

      <View style={styles.footnote}>
        <Ionicons name="information-circle-outline" size={13} color={colors.muted} />
        <AppText style={styles.footnoteText}>{t('tasks.coinNote')}</AppText>
      </View>

      {allDone ? (
        <View style={styles.doneStrip}>
          <Ionicons name="checkmark-done-circle-outline" size={16} color={colors.success} />
          <AppText style={styles.doneStripText}>{t('tasks.dailyAllDone')}</AppText>
        </View>
      ) : null}
    </View>
  );
}

/** Yenileme sırasında panele karşılık gelen iskelet; tik sürmez. */
export function DailyTaskBoardSkeleton() {
  return (
    <View style={{ gap: spacing.md }}>
      <View style={styles.heroSkeleton} />
      <View style={styles.cardSkeleton}>
        {[0, 1, 2].map((slot) => (
          <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 11 }}>
            <View style={styles.tileSkeleton} />
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.lineLong} />
              <View style={{ height: 11, width: '54%', borderRadius: 6, backgroundColor: colors.surface }} />
            </View>
            <View style={styles.pillSkeleton} />
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
    hero: {
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: spacing.lg,
    },
    heroBadge: {
      width: 38,
      height: 38,
      borderRadius: radius.md,
      backgroundColor: colors.coinSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    heroLabel: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '700',
      letterSpacing: 0.3,
      color: colors.muted,
      textTransform: 'uppercase',
    },
    heroValue: {
      fontSize: 26,
      lineHeight: 31,
      fontWeight: '800',
      color: colors.text,
    },
    heroTotal: {
      fontSize: 13,
      lineHeight: 17,
      fontWeight: '600',
      color: colors.muted,
    },
    resetPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    resetText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '700',
      color: colors.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    track: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceStrong,
      overflow: 'hidden',
    },
    trackFill: {
      height: 6,
      borderRadius: 3,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    hair: {
      height: 1,
      backgroundColor: colors.border,
      // Ayraç ikon karesinin bittiği yerden başlar (12 + 36 + 12).
      marginStart: 60,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: 11,
    },
    rowPressed: {
      backgroundColor: colors.background,
    },
    tile: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    info: {
      flex: 1,
      gap: 1,
    },
    rowTitle: {
      fontSize: 14.5,
      lineHeight: 19,
      fontWeight: '600',
      color: colors.text,
    },
    rowTitleDone: {
      color: colors.textSecondary,
    },
    rowSub: {
      fontSize: 11.5,
      lineHeight: 15,
      color: colors.muted,
    },
    coinPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 7,
      paddingVertical: 2.5,
      borderRadius: radius.full,
      backgroundColor: colors.coinSoft,
    },
    coinText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '800',
      color: colors.coin,
    },
    claimChip: {
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: radius.full,
      backgroundColor: colors.coin,
    },
    claimChipText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '700',
      color: '#FFFFFF',
    },
    goRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    goText: {
      fontSize: 11.5,
      lineHeight: 15,
      fontWeight: '600',
      color: colors.muted,
    },
    doneText: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.success,
    },
    doneStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.successSoft,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    doneStripText: {
      flex: 1,
      fontSize: 12,
      lineHeight: 16,
      color: colors.success,
      fontWeight: '600',
    },
    heading: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    headingText: {
      flex: 1,
      fontSize: 15,
      lineHeight: 20,
      fontWeight: '700',
      color: colors.text,
    },
    headingCount: {
      fontSize: 12,
      lineHeight: 16,
      fontWeight: '700',
      color: colors.muted,
    },
    footnote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 4,
      paddingHorizontal: spacing.xs,
    },
    footnoteText: {
      flex: 1,
      fontSize: 11.5,
      lineHeight: 16,
      color: colors.muted,
    },
    heroSkeleton: {
      height: 96,
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
    },
    cardSkeleton: {
      borderRadius: radius.lg,
      backgroundColor: colors.surface,
      paddingHorizontal: spacing.md,
    },
    tileSkeleton: {
      width: 36,
      height: 36,
      borderRadius: radius.md,
      backgroundColor: colors.surfaceStrong,
    },
    lineLong: {
      height: 13,
      width: '68%',
      borderRadius: 6,
      backgroundColor: colors.surfaceStrong,
    },
    pillSkeleton: {
      width: 46,
      height: 20,
      borderRadius: radius.full,
      backgroundColor: colors.surfaceStrong,
    },
  })
);
