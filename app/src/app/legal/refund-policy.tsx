import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { LegalLinks } from '@/features/auth/components/LegalLinks';
import { LegalPolicyScreen } from '@/features/legal/LegalPolicyScreen';
import { useI18n } from '@/i18n';

export default function RefundPolicyScreen() {
  const { t } = useI18n();

  const footer = (
    <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
      <AppText variant="caption" color={colors.muted}>
        {t('legal.childSafetyMore')}
      </AppText>
      <LegalLinks tone="light" excludeHref="/legal/refund-policy" />
    </View>
  );

  return (
    <LegalPolicyScreen
      slug="refund-policy"
      titleKey="legal.refundPolicyTitle"
      fallbackSections={[
        'wallet.packagesPolicy.billing',
        'wallet.packagesPolicy.noCash',
        'wallet.packagesPolicy.refunds',
        'wallet.packagesPolicy.earnings',
      ]}
      footer={footer}
    />
  );
}
