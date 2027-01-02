import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, View, type ScrollViewInstance } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  REPORT_REASON_KEYS,
  reportLiveStream,
  reportMessage,
  reportRoomMessage,
  reportUser,
} from '@/features/safety/api';
import { baseEvidenceContext, takeEvidence } from '@/features/safety/reportEvidence';
import { fetchPublicProfileById } from '@/features/profile/api';
import type { PublicProfile, ReportReason } from '@/features/profile/types';
import { displayName } from '@/features/profile/utils';
import { FeatureGuard } from '@/features/featureControls';
import { DataError } from '@/services/dataErrors';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

export default function ReportUserScreen() {
  return (
    <FeatureGuard feature="safety.report_screen" fallback="/">
      <ReportUserScreenInner />
    </FeatureGuard>
  );
}

function ReportUserScreenInner() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { userId, contentType, contentId, evidence, surface } = useLocalSearchParams<{
    userId: string;
    contentType?: string;
    contentId?: string;
    evidence?: string;
    surface?: string;
  }>();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [error, setError] = useState<TranslationKey | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const scrollRef = useRef<ScrollViewInstance | null>(null);
  const detailsFocused = useRef(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      // Ayrıntılar alanı odaktayken klavye açılınca içeriği yukarı kaydır;
      // aksi halde input klavyenin altında kalıp yazılan metin görünmüyor.
      // Kısa gecikme, Screen'deki KeyboardAvoidingView'ın alanı küçültmesini bekler.
      if (detailsFocused.current) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250);
      }
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      if (timer) clearTimeout(timer);
      timer = undefined;
    });
    return () => {
      if (timer) clearTimeout(timer);
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!userId) return;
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
      // Çağıran ekranın arka planda başlattığı ekran görüntüsü / sohbet dökümü
      // burada beklenir; hazır değilse temel bağlamla yine de gönderilir.
      const captured = await takeEvidence(evidence);
      const context = {
        ...baseEvidenceContext(surface || (contentType ?? undefined)),
        ...(captured ?? {}),
      };
      if (contentType === 'live_stream' && contentId) {
        await reportLiveStream(userId, contentId, reason, details, context);
      } else if (contentType === 'message' && contentId) {
        await reportMessage(userId, contentId, reason, details, context);
      } else if (contentType === 'room_message' && contentId) {
        await reportRoomMessage(userId, contentId, reason, details, context);
      } else {
        await reportUser(userId, reason, details, context);
      }
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof DataError ? err.messageKey : 'errors.unknown');
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    const reportedName = profile ? displayName(profile) : t('safety.reportAction');
    return (
      <Screen>
        <BackHeader title={t('safety.reportTitle')} />
        <View
          style={{
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.md,
            paddingVertical: spacing.xxl,
          }}
        >
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: radius.full,
              backgroundColor: colors.successSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="checkmark-circle" size={34} color={colors.success} />
          </View>
          <AppText variant="heading" style={{ textAlign: 'center' }}>
            {t('safety.reportedNotice', { name: reportedName })}
          </AppText>
        </View>
        <Button
          label={t('safety.viewMyReports')}
          onPress={() => router.replace('/safety/reports')}
        />
        <Button
          label={t('common.back')}
          variant="secondary"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
          style={{ marginTop: spacing.sm }}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll scrollRef={scrollRef}>
      <BackHeader title={t('safety.reportTitle')} />

      {loading && userId ? (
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
              userId={profile?.id ?? userId}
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

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: reason === 'child_safety' }}
            accessibilityHint={t('safety.childProtectionHint')}
            onPress={() => setReason('child_safety')}
            style={({ pressed }) => ({
              marginTop: spacing.lg,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radius.lg,
              backgroundColor: colors.dangerSoft,
              borderWidth: 1,
              borderColor: reason === 'child_safety' ? colors.danger : 'rgba(217,45,32,0.35)',
              opacity: pressed ? 0.88 : 1,
            })}
          >
            <View
              style={{
                width: 42,
                height: 42,
                borderRadius: radius.full,
                backgroundColor: 'rgba(217,45,32,0.16)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="shield-half-outline" size={21} color={colors.danger} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="body" style={{ fontWeight: '600', color: colors.danger }}>
                {t('safety.childProtection')}
              </AppText>
              <AppText variant="small" color={colors.danger} style={{ opacity: 0.85 }}>
                {t('safety.childProtectionHint')}
              </AppText>
            </View>
            <Ionicons
              name={reason === 'child_safety' ? 'checkmark-circle' : 'chevron-forward'}
              size={22}
              color={colors.danger}
            />
          </Pressable>
          {reason === 'child_safety' ? (
            <View
              style={{
                marginTop: spacing.sm,
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: spacing.xs,
              }}
            >
              <Ionicons
                name="information-circle-outline"
                size={14}
                color={colors.danger}
                style={{ marginTop: 1 }}
              />
              <AppText variant="small" color={colors.danger} style={{ flex: 1, opacity: 0.9 }}>
                {t('safety.childProtectionNotice')}
              </AppText>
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
              onFocus={() => {
                detailsFocused.current = true;
              }}
              onBlur={() => {
                detailsFocused.current = false;
              }}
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
