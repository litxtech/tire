import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { radius, spacing } from '@/constants/theme';
import { formatUsd } from '@/features/earnings/format';
import type { EarningsOverview } from '@/features/earnings/types';
import { KycStatusBadge } from '@/features/earnings/ui';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { walletVisuals } from '../walletVisuals';
import type { IconName } from '../ui';

type EligibilityTone = 'success' | 'warning' | 'info';

function eligibilityVisual(overview: EarningsOverview): {
  icon: IconName;
  tone: EligibilityTone;
} {
  switch (overview.eligibility.state) {
    case 'eligible':
      return { icon: 'checkmark-circle', tone: 'success' };
    case 'open_request':
      return { icon: 'time-outline', tone: 'info' };
    case 'awaiting_release':
      return { icon: 'hourglass-outline', tone: 'warning' };
    case 'kyc_required':
      return { icon: 'shield-outline', tone: 'warning' };
    case 'payout_method_required':
      return { icon: 'card-outline', tone: 'warning' };
    case 'membership_required':
    case 'below_minimum':
      return { icon: 'wallet-outline', tone: 'warning' };
    case 'provider_unavailable':
    default:
      return { icon: 'information-circle-outline', tone: 'info' };
  }
}

/**
 * Çekim uygunluğu mesajı: "çekim talebi oluşturabilir mi?" sorusunun tek
 * cevabı. Durum sunucudan (`get_earnings_overview.eligibility.state`) gelir;
 * istemci eşik veya üyelik süresi hesabı yapmaz, yalnızca metne çevirir.
 */
export function EarningsEligibilityMessage({ overview }: { overview: EarningsOverview }) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const eligibility = overview.eligibility;
  const { icon, tone } = eligibilityVisual(overview);

  let message: string;
  switch (eligibility.state) {
    case 'eligible':
      message = t('earnings.eligibility.eligible');
      break;
    case 'open_request':
      message = t('earnings.eligibility.openRequest');
      break;
    case 'below_minimum':
      message = t('earnings.eligibility.belowMinimum', {
        amount: formatUsd(eligibility.remainingToMinMinor, locale),
      });
      break;
    case 'membership_required':
      message = t('earnings.eligibility.membershipRequired', {
        count: eligibility.membershipDaysLeft,
      });
      break;
    case 'kyc_required':
      message = t('earnings.eligibility.kycRequired');
      break;
    case 'payout_method_required':
      message = t('earnings.eligibility.payoutMethodRequired');
      break;
    case 'awaiting_release':
      message = t('earnings.eligibility.awaitingRelease');
      break;
    case 'provider_unavailable':
    default:
      message = t('earnings.eligibility.providerUnavailable');
      break;
  }

  const iconColor =
    tone === 'success' ? v.success : tone === 'warning' ? v.warning : v.inkSecondary;
  const background =
    tone === 'success' ? v.successSoft : tone === 'warning' ? v.goldSoft : v.card;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: background,
        borderRadius: radius.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
      }}
    >
      <Ionicons name={icon} size={17} color={iconColor} style={{ marginTop: 1 }} />
      <AppText variant="small" color={v.ink} style={{ flex: 1, fontWeight: '700' }}>
        {message}
      </AppText>
    </View>
  );
}

/** Çekim kuralının her ekranda aynı görünen tek cümlesi. */
export function EarningsEligibilityRule({ overview }: { overview: EarningsOverview }) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <AppText variant="small" color={v.inkSecondary}>
      {t('earnings.eligibility.rule', {
        amount: formatUsd(overview.eligibility.minMinor, locale),
      })}
    </AppText>
  );
}

/**
 * Cüzdanın tüm yüzeylerinde (genel bakış, kazançlar, çekim) kullanılan tek tip
 * kazanç kartı: tek bir "Kazanç" tutarı, çekim uygunluğu cevabı ve kural satırı.
 */
export function EarningsSummaryCard({
  overview,
  headerAction,
  subline,
  showKycBadge = false,
  children,
}: {
  overview: EarningsOverview;
  headerAction?: ReactNode;
  subline?: ReactNode;
  showKycBadge?: boolean;
  children?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);

  return (
    <View
      style={{
        backgroundColor: v.soft,
        borderRadius: radius.xl,
        borderWidth: 1,
        borderColor: v.border,
        padding: spacing.lg,
        gap: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="small" color={v.inkSecondary}>
            {t('earnings.summary.balance')}
          </AppText>
          <AppText
            variant="display"
            color={SIGO_BRAND.primary}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {formatUsd(overview.eligibility.balanceMinor, locale)}
          </AppText>
        </View>
        {showKycBadge ? <KycStatusBadge status={overview.kycStatus} /> : null}
        {headerAction}
      </View>

      {subline}

      <EarningsEligibilityMessage overview={overview} />
      <EarningsEligibilityRule overview={overview} />

      {children}
    </View>
  );
}
