import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';

interface AttachmentSendBarProps {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  progress: number;
}

/**
 * PDF/ses yüklenirken yazma alanının üstünde görünen ince ilerleme şeridi.
 * Yüzde metnini çağıran verir; burada yalnızca tutarlı bir görünüm çizilir.
 */
export function AttachmentSendBar({ icon, label, progress }: AttachmentSendBarProps) {
  const ratio = Math.min(1, Math.max(0, progress));
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.xs,
        marginBottom: spacing.xs,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Ionicons name={icon} size={15} color={colors.accent} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
          {label}
        </AppText>
        <View
          style={{
            height: 3,
            borderRadius: radius.full,
            backgroundColor: colors.surfaceStrong,
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              width: `${Math.round(ratio * 100)}%`,
              height: 3,
              borderRadius: radius.full,
              backgroundColor: colors.accent,
            }}
          />
        </View>
      </View>
    </View>
  );
}
