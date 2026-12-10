import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { signInWithApple, signInWithProvider, type BrowserProvider } from '../social';

type IconName = ComponentProps<typeof Ionicons>['name'];
type SocialKey = 'apple' | BrowserProvider;

const BROWSER_PROVIDERS: readonly { key: BrowserProvider; label: TranslationKey; icon: IconName }[] = [
  { key: 'google', label: 'auth.social.google', icon: 'logo-google' },
  { key: 'twitter', label: 'auth.social.x', icon: 'logo-twitter' },
  { key: 'twitch', label: 'auth.social.twitch', icon: 'logo-twitch' },
];

interface SocialAuthButtonsProps {
  disabled?: boolean;
  onError: (messageKey: TranslationKey) => void;
}

export function SocialAuthButtons({ disabled = false, onError }: SocialAuthButtonsProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<SocialKey | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync()
      .then(setAppleAvailable)
      .catch(() => setAppleAvailable(false));
  }, []);

  async function handle(key: SocialKey) {
    setBusy(key);
    try {
      const signedIn = key === 'apple' ? await signInWithApple() : await signInWithProvider(key);
      void signedIn;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error ?? '');
      onError(message.includes('apple_unavailable') ? 'errors.socialUnavailable' : 'errors.socialFailed');
    } finally {
      setBusy(null);
    }
  }

  const entries: { key: SocialKey; label: TranslationKey; icon: IconName }[] = [
    ...(appleAvailable ? [{ key: 'apple' as const, label: 'auth.social.apple' as const, icon: 'logo-apple' as IconName }] : []),
    ...BROWSER_PROVIDERS,
  ];

  if (entries.length === 0) return null;

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
        <AppText variant="caption" color={colors.muted}>
          {t('auth.social.or')}
        </AppText>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {entries.map((entry) => {
          const inactive = disabled || busy !== null;
          return (
            <Pressable
              key={entry.key}
              accessibilityRole="button"
              accessibilityLabel={t(entry.label)}
              accessibilityState={{ disabled: inactive }}
              disabled={inactive}
              onPress={() => void handle(entry.key)}
              style={({ pressed }) => [
                {
                  flexGrow: 1,
                  flexBasis: '22%',
                  minWidth: 68,
                  height: 60,
                  borderRadius: radius.md,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: colors.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                },
                pressed && !inactive ? { opacity: 0.85 } : null,
                inactive ? { opacity: 0.5 } : null,
              ]}
            >
              {busy === entry.key ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name={entry.icon} size={20} color={colors.text} />
              )}
              <AppText variant="caption" color={colors.textSecondary}>
                {t(entry.label)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
