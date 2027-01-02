import { FeatureGuard } from '@/features/featureControls';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { AppText, BackHeader, Button, Card, Screen } from '@/features/agency/shell';
import { colors, spacing } from '@/features/agency/palette';
import { useI18n, type TranslationKey } from '@/i18n';

const TEXT_SECTIONS: { title: TranslationKey; body: TranslationKey }[] = [
  { title: 'agency.guide.s1Title', body: 'agency.guide.s1Body' },
  { title: 'agency.guide.s2Title', body: 'agency.guide.s2Body' },
];

/**
 * Ajans kullanım talimatı.
 *
 * Talimat metni ajans ekranında doğrudan yazılmaz; küçük bir bağlantı bu
 * sayfayı açar. Oranlar ve koşullar burada sabit yazılmaz; güncel komisyon
 * planı sunucudan okunarak komisyon planı ekranında gösterilir.
 */
export default function AgencyGuideScreen() {
  return (
    <FeatureGuard feature="agency.guide" fallback="/agency">
      <AgencyGuideScreenInner />
    </FeatureGuard>
  );
}

function AgencyGuideScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const agencyId = params.agencyId ?? null;

  const goPlan = () => {
    const target: Href = agencyId
      ? ({ pathname: '/agency/plan', params: { agencyId } } as Href)
      : '/agency/plan';
    router.push(target);
  };

  return (
    <Screen scroll>
      <BackHeader title={t('agency.guide.title')} fallbackHref="/agency" />
      <View style={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
        <AppText variant="caption" color={colors.textSecondary}>
          {t('agency.guide.subtitle')}
        </AppText>

        {TEXT_SECTIONS.map((section) => (
          <SectionCard key={section.title} title={t(section.title)} body={t(section.body)} />
        ))}

        {/* 3. Örnek hesaplama */}
        <SectionCard title={t('agency.guide.s3Title')} body={t('agency.guide.s3Intro')}>
          <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.guide.s3Platform')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('agency.guide.s3Creator')}
            </AppText>
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
              {t('agency.guide.s3PoolTitle')}
            </AppText>
            <View style={{ paddingLeft: spacing.md, gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                · {t('agency.guide.s3AgencyDefault')}
              </AppText>
              <AppText variant="caption" color={colors.textSecondary}>
                · {t('agency.guide.s3AgencyMax')}
              </AppText>
            </View>
          </View>
          <AppText
            variant="small"
            color={colors.muted}
            style={{ marginTop: spacing.sm, lineHeight: 18 }}
          >
            {t('agency.guide.s3Note')}
          </AppText>
        </SectionCard>

        {/* 4. Görev ödülleri */}
        <SectionCard title={t('agency.guide.s4Title')}>
          <View style={{ gap: spacing.xs, marginTop: spacing.sm }}>
            <AppText variant="caption" color={colors.textSecondary}>
              · {t('agency.guide.s4Live')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              · {t('agency.guide.s4Spend5k')}
            </AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              · {t('agency.guide.s4Spend20k')}
            </AppText>
          </View>
          <AppText
            variant="small"
            color={colors.muted}
            style={{ marginTop: spacing.sm, lineHeight: 18 }}
          >
            {t('agency.guide.s4Note')}
          </AppText>
        </SectionCard>

        <SectionCard title={t('agency.guide.s5Title')} body={t('agency.guide.s5Body')} />
        <SectionCard title={t('agency.guide.s6Title')} body={t('agency.guide.s6Body')} />
        <SectionCard title={t('agency.guide.s7Title')} body={t('agency.guide.s7Body')} />

        <Button label={t('agency.guide.planLink')} variant="secondary" onPress={goPlan} />
      </View>
    </Screen>
  );
}

function SectionCard({
  title,
  body,
  children,
}: {
  title: string;
  body?: string;
  children?: ReactNode;
}) {
  return (
    <Card style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.accent} style={{ fontWeight: '700' }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="caption" color={colors.textSecondary} style={{ lineHeight: 19 }}>
          {body}
        </AppText>
      ) : null}
      {children}
    </Card>
  );
}
