import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { useRouter, type Href } from 'expo-router';
import { useState, type ComponentProps, type PropsWithChildren, type ReactNode, type RefObject } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { AvatarFrame, type AvatarFrameStyle } from '@/components/ui/AvatarFrame';
import { useAvatarFrame } from '@/features/frames/equippedCache';
import { ModuleNotes } from '@/features/liveContent/ModuleNotes';
import { useI18n } from '@/i18n';
import { useVipFlags } from '@/features/vip/flagsCache';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { AGENCY, colors, radius, spacing } from './palette';
import { useDirection } from './dir';
import { AGENCY_TAB_RESERVE, AgencyTabBar, type AgencyTabKey } from './tabs';
import { AppText } from './text';

export { AppText };

/**
 * Ajans portalının kendi kabuk bileşenleri.
 *
 * Uygulamanın ortak `@/components/ui/*` primitifleri global tema nesnesini okur;
 * portal ise kalıcı olarak koyu royal paletini taşır (bkz. palette.ts). Bu dosya
 * aynı prop sözleşmesiyle ajans renkli ikizlerini sunar, böylece bir portal
 * ekranının görünümü yalnızca import satırı değişerek taşınır. Davranış sabit,
 * değişen yalnızca yüzeydir.
 */

type BadgeTone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger';

function toneSurface(tone: BadgeTone): { bg: string; fg: string; border: string } {
  switch (tone) {
    case 'neutral':
      return { bg: AGENCY.glassStrong, fg: colors.textSecondary, border: AGENCY.hairline };
    case 'accent':
      return { bg: colors.accentSoft, fg: AGENCY.ink.accent, border: 'rgba(255,79,168,0.34)' };
    case 'success':
      return { bg: colors.successSoft, fg: AGENCY.ink.success, border: 'rgba(43,224,138,0.32)' };
    case 'warning':
      return { bg: colors.warningSoft, fg: AGENCY.ink.warning, border: 'rgba(255,162,58,0.32)' };
    case 'danger':
      return { bg: colors.dangerSoft, fg: AGENCY.ink.danger, border: 'rgba(255,107,126,0.32)' };
  }
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const tint = toneSurface(tone);
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: tint.bg,
        borderWidth: 1,
        borderColor: tint.border,
        borderRadius: radius.full,
        paddingHorizontal: spacing.sm,
        paddingVertical: 2,
      }}
    >
      <AppText variant="small" color={tint.fg}>
        {label}
      </AppText>
    </View>
  );
}

interface ScreenProps extends PropsWithChildren {
  scroll?: boolean;
  padded?: boolean;
  centered?: boolean;
  style?: StyleProp<ViewStyle>;
  scrollRef?: RefObject<ScrollViewInstance | null>;
  onScroll?: ComponentProps<typeof ScrollView>['onScroll'];
  scrollEventThrottle?: number;
  keyboardDismissMode?: ComponentProps<typeof ScrollView>['keyboardDismissMode'];
  edges?: Edge[];
  /** Verilirse ekranın altına portal sekme çubuğu biner ve içerik ona göre boşluk alır. */
  tab?: AgencyTabKey;
  /** Çubuk olmadan da içeriğe ek alt boşluk. */
  bottomSpace?: number;
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  centered = false,
  style,
  scrollRef,
  onScroll,
  scrollEventThrottle = 16,
  keyboardDismissMode = 'on-drag',
  edges = ['top'],
  tab,
  bottomSpace,
}: ScreenProps) {
  const { isRTL } = useI18n();
  const reserve = (tab ? AGENCY_TAB_RESERVE : 0) + (bottomSpace ?? 0);

  const contentStyle: StyleProp<ViewStyle> = [
    {
      flexGrow: 1,
      paddingHorizontal: padded ? spacing.xl : 0,
      direction: isRTL ? 'rtl' : 'ltr',
    },
    centered && { alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    style,
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={edges}>
      {/* Portal zemini: alttan yükselen mor parlama, ekranı düz siyahtan ayırır. */}
      <LinearGradient
        colors={[AGENCY.canvasGlowFade, AGENCY.canvasGlow]}
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 460 }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={[contentStyle, { paddingBottom: reserve }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={keyboardDismissMode}
            onScroll={onScroll}
            scrollEventThrottle={scrollEventThrottle}
          >
            <ModuleNotes module="agency" />
            {children}
          </ScrollView>
        ) : (
          <View style={[contentStyle, { paddingBottom: reserve }]}>
            <ModuleNotes module="agency" />
            {children}
          </View>
        )}
      </KeyboardAvoidingView>
      {tab ? <AgencyTabBar active={tab} /> : null}
    </SafeAreaView>
  );
}

