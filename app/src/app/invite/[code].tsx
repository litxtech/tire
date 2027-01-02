import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { formatUsd } from '@/features/earnings/format';
import { applyReferralCode, fetchReferralPublicConfig } from '@/features/referrals/api';
import { ReferralSteps } from '@/features/referrals/components/Steps';
import { REFERRAL_STATUS_KEYS } from '@/features/referrals/labels';
import { clearPendingInvite, savePendingInvite } from '@/features/referrals/pendingInvite';
import type {
  ReferralApplyResult,
  ReferralPublicConfig,
  ReferralStatus,
} from '@/features/referrals/types';
import type { TranslationKey, TranslationParams } from '@/i18n';
import { useI18n } from '@/i18n';
import { FeatureGuard } from '@/features/featureControls';
import { DataError } from '@/services/dataErrors';

function statusKey(status: string): TranslationKey {
  return REFERRAL_STATUS_KEYS[status as ReferralStatus] ?? 'referral.status.registrationPending';
}

/**
 * Davet bağlantısının uygulama içi açılış ekranı.
 * `/sigo/invite/<KOD>?cid=…` evrensel bağlantısı buraya yönlenir. Oturum varsa
 * davet sunucuda otomatik uygulanır; yoksa kayıt/giriş sonrası uygulanmak üzere
 * cihazda saklanır.
 */
export default function InviteLandingScreen() {
  return (
    <FeatureGuard feature="invite.landing" fallback="/">
      <InviteLandingScreenInner />
    </FeatureGuard>
  );
}

