import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n, type TranslationKey } from '@/i18n';
import { AGENCY_ROLE_KEYS, type BadgeTone } from './labels';
import type { AgencyRole } from './types';

export function StatusBadge({
  status,
  keys,
  tones,
  fallback = 'agency.notify.generic',
}: {
  status: string | null | undefined;
  keys: Record<string, TranslationKey>;
  tones?: Record<string, BadgeTone>;
  fallback?: TranslationKey;
}) {
  const { t } = useI18n();
  const value = status ?? '';
  const labelKey = keys[value] ?? fallback;
  const tone = tones?.[value] ?? 'neutral';
  return <Badge label={t(labelKey)} tone={tone} />;
}

export function RoleBadge({ role }: { role: AgencyRole | null | undefined }) {
  const { t } = useI18n();
  if (!role) return null;
  const tone: BadgeTone =
    role === 'owner' ? 'accent' : role === 'admin' || role === 'finance' ? 'success' : 'neutral';
  return <Badge label={t(AGENCY_ROLE_KEYS[role])} tone={tone} />;
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginTop: spacing.xl,
        marginBottom: spacing.sm,
      }}
    >
      <AppText variant="heading" style={{ flex: 1 }}>
        {title}
      </AppText>
      {actionLabel && onAction ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={onAction}>
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Metric({
  label,
  value,
  tone,
  prefix,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'accent';
  prefix?: string;
}) {
  const color =
    tone === 'success'
      ? colors.success
      : tone === 'warning'
        ? colors.warning
        : tone === 'danger'
          ? colors.danger
          : tone === 'accent'
            ? colors.accent
            : colors.text;
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 2 }}>
      <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
        {label}
      </AppText>
      <AppText variant="heading" color={color} numberOfLines={1}>
        {prefix ? `${prefix}${value}` : value}
      </AppText>
    </View>
  );
}

export function MetricsGrid({ children }: { children: ReactNode }) {
  return (
    <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, rowGap: spacing.lg }}>
      {children}
    </Card>
  );
}

export function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText variant="caption" style={{ flex: 1, textAlign: 'right', fontWeight: '600' }} numberOfLines={3}>
        {value}
      </AppText>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

export function ChoiceChip({
  label,
  active,
  onPress,
  disabled,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          paddingHorizontal: spacing.md,
          height: 34,
          borderRadius: radius.full,
          borderWidth: 1,
          borderColor: active ? colors.accent : colors.border,
          backgroundColor: active ? colors.accentSoft : colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        },
        pressed ? { opacity: 0.75 } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      <AppText variant="caption" color={active ? colors.accent : colors.textSecondary}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card style={{ alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xl }}>
      <Ionicons name={icon} size={26} color={colors.muted} />
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} style={{ marginTop: spacing.sm }} />
      ) : null}
    </Card>
  );
}

export function LoadingBlock() {
  return (
    <View style={{ paddingVertical: spacing.xxl, alignItems: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: spacing.md }}>
      <Notice tone="error" message={message} />
      <Button label={t('common.retry')} variant="secondary" onPress={onRetry} />
    </View>
  );
}

export function InlineActions({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
      {children}
    </View>
  );
}

export function QuickLink({
  icon,
  label,
  onPress,
  badge,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: number;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexBasis: '47%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.lg,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: 16,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={16} color={colors.accent} />
      </View>
      <AppText variant="caption" style={{ flex: 1, fontWeight: '600' }} numberOfLines={2}>
        {label}
      </AppText>
      {badge && badge > 0 ? <Badge label={String(badge)} tone="danger" /> : null}
    </Pressable>
  );
}