export function Card({
  children,
  onPress,
  style,
}: PropsWithChildren<{ onPress?: () => void; style?: StyleProp<ViewStyle> }>) {
  const base: ViewStyle = {
    backgroundColor: AGENCY.glass,
    borderWidth: 1,
    borderColor: AGENCY.hairline,
    borderRadius: radius.lg,
    padding: spacing.lg,
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { opacity: 0.75 }, style]}
    >
      {children}
    </Pressable>
  );
}

export function Notice({ tone, message }: { tone: 'error' | 'success' | 'info'; message: string }) {
  const config =
    tone === 'error'
      ? { icon: 'alert-circle' as const, color: colors.danger, bg: colors.dangerSoft }
      : tone === 'success'
        ? { icon: 'checkmark-circle' as const, color: colors.success, bg: colors.successSoft }
        : { icon: 'information-circle' as const, color: colors.accent, bg: colors.accentSoft };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: config.bg,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={config.icon} size={18} color={config.color} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={config.color} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  labelColor,
  pill = false,
}: {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  labelColor?: string;
  pill?: boolean;
}) {
  const inactive = disabled || loading;
  const fill: Record<ButtonVariant, string> = {
    primary: colors.primary,
    secondary: AGENCY.glassStrong,
    ghost: 'transparent',
    danger: colors.dangerSoft,
  };
  const ink: Record<ButtonVariant, string> = {
    primary: colors.onPrimary,
    secondary: colors.text,
    ghost: colors.accent,
    danger: colors.danger,
  };
  const tint = labelColor ?? ink[variant];
  const height = pill ? 50 : 48;
  const corner = pill ? 25 : radius.md;

  const body = loading ? (
    <ActivityIndicator color={tint} />
  ) : (
    <AppText variant="heading" color={tint}>
      {label}
    </AppText>
  );

  if (variant !== 'primary') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive }}
        onPress={inactive ? undefined : onPress}
        style={({ pressed }) => [
          {
            height,
            borderRadius: corner,
            paddingHorizontal: spacing.xl,
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            gap: spacing.sm,
            backgroundColor: fill[variant],
            borderWidth: variant === 'ghost' ? 0 : 1,
            borderColor: AGENCY.hairlineStrong,
            opacity: inactive ? 0.5 : pressed ? 0.8 : 1,
          },
          style,
        ]}
      >
        {body}
      </Pressable>
    );
  }

  // Birincil buton markanın fuşya geçişini taşır; beyaz etiket 4.6:1'i geçer.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive }}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        { borderRadius: corner, opacity: inactive ? 0.5 : pressed ? 0.88 : 1 },
        style,
      ]}
    >
      <LinearGradient
        colors={['#FF2D9F', '#B3106A']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height,
          borderRadius: corner,
          paddingHorizontal: spacing.xl,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: spacing.sm,
        }}
      >
        {body}
      </LinearGradient>
    </Pressable>
  );
}

