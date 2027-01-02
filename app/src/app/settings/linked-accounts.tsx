import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import {
  fetchLinkedAccounts,
  LinkedAccountsError,
  removeLinkedEmail,
  requestEmailLink,
  unlinkSocialAccount,
  verifyEmailLink,
  type LinkedAccountsState,
  type LinkedEmail,
  type LinkedIdentity,
  type SocialProvider,
} from '@/features/account/linkedAccounts';
import { toAuthError } from '@/features/auth/errors';
import { linkSocialIdentity } from '@/features/auth/social';
import { isValidEmail } from '@/features/auth/validation';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { supabase } from '@/services/supabase';

type IconName = ComponentProps<typeof Ionicons>['name'];

const PROVIDERS: readonly {
  key: SocialProvider;
  icon: IconName;
  color: string;
  background: string;
}[] = [
  { key: 'google', icon: 'logo-google', color: colors.brandGoogle, background: colors.surfaceStrong },
  { key: 'apple', icon: 'logo-apple', color: colors.text, background: colors.surfaceStrong },
  { key: 'x', icon: 'logo-x', color: colors.text, background: colors.surfaceStrong },
  { key: 'twitch', icon: 'logo-twitch', color: colors.accent, background: colors.accentSoft },
];

function providerLabel(provider: string, t: (key: TranslationKey) => string): string {
  switch (provider) {
    case 'google':
      return t('auth.social.google');
    case 'apple':
      return t('auth.social.apple');
    case 'x':
      return t('auth.social.x');
    case 'twitch':
      return t('auth.social.twitch');
    default:
      return provider;
  }
}

function providerMeta(provider: string): { icon: IconName; color: string; background: string } {
  const known = PROVIDERS.find((item) => item.key === provider);
  if (known) return { icon: known.icon, color: known.color, background: known.background };
  return { icon: 'link-outline', color: colors.accent, background: colors.accentSoft };
}

function SectionTitle({ icon, title }: { icon: IconName; title: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.lg, marginBottom: spacing.sm, paddingHorizontal: 2 }}>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 8,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={13} color={colors.accent} />
      </View>
      <AppText variant="caption" color={colors.text} style={{ flex: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 }}>
        {title}
      </AppText>
    </View>
  );
}

function RemoveButton({
  busy,
  onPress,
  accessibilityLabel,
}: {
  busy: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        {
          width: 36,
          height: 36,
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
        <Ionicons name="trash-outline" size={17} color={colors.danger} />
      )}
    </Pressable>
  );
}

function EmailRow({
  item,
  busy,
  onRemove,
}: {
  item: LinkedEmail;
  busy: boolean;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.full,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="mail-outline" size={20} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
          {item.email}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}>
          {item.isPrimary ? <Badge label={t('linkedAccounts.primary')} tone="accent" /> : null}
          <Badge
            label={item.verified ? t('linkedAccounts.verified') : t('linkedAccounts.unverified')}
            tone={item.verified ? 'success' : 'warning'}
          />
        </View>
      </View>
      <RemoveButton
        busy={busy}
        onPress={onRemove}
        accessibilityLabel={t('linkedAccounts.removeEmailTitle')}
      />
    </View>
  );
}

