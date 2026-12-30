import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { Pressable, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { fmtRelative } from '@/features/admin/format';
import type { Rail, RailItem } from './types';

/**
 * Yana kaydırmalı avatar rayı.
 *
 * Yöneticinin "tıkla ve karar ver" akışı için tasarlandı: her kartta gerçek
 * avatar, isim ve tek cümlelik sebep yazar. Ray başlığındaki sayı bekleyen
 * kayıt sayısını gösterir; "Tümü" bağlantısı ilgili liste ekranına gider.
 */

const CARD_WIDTH = 122;

interface AvatarRailProps {
  rail: Rail;
  onPressItem: (item: RailItem) => void;
  onSeeAll?: () => void;
  /** Yükleme sırasında iskelet kartlar gösterilir. */
  loading?: boolean;
  emptyText?: string;
  style?: StyleProp<ViewStyle>;
}

function metricText(item: RailItem): string | null {
  if (item.metric === null || item.metric === undefined) return null;
  switch (item.metric_kind) {
    case 'coins':
      return `${item.metric.toLocaleString('tr-TR')} coin`;
    case 'usd':
      return `${item.metric.toLocaleString('tr-TR')} USD`;
    case 'minutes':
      return `${item.metric} dk`;
    case 'count':
      return String(item.metric);
    default:
      return item.metric ? `${item.metric}` : null;
  }
}

function RailCard({ item, onPress }: { item: RailItem; onPress: () => void }) {
  const title = item.name?.trim() || item.username?.trim() || 'Adsız hesap';
  const metric = metricText(item);
  const isCountry = Boolean(item.country_code && !item.user_id);
  const stacked = (item.avatars ?? []).slice(0, 3);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={item.label ?? title}
      style={({ pressed }) => [
        {
          width: CARD_WIDTH,
          borderRadius: radius.lg,
          backgroundColor: colors.surface,
          borderWidth: 0.5,
          borderColor: colors.border,
          padding: spacing.sm,
          gap: 6,
        },
        pressed ? { opacity: 0.75 } : null,
      ]}
    >
      {isCountry ? (
        <View style={{ height: 64, alignItems: 'center', justifyContent: 'center' }}>
          {stacked.length > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {stacked.map((entry, index) => (
                <View key={`${entry.user_id ?? 'avatar'}-${index}`} style={{ marginLeft: index === 0 ? 0 : -16 }}>
                  <Avatar uri={entry.avatar} name={entry.username} userId={entry.user_id} size={46} />
                </View>
              ))}
            </View>
          ) : (
            <AppText style={{ fontSize: 30 }}>{item.flag ?? '🌍'}</AppText>
          )}
        </View>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <Avatar uri={item.avatar} name={item.name ?? item.username} userId={item.user_id} size={62} />
          {item.deleted ? (
            <View
              style={{
                position: 'absolute',
                top: 0,
                end: 0,
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: colors.dangerSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="person-remove" size={12} color={colors.danger} />
            </View>
          ) : null}
        </View>
      )}

      <AppText variant="small" numberOfLines={1} style={{ textAlign: 'center', fontWeight: '700' }}>
        {isCountry ? `${item.flag ?? ''} ${title}`.trim() : title}
      </AppText>

      {item.label ? (
        <AppText
          variant="small"
          color={colors.textSecondary}
          numberOfLines={2}
          style={{ textAlign: 'center', lineHeight: 15 }}
        >
          {item.label}
        </AppText>
      ) : null}

      {item.body ? (
        <View
          style={{
            backgroundColor: colors.background,
            borderRadius: radius.sm,
            padding: 6,
          }}
        >
          <AppText variant="small" numberOfLines={3} style={{ lineHeight: 14 }}>
            {item.body}
          </AppText>
        </View>
      ) : null}

      {metric || item.ts ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          {metric ? (
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }} numberOfLines={1}>
              {metric}
            </AppText>
          ) : null}
          {!metric && item.ts ? (
            <AppText variant="small" color={colors.muted} numberOfLines={1}>
              {fmtRelative(item.ts)}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {item.sub ? (
        <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ textAlign: 'center' }}>
          {item.sub}
        </AppText>
      ) : null}
    </Pressable>
  );
}

export function AvatarRail({ rail, onPressItem, onSeeAll, loading, emptyText }: AvatarRailProps) {
  const items = rail.items ?? [];
  const cards = useMemo(() => items, [items]);
  const count = cards.length;

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingInline: 2,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="caption" style={{ fontWeight: '800', letterSpacing: 0.2 }}>
            {rail.title}
          </AppText>
          {count > 0 ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                {count}
              </AppText>
            </View>
          ) : null}
        </View>
        {onSeeAll && cards.length > 0 ? (
          <Pressable onPress={onSeeAll} accessibilityRole="button" hitSlop={8}>
            <AppText variant="small" color={colors.accent} style={{ fontWeight: '700' }}>
              Tümü
            </AppText>
          </Pressable>
        ) : null}
      </View>

      {loading && cards.length === 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {[0, 1, 2, 3].map((key) => (
            <View
              key={key}
              style={{
                width: CARD_WIDTH,
                height: 168,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
              }}
            />
          ))}
        </ScrollView>
      ) : cards.length === 0 ? (
        <View
          style={{
            borderRadius: radius.lg,
            backgroundColor: colors.surface,
            padding: spacing.md,
          }}
        >
          <AppText variant="small" color={colors.muted}>
            {emptyText ?? 'Şu anda bu listede kimse yok.'}
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingInline: 2, paddingBottom: 2 }}
        >
          {cards.map((item, index) => (
            <RailCard
              // Aynı kullanıcı bir rayda birden fazla kartta olabilir (ör. iki
              // açık şikâyet veya destek talebi). Önce kaydın kendi kimliği,
              // yoksa kullanıcı/ülke; sıra numarası her zaman tekilliği korur.
              key={`${rail.key}-${
                item.ticket_id ?? item.report_id ?? item.archive_id ?? item.case_id ?? item.user_id ?? item.country_code ?? 'item'
              }-${index}`}
              item={item}
              onPress={() => onPressItem(item)}
            />
          ))}
        </ScrollView>
      )}
    </View>
  );
}
