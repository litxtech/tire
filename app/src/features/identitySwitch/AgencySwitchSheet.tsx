import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { AGENCY_ROLE_KEYS } from '@/features/agency/labels';
import { OtpCodeField } from '@/features/auth/components/OtpCodeField';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import type { AgencySwitchTarget } from './api';
import { switchErrorKey } from './labels';
import type { CodeChallenge } from './useAgencySwitch';

type Phase = 'pick' | 'linking' | 'sending' | 'input' | 'verifying';

interface AgencySwitchSheetProps {
  visible: boolean;
  targets: AgencySwitchTarget[];
  onClose: () => void;
  oneTap: (target: AgencySwitchTarget) => Promise<boolean>;
  sendCode: (target: AgencySwitchTarget, lang: string) => Promise<CodeChallenge>;
  confirmCode: (challenge: CodeChallenge, code: string, target: AgencySwitchTarget) => Promise<unknown>;
  onAbandon: (challenge: CodeChallenge) => void;
  onSwitched: (target: AgencySwitchTarget) => void;
}

/**
 * Ajans profiline geçiş paneli.
 *
 * Tek hedef varsa panel doğrudan kod adımını açar; birden fazla hedefse önce
 * ajans seçilir. Cihazda ajansın taze oturumu varsa kod sorulmadan geçilir
 * (`oneTap`). Kod adımı e-posta gelmeden kapatılırsa bekleyen kod sunucuda
 * iptal edilir; süre dolarsa yeni kod istenebilir.
 */
