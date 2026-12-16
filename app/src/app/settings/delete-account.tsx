import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { deleteMyAccount } from '@/features/account/api';
import { deleteAvatarObject, fetchMyProfile } from '@/features/profile/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

type IconName = ComponentProps<typeof Ionicons>['name'];

const WARNINGS: { icon: IconName; key: TranslationKey }[] = [
  { icon: 'person-remove-outline', key: 'deleteAccount.warningProfile' },
  { icon: 'phone-portrait-outline', key: 'deleteAccount.warningAccess' },
  { icon: 'document-text-outline', key: 'deleteAccount.warningFinance' },
];

export default function DeleteAccountScreen() {
  const { t } = useI18n();
  const router = useRouter();

  const [username, setUsername] = useState<string | null>(null);
  const [avatarKey, setAvatarKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirm, setConfirm] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  // Silme yetkisi için oturum yeterlidir; RPC auth.uid() ile çalışır.
  // Apple/Google ile giren hesaplarda Supabase şifresi olmadığından
  // hiçbir hesap türünde şifre istenmez (App Store 5.1.1(v)).

  useEffect(() => {
    let active = true;
    fetchMyProfile()
      .then((profile) => {
        if (!active) return;
        setUsername(profile.username);
        setAvatarKey(profile.avatarKey);
      })
      .catch(() => active && setError('deleteAccount.needProfile'))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const canSubmit =
    !busy &&
    acknowledged &&
    Boolean(username) &&
    confirm.trim().toLowerCase() === (username ?? '').toLowerCase();

  async function handleDelete() {
    if (!canSubmit) return;
    setError(null);
    setBusy(true);

    try {
      if (avatarKey) await deleteAvatarObject(avatarKey).catch(() => undefined);
      await deleteMyAccount();
      await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
      Alert.alert(t('deleteAccount.successTitle'), t('deleteAccount.successBody'), [
        {
          text: t('common.close'),
          onPress: () => router.replace('/login'),
        },
      ], { cancelable: false });
    } catch (err) {
      setBusy(false);
      setError(
        err instanceof Error && err.message === 'account_protected'
          ? 'deleteAccount.protected'
          : err instanceof Error && err.message === 'withdrawal_pending'
            ? 'deleteAccount.withdrawalPending'
            : 'deleteAccount.failed'
      );
    }
  }

  if (loading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('deleteAccount.title')} />

      <View style={{ alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radius.full,
            backgroundColor: colors.dangerSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="warning-outline" size={30} color={colors.danger} />
        </View>
        <AppText variant="title" style={{ textAlign: 'center' }}>
          {t('deleteAccount.title')}
        </AppText>
        <AppText variant="caption" color={colors.danger} style={{ textAlign: 'center' }}>
          {t('deleteAccount.subtitle')}
        </AppText>
      </View>

      <Card style={{ gap: spacing.md }}>
        <AppText variant="body" style={{ fontWeight: '600' }}>
          {t('deleteAccount.warningTitle')}
        </AppText>
        {WARNINGS.map((item) => (
          <View key={item.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
            <Ionicons name={item.icon} size={18} color={colors.danger} style={{ marginTop: 2 }} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {t(item.key)}
            </AppText>
          </View>
        ))}
      </Card>

      <Card style={{ gap: spacing.md, marginTop: spacing.lg }}>
        {username ? (
          <Input
            label={t('deleteAccount.confirmLabel', { username })}
            value={confirm}
            onChangeText={setConfirm}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            placeholder={username}
          />
        ) : null}
        <Checkbox
          checked={acknowledged}
          onToggle={() => setAcknowledged((value) => !value)}
          disabled={busy}
          label={t('deleteAccount.ack')}
        />
      </Card>

      {error ? (
        <View style={{ marginTop: spacing.md }}>
          <Notice tone="error" message={t(error)} />
        </View>
      ) : null}

      <Button
        label={busy ? t('deleteAccount.submitting') : t('deleteAccount.submit')}
        variant="danger"
        disabled={!canSubmit}
        loading={busy}
        onPress={() => void handleDelete()}
        style={{ marginTop: spacing.lg }}
      />
    </Screen>
  );
}
