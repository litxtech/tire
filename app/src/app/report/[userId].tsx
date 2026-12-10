import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { createReport, REPORT_REASON_KEYS } from '@/features/safety/api';
import { fetchPublicProfileById } from '@/features/profile/api';
import type { PublicProfile, ReportReason } from '@/features/profile/types';
import { displayName } from '@/features/profile/utils';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function ReportUserScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { userId } = useLocalSearchParams<{ userId: string }>();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!userId) {
      setLoading(false);
      return;
    }
    fetchPublicProfileById(userId)
      .then(setProfile)
      .catch(() => setProfile(null))
      .finally(() => setLoading(false));
  }, [authLoading, user, userId, router]);

  async function handleSubmit() {
    setError(null);
    if (!userId) return;
    if (!reason) {
      setError('validation.required');
      return;
    }
    setSubmitting(true);
    try {
      await createReport(userId, reason, details);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Screen>
        <BackHeader title={t('safety.reportTitle')} />
        <Notice tone="success" message={t('safety.submitted')} />
        <Button
          label={t('common.back')}
          variant="secondary"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          style={{ marginTop: spacing.lg }}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll>
      <BackHeader title={t('safety.reportTitle')} />

      {loading ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar
              uri={profile?.avatarUrl}
              name={profile ? displayName(profile) : userId ?? ''}
              size={52}
            />
            <View style={{ flex: 1 }}>
              <AppText variant="heading">
                {profile ? displayName(profile) : t('public.notFound')}
              </AppText>
              {profile ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  @{profile.username}
                </AppText>
              ) : null}
            </View>
          </View>

          {error ? (
            <View style={{ marginTop: spacing.md }}>
              <Notice tone="error" message={t(error)} />
            </View>
          ) : null}

          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: spacing.xl }}>
            {t('safety.reasonLabel')}
          </AppText>
          <View style={{ marginTop: spacing.xs }}>
            {REPORT_REASON_KEYS.map((entry) => {
              const selected = reason === entry.value;
              return (
                <Pressable
                  key={entry.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setReason(entry.value)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    paddingVertical: spacing.md,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.border,
                  }}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? colors.accent : colors.muted}
                  />
                  <AppText variant="body" style={{ flex: 1 }}>
                    {t(entry.labelKey)}
                  </AppText>
                </Pressable>
              );
            })}
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <Input
              label={t('safety.detailsLabel')}
              value={details}
              onChangeText={setDetails}
              placeholder={t('safety.detailsPlaceholder')}
              multiline
              maxLength={1000}
              style={{ height: 100, paddingTop: spacing.md, textAlignVertical: 'top' }}
            />
          </View>

          <Button
            label={t('safety.submit')}
            onPress={handleSubmit}
            loading={submitting}
            variant="danger"
            style={{ marginTop: spacing.lg, borderRadius: radius.md }}
          />
        </>
      )}
    </Screen>
  );
}
