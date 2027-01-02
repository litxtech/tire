import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { formatUsd } from '@/features/earnings/format';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { unlinkReferralInvitee } from '../api';
import { localized } from '../format';
import {
  CLOSED_INVITE_STATUSES,
  REFERRAL_STATUS_KEYS,
  REFERRAL_STATUS_TONE,
  REFERRAL_STEP_KEYS,
} from '../labels';
import type { ReferralFriend } from '../types';
import { ReferralProgressBar, ReferralSteps } from './Steps';

function MoneyTile({
  label,
  value,
  icon,
  tint,
  background,
}: {
  label: string;
  value: string;
  icon: 'cash-outline' | 'sparkles-outline';
  tint: string;
  background: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: background,
        borderRadius: radius.lg,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
        gap: 2,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name={icon} size={12} color={tint} />
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {label}
        </AppText>
      </View>
      <AppText style={{ fontSize: 17, fontWeight: '800' }} color={tint} numberOfLines={1}>
        {value}
      </AppText>
    </View>
  );
}

/**
 * Takip listesindeki tek bir davetli kartı. Üstte kimlik ve durum, ortada
 * ilerleme çubuğu ve kazanç/kalan tutarlar, altta görevler yer alır. Davet
 * eden, kartın altındaki "Bağlantıyı kes" ile davetliyi listeden çıkarabilir.
 */
export function FriendReferralCard({
  friend,
  onUnlinked,
}: {
  friend: ReferralFriend;
  onUnlinked?: (inviteeId: string) => void;
}) {
  const { t, formatDate, locale, language } = useI18n();
  const [unlinking, setUnlinking] = useState(false);
  const tone = REFERRAL_STATUS_TONE[friend.status];
  const statusLabel = t(REFERRAL_STATUS_KEYS[friend.status]);
  const closed = CLOSED_INVITE_STATUSES.has(friend.status);
  const sortedSteps = [...friend.steps].sort((a, b) => a.position - b.position);
  const tasksTotal = friend.tasks_total || sortedSteps.length;
  const tasksCompleted = Math.min(friend.tasks_completed, tasksTotal);
  const percent = Math.max(0, Math.min(100, Math.round(friend.progress_percent)));
  const displayName = friend.name || (friend.username ? `@${friend.username}` : 'SIGO');
  const rewardChip =
    friend.reward_status === 'held'
      ? { label: t('referral.stepStatus.held'), tone: 'warning' as const }
      : friend.reward_status === 'credited'
        ? { label: t('referral.reward.credited'), tone: 'success' as const }
        : friend.reward_status === 'rejected'
          ? { label: t('referral.reward.rejected'), tone: 'danger' as const }
          : friend.reward_status === 'expired'
            ? { label: t('referral.reward.expired'), tone: 'neutral' as const }
            : null;

  function confirmUnlink() {
    if (unlinking) return;
    Alert.alert(t('referral.unlink.title', { name: displayName }), t('referral.unlink.body'), [
      { text: t('referral.unlink.cancel'), style: 'cancel' },
      {
        text: t('referral.unlink.confirm'),
        style: 'destructive',
        onPress: () => void performUnlink(),
      },
    ]);
  }

  async function performUnlink() {
    setUnlinking(true);
    try {
      const result = await unlinkReferralInvitee(friend.invitee_id);
      onUnlinked?.(result.invitee_id);
    } catch (caught) {
      const key =
        caught instanceof DataError ? caught.messageKey : ('referral.unlink.failed' as const);
      Alert.alert(t('referral.unlink.button'), t(key));
    } finally {
      setUnlinking(false);
    }
  }

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.sm,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <Avatar uri={friend.avatar_url} name={displayName} size={48} userId={friend.invitee_id} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontWeight: '700' }} numberOfLines={1}>
              {displayName}
            </AppText>
            {friend.risk_level === 'high' || friend.risk_level === 'review' ? (
              <Ionicons name="shield-half-outline" size={13} color={colors.warning} />
            ) : null}
          </View>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {friend.username ? `@${friend.username} · ` : ''}
            {t('referral.invitedOn', { date: formatDate(friend.invited_at) })}
          </AppText>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Badge label={statusLabel} tone={tone} />
          {rewardChip ? <Badge label={rewardChip.label} tone={rewardChip.tone} /> : null}
        </View>
      </View>

      <View style={{ gap: 5 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '600' }}>
            {t('referral.tasks.label')}
          </AppText>
          <AppText
            variant="small"
            color={percent >= 100 ? colors.success : colors.accent}
            style={{ fontWeight: '800' }}
          >
            {t('referral.tasks.completedCount', { done: tasksCompleted, total: tasksTotal })}
          </AppText>
        </View>
        <ReferralProgressBar percent={percent} />
      </View>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <MoneyTile
          label={t('referral.tasks.earnedLabel')}
          value={formatUsd(friend.earned_minor ?? 0, locale)}
          icon="cash-outline"
          tint={colors.success}
          background={colors.successSoft}
        />
        <MoneyTile
          label={t('referral.tasks.remainingLabel')}
          value={formatUsd(friend.remaining_minor ?? 0, locale)}
          icon="sparkles-outline"
          tint={closed ? colors.muted : colors.accent}
          background={closed ? colors.surfaceStrong : colors.accentSoft}
        />
      </View>

      {sortedSteps.length ? (
        <ReferralSteps steps={sortedSteps} compact />
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons
            name={
              friend.attribution_source === 'link' || friend.attribution_source === 'deeplink'
                ? 'link-outline'
                : 'keypad-outline'
            }
            size={13}
            color={colors.muted}
          />
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {friend.attribution_source === 'link' || friend.attribution_source === 'deeplink'
              ? t('referral.source.link')
              : t('referral.source.code')}
          </AppText>
        </View>
        <AppText variant="small" color={closed ? colors.muted : colors.textSecondary}>
          {closed
            ? t('referral.windowClosed')
            : t('referral.daysLeft', { count: friend.remaining_days })}
        </AppText>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: spacing.sm,
        }}
      >
        {sortedSteps.length ? (
          <AppText variant="small" color={colors.muted} style={{ flex: 1 }} numberOfLines={1}>
            {sortedSteps
              .map((step) => localized(step.title, language) || t(REFERRAL_STEP_KEYS[step.kind]))
              .join(' · ')}
          </AppText>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('referral.unlink.button')}
          onPress={confirmUnlink}
          disabled={unlinking}
          hitSlop={8}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            backgroundColor: colors.dangerSoft,
            borderRadius: radius.full,
            paddingHorizontal: spacing.md,
            paddingVertical: 7,
            opacity: unlinking ? 0.5 : pressed ? 0.75 : 1,
          })}
        >
          <Ionicons name="person-remove-outline" size={14} color={colors.danger} />
          <AppText variant="small" color={colors.danger} style={{ fontWeight: '700' }}>
            {t('referral.unlink.button')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}
