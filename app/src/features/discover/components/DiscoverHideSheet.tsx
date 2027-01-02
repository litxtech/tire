import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { useI18n } from '@/i18n';
import type { DiscoverUser } from '../types';

interface DiscoverHideSheetProps {
  visible: boolean;
  target: DiscoverUser | null;
  onClose: () => void;
  onHide: (user: DiscoverUser) => void;
}

/** Uzun basılan keşfet profilini kullanıcı tarafında gizleme penceresi. */
export function DiscoverHideSheet({ visible, target, onClose, onHide }: DiscoverHideSheetProps) {
  const { t } = useI18n();
  if (!visible || !target) return null;

  const displayName =
    [target.firstName, target.lastName].map((part) => part?.trim() ?? '').filter(Boolean).join(' ') ||
    `@${target.username}`;
  const avatarUri = target.avatarUrl || target.coverUrl || null;

  return (
    <BottomSheet visible title={t('discoverHide.title')} onClose={onClose}>
      <AppText
        variant="caption"
        color={colors.textSecondary}
        style={{ marginBottom: spacing.sm }}
      >
        {t('discoverHide.subtitle')}
      </AppText>
      <View style={styles.preview}>
        <Avatar uri={avatarUri} name={displayName} size={44} userId={target.id} storyRing={false} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" style={{ fontWeight: '700' }} numberOfLines={1}>
            {displayName}
          </AppText>
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
            @{target.username}
          </AppText>
        </View>
      </View>
      <SheetAction
        icon="eye-off-outline"
        label={t('discoverHide.action')}
        onPress={() => onHide(target)}
      />
      <AppText
        variant="small"
        color={colors.muted}
        style={{ paddingHorizontal: spacing.sm, marginTop: 2 }}
      >
        {t('discoverHide.actionHint')}
      </AppText>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    marginBottom: spacing.xs,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
