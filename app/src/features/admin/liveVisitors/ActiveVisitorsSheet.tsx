import { useRouter, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import {
  fmtCoins,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  fmtRelative,
} from '@/features/admin/format';
import { pageLabel } from '@/features/admin/dossierLabels';
import { InfoBanner, Sheet } from '@/features/admin/ui';
import { useLiveVisitors } from './context';
import type { ActiveUserRow } from './types';

function timeOnly(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return '—';
  }
}

function rowMeta(row: ActiveUserRow): string {
  const location = [row.city, row.country_name].filter(Boolean).join(', ');
  return [
    row.username ? `@${row.username}` : null,
    location || null,
    row.platform_label || row.platform,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ActiveVisitorCard({ row, onPress }: { row: ActiveUserRow; onPress: () => void }) {
  const { t } = useI18n();
  const currency = row.currency ?? 'USD';
  const page = row.current_page
    ? pageLabel(row.current_page)
    : row.page_label || t('admin.liveVisitors.unknownPage');
  const meta = rowMeta(row);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('admin.liveVisitors.openPerson', { name: row.name })}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfaceStrong : colors.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        padding: spacing.md,
        gap: spacing.xs,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar
          uri={row.avatar_url}
          name={row.name}
          userId={row.user_id}
          size={42}
          storyRing={false}
        />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <AppText
              variant="body"
              numberOfLines={1}
              style={{ flex: 1, fontWeight: '700' }}
            >
              {row.name}
            </AppText>
            <AppText variant="small" color={colors.success}>
              {fmtRelative(row.last_seen_at)}
            </AppText>
          </View>
          {meta ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
              {meta}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: 2 }}>
        <Badge label={page} tone="accent" />
        <Badge
          label={
            row.has_paid
              ? t('admin.liveVisitors.paidBadge')
              : t('admin.liveVisitors.unpaidBadge')
          }
          tone={row.has_paid ? 'success' : 'neutral'}
        />
      </View>

      {row.last_action_label ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            marginTop: 2,
          }}
        >
          <View
            style={{
              width: 7,
              height: 7,
              borderRadius: 3.5,
              backgroundColor: colors.success,
            }}
          />
          <AppText
            variant="small"
            color={colors.success}
            numberOfLines={1}
            style={{ flex: 1, fontWeight: '700' }}
          >
            {t('admin.liveVisitors.lastAction', { action: row.last_action_label })}
          </AppText>
          {row.last_action_at ? (
            <AppText variant="small" color={colors.muted}>
              {fmtRelative(row.last_action_at)}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <AppText variant="small" color={colors.textSecondary}>
        {t('admin.liveVisitors.joined', { date: fmtDateTime(row.registered_at) })}
      </AppText>

      {row.has_paid ? (
        <>
          <AppText variant="small" color={colors.textSecondary}>
            {t('admin.liveVisitors.paidTotal', {
              amount: fmtMoney(row.total_paid_minor, currency),
              coins: fmtCoins(row.total_paid_coins),
              count: row.paid_count,
            })}
          </AppText>
          {row.purchases.length > 0 ? (
            <View style={{ gap: 2, marginTop: 2 }}>
              <AppText
                variant="small"
                color={colors.textSecondary}
                style={{ fontWeight: '700' }}
              >
                {t('admin.liveVisitors.recentPurchases')}
              </AppText>
              {row.purchases.map((purchase) => (
                <View
                  key={purchase.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  <AppText
                    variant="small"
                    color={colors.textSecondary}
                    numberOfLines={1}
                    style={{ flex: 1 }}
                  >
                    {purchase.package_name}
                    {purchase.paid_at ? ` · ${fmtDate(purchase.paid_at)}` : ''}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {fmtMoney(purchase.amount_minor, purchase.currency ?? currency)} ·{' '}
                    {fmtCoins(purchase.total_coins)}
                  </AppText>
                </View>
              ))}
              {row.paid_count > row.purchases.length ? (
                <AppText variant="small" color={colors.muted}>
                  {t('admin.liveVisitors.morePurchases', {
                    count: row.paid_count - row.purchases.length,
                  })}
                </AppText>
              ) : null}
            </View>
          ) : null}
        </>
      ) : (
        <AppText variant="small" color={colors.muted}>
          {t('admin.liveVisitors.noPayment')}
        </AppText>
      )}
    </Pressable>
  );
}

/**
 * Başlıktaki aktif kullanıcı rozetine dokununca açılan alt sayfa.
 * Liste sunucudan tek RPC ile gelir; satıra dokununca kişi dosyasının ödeme
 * sekmesi açılır.
 */
export function ActiveVisitorsSheet() {
  const live = useLiveVisitors();
  const { t } = useI18n();
  const router = useRouter();

  if (!live.canView) return null;

  const minutes = Math.max(1, Math.round(live.activeSeconds / 60));

  const openPerson = (row: ActiveUserRow) => {
    live.closePanel();
    router.push(`/admin/person/${row.user_id}?focus=money` as Href);
  };

  return (
    <Sheet
      visible={live.panelOpen}
      title={t('admin.liveVisitors.title')}
      subtitle={t('admin.liveVisitors.subtitle', { minutes })}
      onClose={live.closePanel}
      footer={
        <Button
          label={t('admin.liveVisitors.refresh')}
          variant="secondary"
          onPress={live.refresh}
          loading={live.listLoading}
        />
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
        <View
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: colors.success,
          }}
        />
        <AppText variant="small" color={colors.success} style={{ fontWeight: '700' }}>
          {t('admin.liveVisitors.liveUpdating')}
        </AppText>
        <AppText variant="small" color={colors.muted}>
          · {t('admin.liveVisitors.updatedAt', { time: timeOnly(live.generatedAt) })}
        </AppText>
      </View>

      {live.listError ? <InfoBanner tone="danger">{live.listError}</InfoBanner> : null}

      {live.listLoading && live.rows.length === 0 ? (
        <View style={{ alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm }}>
          <ActivityIndicator color={colors.accent} />
          <AppText variant="caption" color={colors.textSecondary}>
            {t('admin.liveVisitors.loading')}
          </AppText>
        </View>
      ) : null}

      {!live.listLoading && !live.listError && live.rows.length === 0 ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {t('admin.liveVisitors.empty')}
        </AppText>
      ) : null}

      {live.rows.map((row) => (
        <ActiveVisitorCard key={row.user_id} row={row} onPress={() => openPerson(row)} />
      ))}
    </Sheet>
  );
}
