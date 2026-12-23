import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { LegalLinks } from '@/features/auth/components/LegalLinks';
import { LegalPolicyScreen } from '@/features/legal/LegalPolicyScreen';
import { findLegalDoc } from '@/features/legal/catalog';
import { useI18n } from '@/i18n';

/**
 * Dinamik politika rotası: /legal/adult-content, /legal/virtual-coins vb.
 * terms/privacy/child-safety/refund-policy'nin kendi dosyaları vardır; bu rota
 * yeni politika slug'larını CMS'ten gösterir.
 */
export default function LegalSlugScreen() {
  const params = useLocalSearchParams<{ slug?: string }>();
  const { t } = useI18n();
  const slug = typeof params.slug === 'string' ? params.slug : '';
  const doc = findLegalDoc(slug);

  if (!doc) {
    return (
      <View style={{ flex: 1, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.background }}>
        <AppText variant="heading">{t('legal.allPoliciesTitle')}</AppText>
        <LegalLinks tone="light" />
      </View>
    );
  }

  return (
    <LegalPolicyScreen
      slug={doc.slug}
      titleKey={doc.titleKey}
      fallbackSections={doc.fallbackSections}
      footer={
        <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
          <AppText variant="caption" color={colors.muted}>
            {t('legal.childSafetyMore')}
          </AppText>
          <LegalLinks tone="light" excludeHref={`/legal/${doc.slug}`} />
        </View>
      }
    />
  );
}
