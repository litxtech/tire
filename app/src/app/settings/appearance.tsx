import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { PageHeader } from '@/components/ui/PageHeader';
import {
  THEME_PALETTES,
  colors,
  radius,
  spacing,
  type ThemeColors,
  type ThemeMode,
} from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n, type TranslationKey } from '@/i18n';

const OPTIONS: ThemeMode[] = ['light', 'dark', 'pink'];

function optionMeta(mode: ThemeMode): {
  titleKey: TranslationKey;
  hintKey: TranslationKey;
  icon: 'moon' | 'rose' | 'sunny';
} {
  if (mode === 'dark') {
    return { titleKey: 'theme.dark', hintKey: 'theme.darkHint', icon: 'moon' };
  }
  if (mode === 'pink') {
    return { titleKey: 'theme.pink', hintKey: 'theme.pinkHint', icon: 'rose' };
  }
  return { titleKey: 'theme.light', hintKey: 'theme.lightHint', icon: 'sunny' };
}

function Preview({ palette }: { palette: ThemeColors }) {
  return (
    <View
      style={{
        borderRadius: radius.md,
        backgroundColor: palette.background,
        borderWidth: 1,
        borderColor: palette.border,
        padding: spacing.md,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.full,
            backgroundColor: palette.accent,
          }}
        />
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ width: '62%', height: 7, borderRadius: 4, backgroundColor: palette.text }} />
          <View
            style={{ width: '40%', height: 6, borderRadius: 4, backgroundColor: palette.muted }}
          />
        </View>
        <View
          style={{
            width: 46,
            height: 22,
            borderRadius: radius.full,
            backgroundColor: palette.accent,
          }}
        />
      </View>
      <View style={{ gap: 6 }}>
        <View
          style={{
            alignSelf: 'flex-start',
            maxWidth: '78%',
            borderRadius: radius.md,
            borderBottomLeftRadius: 4,
            backgroundColor: palette.surface,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <View style={{ width: 86, height: 6, borderRadius: 3, backgroundColor: palette.textSecondary }} />
        </View>
        <View
          style={{
            alignSelf: 'flex-end',
            maxWidth: '78%',
            borderRadius: radius.md,
            borderBottomRightRadius: 4,
            backgroundColor: palette.accent,
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <View style={{ width: 64, height: 6, borderRadius: 3, backgroundColor: palette.onPrimary }} />
        </View>
      </View>
    </View>
  );
}

export default function AppearanceScreen() {
  const { t } = useI18n();
  const { mode, setMode } = useTheme();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <PageHeader title={t('theme.title')} subtitle={t('theme.subtitle')} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.md }}
        showsVerticalScrollIndicator={false}
      >
        {OPTIONS.map((option) => {
          const meta = optionMeta(option);
          const active = mode === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setMode(option)}
              style={{
                borderRadius: radius.lg,
                borderWidth: active ? 2 : 1,
                borderColor: active ? colors.accent : colors.border,
                backgroundColor: colors.surface,
                padding: spacing.md,
                gap: spacing.md,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.full,
                    backgroundColor: active ? colors.accentSoft : colors.surfaceStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name={meta.icon}
                    size={18}
                    color={active ? colors.accent : colors.textSecondary}
                  />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="heading">{t(meta.titleKey)}</AppText>
                  <AppText variant="caption" color={colors.textSecondary}>
                    {t(meta.hintKey)}
                  </AppText>
                </View>
                {active ? (
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: radius.full,
                      backgroundColor: colors.accent,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="checkmark" size={15} color={colors.onPrimary} />
                  </View>
                ) : null}
              </View>
              <Preview palette={THEME_PALETTES[option]} />
              <AppText
                variant="caption"
                color={active ? colors.accent : colors.muted}
                style={{ textAlign: 'center', fontWeight: '600' }}
              >
                {active ? t('theme.active') : t('theme.apply')}
              </AppText>
            </Pressable>
          );
        })}
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          {t('theme.footer')}
        </AppText>
      </ScrollView>
    </SafeAreaView>
  );
}
