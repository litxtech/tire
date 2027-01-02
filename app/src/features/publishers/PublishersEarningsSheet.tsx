import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { fmtNumber } from '@/features/admin/format';
import { useI18n, type TranslationKey } from '@/i18n';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import {
  isNewStarter,
  paidEarningsMinor,
  shortDateTime,
  totalEarningsMinor,
  unpaidEarningsMinor,
  usdMinor,
} from './format';
import type { PublisherGroupMember } from './types';

type FilterKey = 'all' | 'new' | 'paid' | 'unpaid';

const FILTERS: { key: FilterKey; labelKey: TranslationKey }[] = [
  { key: 'all', labelKey: 'publishers.earnings.filterAll' },
  { key: 'new', labelKey: 'publishers.earnings.filterNew' },
  { key: 'paid', labelKey: 'publishers.earnings.filterPaid' },
  { key: 'unpaid', labelKey: 'publishers.earnings.filterUnpaid' },
];

function withdrawalStatusKey(status: string | null | undefined): TranslationKey | null {
  switch (status) {
    case 'pending':
      return 'earnings.wstatus.pending';
    case 'under_review':
      return 'earnings.wstatus.underReview';
    case 'approved':
      return 'earnings.wstatus.approved';
    case 'processing':
      return 'earnings.wstatus.processing';
    case 'completed':
      return 'earnings.wstatus.completed';
    case 'rejected':
      return 'earnings.wstatus.rejected';
    case 'failed':
      return 'earnings.wstatus.failed';
    case 'cancelled':
      return 'earnings.wstatus.cancelled';
    default:
      return null;
  }
}

function displayName(member: PublisherGroupMember): string {
  const name = member.name?.trim();
  if (name) return name;
  const username = member.username?.trim();
  return username ? `@${username}` : member.user_id.slice(0, 8);
}

interface PublishersEarningsSheetProps {
  visible: boolean;
  members: Record<string, PublisherGroupMember>;
  loading?: boolean;
  onClose: () => void;
  /** Kişi satırına dokununca yönetici kişi kartı açılır. */
  onOpenProfile?: (member: PublisherGroupMember) => void;
}

/**
 * Sigo Yayıncılar üst özet şeridindeki "Toplam" alanına dokununca açılan
 * kazanç dağılımı paneli.
 *
 * Her üyenin toplam kazancı, dakika ücreti ve bugünkü kazancı görünür.
 * Ödeme yapılmış üyelerde "Ödeme yapıldı" rozetiyle birlikte geçmiş ödemelerin
 * tek bir toplu tutarı (`withdrawn_usd`) ve son ödeme tarihi yazılır. Yeni
 * başlayan üyeler rozetle işaretlenir ve filtreyle ayrılabilir. Veriler canlı
 * yönetici özetinden gelir; ek istek atılmaz.
 */