function InviteLandingScreenInner() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const params = useLocalSearchParams<{ code?: string | string[]; cid?: string | string[] }>();
  const rawCode = Array.isArray(params.code) ? params.code[0] : params.code;
  const rawToken = Array.isArray(params.cid) ? params.cid[0] : params.cid;
  const code = (rawCode ?? '').trim().toUpperCase();
  const token = rawToken && /^[0-9a-f-]{36}$/i.test(rawToken) ? rawToken : null;

  const [config, setConfig] = useState<ReferralPublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [configError, setConfigError] = useState<TranslationKey | null>(null);
  const [applying, setApplying] = useState(false);
  const [result, setResult] = useState<ReferralApplyResult | null>(null);
  const [applyError, setApplyError] = useState<TranslationKey | null>(null);
  const attemptedFor = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const publicConfig = await fetchReferralPublicConfig(code || null);
        if (!active) return;
        setConfig(publicConfig);
        setConfigError(null);
      } catch (caught) {
        if (!active) return;
        setConfigError(caught instanceof DataError ? caught.messageKey : 'referral.error.load');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [code]);

  const performApply = useCallback(async () => {
    try {
      const applied = await applyReferralCode(code, token, token ? 'link' : 'deeplink');
      setResult(applied);
      setApplyError(null);
      await clearPendingInvite();
      return true;
    } catch (caught) {
      setApplyError(caught instanceof DataError ? caught.messageKey : 'referral.error.applyFailed');
      return false;
    }
  }, [code, token]);

  async function apply() {
    if (!user || applying) return;
    setApplying(true);
    try {
      await performApply();
    } finally {
      setApplying(false);
    }
  }

  useEffect(() => {
    if (authLoading || !user || !config?.valid || loading) return;
    if (attemptedFor.current === `${user.id}:${code}`) return;
    attemptedFor.current = `${user.id}:${code}`;
    void performApply();
  }, [authLoading, user, config?.valid, loading, code, performApply]);

  async function beginSignup(path: '/register' | '/login') {
    if (config?.valid) {
      await savePendingInvite({ code, token }, token ? 'link' : 'deeplink');
    }
    router.push(path);
  }

  if (loading || authLoading) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.accent} />
      </Screen>
    );
  }

  const invalid = !code || !config?.valid || Boolean(configError);
  const selfInvite = Boolean(code) && Boolean(config?.inviter_username) && !config?.valid;
  const campaign = config?.campaign ?? null;
  const days = campaign?.expiration_days ?? 30;
  const hours = campaign?.reward_hold_hours || 72;
  const ruleParams: TranslationParams = {
    days,
    hours,
    amount: formatUsd(campaign?.min_purchase_minor || 499, locale),
    amount2: formatUsd(campaign?.min_sale_minor || 199, locale),
  };
  const inviteeRules: { icon: 'person-add-outline' | 'shield-checkmark-outline' | 'time-outline' | 'cart-outline' | 'hourglass-outline' | 'refresh-outline' | 'phone-portrait-outline' | 'alert-circle-outline' | 'wallet-outline'; key: TranslationKey }[] = [
    { icon: 'person-add-outline', key: 'referral.conditions.rule.newAccounts' },
    { icon: 'shield-checkmark-outline', key: 'referral.invitee.rule.profile' },
    { icon: 'cart-outline', key: 'referral.invitee.rule.earn' },
    { icon: 'hourglass-outline', key: 'referral.invitee.rule.hold' },
    { icon: 'refresh-outline', key: 'referral.invitee.rule.refund' },
    { icon: 'time-outline', key: 'referral.conditions.rule.window' },
    { icon: 'phone-portrait-outline', key: 'referral.conditions.rule.device' },
    { icon: 'alert-circle-outline', key: 'referral.conditions.rule.review' },
    { icon: 'wallet-outline', key: 'referral.invitee.rule.bonus' },
  ];

  return (
    <Screen scroll>
      <BackHeader title={t('referral.landing.title')} fallbackHref="/(tabs)" />

      {invalid ? (
        <>
          <Notice
            tone="error"
            message={t(selfInvite ? 'referral.landing.self' : 'referral.landing.invalid')}
          />
          <View style={{ marginTop: spacing.md }}>
            <Button label={t('referral.landing.openInvite')} onPress={() => router.replace('/invite')} />
          </View>
        </>
      ) : (
        <>
          <LinearGradient
            colors={['#FF4FA0', '#C6005C']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, overflow: 'hidden' }}
          >
            <View
              style={{
                position: 'absolute',
                width: 170,
                height: 170,
                borderRadius: 85,
                backgroundColor: 'rgba(255,255,255,0.1)',
                top: -90,
                right: -50,
              }}
            />
            <View style={{ alignItems: 'center', gap: spacing.xs }}>
              <View
                style={{
                  padding: 3,
                  borderRadius: 42,
                  borderWidth: 2,
                  borderColor: 'rgba(255,255,255,0.7)',
                }}
              >
                <Avatar uri={config?.inviter_avatar_url} name={config?.inviter_username} size={72} />
              </View>
              <AppText color="#FFFFFF" style={{ fontSize: 21, fontWeight: '800', textAlign: 'center' }}>
                @{config?.inviter_username ?? 'sigo'}
              </AppText>
              <AppText variant="caption" color="rgba(255,255,255,0.9)" style={{ textAlign: 'center' }}>
                {t('referral.landing.inviterBody')}
              </AppText>
              {campaign ? (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    backgroundColor: 'rgba(255,255,255,0.2)',
                    borderRadius: radius.full,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 6,
                    marginTop: 4,
                  }}
                >
                  <Ionicons name="cash-outline" size={14} color="#FFFFFF" />
                  <AppText variant="small" color="#FFFFFF" style={{ fontWeight: '800' }}>
                    {t('referral.totalReward', { count: formatUsd(campaign.total_reward_minor ?? 0, locale) })}
                  </AppText>
                </View>
              ) : null}
            </View>
          </LinearGradient>

          {result ? (
            <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Ionicons
                  name={result.flagged ? 'warning-outline' : 'checkmark-circle'}
                  size={24}
                  color={result.flagged ? colors.warning : colors.success}
                />
                <AppText variant="heading" style={{ flex: 1 }}>
                  {result.flagged
                    ? t('referral.landing.flagged')
                    : result.already_applied
                      ? t('referral.landing.already')
                      : t('referral.landing.applied')}
                </AppText>
              </View>
              <AppText variant="caption" color={colors.textSecondary}>
                {t(statusKey(result.status))}
              </AppText>
              <Button label={t('referral.landing.continue')} onPress={() => router.replace('/(tabs)')} />
            </Card>
          ) : (
            <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
              <AppText variant="heading">{t('referral.invitee.howTitle')}</AppText>
              {config?.campaign ? <ReferralSteps steps={config.campaign.steps} /> : null}
              {applyError ? <Notice tone="error" message={t(applyError)} /> : null}
              {user ? (
                <Button
                  label={applying ? t('common.loading') : t('referral.landing.cta')}
                  loading={applying}
                  onPress={() => void apply()}
                />
              ) : (
                <>
                  <Button label={t('referral.landing.registerCta')} onPress={() => void beginSignup('/register')} />
                  <Button
                    label={t('referral.landing.loginCta')}
                    variant="secondary"
                    onPress={() => void beginSignup('/login')}
                  />
                </>
              )}
              <AppText variant="small" color={colors.muted}>
                {t('referral.landing.note', { days })}
              </AppText>
            </Card>
          )}

          <Card style={{ marginTop: spacing.md, gap: spacing.sm }}>
            <AppText variant="heading">{t('referral.conditions.rulesTitle')}</AppText>
            {inviteeRules.map((rule) => (
              <View key={rule.key} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 9,
                    backgroundColor: colors.surfaceStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name={rule.icon} size={14} color={colors.accent} />
                </View>
                <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, fontSize: 12 }}>
                  {t(rule.key, ruleParams)}
                </AppText>
              </View>
            ))}
          </Card>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: spacing.lg }}>
            <Badge label={code} tone="accent" />
            <AppText variant="small" color={colors.muted}>
              {t('referral.landing.codeHint')}
            </AppText>
          </View>
        </>
      )}
    </Screen>
  );
}
