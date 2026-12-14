import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { LegalLinks } from '@/features/auth/components/LegalLinks';
import { LegalPolicyScreen } from '@/features/legal/LegalPolicyScreen';
import { useI18n } from '@/i18n';

export default function ChildSafetyScreen() {
  const { t } = useI18n();

  const banner = (
    <View
      style={{
        backgroundColor: colors.dangerSoft,
        borderRadius: radius.md,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Ionicons name="shield-checkmark" size={20} color={colors.danger} />
        <AppText variant="heading" color={colors.danger}>
          {t('legal.childSafetyZeroTitle')}
        </AppText>
      </View>
      <AppText variant="body" color={colors.danger}>
        {t('legal.childSafetyZero')}
      </AppText>
    </View>
  );

  const footer = (
    <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
      <AppText variant="caption" color={colors.muted}>
        {t('legal.childSafetyMore')}
      </AppText>
      <LegalLinks tone="light" excludeHref="/legal/child-safety" />
    </View>
  );

  return (
    <LegalPolicyScreen
      slug="child-safety"
      titleKey="legal.childSafetyTitle"
      fallbackSections={[
        'legal.childSafetyReport',
        'legal.childSafetyRules',
        'legal.childSafetyLaw',
        'legal.childSafetyContact',
      ]}
      banner={banner}
      footer={footer}
    />
  );
}