export function Input({
  label,
  error,
  style,
  onFocus,
  onBlur,
  ...rest
}: ComponentProps<typeof TextInput> & { label?: string; error?: string }) {
  const [focused, setFocused] = useState(false);
  const { isRTL } = useI18n();
  return (
    <View style={{ gap: spacing.xs }}>
      {label ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {label}
        </AppText>
      ) : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...rest}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        style={[
          {
            height: 48,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: error ? colors.danger : focused ? colors.accent : AGENCY.hairlineStrong,
            backgroundColor: 'rgba(255,255,255,0.05)',
            paddingHorizontal: spacing.lg,
            fontSize: 15,
            color: colors.text,
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          },
          style,
        ]}
      />
      {error ? (
        <AppText variant="caption" color={colors.danger}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export function Checkbox({
  checked,
  onToggle,
  label,
  disabled,
}: {
  checked: boolean;
  onToggle: () => void;
  label: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onToggle}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: radius.sm / 2,
          borderWidth: 1.5,
          borderColor: checked ? colors.accent : AGENCY.hairlineStrong,
          backgroundColor: checked ? colors.primary : 'rgba(255,255,255,0.05)',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 1,
        }}
      >
        {checked ? <Ionicons name="checkmark" size={15} color={colors.onPrimary} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        {typeof label === 'string' ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {label}
          </AppText>
        ) : (
          label
        )}
      </View>
    </Pressable>
  );
}

function initialsOf(name: string | null | undefined): string {
  if (!name) return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Ortak Avatar'ın portal zeminine uyarlanmış hâli; çerçeve ve VIP rozeti korunur. */
export function Avatar({
  uri,
  name,
  size = 52,
  userId,
  frame,
  onPress,
  accessibilityLabel,
}: {
  uri?: string | null;
  name?: string | null;
  size?: number;
  userId?: string | null;
  frame?: AvatarFrameStyle | null;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const fetched = useAvatarFrame(userId);
  const activeFrame = frame !== undefined ? frame : fetched;
  const flags = useVipFlags(userId);
  const dir = useDirection();
  const initials = initialsOf(name);
  const showVip = flags.showBadge && size >= 20;
  const vipSize = Math.min(26, Math.max(12, Math.round(size * 0.42)));
  const vipBorder = size < 32 ? 1 : 1.5;

  const content = (
    <View>
      <AvatarFrame frame={activeFrame} size={size}>
        {(innerSize) =>
          uri ? (
            <Image
              source={{ uri }}
              style={{
                width: innerSize,
                height: innerSize,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
              }}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <View
              style={{
                width: innerSize,
                height: innerSize,
                borderRadius: radius.full,
                backgroundColor: colors.surfaceStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {initials ? (
                <AppText variant="heading">{initials}</AppText>
              ) : (
                <Ionicons name="person" size={innerSize * 0.42} color={colors.muted} />
              )}
            </View>
          )
        }
      </AvatarFrame>
      {showVip ? (
        <LinearGradient
          colors={[VIP_COLORS.gold, VIP_COLORS.goldDeep]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: 'absolute',
            ...dir.end(-2),
            bottom: -2,
            width: vipSize,
            height: vipSize,
            borderRadius: vipSize / 2,
            borderWidth: vipBorder,
            borderColor: colors.background,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MaterialCommunityIcons
            name="crown"
            size={Math.round(vipSize * 0.58)}
            color={VIP_COLORS.goldInk}
          />
        </LinearGradient>
      ) : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => (pressed ? { opacity: 0.8 } : undefined)}
    >
      {content}
    </Pressable>
  );
}

interface BackHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  fallbackHref?: Href;
  /** Ajans adı yanında doğrulama tiki. */
  verified?: boolean;
}

export function BackHeader({
  title,
  subtitle,
  right,
  fallbackHref = '/agency',
  verified,
}: BackHeaderProps) {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingTop: spacing.md,
        paddingBottom: spacing.md,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.back')}
        hitSlop={10}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallbackHref))}
        style={({ pressed }) => ({
          width: 38,
          height: 38,
          borderRadius: radius.sm,
          backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
          borderWidth: 1,
          borderColor: AGENCY.hairline,
          alignItems: 'center',
          justifyContent: 'center',
        })}
      >
        <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={19} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
          <AppText variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
            {title}
          </AppText>
          {verified ? (
            <Ionicons
              name="checkmark-circle"
              size={17}
              color={colors.accent}
              accessibilityLabel={t('profile.identityVerified')}
            />
          ) : null}
        </View>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}
