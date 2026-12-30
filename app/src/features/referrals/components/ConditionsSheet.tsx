import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { formatUsd } from '@/features/earnings/format';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import type { TranslationKey, TranslationParams } from '@/i18n';
import { useI18n } from '@/i18n';
import { localized } from '../format';
import { REFERRAL_STEP_DESCRIPTION_KEYS, REFERRAL_STEP_ICONS, REFERRAL_STEP_KEYS } from '../labels';
import type { ReferralCampaign } from '../types';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface ConditionRule {
  icon: IconName;
  key: TranslationKey;
  params?: TranslationParams;
}

interface ReferralConditionsSheetProps {
  visible: boolean;
  campaign: ReferralCampaign;
  onClose: () => void;
}

/**
 * Davet şartları paneli: ödül görevleri ve kurallar kullanıcının anlayacağı
 * sade dille, sunucudaki kampanya değerleriyle (tutar, gün, onay saati)
 * birlikte gösterilir.
 */
export function ReferralConditionsSheet({ visible, campaign, onClose }: ReferralConditionsSheetProps) {
  const { t, language, locale } = useI18n();
  const days = campaign.expiration_days;
  const hours = campaign.reward_hold_hours || 72;
  const purchaseAmount = formatUsd(campaign.min_purchase_minor || 499, locale);
  const saleAmount = formatUsd(campaign.min_sale_minor || 199, locale);
  const steps = [...campaign.steps].sort((a, b) => a.position - b.position);
  const stepParams: TranslationParams = { amount: purchaseAmount, amount2: saleAmount };

  const rules: ConditionRule[] = [
    { icon: 'person-add-outline', key: 'referral.conditions.rule.newAccounts' },
    { icon: 'shield-checkmark-outline', key: 'referral.conditions.rule.profile' },
    { icon: 'time-outline', key: 'referral.conditions.rule.window', params: { days } },
    { icon: 'hourglass-outline', key: 'referral.conditions.rule.hold', params: { hours } },
    { icon: 'refresh-outline', key: 'referral.conditions.rule.refund' },
    { icon: 'phone-portrait-outline', key: 'referral.conditions.rule.device' },
    { icon: 'alert-circle-outline', key: 'referral.conditions.rule.review' },
    { icon: 'wallet-outline', key: 'referral.conditions.rule.bonus' },
  ];

  return (
    <BottomSheet visible={visible} title={t('referral.conditions.sheetTitle')} onClose={onClose} scrollable>
      <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
        <AppText variant="small" color={colors.textSecondary}>
          {t('referral.conditions.intro')}
        </AppText>

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            backgroundColor: colors.successSoft,
            borderRadius: radius.lg,
            padding: spacing.md,
          }}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: 14,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="cash-outline" size={21} color={colors.success} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="small" color={colors.textSecondary}>
              {t('referral.conditions.totalLabel')}
            </AppText>
            <AppText style={{ fontSize: 20, fontWeight: '800' }} color={colors.success}>
              {formatUsd(campaign.total_reward_minor ?? 0, locale)}
            </AppText>
          </View>
          <View
            style={{
              alignItems: 'center',
              gap: 4,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.surface,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 4,
              }}
            >
              <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                {t('referral.conditions.chipWindow', { days })}
              </AppText>
            </View>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                backgroundColor: colors.surface,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 4,
              }}
            >
              <Ionicons name="hourglass-outline" size={12} color={colors.textSecondary} />
              <AppText variant="small" color={colors.textSecondary} style={{ fontWeight: '700' }}>
                {t('referral.conditions.chipHold', { hours })}
              </AppText>
            </View>
          </View>
        </View>

        <AppText variant="heading">{t('referral.conditions.stagesTitle')}</AppText>
        <View style={{ gap: spacing.sm }}>
          {steps.map((step, index) => {
            const title = localized(step.title, language) || t(REFERRAL_STEP_KEYS[step.kind]);
            const description =
              localized(step.description, language) ||
              t(REFERRAL_STEP_DESCRIPTION_KEYS[step.kind], stepParams);
            const isLast = index === steps.length - 1;
            return (
              <View key={`${step.kind}-${step.position}`} style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ alignItems: 'center', alignSelf: 'stretch' }}>
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 17,
                      backgroundColor: colors.accentSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name={REFERRAL_STEP_ICONS[step.kind]} size={16} color={colors.accent} />
                  </View>
                  {isLast ? null : (
                    <View
                      style={{
                        flex: 1,
                        width: 2,
                        marginTop: 4,
                        marginBottom: 4,
                        borderRadius: 1,
                        backgroundColor: colors.border,
                      }}
                    />
                  )}
                </View>
                <View style={{ flex: 1, gap: 4, paddingBottom: isLast ? 0 : spacing.xs }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <AppText style={{ flex: 1, fontWeight: '700' }} numberOfLines={2}>
                      {title}
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 3,
                        backgroundColor: colors.successSoft,
                        borderRadius: radius.full,
                        paddingHorizontal: spacing.sm,
                        paddingVertical: 4,
                      }}
                    >
                      <Ionicons name="cash-outline" size={12} color={colors.success} />
                      <AppText variant="small" color={colors.success} style={{ fontWeight: '800' }}>
                        {formatUsd(step.reward_minor ?? 0, locale)}
                      </AppText>
                    </View>
                  </View>
                  {description ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      {description}
                    </AppText>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>

        <AppText variant="heading" style={{ marginTop: spacing.xs }}>
          {t('referral.conditions.rulesTitle')}
        </AppText>
        <View style={{ gap: spacing.sm }}>
          {rules.map((rule) => (
            <View key={rule.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 10,
                  backgroundColor: colors.surfaceStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={rule.icon} size={15} color={colors.accent} />
              </View>
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, fontSize: 12 }}>
                {t(rule.key, rule.params)}
              </AppText>
            </View>
          ))}
        </View>

        <Button label={t('referral.conditions.close')} onPress={onClose} style={{ marginTop: spacing.xs }} />
      </View>
    </BottomSheet>
  );
}
