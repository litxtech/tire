import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { useI18n } from '@/i18n';

export default function PrivacyScreen() {
  const { t } = useI18n();

  const sections = [
    t('legal.privacyIntro'),
    t('legal.privacyData'),
    t('legal.privacyUse'),
    t('legal.privacySharing'),
    t('legal.privacyRights'),
    t('legal.privacySecurity'),
    t('legal.privacyContact'),
  ];

  return (
    <AuthScaffold title={t('legal.privacyTitle')}>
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
