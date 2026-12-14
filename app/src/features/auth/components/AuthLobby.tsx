import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type PropsWithChildren } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { LegalLinks } from './LegalLinks';

interface AuthLobbyProps extends PropsWithChildren {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  onBack?: () => void;
  showLegalNote?: boolean;
}

const SIGO_LOGO = require('../../../../assets/images/sigo-logo.png');

const glassButton: StyleProp<ViewStyle> = {
  width: 38,
  height: 38,
  borderRadius: radius.full,
  backgroundColor: colors.lobbySurface,
  borderWidth: 1,
  borderColor: colors.lobbyBorder,
  alignItems: 'center',
  justifyContent: 'center',
};

function useDrift(initial: number, upDuration: number, downDuration: number) {
  const [progress] = useState(() => new Animated.Value(initial));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: upDuration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: downDuration,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [progress, upDuration, downDuration]);

  return progress;
}

interface OrbProps {
  size: number;
  position: StyleProp<ViewStyle>;
  tint: readonly [string, string];
  progress: Animated.Value;
  maxOpacity: number;
  drift: { x: number; y: number };
}

function Orb({ size, position, tint, progress, maxOpacity, drift }: OrbProps) {
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.24, maxOpacity] }),
          transform: [
            {
              translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift.x] }),
            },
            {
              translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, drift.y] }),
            },
          ],
        },
        position,
      ]}
    >
      <LinearGradient
        colors={tint}
        start={{ x: 0.15, y: 0.1 }}
        end={{ x: 0.9, y: 1 }}
        style={{ flex: 1, borderRadius: size / 2 }}
      />
    </Animated.View>
  );
}

function LobbyBackdrop() {
  const glow = useDrift(0.2, 16000, 20000);
  const aqua = useDrift(0.6, 22000, 18000);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Orb
        size={540}
        position={{ top: -280, left: -200 }}
        tint={[colors.lobbyGlow, colors.lobbyGlowFade]}
        progress={glow}
        maxOpacity={0.4}
        drift={{ x: 20, y: 26 }}
      />
      <Orb
        size={460}
        position={{ bottom: -260, right: -180 }}
        tint={[colors.lobbyGlowAlt, colors.lobbyGlowAltFade]}
        progress={aqua}
        maxOpacity={0.16}
        drift={{ x: -16, y: -20 }}
      />
      <LinearGradient
        colors={['rgba(198,208,255,0.05)', 'rgba(198,208,255,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.55 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['rgba(4,5,10,0)', 'rgba(4,5,10,0.72)']}
        start={{ x: 0.5, y: 0.45 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

function LiveDot() {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1200,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={{
        width: 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: colors.lobbyLive,
        opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
        transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.2] }) }],
      }}
    />
  );
}

export function AuthLobby({
  title,
  subtitle,
  showBack = false,
  onBack,
  showLegalNote = true,
  children,
}: AuthLobbyProps) {
  const { t, isRTL } = useI18n();
  const router = useRouter();

  const handleBack =
    onBack ??
    (() => {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    });

  return (
    <View style={{ flex: 1, backgroundColor: colors.lobbyBackground }}>
      <StatusBar style="light" />
      <LinearGradient
        colors={['#0B0E17', colors.lobbyBackground, '#05060A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.35, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LobbyBackdrop />

      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: spacing.xl,
              paddingBottom: spacing.xxl,
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                minHeight: 44,
                marginTop: spacing.sm,
              }}
            >
              <View style={{ width: 40, alignItems: 'flex-start' }}>
                {showBack ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
                    hitSlop={10}
                    onPress={handleBack}
                    style={({ pressed }) => [glassButton, pressed ? { opacity: 0.7 } : null]}
                  >
                    <Ionicons
                      name={isRTL ? 'chevron-forward' : 'chevron-back'}
                      size={20}
                      color={colors.lobbyText}
                    />
                  </Pressable>
                ) : null}
              </View>

              <Image
                source={SIGO_LOGO}
                style={{ width: 52, height: 41 }}
                contentFit="contain"
              />

              <View style={{ width: 40, alignItems: 'flex-end' }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('localization.languageTitle')}
                  hitSlop={10}
                  onPress={() => router.push('/settings/language')}
                  style={({ pressed }) => [glassButton, pressed ? { opacity: 0.7 } : null]}
                >
                  <Ionicons name="language-outline" size={19} color={colors.lobbyText} />
                </Pressable>
              </View>
            </View>

            <View style={{ marginTop: spacing.xxl, gap: spacing.md }}>
              <View
                style={{
                  alignSelf: 'flex-start',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  backgroundColor: colors.lobbySurface,
                  borderWidth: 1,
                  borderColor: colors.lobbyBorder,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                }}
              >
                <LiveDot />
                <AppText
                  variant="small"
                  color={colors.lobbyTextSecondary}
                  style={{ fontWeight: '600', letterSpacing: 0.5 }}
                >
                  {t('auth.lobby.badge')}
                </AppText>
              </View>

              <AppText
                color={colors.lobbyText}
                style={{ fontSize: 34, lineHeight: 40, fontWeight: '800', letterSpacing: -0.8 }}
              >
                {t('auth.lobby.headline')}
              </AppText>
              <AppText variant="body" color={colors.lobbyTextSecondary} style={{ maxWidth: 320 }}>
                {t('app.tagline')}
              </AppText>
            </View>

            <View
              style={{
                marginTop: spacing.xl,
                backgroundColor: colors.surface,
                borderRadius: radius.xl,
                padding: spacing.xl,
                borderWidth: 1,
                borderColor: colors.border,
                shadowColor: colors.lobbyBackground,
                shadowOpacity: 0.35,
                shadowRadius: 32,
                shadowOffset: { width: 0, height: 20 },
                elevation: 18,
              }}
            >
              {title ? (
                <View style={{ gap: 6, marginBottom: spacing.lg }}>
                  <AppText variant="title">{title}</AppText>
                  {subtitle ? (
                    <AppText variant="caption" color={colors.textSecondary}>
                      {subtitle}
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              <View style={{ gap: spacing.md }}>{children}</View>
            </View>

            {showLegalNote ? (
              <View style={{ marginTop: spacing.lg, alignItems: 'center', gap: spacing.xs }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={14}
                    color={colors.lobbyTextMuted}
                  />
                  <AppText variant="small" color={colors.lobbyTextMuted}>
                    {t('auth.lobby.legalLead')}
                  </AppText>
                </View>
                <LegalLinks tone="dark" align="center" />
              </View>
            ) : null}

            <View
              style={{
                marginTop: spacing.lg,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Ionicons name="lock-closed-outline" size={13} color={colors.lobbyTextMuted} />
              <AppText
                variant="small"
                color={colors.lobbyTextMuted}
                style={{ flexShrink: 1, textAlign: 'center' }}
              >
                {t('auth.lobby.secure')}
              </AppText>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
