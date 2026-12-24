import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { withAlpha } from './animations';
import { noteAnnouncementEvent } from './store';
import { stripChipTokens } from './tokens';
import type { AnnouncementCard } from './types';

/**
 * Liste satırı. Karttan dokunuş hem ölçüm (detail_viewed) hem okundu işaretidir;
 * ölçüm sunucuda kullanıcı+gün bazında tekilleştirildiği için burada tekrar
 * engellemeye gerek yok — noteAnnouncementEvent oturum başına da sıkıştırır.
 */

interface Props {
  card: AnnouncementCard;
  locale: string | null;
  /** 'center' | 'archive': ölçüm ve arşiv etiketi bundan gelir. */
  origin: 'center' | 'archive';
  onOpen: (id: string) => void;
}

function dateLabel(value: string | null, locale: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export const AnnouncementListRow = memo(function AnnouncementListRow({ card, locale, origin, onOpen }: Props) {
  const { t, isRTL } = useI18n();

  const firstBlock = card.blocks?.[0] as { text?: string } | undefined;
  const excerpt = stripChipTokens(card.excerpt) || stripChipTokens(firstBlock?.text ?? '');
  const stamp = dateLabel(card.published_at ?? card.starts_at, locale ?? 'en');
  const important = card.urgency === 'urgent' || card.urgency === 'important';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={card.title}
      onPress={() => {
        noteAnnouncementEvent(card, origin === 'archive' ? 'detail_viewed' : 'center_opened', { locale });
        onOpen(card.id);
      }}
      hitSlop={4}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          gap: spacing.md,
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: card.is_read ? colors.surface : colors.surfaceStrong,
          borderWidth: important && !card.is_read ? 1 : 0,
          borderColor: withAlpha(colors.lobbyGlowWarm, 0.35),
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      {card.cover_url ? (
        <Image
          source={{ uri: card.cover_url }}
          style={{ width: 52, height: 52, borderRadius: radius.md, backgroundColor: colors.surface }}
          contentFit="cover"
          transition={140}
        />
      ) : (
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: radius.md,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: withAlpha(colors.lobbyGlow, 0.14),
          }}
        >
          <Ionicons
            name={
              card.banner_icon && card.banner_icon in Ionicons.glyphMap
                ? (card.banner_icon as keyof typeof Ionicons.glyphMap)
                : card.urgency === 'urgent'
                  ? 'flash'
                  : 'megaphone'
            }
            size={20}
            color={card.urgency === 'urgent' ? colors.danger : colors.accent}
          />
        </View>
      )}

      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flexShrink: 1 }}>
            {t(`announcements.category.${card.category}`)}
          </AppText>
          {important ? (
            <View
              style={{
                borderRadius: radius.full,
                paddingHorizontal: 6,
                paddingVertical: 1,
                backgroundColor: card.urgency === 'urgent' ? colors.dangerSoft : colors.warningSoft,
              }}
            >
              <AppText variant="small" color={card.urgency === 'urgent' ? colors.danger : colors.warning}>
                {card.urgency === 'urgent' ? t('announcements.badge.urgent') : t('announcements.badge.important')}
              </AppText>
            </View>
          ) : null}
          {!card.is_read ? (
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.lobbyGlowWarm }} />
          ) : null}
          <View style={{ flex: 1 }} />
          {stamp ? (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {stamp}
            </AppText>
          ) : null}
        </View>

        <AppText variant="heading" numberOfLines={2}>
          {stripChipTokens(card.title) || t('announcements.fallbackTitle')}
        </AppText>

        {excerpt ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {excerpt}
          </AppText>
        ) : null}

        {card.links.some((chip) => chip.kind !== 'link') ? (
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
            <Ionicons name={isRTL ? 'arrow-back' : 'arrow-forward'} size={12} color={colors.accent} />
            <AppText variant="small" color={colors.accent} numberOfLines={1}>
              {card.links.find((chip) => chip.label)?.label ?? ''}
            </AppText>
          </View>
        ) : null}
      </View>

      <Ionicons
        name={isRTL ? 'chevron-back' : 'chevron-forward'}
        size={16}
        color={colors.muted}
        style={{ alignSelf: 'center' }}
      />
    </Pressable>
  );
});
