import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { PageHeader } from '@/components/ui/PageHeader';
import { colors, spacing } from '@/constants/theme';
import { ThemeModeStrip } from '@/features/theme/ThemeModeStrip';
import { useI18n } from '@/i18n';

export default function AppearanceScreen() {
  const { t } = useI18n();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <PageHeader title={t('theme.title')} subtitle={t('theme.subtitle')} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ paddingVertical: spacing.md }}>
          <ThemeModeStrip detailed />
        </View>
        <AppText
          variant="caption"
          color={colors.muted}
          style={{ textAlign: 'center', paddingHorizontal: spacing.xl, marginTop: spacing.md }}
        >
          {t('theme.footer')}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}
