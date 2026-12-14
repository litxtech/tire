import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { PropsWithChildren } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Screen } from '@/components/ui/Screen';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

interface AuthScaffoldProps extends PropsWithChildren {
  title: string;
  subtitle?: string;
  /** Geri oku gösterilsin mi (varsayılan true). */
  showBack?: boolean;
}

export function AuthScaffold({ title, subtitle, showBack = true, children }: AuthScaffoldProps) {
  const { t, isRTL } = useI18n();
  const router = useRouter();

  return (
    <Screen scroll>
      <StatusBar style="dark" />
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, marginTop: spacing.sm }}>
        {showBack ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={10}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={20} color={colors.text} />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, alignItems: 'flex-end' }}>
          <AppText variant="heading" color={colors.accent} style={{ letterSpacing: 2 }}>
            Sigo
          </AppText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('localization.languageTitle')}
          hitSlop={10}
          onPress={() => router.push('/settings/language')}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
            marginStart: spacing.sm,
          }}
        >
          <Ionicons name="language-outline" size={19} color={colors.text} />
        </Pressable>
      </View>

      <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
        <AppText variant="display">{title}</AppText>
        {subtitle ? (
          <AppText variant="body" color={colors.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
      </View>

      <View style={{ marginTop: spacing.xl, gap: spacing.md }}>{children}</View>
    </Screen>
  );
}