export function PublishersEarningsSheet({
  visible,
  members,
  loading = false,
  onClose,
  onOpenProfile,
}: PublishersEarningsSheetProps) {
  const { t } = useI18n();
  const [filter, setFilter] = useState<FilterKey>('all');

  const list = useMemo(() => {
    return Object.values(members)
      .map((member) => ({
        member,
        total: totalEarningsMinor(member),
        paid: paidEarningsMinor(member),
        unpaid: unpaidEarningsMinor(member),
        fresh: isNewStarter(member),
      }))
      .sort((a, b) => b.total - a.total || b.paid - a.paid);
  }, [members]);

  const filtered = useMemo(() => {
    if (filter === 'new') return list.filter((entry) => entry.fresh);
    if (filter === 'paid') return list.filter((entry) => entry.paid > 0);
    if (filter === 'unpaid') return list.filter((entry) => entry.unpaid > 0);
    return list;
  }, [filter, list]);

  const totals = useMemo(
    () =>
      list.reduce(
        (acc, entry) => {
          acc.total += entry.total;
          acc.paid += entry.paid;
          acc.today += entry.member.today_minor ?? 0;
          return acc;
        },
        { total: 0, paid: 0, today: 0 }
      ),
    [list]
  );

  const stats: { label: string; value: string; color: string }[] = [
    {
      label: t('earnings.totalEarnings'),
      value: usdMinor(totals.total),
      color: colors.coin,
    },
    {
      label: t('publishers.earnings.paidTotal'),
      value: usdMinor(totals.paid),
      color: colors.success,
    },
    {
      label: t('earnings.stat.today'),
      value: usdMinor(totals.today),
      color: colors.text,
    },
  ];

  return (
    <BottomSheet
      visible={visible}
      title={t('publishers.earnings.title')}
      onClose={onClose}
      scrollable
      keyboardAware={false}
    >
      <View style={{ gap: spacing.sm, paddingBottom: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('publishers.earnings.peopleCount', { count: list.length })}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.md,
            overflow: 'hidden',
          }}
        >
          {stats.map((stat, index) => (
            <View
              key={stat.label}
              style={{
                flex: 1,
                paddingHorizontal: 10,
                paddingVertical: 10,
                gap: 2,
                borderLeftWidth: index > 0 ? 1 : 0,
                borderLeftColor: colors.border,
              }}
            >
              <AppText
                variant="small"
                color={colors.textSecondary}
                numberOfLines={1}
                style={{ fontSize: 10 }}
              >
                {stat.label}
              </AppText>
              <AppText
                variant="body"
                color={stat.color}
                numberOfLines={1}
                style={{ fontWeight: '800' }}
              >
                {stat.value}
              </AppText>
            </View>
          ))}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 6 }}
        >
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={t(item.labelKey)}
                accessibilityState={{ selected: active }}
                onPress={() => setFilter(item.key)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                  borderRadius: radius.full,
                  backgroundColor: active ? colors.primary : colors.surface,
                  borderWidth: active ? 0 : 1,
                  borderColor: colors.border,
                }}
              >
                <AppText
                  variant="caption"
                  color={active ? colors.onPrimary : colors.textSecondary}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {t(item.labelKey)}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        {loading && list.length === 0 ? (
          <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : filtered.length === 0 ? (
          <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
            <AppText variant="small" color={colors.textSecondary}>
              {t('publishers.earnings.empty')}
            </AppText>
          </View>
        ) : (
          filtered.map((entry) => {
            const { member } = entry;
            const name = displayName(member);
            const paidDone = entry.paid > 0;
            const last = member.last_withdrawal;
            const lastDate = last ? shortDateTime(last.resolved_at ?? last.at) : '—';
            const statusKey = last ? withdrawalStatusKey(last.status) : null;
            const showLastPayment = last?.status === 'completed' && lastDate !== '—';
            return (
              <Pressable
                key={member.user_id}
                accessibilityRole="button"
                accessibilityLabel={t('publishers.openProfile', { name })}
                disabled={!onOpenProfile}
                onPress={() => onOpenProfile?.(member)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingVertical: 9,
                  paddingHorizontal: 10,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                  opacity: pressed ? 0.8 : 1,
                })}
              >
                <Avatar
                  uri={member.avatar_url}
                  name={name}
                  size={38}
                  userId={member.user_id}
                  storyRing={false}
                />
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 5,
                      flexWrap: 'wrap',
                    }}
                  >
                    <AppText
                      variant="body"
                      numberOfLines={1}
                      style={{ fontWeight: '700', flexShrink: 1 }}
                    >
                      {name}
                    </AppText>
                    {entry.fresh ? (
                      <View
                        style={{
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: radius.full,
                          backgroundColor: colors.accentSoft,
                        }}
                      >
                        <AppText
                          variant="small"
                          color={colors.accent}
                          style={{ fontWeight: '700', fontSize: 9.5 }}
                        >
                          {t('publishers.earnings.newStarter')}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  {member.username ? (
                    <AppText
                      variant="small"
                      color={colors.textSecondary}
                      numberOfLines={1}
                      style={{ fontSize: 11 }}
                    >
                      @{member.username}
                    </AppText>
                  ) : null}
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      flexWrap: 'wrap',
                    }}
                  >
                    <AppText
                      variant="small"
                      color={colors.textSecondary}
                      style={{ fontSize: 10.5 }}
                    >
                      {t('publishers.earnings.perMinute', {
                        coins: fmtNumber(member.price_per_minute),
                      })}
                    </AppText>
                    <AppText
                      variant="small"
                      color={colors.coin}
                      style={{ fontWeight: '700', fontSize: 10.5 }}
                    >
                      {t('publishers.liveEarnings', {
                        amount: usdMinor(member.today_minor ?? 0),
                      })}
                    </AppText>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 2, flexShrink: 0 }}>
                  <AppText
                    variant="body"
                    color={colors.coin}
                    numberOfLines={1}
                    style={{ fontWeight: '800' }}
                  >
                    {usdMinor(entry.total)}
                  </AppText>
                  {paidDone ? (
                    <>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 3,
                          paddingHorizontal: 6,
                          paddingVertical: 1,
                          borderRadius: radius.full,
                          backgroundColor: colors.successSoft,
                        }}
                      >
                        <Ionicons name="checkmark-circle" size={10} color={colors.success} />
                        <AppText
                          variant="small"
                          color={colors.success}
                          style={{ fontWeight: '700', fontSize: 9.5 }}
                        >
                          {t('publishers.earnings.paymentDone')}
                        </AppText>
                      </View>
                      <AppText
                        variant="small"
                        color={colors.textSecondary}
                        numberOfLines={1}
                        style={{ fontSize: 10 }}
                      >
                        {t('publishers.earnings.paidAggregate', {
                          amount: usdMinor(entry.paid),
                        })}
                      </AppText>
                      {showLastPayment ? (
                        <AppText
                          variant="small"
                          color={colors.muted}
                          numberOfLines={1}
                          style={{ fontSize: 9.5 }}
                        >
                          {t('publishers.earnings.lastPayment', { date: lastDate })}
                        </AppText>
                      ) : null}
                    </>
                  ) : (
                    <AppText
                      variant="small"
                      color={colors.muted}
                      numberOfLines={1}
                      style={{ fontSize: 10 }}
                    >
                      {t('publishers.earnings.paymentNone')}
                    </AppText>
                  )}
                  {last && last.status !== 'completed' && statusKey ? (
                    <AppText
                      variant="small"
                      color={colors.warning}
                      numberOfLines={1}
                      style={{ fontSize: 9.5 }}
                    >
                      {t(statusKey)}
                      {lastDate !== '—' ? ` · ${lastDate}` : ''}
                    </AppText>
                  ) : null}
                </View>
                {onOpenProfile ? (
                  <Ionicons name="chevron-forward" size={13} color={colors.muted} />
                ) : null}
              </Pressable>
            );
          })
        )}
      </View>
    </BottomSheet>
  );
}
