import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';

/**
 * Yönetim ekranlarının tek satır dili.
 *
 * Arama sonuçları ve ana ekrandaki "Ekranlar" dizini aynı satırı çizer:
 * solda simge, ortada başlık ve tek satır açıklama, sağda bekleyen iş rozeti
 * ve ok. Satırlar tek bir yüzeyin içinde ince çizgiyle ayrılır.
 */

type IconName = ComponentProps<typeof Ionicons>['name'];

export function AdminEntryCard({ children }: PropsWithChildren) {
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden' }}>
      {children}
    </View>
  );
}

interface AdminEntryRowProps {
  icon: IconName;
  title: string;
  description?: string;
  badge?: number;
  showDivider?: boolean;
  onPress: () => void;
}

export function AdminEntryRow({
  icon,
  title,
  description,
  badge = 0,
  showDivider = false,
  onPress,
}: AdminEntryRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.md,
          minHeight: 58,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
        },
        showDivider
          ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }
          : null,
        pressed ? { backgroundColor: colors.surfaceStrong } : null,
      ]}
    >
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: radius.sm,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={19} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        {description ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {description}
          </AppText>
        ) : null}
      </View>
      {badge > 0 ? (
        <View
          style={{
            minWidth: 22,
            height: 20,
            paddingHorizontal: 6,
            borderRadius: 10,
            backgroundColor: colors.danger,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="small" color={colors.onPrimary} style={{ fontSize: 11, fontWeight: '700' }}>
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      ) : null}
      <Ionicons name="chevron-forward" size={17} color={colors.muted} />
    </Pressable>
  );
}

/**
 * Yönetim ekranı seçim düğmesi: dizin grupları ve arama sonuçlarında
 * ekranlara liste satırı yerine dokunulabilir butonlar hâlinde gidilir.
 */
export function AdminEntryButton({
  icon,
  title,
  badge = 0,
  onPress,
}: {
  icon: IconName;
  title: string;
  badge?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.xs,
          minHeight: 42,
          maxWidth: '100%',
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          borderRadius: radius.full,
          backgroundColor: colors.background,
          borderWidth: 1,
          borderColor: colors.border,
        },
        pressed ? { backgroundColor: colors.surfaceStrong } : null,
      ]}
    >
      <Ionicons name={icon} size={16} color={colors.accent} />
      <AppText
        variant="caption"
        color={colors.text}
        numberOfLines={1}
        style={{ fontWeight: '700', flexShrink: 1 }}
      >
        {title}
      </AppText>
      {badge > 0 ? (
        <View
          style={{
            minWidth: 20,
            height: 18,
            paddingHorizontal: 5,
            borderRadius: 9,
            backgroundColor: colors.danger,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText variant="small" color={colors.onPrimary} style={{ fontSize: 10, fontWeight: '700' }}>
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
