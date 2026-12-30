import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { AppText } from './AppText';

interface BackHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  fallbackHref?: Href;
  /** Tam ekran açışlarda geri okunu gizler (başlık ve sağ eylem kalır). */
  hideBack?: boolean;
}

export function BackHeader({
  title,
  subtitle,
  right,
  fallbackHref = '/(tabs)/profile',
  hideBack = false,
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
        paddingBottom: spacing.lg,
      }}
    >
      {hideBack ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.back')}
          hitSlop={10}
          onPress={() => (router.canGoBack() ? router.back() : router.replace(fallbackHref))}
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
      )}
      <View style={{ flex: 1 }}>
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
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
