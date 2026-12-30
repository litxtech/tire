import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { appleWebOAuthAvailable, signInWithApple, signInWithGoogle, signInWithTwitch, signInWithX } from '../social';

type Provider = 'apple' | 'google' | 'x' | 'twitch';

const TWITCH_PURPLE = '#9146FF';

interface HeroBrand {
  colors: readonly [string, string, ...string[]];
  border: string;
  /** Buton üzerindeki ikon ve yazı rengi (dolguya göre koyu/açık). */
  ink: string;
}

const INK_DARK = '#0B0C12';
const INK_LIGHT = '#FFFFFF';

/** Hero kart üzerinde markaya göre tok, dolgun renk yüzeyleri. */
const HERO_BRANDS: Record<Provider, HeroBrand> = {
  apple: {
    colors: ['#FFFFFF', '#E3E8F1'],
    border: 'rgba(255,255,255,0.92)',
    ink: INK_DARK,
  },
  google: {
    colors: ['#DD4030', '#E3A50A', '#2E9B55', '#3E7BE5'],
    border: 'rgba(255,255,255,0.55)',
    ink: INK_LIGHT,
  },
  x: {
    colors: ['#FFFFFF', '#E3E8F1'],
    border: 'rgba(255,255,255,0.92)',
    ink: INK_DARK,
  },
  twitch: {
    colors: ['#A970FF', '#7B2FF7'],
    border: 'rgba(214,181,255,0.95)',
    ink: INK_LIGHT,
  },
};

interface SocialAuthButtonsProps {
  disabled?: boolean;
  onError: (messageKey: TranslationKey | null) => void;
  /** 'hero': koyu cam kart üzerinde yan yana; 'stacked': varsayılan alt alta. */
  variant?: 'stacked' | 'hero';
  /**
   * Sosyal giriş başlamadan önce çağrılır (ör. kayıt ekranındaki ajans kodunu
   * bekleyen koda yazmak). `false` dönerse sosyal giriş başlatılmaz.
   */
  onBeforeContinue?: () => Promise<boolean> | boolean;
}

function socialErrorKey(provider: Provider, error: unknown): TranslationKey {
  const message = error instanceof Error ? error.message : String(error ?? '');
  const code = (error as { code?: string } | null)?.code ?? '';

  if (provider === 'google') {
    if (message.includes('google_not_configured') || message.includes('google_web_browser_missing')) {
      return 'errors.googleNotConfigured';
    }
    if (code === 'PLAY_SERVICES_NOT_AVAILABLE' || message.includes('PLAY_SERVICES_NOT_AVAILABLE')) {
      return 'errors.googlePlayServices';
    }
    if (code === '10' || code === 'DEVELOPER_ERROR' || message.includes('DEVELOPER_ERROR')) {
      return 'errors.googleConfig';
    }
    if (message.includes('disallowed_useragent') || message.includes('redirect_uri_mismatch')) {
      return 'errors.googleConfig';
    }
    return 'errors.googleFailed';
  }

  if (provider === 'x') return 'errors.xFailed';
  if (provider === 'twitch') return 'errors.twitchFailed';

  if (message.includes('apple_unavailable') || message.includes('apple_web_browser_missing')) {
    return 'errors.appleUnavailable';
  }
  return 'errors.appleFailed';
}

interface SocialButtonProps {
  provider: Provider;
  label: string;
  busy: boolean;
  dimmed: boolean;
  disabled: boolean;
  hero: boolean;
  onPress: () => void;
}

