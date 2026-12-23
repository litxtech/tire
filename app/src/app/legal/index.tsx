import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { colors, spacing } from '@/constants/theme';
import { AuthScaffold } from '@/features/auth/components/AuthScaffold';
import { LEGAL_DOCS } from '@/features/legal/catalog';
import { useI18n } from '@/i18n';

export default function LegalIndexScreen() {
  const { t } = useI18n();
  const router = useRouter();

  return (
    <AuthScaffold title={t('legal.allPoliciesTitle')}>
      <AppText variant="caption" color={colors.muted}>
        {t('legal.allPoliciesIntro')}
      </AppText>
      <View style={{ gap: spacing.sm }}>
        {LEGAL_DOCS.map((doc) => (
          <Card key={doc.slug} onPress={() => router.push(`/legal/${doc.slug}`)}>
            <View style={{ gap: 4 }}>
              <AppText variant="body" style={{ fontWeight: '600' }}>
                {t(doc.titleKey)}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                {t(doc.summaryKey)}
              </AppText>
            </View>
          </Card>
        ))}
      </View>
    </AuthScaffold>
  );
}
