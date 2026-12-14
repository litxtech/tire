import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { REFERRAL_STATUS_KEYS, REFERRAL_STATUS_TONE } from '../labels';
import type { ReferralFriend } from '../types';
import { ReferralProgressBar, ReferralSteps } from './Steps';

function coinLabel(value: number): string {
  return value.toLocaleString('tr-TR');
}

/**
 * Tek bir davet edilen arkadaşın kartı. Yalnızca sunucudan gelen gizlilik
 * sınırlı alanlar gösterilir: mesajlar, görüşme içerikleri ve ödeme detayları yok.
 */
export function FriendReferralCard({ friend }: { friend: ReferralFriend }) {
  const { t, formatDate } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const tone = REFERRAL_STATUS_TONE[friend.status];
  const statusLabel = t(REFERRAL_STATUS_KEYS[friend.status]);
  const rewardChip =
    friend.reward_status === 'held'
      ? { label: t('referral.reward.held'), tone: 'warning' as const }
      : friend.reward_status === 'credited'
        ? { label: t('referral.reward.credited'), tone: 'success' as const }
        : friend.reward_status === 'rejected'
          ? { label: t('referral.reward.rejected'), tone: 'danger' as const }
          : friend.reward_status === 'expired'
            ? { label: t('referral.reward.expired'), tone: 'neutral' as const }
            : null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => setExpanded((value) => !value)}
      style={({ pressed }) => ({
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.sm,
        opacity: pressed ? 0.9 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar uri={friend.avatar_url} name={friend.name} size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontWeight: '700' }} numberOfLines={1}>
              {friend.name}
            </AppText>
            {friend.risk_level === 'high' || friend.risk_level === 'review' ? (
              <Ionicons name="shield-half-outline" size={13} color={colors.warning} />
            ) : null}
          </View>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {t('referral.invitedOn', { date: formatDate(friend.invited_at) })}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Badge label={statusLabel} tone={tone} />
          {rewardChip ? <Badge label={rewardChip.label} tone={rewardChip.tone} /> : null}
        </View>
      </View>

      <ReferralProgressBar percent={friend.progress_percent} />

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name="star" size={13} color={colors.coin} />
          <AppText variant="small" color={colors.textSecondary}>
            {t('referral.earnedOfPotential', {
              earned: coinLabel(friend.earned_coins),
              potential: coinLabel(friend.potential_coins),
            })}
          </AppText>
        </View>
        <AppText variant="small" color={colors.muted}>
          {friend.status === 'EXPIRED' || friend.status === 'REJECTED'
            ? t('referral.windowClosed')
            : t('referral.daysLeft', { count: friend.remaining_days })}
        </AppText>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={14}
          color={colors.muted}
        />
      </View>

      {expanded ? (
        <View style={{ gap: spacing.sm, paddingTop: spacing.xs }}>
          <ReferralSteps steps={friend.steps} compact />
          <AppText variant="small" color={colors.muted}>
            {friend.attribution_source === 'link' || friend.attribution_source === 'deeplink'
              ? t('referral.source.link')
              : t('referral.source.code')}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
