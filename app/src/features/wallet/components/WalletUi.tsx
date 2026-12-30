import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { colors, radius, spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { walletVisuals, type WalletVisuals } from '../walletVisuals';
import type { IconName } from '../ui';

type WalletPillTone = 'soft' | 'solid' | 'gold' | 'success' | 'warning';

function pillStyle(
  tone: WalletPillTone,
  v: WalletVisuals
): { background: string; text: string } {
  switch (tone) {
    case 'solid':
      return { background: SIGO_BRAND.primary, text: SIGO_BRAND.white };
    case 'gold':
      return { background: v.goldSoft, text: SIGO_BRAND.gold };
    case 'success':
      return { background: v.successSoft, text: v.success };
    case 'warning':
      return { background: v.goldSoft, text: v.warning };
    case 'soft':
    default:
      return { background: v.soft, text: SIGO_BRAND.primary };
  }
}

export function WalletPill({ label, tone = 'soft' }: { label: string; tone?: WalletPillTone }) {
  const { mode } = useTheme();
  const style = pillStyle(tone, walletVisuals(mode));
  return (
    <View
      style={{
        alignSelf: 'flex-start',
        backgroundColor: style.background,
        borderRadius: radius.full,
        paddingHorizontal: spacing.sm,
        paddingVertical: 3,
      }}
    >
      <AppText variant="small" color={style.text} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

export function WalletMetric({
  label,
  value,
  color,
}: {
  label: string;
  value: string;
  color?: string;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <AppText variant="small" color={v.inkSecondary} numberOfLines={1}>
        {label}
      </AppText>
      <AppText
        variant="heading"
        color={color ?? v.ink}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value}
      </AppText>
    </View>
  );
}

/** Bölüm başlığındaki dışa aktarma (PDF) düğmesi. */
export function WalletExportButton({
  label,
  busy = false,
  onPress,
}: {
  label: string;
  busy?: boolean;
  onPress: () => void;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
      disabled={busy}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        height: 28,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        backgroundColor: v.soft,
        borderWidth: 1,
        borderColor: v.border,
        opacity: busy ? 0.7 : pressed ? 0.75 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={SIGO_BRAND.primary} />
      ) : (
        <Ionicons name="download-outline" size={13} color={SIGO_BRAND.primary} />
      )}
      <AppText variant="small" color={SIGO_BRAND.primary} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function WalletSectionHeader({
  title,
  actionLabel,
  onAction,
  trailing,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  trailing?: ReactNode;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing.sm,
        marginBottom: spacing.sm,
      }}
    >
      <AppText variant="heading" style={{ flex: 1 }}>
        {title}
      </AppText>
      {trailing}
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" onPress={onAction} hitSlop={8}>
          <AppText variant="caption" color={SIGO_BRAND.primary} style={{ fontWeight: '600' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function WalletEmpty({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  return (
    <View
      style={{
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.xl,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
      }}
    >
      <View
        style={{
          width: 48,
          height: 48,
          borderRadius: 24,
          backgroundColor: v.soft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={22} color={SIGO_BRAND.primary} />
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={{
            marginTop: spacing.xs,
            height: 40,
            paddingHorizontal: spacing.lg,
            borderRadius: radius.full,
            backgroundColor: SIGO_BRAND.primary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="caption" color={SIGO_BRAND.white} style={{ fontWeight: '700' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
