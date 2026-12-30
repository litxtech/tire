import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  describeNotification,
  NOTIFICATION_BADGES,
} from '@/features/notifications/describe';
import type { NotificationEntry } from '@/features/notifications/types';
import { useNow } from '@/features/notifications/useNow';
import { actorName, dataString } from '@/features/notifications/utils';

interface NotificationRowProps {
  entry: NotificationEntry;
  selecting: boolean;
  selected: boolean;
  onPress: (entry: NotificationEntry) => void;
  onLongPress: (entry: NotificationEntry) => void;
  /** Görsel küçük kutuya dokununca tam ekran görüntüleyici açılır. */
  onImagePress?: (entry: NotificationEntry, url: string) => void;
}

export const NotificationRow = memo(function NotificationRow({
  entry,
  selecting,
  selected,
  onPress,
  onLongPress,
  onImagePress,
}: NotificationRowProps) {
  const { t, locale, formatShortDate, formatNumber } = useI18n();
  const now = useNow();
  const actor = entry.actor;
  const name = actor ? actorName(actor, t('common.user')) : null;

  const { title, rest, detail } = describeNotification(entry, t, locale, formatNumber);

  const badge = NOTIFICATION_BADGES[entry.kind] ?? NOTIFICATION_BADGES.system;
  const vipSource = dataString(entry.data, 'source') === 'vip';
  const created = new Date(entry.createdAt);
  const ageMinutes = Math.max(0, Math.floor((now - created.getTime()) / 60_000));
  let timeLabel: string;
  if (Number.isNaN(created.getTime())) timeLabel = '';
  else if (ageMinutes < 1) timeLabel = t('notifications.time.now');
  else if (ageMinutes < 60) timeLabel = t('notifications.time.minutes', { count: ageMinutes });
  else if (ageMinutes < 24 * 60) {
    timeLabel = t('notifications.time.hours', { count: Math.floor(ageMinutes / 60) });
  } else if (ageMinutes < 7 * 24 * 60) {
    timeLabel = t('notifications.time.days', { count: Math.floor(ageMinutes / (24 * 60)) });
  } else {
    timeLabel = formatShortDate(created.toISOString());
  }

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(entry)}
      onLongPress={() => onLongPress(entry)}
      delayLongPress={350}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: 10,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      {selecting ? (
        <Ionicons
          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
          size={24}
          color={selected ? colors.accent : colors.borderStrong}
        />
      ) : null}

      <View style={{ width: 48, height: 48 }}>
        {actor ? (
          <Avatar
            uri={actor.avatarUrl}
            name={name}
            userId={actor.id}
            size={48}
          />
        ) : (
          <View
            style={{
              width: 48,
              height: 48,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={badge.icon} size={22} color={colors.accent} />
          </View>
        )}
        {actor ? (
          <View
            style={{
              position: 'absolute',
              bottom: -2,
              end: -2,
              width: 20,
              height: 20,
              borderRadius: radius.full,
              backgroundColor: colors.accent,
              borderWidth: 2,
              borderColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={badge.icon} size={11} color={colors.onPrimary} />
          </View>
        ) : null}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        {title ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <AppText variant="body" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={2}>
              {title}
            </AppText>
            {vipSource ? <VipBadge size="xs" /> : null}
          </View>
        ) : (
          <AppText variant="body" numberOfLines={3}>
            {name ? (
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {name}
              </AppText>
            ) : null}
            {` ${rest}`}
          </AppText>
        )}
        {detail ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {detail}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {entry.unread ? (
            <View
              style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent }}
            />
          ) : null}
          <AppText variant="small" color={colors.muted}>
            {timeLabel}
          </AppText>
        </View>
      </View>

      {entry.previewUrl ? (
        onImagePress ? (
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={title || t('notifications.title')}
            hitSlop={6}
            onPress={() => onImagePress(entry, entry.previewUrl as string)}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <Image
              source={{ uri: entry.previewUrl }}
              style={{
                width: 44,
                height: 56,
                borderRadius: radius.sm,
                backgroundColor: colors.surfaceStrong,
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
            <View
              style={{
                position: 'absolute',
                bottom: 3,
                end: 3,
                width: 18,
                height: 18,
                borderRadius: 9,
                backgroundColor: 'rgba(0,0,0,0.55)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="expand-outline" size={10} color="#FFFFFF" />
            </View>
          </Pressable>
        ) : (
          <Image
            source={{ uri: entry.previewUrl }}
            style={{
              width: 44,
              height: 56,
              borderRadius: radius.sm,
              backgroundColor: colors.surfaceStrong,
            }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={120}
          />
        )
      ) : null}
    </Pressable>
  );
});