export function AgencySwitchSheet({
  visible,
  targets,
  onClose,
  oneTap,
  sendCode,
  confirmCode,
  onAbandon,
  onSwitched,
}: AgencySwitchSheetProps) {
  const { t, language, isRTL } = useI18n();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const [target, setTarget] = useState<AgencySwitchTarget | null>(null);
  const [phase, setPhase] = useState<Phase>(() =>
    targets.length === 1 && !targets[0]?.linked_personal ? 'sending' : targets.length === 1 ? 'linking' : 'pick'
  );
  const [challenge, setChallenge] = useState<CodeChallenge | null>(null);
  const [code, setCode] = useState('');
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [remaining, setRemaining] = useState(0);
  const pendingRef = useRef<CodeChallenge | null>(null);

  async function startCode(next: AgencySwitchTarget) {
    setTarget(next);
    setErrorKey(null);
    setCode('');
    setPhase('sending');
    try {
      const issued = await sendCode(next, language);
      pendingRef.current = issued;
      setChallenge(issued);
      setPhase('input');
    } catch (error) {
      pendingRef.current = null;
      setChallenge(null);
      setErrorKey(switchErrorKey(error));
      setPhase(targets.length > 1 ? 'pick' : 'input');
    }
  }

  async function handleLinked(next: AgencySwitchTarget) {
    setTarget(next);
    setErrorKey(null);
    setPhase('linking');
    try {
      if (await oneTap(next)) {
        onSwitched(next);
        return;
      }
      setErrorKey('identitySwitch.errSession');
    } catch (error) {
      setErrorKey(switchErrorKey(error));
    }
    setPhase('pick');
  }

  async function handlePick(next: AgencySwitchTarget) {
    setTarget(next);
    if (next.linked_personal) {
      await handleLinked(next);
      return;
    }
    setErrorKey(null);
    try {
      if (await oneTap(next)) {
        onSwitched(next);
        return;
      }
    } catch (error) {
      setErrorKey(switchErrorKey(error));
      setPhase('pick');
      return;
    }
    await startCode(next);
  }

  // Tek hedef: açılışta tek dokunuş denenir, oturum taze değilse kod adımı
  // kendiliğinden başlar. Panel her açılışta yeniden monte edilir (ebeveyn
  // koşullu render eder), bu yüzden yalnızca ilk çalıştırmada yeterli olur.
  useEffect(() => {
    if (!visible || targets.length !== 1) return undefined;
    let alive = true;
    void (async () => {
      const only = targets[0];
      setTarget(only);
      if (only.linked_personal) {
        try {
          const ok = await oneTap(only);
          if (!alive) return;
          if (ok) {
            onSwitched(only);
            return;
          }
          setErrorKey('identitySwitch.errSession');
        } catch (error) {
          if (alive) setErrorKey(switchErrorKey(error));
        }
        if (alive) setPhase('pick');
        return;
      }
      try {
        if (await oneTap(only)) {
          if (alive) onSwitched(only);
          return;
        }
      } catch (error) {
        if (!alive) return;
        setErrorKey(switchErrorKey(error));
        setPhase('pick');
        return;
      }
      if (alive) await startCode(only);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets.length, visible]);

  // Kapanışta bekleyen (kullanılmamış) kod sunucuda iptal edilir.
  useEffect(
    () => () => {
      if (pendingRef.current) onAbandon(pendingRef.current);
      pendingRef.current = null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Kodun kalan ömrü; sıfırlandığında "yeni kod" düğmesi öne çıkar.
  useEffect(() => {
    const expiresAt = challenge?.expiresAt ?? null;
    if (phase !== 'input' || !expiresAt) return;
    const tick = () => setRemaining(Math.max(0, Math.round((expiresAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [challenge, phase]);

  async function handleVerify() {
    if (!target || !challenge || code.length !== 6) return;
    setPhase('verifying');
    setErrorKey(null);
    try {
      await confirmCode(challenge, code, target);
      pendingRef.current = null;
      onSwitched(target);
    } catch (error) {
      setErrorKey(switchErrorKey(error));
      setPhase('input');
    }
  }

  async function handleResend() {
    if (!target) return;
    await startCode(target);
  }

  const inCodeStep = phase === 'sending' || phase === 'input' || phase === 'verifying';
  const busy = phase === 'sending' || phase === 'verifying' || phase === 'linking';
  const agencyLabel = target?.agency_name ?? target?.slug ?? t('identitySwitch.fallbackName');

  return (
    <BottomSheet
      visible={visible}
      title={inCodeStep ? agencyLabel : t('identitySwitch.pickTitle')}
      onClose={onClose}
    >
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {!inCodeStep ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.xs }}>
              {t('identitySwitch.pickHint')}
            </AppText>
            {errorKey ? (
              <AppText variant="small" color={colors.danger}>
                {t(errorKey)}
              </AppText>
            ) : null}
            {targets.map((row) => {
              const roleKey = row.member_role
                ? (AGENCY_ROLE_KEYS[row.member_role as keyof typeof AGENCY_ROLE_KEYS] ?? null)
                : null;
              return (
                <Pressable
                  key={row.agency_id}
                  accessibilityRole="button"
                  disabled={phase === 'linking'}
                  onPress={() => void handlePick(row)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    padding: spacing.md,
                    borderRadius: radius.md,
                    backgroundColor: pressed || dark ? 'rgba(124,92,255,0.10)' : '#F7F5FF',
                  })}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: dark ? 'rgba(124,92,255,0.18)' : '#EFE9FF',
                    }}
                  >
                    <Ionicons name="business-outline" size={17} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <AppText style={{ fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
                      {row.agency_name ?? row.slug ?? t('identitySwitch.fallbackName')}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {roleKey ? t(roleKey) : ''}
                      {roleKey && row.username ? ` · @${row.username}` : row.username ? `@${row.username}` : ''}
                    </AppText>
                  </View>
                  {phase === 'linking' ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Ionicons
                      name={isRTL ? 'chevron-back' : 'chevron-forward'}
                      size={16}
                      color={colors.textSecondary}
                    />
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
              <Ionicons name="mail-outline" size={16} color={colors.accent} style={{ marginTop: 2 }} />
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {challenge?.maskedEmail
                  ? t('identitySwitch.codeSent', { email: challenge.maskedEmail })
                  : t('identitySwitch.sending')}
              </AppText>
            </View>

            {phase === 'sending' ? (
              <View style={{ minHeight: 56, justifyContent: 'center' }}>
                <AppText variant="small" color={colors.textSecondary}>
                  {t('identitySwitch.sending')}
                </AppText>
              </View>
            ) : (
              <OtpCodeField value={code} onChange={setCode} editable={!busy} autoFocus={phase === 'input'} />
            )}

            {errorKey ? (
              <AppText variant="small" color={colors.danger}>
                {t(errorKey)}
              </AppText>
            ) : null}

            {phase === 'input' || phase === 'verifying' ? (
              <View style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Button
                    label={t('identitySwitch.confirm')}
                    onPress={() => void handleVerify()}
                    disabled={code.length !== 6 || phase === 'verifying'}
                    loading={phase === 'verifying'}
                    style={{ flex: 1 }}
                  />
                  {remaining <= 0 ? (
                    <Button
                      label={t('identitySwitch.resend')}
                      variant="secondary"
                      onPress={() => void handleResend()}
                    />
                  ) : (
                    <Badge label={`${remaining}s`} tone="neutral" />
                  )}
                </View>
                <AppText variant="small" color={colors.textSecondary}>
                  {t('identitySwitch.expiresIn', {
                    seconds: String(remaining > 0 ? remaining : 180),
                  })}
                </AppText>
              </View>
            ) : null}
          </View>
        )}
      </KeyboardAvoidingView>
    </BottomSheet>
  );
}
