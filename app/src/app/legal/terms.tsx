import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { useI18n } from '@/i18n';

export default function TermsScreen() {
  const { t } = useI18n();

  const sections = [
    t('legal.termsIntro'),
    t('legal.termsEligibility'),
    t('legal.termsAccount'),
    t('legal.termsContent'),
    t('legal.termsContact'),
  ];

  return (
    <AuthScaffold title={t('legal.termsTitle')}>
      <AppText variant="caption" color={colors.muted}>
        {t('legal.updated')}
      </AppText>
      {sections.map((section, index) => (
        <AppText key={index} variant="body" color={colors.textSecondary}>
          {section}
        </AppText>
      ))}
      <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.lg }}>
        {t('legal.note')}
      </AppText>
    </AuthScaffold>
  );
}
