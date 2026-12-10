import type { ReactNode } from 'react';
import { View } from 'react-native';
import { colors, spacing } from '@/constants/theme';
import { AppText } from './AppText';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}

export function PageHeader({ title, subtitle, right }: PageHeaderProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        paddingTop: spacing.lg,
        paddingBottom: spacing.lg,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="display">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}