function SocialButton({ provider, label, busy, dimmed, disabled, hero, onPress }: SocialButtonProps) {
  const isApple = provider === 'apple';
  const isGoogle = provider === 'google';
  const brand = HERO_BRANDS[provider];
  const foreground = hero ? brand.ink : isApple ? colors.lobbyText : colors.text;
  const iconColor = hero
    ? brand.ink
    : isApple
      ? colors.lobbyText
      : isGoogle
        ? colors.brandGoogle
        : provider === 'twitch'
          ? TWITCH_PURPLE
          : colors.text;
  const iconName =
    provider === 'apple'
      ? 'logo-apple'
      : isGoogle
        ? 'logo-google'
        : provider === 'twitch'
          ? 'logo-twitch'
          : 'logo-x';

  const button = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: dimmed || disabled, busy }}
      disabled={dimmed || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          height: hero ? 52 : 52,
          borderRadius: hero ? 16 : radius.md,
          backgroundColor: hero
            ? 'transparent'
            : isApple
              ? colors.primary
              : colors.background,
          borderWidth: hero ? 1.5 : 1,
          borderColor: hero
            ? brand.border
            : isApple
              ? colors.primary
              : colors.borderStrong,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: 7,
        },
        pressed && !dimmed && !disabled
          ? { opacity: 0.9, transform: [{ scale: 0.975 }] }
          : null,
        dimmed || disabled ? { opacity: 0.55 } : null,
      ]}
    >
      {hero ? (
        <>
          <LinearGradient
            colors={brand.colors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={['rgba(255,255,255,0.30)', 'rgba(255,255,255,0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.55, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </>
      ) : null}
      {busy ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        <Ionicons
          name={iconName}
          size={hero ? 17 : 20}
          color={iconColor}
        />
      )}
      <AppText
        variant="heading"
        color={foreground}
        numberOfLines={1}
        style={
          hero
            ? {
                fontSize: 12.5,
                textShadowColor:
                  brand.ink === INK_LIGHT ? 'rgba(0,0,0,0.45)' : 'transparent',
                textShadowOffset: { width: 0, height: 1 },
                textShadowRadius: 6,
              }
            : { fontSize: 15 }
        }
      >
        {label}
      </AppText>
    </Pressable>
  );

  if (!hero) return button;

  return <View style={{ borderRadius: 16 }}>{button}</View>;
}

export function SocialAuthButtons({
  disabled = false,
  onError,
  variant = 'stacked',
  onBeforeContinue,
}: SocialAuthButtonsProps) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (Platform.OS === 'ios') {
      AppleAuthentication.isAvailableAsync()
        .then((available) => {
          if (!cancelled) setAppleAvailable(available);
        })
        .catch(() => {
          if (!cancelled) setAppleAvailable(false);
        });
      return () => {
        cancelled = true;
      };
    }
    // Android: Apple yerel modülü yok; Supabase'in tarayıcı OAuth akışı kullanılır.
    void appleWebOAuthAvailable().then((available) => {
      if (!cancelled) setAppleAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handle(provider: Provider) {
    onError(null);
    if (onBeforeContinue) {
      let proceed = false;
      try {
        proceed = await onBeforeContinue();
      } catch {
        proceed = false;
      }
      if (!proceed) return;
    }
    setBusy(provider);
    try {
      if (provider === 'apple') await signInWithApple();
      else if (provider === 'google') await signInWithGoogle();
      else if (provider === 'twitch') await signInWithTwitch();
      else await signInWithX();
    } catch (error) {
      onError(socialErrorKey(provider, error));
    } finally {
      setBusy(null);
    }
  }

  function button(provider: Provider) {
    const label =
      provider === 'apple'
        ? t('auth.social.appleContinue')
        : provider === 'google'
          ? t('auth.social.googleContinue')
          : provider === 'twitch'
            ? t('auth.social.twitchContinue')
            : t('auth.social.xContinue');
    return (
      <SocialButton
        key={provider}
        provider={provider}
        label={label}
        busy={busy === provider}
        dimmed={busy !== null && busy !== provider}
        disabled={disabled}
        hero={variant === 'hero'}
        onPress={() => void handle(provider)}
      />
    );
  }

  if (variant === 'stacked') {
    return (
      <View style={{ gap: spacing.sm }}>
        {appleAvailable ? button('apple') : null}
        {button('google')}
        {button('x')}
        {button('twitch')}
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        {appleAvailable ? <View style={{ flex: 1 }}>{button('apple')}</View> : null}
        <View style={{ flex: 1 }}>{button('google')}</View>
      </View>
      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>{button('x')}</View>
        <View style={{ flex: 1 }}>{button('twitch')}</View>
      </View>
    </View>
  );
}
