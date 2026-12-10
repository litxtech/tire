import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { env } from '@/config/env';
import { useAuth } from '@/contexts/AuthContext';
import { signOutLocal } from '@/features/auth/api';
import { checkLivekitStatus } from '@/features/livekit/api';
import { LANGUAGES, useI18n } from '@/i18n';
import { mediaApiFetch } from '@/services/apiClient';

type CheckState = 'idle' | 'running' | 'ok' | 'error' | 'needLogin';

interface CheckResult {
  state: CheckState;
  detail?: string;
}

const INITIAL_CHECKS = {
  supabase: { state: 'idle' } as CheckResult,
  mediaApi: { state: 'idle' } as CheckResult,
  livekit: { state: 'idle' } as CheckResult,
};

const DOT_COLORS: Record<CheckState, string> = {
  idle: colors.muted,
  running: colors.warning,
  ok: colors.success,
  error: colors.danger,
  needLogin: colors.warning,
};

export default function SettingsScreen() {
  const { t, language } = useI18n();
  const router = useRouter();
  const { user, session } = useAuth();
  const [checks, setChecks] = useState(INITIAL_CHECKS);
  const running = Object.values(checks).some((check) => check.state === 'running');

  const update = (key: keyof typeof INITIAL_CHECKS, result: CheckResult) =>
    setChecks((prev) => ({ ...prev, [key]: result }));

  async function runChecks() {
    setChecks({
      supabase: { state: 'running' },
      mediaApi: { state: 'running' },
      livekit: { state: 'running' },
    });

    try {
      const res = await fetch(`${env.supabaseUrl}/auth/v1/health`, {
        headers: { apikey: env.supabaseKey },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      update('supabase', { state: 'ok' });
    } catch {
      update('supabase', { state: 'error' });
    }

    try {
      await mediaApiFetch<{ ok: boolean }>('/health', { unauthenticated: true });
      update('mediaApi', { state: 'ok' });
    } catch {
      update('mediaApi', { state: 'error' });
    }

    if (!session) {
      update('livekit', { state: 'needLogin' });
    } else {
      try {
        await checkLivekitStatus();
        update('livekit', { state: 'ok', detail: 'ready' });
      } catch {
        update('livekit', { state: 'error' });
      }
    }
  }

  async function handleLogout() {
    await signOutLocal();
    router.replace('/(tabs)/profile');
  }

  return (
    <Screen scroll>
      <BackHeader title={t('settings.title')} />

      <AppText variant="heading" style={{ marginBottom: spacing.sm }}>
        {t('localization.title')}
      </AppText>
      <Card style={{ paddingVertical: spacing.xs, paddingHorizontal: spacing.md }}>
        <ListRow
          icon="language-outline"
          title={t('settings.language')}
          subtitle={LANGUAGES.find((item) => item.code === language)?.nativeName}
          showChevron
          onPress={() => router.push('/settings/language')}
        />
        <ListRow
          icon="globe-outline"
          title={t('localization.title')}
          subtitle={t('localization.subtitle')}
          showChevron
          onPress={() => router.push('/settings/localization')}
        />
      </Card>

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('settings.privacy')}
      </AppText>
      <Card style={{ gap: 0, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}>
        <ListRow
          icon="ban-outline"
          title={t('settings.blocked')}
          showChevron
          onPress={() => router.push('/safety/blocked')}
        />
        <ListRow
          icon="flag-outline"
          title={t('settings.myReports')}
          showChevron
          onPress={() => router.push('/safety/reports')}
        />
      </Card>

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('settings.connections')}
      </AppText>
      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
        {t('settings.hint')}
      </AppText>
      <Card style={{ gap: spacing.md }}>
        <StatusRow label="Supabase" result={checks.supabase} />
        <StatusRow label="Cloudflare Media API" result={checks.mediaApi} />
        <StatusRow label="LiveKit" result={checks.livekit} />
      </Card>
      <Button
        label={running ? t('settings.testing') : t('settings.testConnections')}
        onPress={runChecks}
        loading={running}
        style={{ marginTop: spacing.md }}
      />

      <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
        {t('settings.account')}
      </AppText>
      <Card style={{ gap: 0, paddingVertical: spacing.sm, paddingHorizontal: spacing.md }}>
        <ListRow
          icon="mail-outline"
          title={user?.email ?? t('profile.notSignedIn')}
          subtitle={user?.email_confirmed_at ? t('profile.emailConfirmed') : t('profile.emailUnconfirmed')}
        />
        {user ? (
          <ListRow
            icon="log-out-outline"
            title={t('settings.logout')}
            iconColor={colors.danger}
            onPress={handleLogout}
          />
        ) : (
          <ListRow
            icon="log-in-outline"
            title={t('profile.signIn')}
            onPress={() => router.push('/login')}
          />
        )}
        <ListRow icon="help-circle-outline" title={t('settings.help')} right={<Badge label={t('common.soon')} />} />
      </Card>
    </Screen>
  );
}

function StatusRow({ label, result }: { label: string; result: CheckResult }) {
  const { t } = useI18n();
  const stateLabel =
    result.state === 'running'
      ? t('settings.statusChecking')
      : result.state === 'ok'
        ? t('settings.statusOk')
        : result.state === 'error'
          ? t('settings.statusFailed')
          : result.state === 'needLogin'
            ? t('settings.statusNeedLogin')
            : t('settings.statusIdle');

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View
        style={{
          width: 8,
          height: 8,
          borderRadius: radius.full,
          backgroundColor: DOT_COLORS[result.state],
        }}
      />
      <View style={{ flex: 1 }}>
        <AppText variant="body" style={{ fontWeight: '500' }}>
          {label}
        </AppText>
        <AppText
          variant="caption"
          color={result.state === 'error' ? colors.danger : colors.textSecondary}
        >
          {stateLabel}
          {result.detail ? ` · ${result.detail}` : ''}
        </AppText>
      </View>
    </View>
  );
}
