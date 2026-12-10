import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, type TranslationKey } from '@/i18n';

type IconName = ComponentProps<typeof Ionicons>['name'];

interface AdminModule {
  key: string;
  title: TranslationKey;
  description: TranslationKey;
  icon: IconName;
}

/** Admin modülleri — her modül geldiğinde `src/app/admin/<modul>/` altında ayrı klasör açılacak. */
const ADMIN_MODULES: readonly AdminModule[] = [
  { key: 'users', title: 'admin.users', description: 'admin.usersDesc', icon: 'people-outline' },
  { key: 'calls', title: 'admin.calls', description: 'admin.callsDesc', icon: 'videocam-outline' },
  { key: 'coins', title: 'admin.coins', description: 'admin.coinsDesc', icon: 'cash-outline' },
  { key: 'reports', title: 'admin.reports', description: 'admin.reportsDesc', icon: 'flag-outline' },
];

export default function AdminPanelScreen() {
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <Screen scroll>
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />

      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: radius.sm,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="shield-checkmark" size={20} color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="heading">{t('admin.sessionTitle')}</AppText>
            <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
              {user?.email ?? user?.id ?? '-'}
            </AppText>
          </View>
          <Badge label="ADMIN" tone="accent" />
        </View>
      </Card>

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('admin.modules')}
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
        {ADMIN_MODULES.map((module) => (
          <Card key={module.key} style={{ flexGrow: 1, flexBasis: '45%', gap: spacing.sm }}>
            <Ionicons name={module.icon} size={20} color={colors.accent} />
            <AppText variant="heading">{t(module.title)}</AppText>
            <AppText variant="caption" color={colors.textSecondary}>
              {t(module.description)}
            </AppText>
            <Badge label={t('admin.soon')} />
          </Card>
        ))}
      </View>
    </Screen>
  );
}
