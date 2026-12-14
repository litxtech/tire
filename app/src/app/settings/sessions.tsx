import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { listMySessions, revokeMySession, type AccountSession } from '@/features/account/api';
import { jwtSessionId, parseUserAgent } from '@/features/account/device';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

function formatMoment(iso: string | null, locale: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function SessionRow({
  item,
  current,
  busy,
  onRevoke,
}: {
  item: AccountSession;
  current: boolean;
  busy: boolean;
  onRevoke: () => void;
}) {
  const { t, locale } = useI18n();
  const device = parseUserAgent(item.userAgent);
  const platform = device.platform || t('sessions.unknownDevice');
  const label = device.isApp
    ? `${platform} · ${t('sessions.app')}`
    : device.browser
      ? `${platform} · ${device.browser}`
      : platform;

  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radius.full,
            backgroundColor: current ? colors.accentSoft : colors.surfaceStrong,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={device.icon} size={20} color={current ? colors.accent : colors.textSecondary} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
            <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
              {label}
            </AppText>
            {current ? <Badge label={t('sessions.current')} tone="success" /> : null}
          </View>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            {t('sessions.lastActive', { time: formatMoment(item.refreshedAt, locale) })}
          </AppText>
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {t('sessions.created', { time: formatMoment(item.createdAt, locale) })}
          </AppText>
        </View>
        {!current ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('sessions.revoke')}
            hitSlop={8}
            disabled={busy}
            onPress={onRevoke}
            style={({ pressed }) => [
              {
                width: 34,
                height: 34,
                borderRadius: radius.full,
                backgroundColor: colors.dangerSoft,
                alignItems: 'center',
                justifyContent: 'center',
              },
              pressed || busy ? { opacity: 0.6 } : null,
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <Ionicons name="log-out-outline" size={17} color={colors.danger} />
            )}
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}

export default function SessionsScreen() {
  const { t } = useI18n();
  const { session } = useAuth();
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<TranslationKey | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [signingOthers, setSigningOthers] = useState(false);

  const currentId = jwtSessionId(session?.access_token);
  const activeRef = useRef(true);

  const load = useCallback(async () => {
    try {
      const rows = await listMySessions();
      if (!activeRef.current) return;
      setSessions(rows);
      setError(null);
    } catch {
      if (activeRef.current) setError('sessions.loadFailed');
    } finally {
      if (activeRef.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      activeRef.current = true;
      setLoading(true);
      void load();
      return () => {
        activeRef.current = false;
      };
    }, [load])
  );

  function confirmRevoke(item: AccountSession) {
    Alert.alert(t('sessions.revokeConfirmTitle'), t('sessions.revokeConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('sessions.revokeAction'),
        style: 'destructive',
        onPress: async () => {
          setBusyId(item.id);
          setNotice(null);
          try {
            await revokeMySession(item.id);
            setSessions((prev) => prev.filter((row) => row.id !== item.id));
            setNotice('sessions.revokeSuccess');
          } catch {
            setError('sessions.revokeFailed');
          } finally {
            setBusyId(null);
          }
        },
      },
    ]);
  }

  function confirmSignOutOthers() {
    Alert.alert(t('sessions.signOutOthersConfirmTitle'), t('sessions.signOutOthersConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('sessions.signOutOthers'),
        style: 'destructive',
        onPress: async () => {
          setSigningOthers(true);
          setNotice(null);
          try {
            const { error: signOutError } = await supabase.auth.signOut({ scope: 'others' });
            if (signOutError) throw signOutError;
            setSessions((prev) => prev.filter((row) => row.id === currentId));
            setNotice('sessions.othersSuccess');
          } catch {
            setError('sessions.othersFailed');
          } finally {
            setSigningOthers(false);
          }
        },
      },
    ]);
  }

  const others = sessions.filter((row) => row.id !== currentId);

  return (
    <Screen scroll>
      <BackHeader title={t('sessions.title')} />

      <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
        {t('sessions.subtitle')}
      </AppText>

      {notice ? <Notice tone="success" message={t(notice)} /> : null}
      {error ? (
        <View style={{ gap: spacing.sm, marginBottom: spacing.md }}>
          <Notice tone="error" message={t(error)} />
          <Button label={t('common.retry')} variant="secondary" onPress={() => void load()} />
        </View>
      ) : null}

      {loading ? (
        <View style={{ paddingTop: spacing.md, gap: spacing.md }}>
          {[0, 1, 2].map((slot) => (
            <View
              key={slot}
              style={{ height: 84, borderRadius: radius.lg, backgroundColor: colors.surface }}
            />
          ))}
        </View>
      ) : sessions.length === 0 && !error ? (
        <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
          <View
            style={{
              width: 60,
              height: 60,
              borderRadius: radius.full,
              backgroundColor: colors.surfaceStrong,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="phone-portrait-outline" size={26} color={colors.muted} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('sessions.emptyTitle')}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('sessions.emptyBody')}
          </AppText>
        </Card>
      ) : (
        <>
          <View style={{ gap: spacing.sm }}>
            {sessions.map((item) => (
              <SessionRow
                key={item.id}
                item={item}
                current={item.id === currentId}
                busy={busyId === item.id}
                onRevoke={() => confirmRevoke(item)}
              />
            ))}
          </View>

          {others.length > 0 ? (
            <View style={{ marginTop: spacing.lg }}>
              <Button
                label={t('sessions.signOutOthers')}
                variant="danger"
                loading={signingOthers}
                onPress={confirmSignOutOthers}
              />
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ marginTop: spacing.sm, textAlign: 'center' }}
              >
                {t('sessions.signOutOthersHint')}
              </AppText>
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}
