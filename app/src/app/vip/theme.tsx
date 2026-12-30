import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { FeatureGuard } from '@/features/featureControls';
import { updateProfileTheme, VIP_THEMES } from '@/features/vip/api';
import { refreshVipStatus, useVipStatusState } from '@/features/vip/statusStore';
import type { VipTheme } from '@/features/vip/types';
import { VIP_BACKGROUND_GRADIENT, VIP_COLORS, VIP_GOLD_GRADIENT } from '@/features/vip/vipTheme';
import { useI18n, type TranslationKey } from '@/i18n';

const THEME_PREVIEW: Record<VipTheme, readonly [string, string, string]> = {
  gold: ['#3A2A08', '#7A5A12', '#F5C451'],
  midnight: ['#120A26', '#2A1650', '#8B5CF6'],
  neon: ['#04222B', '#0B4F5C', '#22D3EE'],
  rose: ['#2B0E20', '#5C1E42', '#F472B6'],
};

const THEME_KEYS: Record<VipTheme, TranslationKey> = {
  gold: 'vip.theme.gold',
  midnight: 'vip.theme.midnight',
  neon: 'vip.theme.neon',
  rose: 'vip.theme.rose',
};

export default function VipThemeScreen() {
  return (
    <FeatureGuard feature="vip.theme">
      <VipThemeScreenInner />
    </FeatureGuard>
  );
}

function VipThemeScreenInner() {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const { snapshot, loading, error } = useVipStatusState();
  const [saving, setSaving] = useState<VipTheme | null | undefined>(undefined);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<TranslationKey | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshVipStatus();
    }, [])
  );

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);

  const current = snapshot?.profileTheme ?? null;
  const isVip = Boolean(snapshot?.isVip);

  async function choose(theme: VipTheme | null) {
    if (!isVip || saving !== undefined) return;
    setSaveError(null);
    setSaving(theme);
    try {
      await updateProfileTheme(theme);
      await refreshVipStatus();
      setSaved(true);
    } catch (err) {
      const key = (err as { message?: TranslationKey })?.message;
      setSaveError(key ?? 'vip.error.themeSave');
    } finally {
      setSaving(undefined);
    }
  }

  const options: { theme: VipTheme | null; label: string; colors: readonly [string, string, string] }[] = [
    {
      theme: null,
      label: t('vip.theme.default'),
      colors: [VIP_COLORS.backgroundAlt, VIP_COLORS.background, VIP_COLORS.textMuted] as const,
    },
    ...VIP_THEMES.map((theme) => ({
      theme,
      label: t(THEME_KEYS[theme]),
      colors: THEME_PREVIEW[theme],
    })),
  ];

  return (
    <LinearGradient colors={[...VIP_BACKGROUND_GRADIENT]} style={{ flex: 1 }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={10}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/vip'))}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: VIP_COLORS.surface,
              borderWidth: 1,
              borderColor: VIP_COLORS.borderSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={VIP_COLORS.text} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <AppText variant="heading" color={VIP_COLORS.text}>
              {t('vip.theme.title')}
            </AppText>
            <AppText variant="small" color={VIP_COLORS.textMuted}>
              {t('vip.theme.subtitle')}
            </AppText>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
            gap: spacing.md,
            direction: isRTL ? 'rtl' : 'ltr',
          }}
        >
          {loading && !snapshot ? (
            <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
              <ActivityIndicator color={VIP_COLORS.gold} />
            </View>
          ) : !isVip ? (
            <View
              style={{
                borderRadius: radius.xl,
                borderWidth: 1,
                borderColor: VIP_COLORS.goldDeep,
                backgroundColor: VIP_COLORS.surface,
                padding: spacing.lg,
                gap: spacing.md,
              }}
            >
              <AppText variant="heading" color={VIP_COLORS.text}>
                {t('vip.locked.title')}
              </AppText>
              <AppText variant="caption" color={VIP_COLORS.textSecondary}>
                {t('vip.theme.vipRequired')}
              </AppText>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/vip')}>
                <LinearGradient
                  colors={[...VIP_GOLD_GRADIENT]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    height: 48,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppText style={{ fontWeight: '800', color: VIP_COLORS.goldInk }}>
                    {t('vip.filters.unlock')}
                  </AppText>
                </LinearGradient>
              </Pressable>
            </View>
          ) : (
            <>
              <View
                style={{
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: VIP_COLORS.borderSoft,
                  backgroundColor: VIP_COLORS.surface,
                  padding: spacing.md,
                  gap: spacing.sm,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Ionicons name="shirt-outline" size={20} color={VIP_COLORS.gold} />
                  <AppText variant="body" color={VIP_COLORS.text} style={{ flex: 1, fontWeight: '700' }}>
                    {t('character.editCardTitle')}
                  </AppText>
                </View>
                <AppText variant="small" color={VIP_COLORS.textMuted}>
                  {t('vip.cover.retired')}
                </AppText>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/profile/avatar-builder')}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <LinearGradient
                    colors={[...VIP_GOLD_GRADIENT]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{
                      height: 40,
                      paddingHorizontal: spacing.lg,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppText style={{ fontWeight: '800', color: VIP_COLORS.goldInk }}>
                      {t('character.editCardButton')}
                    </AppText>
                  </LinearGradient>
                </Pressable>
              </View>

              {options.map((option) => {
                const selected = option.theme === current;
                const busy = saving === option.theme;
                return (
                  <Pressable
                    key={option.theme ?? 'default'}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled: saving !== undefined }}
                    disabled={saving !== undefined}
                    onPress={() => void choose(option.theme)}
                    style={{
                      borderRadius: radius.xl,
                      borderWidth: selected ? 1.5 : 1,
                      borderColor: selected ? VIP_COLORS.gold : VIP_COLORS.borderSoft,
                      backgroundColor: VIP_COLORS.surface,
                      padding: spacing.md,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: spacing.md,
                    }}
                  >
                    <LinearGradient
                      colors={[...option.colors]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{
                        width: 64,
                        height: 64,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: VIP_COLORS.borderSoft,
                      }}
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="body" color={VIP_COLORS.text} style={{ fontWeight: '700' }}>
                        {option.label}
                      </AppText>
                      <AppText variant="small" color={VIP_COLORS.textMuted}>
                        {t('vip.theme.subtitle')}
                      </AppText>
                    </View>
                    {busy ? (
                      <ActivityIndicator color={VIP_COLORS.gold} />
                    ) : selected ? (
                      <Ionicons name="checkmark-circle" size={22} color={VIP_COLORS.gold} />
                    ) : (
                      <View
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: 10,
                          borderWidth: 2,
                          borderColor: VIP_COLORS.textMuted,
                        }}
                      />
                    )}
                  </Pressable>
                );
              })}

              {saved ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: 'rgba(74,222,128,0.30)',
                    backgroundColor: 'rgba(74,222,128,0.08)',
                    padding: spacing.md,
                  }}
                >
                  <AppText variant="caption" color={VIP_COLORS.success}>
                    {t('vip.theme.saved')}
                  </AppText>
                </View>
              ) : null}

              {saveError || error ? (
                <View
                  style={{
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: 'rgba(248,113,113,0.35)',
                    backgroundColor: 'rgba(248,113,113,0.10)',
                    padding: spacing.md,
                  }}
                >
                  <AppText variant="caption" color={VIP_COLORS.danger}>
                    {t(saveError ?? 'vip.error.load')}
                  </AppText>
                </View>
              ) : null}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}
