import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, isDarkTheme, radius, spacing } from '@/constants/theme';
import { signOutLocal } from '@/features/auth/api';
import { useFeature } from '@/features/featureControls';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { returnToPersonAccount, useAccountMode } from './mode';
import {
  fetchAgencyPersonalStatus,
  switchAgencyPersonalAccount,
  type AgencyPersonalStatus,
} from './personalAccount';
import { clearSwitchBackMark, setSwitchBackMark, useSwitchBackMark } from './switchBackStore';

/**
 * Ajans tarafındaki kök mod düğmesi.
 *
 * Yalnızca ajans kimliğiyle açık oturumda durur; kişisel tarafta geçiş girişi
 * profil ekranındaki karttır (AgencySwitchButton). Ajans panelindeyken "panele
 * git" satırı gizlenir, dönüş ve hesap değiştirme yolları tek yerden verilir.
 */
export function AgencyModeControl() {
  const { t, isRTL } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { mode } = useTheme();
  const dark = isDarkTheme(mode);
  const agencyOn = useFeature('profile.agency');
  const { user, mode: accountMode, ready } = useAccountMode();
  const mark = useSwitchBackMark();
  const segments = useSegments() as string[];
  const [sheetOpen, setSheetOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [personalStatus, setPersonalStatus] = useState<AgencyPersonalStatus | null>(null);
  const [personalLoading, setPersonalLoading] = useState(false);
  const [sheetError, setSheetError] = useState<TranslationKey | null>(null);

  const userId = user?.id ?? null;

  // Kişisel hesap durumu yalnızca panel açıldığında okunur; kapalıyken ek istek atılmaz.
  useEffect(() => {
    if (!sheetOpen || !userId || accountMode !== 'agency') return undefined;
    let alive = true;
    fetchAgencyPersonalStatus()
      .then((status) => {
        if (alive) setPersonalStatus(status);
      })
      .catch((error) => {
        if (!alive) return;
        setPersonalStatus(null);
        setSheetError(error instanceof DataError ? error.messageKey : 'agency.personal.errLoad');
      })
      .finally(() => {
        if (alive) setPersonalLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [accountMode, sheetOpen, userId]);

  if (!agencyOn || !ready || !user?.id) return null;
  if (accountMode !== 'agency') return null;

  const inAgencyScreens = segments[0] === 'agency';
  const canReturn = Boolean(mark && mark.agencyUserId === userId && mark.personUserId);
  const label = t('identitySwitch.modeBadge');
  const linkedPersonal = personalStatus?.linked ? personalStatus.personal : null;

  function closeSheet() {
    setSheetOpen(false);
  }

  function openSheet() {
    setPersonalStatus(null);
    setPersonalLoading(true);
    setSheetError(null);
    setSheetOpen(true);
  }

  function openPanel() {
    setSheetOpen(false);
    if (!inAgencyScreens) router.replace('/agency');
  }

  function openPersonalSetup() {
    setSheetOpen(false);
    router.replace('/agency');
  }

  async function handleSwitchPersonal() {
    if (!userId || busy) return;
    setBusy(true);
    setSheetError(null);
    try {
      const result = await switchAgencyPersonalAccount('personal');
      const { error } = await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
      if (error) throw error;
      await setSwitchBackMark({
        personUserId: result.status.personal?.user_id ?? result.session.user_id,
        personLabel: result.status.login_email ?? null,
        agencyUserId: userId,
        agencyName: result.status.agency?.name ?? null,
        at: new Date().toISOString(),
      });
      setSheetOpen(false);
      router.replace('/(tabs)/profile');
    } catch (error) {
      setSheetError(error instanceof DataError ? error.messageKey : 'identitySwitch.errSession');
    } finally {
      setBusy(false);
    }
  }

  async function handleReturn() {
    if (!userId) return;
    setBusy(true);
    try {
      const restored = await returnToPersonAccount(userId);
      if (!restored) {
        Alert.alert(t('identitySwitch.returnFailedTitle'), t('identitySwitch.returnFailedBody'));
        return;
      }
      setSheetOpen(false);
      router.replace('/(tabs)/profile');
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchAccount() {
    setBusy(true);
    try {
      await signOutLocal();
      await clearSwitchBackMark();
      setSheetOpen(false);
      router.replace('/login');
    } catch {
      Alert.alert(t('identitySwitch.modeBadge'), t('identitySwitch.errNetwork'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: Math.max(insets.top, 8) + 6,
          left: isRTL ? spacing.md : undefined,
          right: isRTL ? undefined : spacing.md,
          zIndex: 40,
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          disabled={busy}
          onPress={openSheet}
          hitSlop={6}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: dark ? 'rgba(103,232,249,0.34)' : '#D9CFFF',
            backgroundColor: dark ? 'rgba(18,22,28,0.88)' : 'rgba(255,255,255,0.9)',
            opacity: pressed || busy ? 0.86 : 1,
          })}
        >
          <Ionicons name="business" size={13} color={colors.accent} />
          <AppText style={{ fontSize: 12, fontWeight: '800' }} numberOfLines={1}>
            {label}
          </AppText>
        </Pressable>
      </View>

      {sheetOpen ? (
        <BottomSheet visible title={t('identitySwitch.modeBadge')} onClose={closeSheet}>
          <View style={{ gap: spacing.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <View
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: dark ? 'rgba(124,92,255,0.18)' : '#EFE9FF',
                }}
              >
                <Ionicons name="business-outline" size={16} color={colors.accent} />
              </View>
              <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>
                {t('identitySwitch.modeHint')}
              </AppText>
            </View>

            {personalLoading ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : linkedPersonal ? (
              <View style={{ gap: spacing.sm }}>
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.sm,
                    padding: spacing.sm,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: dark ? 'rgba(124,92,255,0.28)' : '#E4DAFF',
                    backgroundColor: dark ? 'rgba(124,92,255,0.10)' : '#F7F5FF',
                  }}
                >
                  {linkedPersonal.avatar_url ? (
                    <Image
                      source={{ uri: linkedPersonal.avatar_url }}
                      style={{ width: 38, height: 38, borderRadius: 19 }}
                      contentFit="cover"
                    />
                  ) : (
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 19,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: dark ? 'rgba(124,92,255,0.18)' : '#EFE9FF',
                      }}
                    >
                      <Ionicons name="person-outline" size={18} color={colors.accent} />
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                    <AppText style={{ fontSize: 14, fontWeight: '700' }} numberOfLines={1}>
                      {linkedPersonal.full_name
                        || [linkedPersonal.first_name, linkedPersonal.last_name].filter(Boolean).join(' ')
                        || linkedPersonal.username
                        || t('agency.personal.title')}
                    </AppText>
                    <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                      {t('agency.personal.title')}
                    </AppText>
                  </View>
                </View>
                <Button
                  label={t('agency.personal.switch')}
                  variant="secondary"
                  onPress={() => void handleSwitchPersonal()}
                  disabled={busy}
                  loading={busy}
                />
              </View>
            ) : personalStatus?.can_create ? (
              <Button
                label={t('agency.personal.modeCreate')}
                variant="secondary"
                onPress={openPersonalSetup}
                disabled={busy}
              />
            ) : null}

            {sheetError ? (
              <AppText variant="small" color={colors.danger}>
                {t(sheetError)}
              </AppText>
            ) : null}

            {inAgencyScreens ? null : (
              <Button label={t('identitySwitch.modeGoPanel')} onPress={openPanel} disabled={busy} />
            )}
            {canReturn ? (
              <Button
                label={t('identitySwitch.modeBack')}
                variant="secondary"
                onPress={() => void handleReturn()}
                disabled={busy}
                loading={busy}
              />
            ) : null}
            <Button
              label={t('identitySwitch.modeSignout')}
              variant="ghost"
              onPress={() => void handleSwitchAccount()}
              disabled={busy}
            />
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}
