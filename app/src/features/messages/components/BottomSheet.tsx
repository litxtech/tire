import type { PropsWithChildren } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { colors, radius, spacing } from '@/constants/theme';
import { AppText } from '@/components/ui/AppText';

interface BottomSheetProps extends PropsWithChildren {
  visible: boolean;
  title?: string;
  onClose: () => void;
  /** iOS: modal kapanış animasyonu tamamen bitince tetiklenir (picker sunumu için). */
  onDismiss?: () => void;
}

export function BottomSheet({ visible, title, onClose, onDismiss, children }: BottomSheetProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} onDismiss={onDismiss}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(17,20,24,0.35)' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="close"
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          style={{
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
            gap: spacing.xs,
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 36,
              height: 4,
              borderRadius: radius.full,
              backgroundColor: colors.borderStrong,
              marginBottom: spacing.sm,
            }}
          />
          {title ? (
            <AppText variant="heading" style={{ marginBottom: spacing.xs }}>
              {title}
            </AppText>
          ) : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}