function SocialRow({
  item,
  busy,
  onRemove,
}: {
  item: LinkedIdentity;
  busy: boolean;
  onRemove: () => void;
}) {
  const { t } = useI18n();
  const meta = providerMeta(item.provider);
  const label = providerLabel(item.provider, t);
  const details = [item.email, item.username ? `@${item.username}` : null]
    .filter((value): value is string => Boolean(value))
    .join(' · ');

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md }}>
      <View
        style={{
          width: 42,
          height: 42,
          borderRadius: radius.full,
          backgroundColor: meta.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={meta.icon} size={20} color={meta.color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
          {label}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
          {details || t('linkedAccounts.socialNoDetails')}
        </AppText>
      </View>
      <RemoveButton
        busy={busy}
        onPress={onRemove}
        accessibilityLabel={t('linkedAccounts.removeSocialTitle', { provider: label })}
      />
    </View>
  );
}

export default function LinkedAccountsScreen() {
  return (
    <FeatureGuard feature="settings.linked_accounts" fallback="/settings">
      <LinkedAccountsScreenInner />
    </FeatureGuard>
  );
}

function LinkedAccountsScreenInner() {
  const { t, language } = useI18n();

  const [state, setState] = useState<LinkedAccountsState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [notice, setNotice] = useState<{ key: TranslationKey; params?: Record<string, string> } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [emailInput, setEmailInput] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [fieldError, setFieldError] = useState<TranslationKey | null>(null);

  const activeRef = useRef(true);

  const refreshSessionQuietly = useCallback(() => {
    void supabase.auth.refreshSession().catch(() => undefined);
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await fetchLinkedAccounts();
      if (!activeRef.current) return;
      setState(next);
      setError(null);
    } catch (err) {
      if (activeRef.current) {
        setError(err instanceof LinkedAccountsError ? err.messageKey : 'linkedAccounts.loadFailed');
      }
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

  function closeAddForm() {
    setAddOpen(false);
    setStep('email');
    setEmailInput('');
    setPendingEmail('');
    setCodeInput('');
    setFieldError(null);
  }

  function showLastMethodAlert() {
    Alert.alert(t('linkedAccounts.lastMethodTitle'), t('linkedAccounts.lastMethodBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('linkedAccounts.addEmailAction'),
        onPress: () => {
          setAddOpen(true);
          setStep('email');
          setFieldError(null);
          setNotice(null);
        },
      },
    ]);
  }

  async function handleSendCode() {
    setError(null);
    setNotice(null);
    const clean = emailInput.trim().toLowerCase();
    if (!clean) {
      setFieldError('validation.required');
      return;
    }
    if (!isValidEmail(clean)) {
      setFieldError('validation.email');
      return;
    }
    setFieldError(null);
    setBusy('request-link');
    try {
      const result = await requestEmailLink(clean, language);
      setPendingEmail(result.email);
      setEmailInput(result.email);
      setCodeInput('');
      setStep('code');
    } catch (err) {
      setError(err instanceof LinkedAccountsError ? err.messageKey : 'errors.unknown');
    } finally {
      setBusy(null);
    }
  }

  async function handleResendCode() {
    if (!pendingEmail) return;
    setError(null);
    setNotice(null);
    setFieldError(null);
    setBusy('request-link');
    try {
      const result = await requestEmailLink(pendingEmail, language);
      setPendingEmail(result.email);
      setNotice({ key: 'linkedAccounts.codeResent' });
    } catch (err) {
      setError(err instanceof LinkedAccountsError ? err.messageKey : 'errors.unknown');
    } finally {
      setBusy(null);
    }
  }

  async function handleVerifyCode() {
    if (!pendingEmail) return;
    setError(null);
    setNotice(null);
    const cleanCode = codeInput.trim();
    if (!/^\d{6}$/.test(cleanCode)) {
      setFieldError('linkedAccounts.error.invalidCode');
      return;
    }
    setFieldError(null);
    setBusy('verify-link');
    try {
      const next = await verifyEmailLink(pendingEmail, cleanCode);
      setState(next);
      setNotice({ key: 'linkedAccounts.emailLinked' });
      closeAddForm();
      refreshSessionQuietly();
    } catch (err) {
      setError(err instanceof LinkedAccountsError ? err.messageKey : 'errors.unknown');
    } finally {
      setBusy(null);
    }
  }

  async function handleRemoveEmail(item: LinkedEmail) {
    setBusy(`email:${item.email}`);
    setError(null);
    setNotice(null);
    try {
      const next = await removeLinkedEmail(item.email);
      setState(next);
      setNotice({ key: 'linkedAccounts.emailRemoved' });
      refreshSessionQuietly();
    } catch (err) {
      setError(err instanceof LinkedAccountsError ? err.messageKey : 'errors.unknown');
    } finally {
      setBusy(null);
    }
  }

  function confirmRemoveEmail(item: LinkedEmail) {
    if ((state?.methodCount ?? 0) <= 1) {
      showLastMethodAlert();
      return;
    }
    Alert.alert(
      t('linkedAccounts.removeEmailTitle'),
      t('linkedAccounts.removeEmailBody', { email: item.email }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('linkedAccounts.remove'),
          style: 'destructive',
          onPress: () => void handleRemoveEmail(item),
        },
      ]
    );
  }

  async function handleUnlinkSocial(item: LinkedIdentity) {
    setBusy(`social:${item.id}`);
    setError(null);
    setNotice(null);
    try {
      const next = await unlinkSocialAccount(item.id);
      setState(next);
      setNotice({
        key: 'linkedAccounts.socialRemoved',
        params: { provider: providerLabel(item.provider, t) },
      });
      refreshSessionQuietly();
    } catch (err) {
      setError(err instanceof LinkedAccountsError ? err.messageKey : 'errors.unknown');
    } finally {
      setBusy(null);
    }
  }

  function confirmUnlinkSocial(item: LinkedIdentity) {
    if ((state?.methodCount ?? 0) <= 1) {
      showLastMethodAlert();
      return;
    }
    const label = providerLabel(item.provider, t);
    Alert.alert(
      t('linkedAccounts.removeSocialTitle', { provider: label }),
      t('linkedAccounts.removeSocialBody', { provider: label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('linkedAccounts.remove'),
          style: 'destructive',
          onPress: () => void handleUnlinkSocial(item),
        },
      ]
    );
  }

  async function handleLinkSocial(provider: SocialProvider) {
    setBusy(`link:${provider}`);
    setError(null);
    setNotice(null);
    try {
      const linked = await linkSocialIdentity(provider);
      if (!linked) return;
      const next = await fetchLinkedAccounts();
      setState(next);
      setNotice({
        key: 'linkedAccounts.socialLinked',
        params: { provider: providerLabel(provider, t) },
      });
      refreshSessionQuietly();
    } catch (err) {
      const key = toAuthError(err).messageKey;
      setError(key === 'errors.unknown' ? 'linkedAccounts.socialLinkFailed' : key);
    } finally {
      setBusy(null);
    }
  }

  const emails = state
    ? [...state.emails].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    : [];

  return (
    <Screen scroll keyboardDismissMode="none">
      <BackHeader
        title={t('linkedAccounts.title')}
        subtitle={t('linkedAccounts.subtitle')}
        fallbackHref="/settings"
      />

      {error ? <Notice tone="error" message={t(error)} /> : null}
      {notice ? <Notice tone="success" message={t(notice.key, notice.params)} /> : null}

      <View style={{ gap: spacing.md, marginTop: error || notice ? spacing.md : 0 }}>
        <Card style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
            <Ionicons name="shield-checkmark-outline" size={18} color={colors.accent} style={{ marginTop: 1 }} />
            <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
              {t('linkedAccounts.info')}
            </AppText>
          </View>
          {state && !state.canRemoveAny ? (
            <Notice tone="info" message={t('linkedAccounts.lastMethodNotice')} />
          ) : null}
        </Card>
      </View>

      {loading && !state ? (
        <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : state ? (
        <>
          <SectionTitle icon="at-outline" title={t('linkedAccounts.emailsSection')} />
          <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
            {emails.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
                {t('linkedAccounts.emailsEmpty')}
              </AppText>
            ) : (
              emails.map((item, index) => (
                <View key={item.id || item.email}>
                  {index > 0 ? (
                    <View style={{ height: 1, backgroundColor: colors.border, marginStart: 58 }} />
                  ) : null}
                  <EmailRow
                    item={item}
                    busy={busy === `email:${item.email}`}
                    onRemove={() => confirmRemoveEmail(item)}
                  />
                </View>
              ))
            )}
          </Card>

          <View style={{ marginTop: spacing.md, gap: spacing.md }}>
            {!addOpen ? (
              <Button
                label={t('linkedAccounts.addEmail')}
                variant="secondary"
                onPress={() => {
                  setAddOpen(true);
                  setStep('email');
                  setFieldError(null);
                }}
              />
            ) : (
              <Card style={{ gap: spacing.md }}>
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('linkedAccounts.addEmailHint')}
                </AppText>
                {step === 'email' ? (
                  <>
                    <Input
                      label={t('linkedAccounts.emailLabel')}
                      value={emailInput}
                      onChangeText={setEmailInput}
                      autoCapitalize="none"
                      autoCorrect={false}
                      keyboardType="email-address"
                      autoComplete="email"
                      textContentType="emailAddress"
                      placeholder={t('linkedAccounts.emailPlaceholder')}
                      error={fieldError ? t(fieldError) : undefined}
                      returnKeyType="send"
                      onSubmitEditing={() => void handleSendCode()}
                    />
                    <Button
                      label={t('linkedAccounts.sendCode')}
                      loading={busy === 'request-link'}
                      onPress={() => void handleSendCode()}
                    />
                    <Button label={t('common.cancel')} variant="ghost" onPress={closeAddForm} />
                  </>
                ) : (
                  <>
                    <Notice
                      tone="info"
                      message={t('linkedAccounts.codeSent', { email: pendingEmail })}
                    />
                    <Input
                      label={t('linkedAccounts.codeLabel')}
                      value={codeInput}
                      onChangeText={(value) => setCodeInput(value.replace(/[^0-9]/g, '').slice(0, 6))}
                      keyboardType="number-pad"
                      maxLength={6}
                      textContentType="oneTimeCode"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      error={fieldError ? t(fieldError) : undefined}
                      style={{ fontSize: 20, letterSpacing: 6, textAlign: 'center' }}
                      returnKeyType="done"
                      onSubmitEditing={() => void handleVerifyCode()}
                    />
                    <Button
                      label={t('linkedAccounts.verifyAndLink')}
                      loading={busy === 'verify-link'}
                      onPress={() => void handleVerifyCode()}
                    />
                    <Button
                      label={t('linkedAccounts.resendCode')}
                      variant="secondary"
                      loading={busy === 'request-link'}
                      onPress={() => void handleResendCode()}
                    />
                    <Button label={t('common.cancel')} variant="ghost" onPress={closeAddForm} />
                  </>
                )}
              </Card>
            )}
          </View>

          <SectionTitle icon="link-outline" title={t('linkedAccounts.socialSection')} />
          <Card style={{ paddingVertical: spacing.xs, gap: 0 }}>
            {state.identities.length === 0 ? (
              <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
                {t('linkedAccounts.socialEmpty')}
              </AppText>
            ) : (
              state.identities.map((item, index) => (
                <View key={item.id}>
                  {index > 0 ? (
                    <View style={{ height: 1, backgroundColor: colors.border, marginStart: 58 }} />
                  ) : null}
                  <SocialRow
                    item={item}
                    busy={busy === `social:${item.id}`}
                    onRemove={() => confirmUnlinkSocial(item)}
                  />
                </View>
              ))
            )}
          </Card>

          <SectionTitle icon="add-circle-outline" title={t('linkedAccounts.linkSocialSection')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {PROVIDERS.map((provider) => {
              const label = providerLabel(provider.key, t);
              const loadingProvider = busy === `link:${provider.key}`;
              return (
                <Pressable
                  key={provider.key}
                  accessibilityRole="button"
                  accessibilityLabel={t('linkedAccounts.linkProvider', { provider: label })}
                  disabled={busy !== null}
                  onPress={() => void handleLinkSocial(provider.key)}
                  style={({ pressed }) => [
                    {
                      flexGrow: 1,
                      flexBasis: '46%',
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: spacing.sm,
                      minHeight: 48,
                      paddingHorizontal: spacing.md,
                      borderRadius: radius.md,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                    },
                    pressed && busy === null ? { opacity: 0.75 } : null,
                    busy !== null && !loadingProvider ? { opacity: 0.5 } : null,
                  ]}
                >
                  {loadingProvider ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Ionicons name={provider.icon} size={18} color={provider.color} />
                  )}
                  <AppText variant="caption" color={colors.text} style={{ fontWeight: '600' }} numberOfLines={1}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
          <AppText variant="small" color={colors.muted} style={{ marginTop: spacing.sm, paddingHorizontal: 2 }}>
            {t('linkedAccounts.linkSocialHint')}
          </AppText>
        </>
      ) : null}

      <View style={{ height: spacing.xxl }} />
    </Screen>
  );
}
