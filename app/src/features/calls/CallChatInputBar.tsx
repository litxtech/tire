import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import type { LayoutShape } from '@/features/appLayout';
import { useI18n } from '@/i18n';

interface CallChatInputBarProps {
  onPress: () => void;
  /** Sohbet kapalıyken gelen okunmamış mesaj sayısı. */
  unread: number;
  /** Görüşme yerleşiminden gelen oransal boyut (varsayılan 1). */
  scale?: number;
  /** Görüşme yerleşiminden gelen şekil. */
  shape?: LayoutShape;
  /** Serbest (float) katmanda mı? Orada genişlik yüzdesi doğrudan uygulanır. */
  floating?: boolean;
  floatWidth?: number;
}

/**
 * Görüşme ve sesli oda sohbeti kapalıyken altta kalan tek satırlık mesaj
 * çubuğu. Dokununca sohbet paneli açılır; görsel dil görüşme içi sohbet
 * composer'ıyla aynıdır (yarım saydam koyu zemin).
 */
export function CallChatInputBar({
  onPress,
  unread,
  scale = 1,
  shape,
  floating = false,
  floatWidth,
}: CallChatInputBarProps) {
  const { t } = useI18n();
  const { width: screenWidth } = useWindowDimensions();
  const factor = Math.min(1.3, Math.max(0.7, scale));
  const scaled = (value: number) => Math.round(value * factor);
  const floatPercent = Math.min(96, Math.max(24, floatWidth ?? 62));
  const floatPx = Math.round((screenWidth * floatPercent) / 100 * factor);
  const compactRadius = shape === 'compact' ? radius.md : radius.full;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        unread > 0 ? `${t('calls.chatUnread')} (${unread})` : t('calls.chatToggle')
      }
      onPress={onPress}
      style={[
        styles.messageInputBox,
        {
          paddingHorizontal: scaled(spacing.md),
          paddingVertical: scaled(spacing.sm),
          gap: scaled(spacing.sm),
          borderRadius: compactRadius,
        },
        floating ? { flex: 0, width: floatPx, alignSelf: 'flex-start' } : null,
      ]}
    >
      <Ionicons name="chatbubble-ellipses-outline" size={scaled(20)} color="rgba(255,255,255,0.72)" />
      <TextInput
        style={[styles.messageInput, { fontSize: scaled(15) }]}
        placeholder={t('calls.messagePlaceholder')}
        placeholderTextColor="rgba(255,255,255,0.62)"
        value=""
        editable={false}
        pointerEvents="none"
      />
      <View style={styles.translateButton} pointerEvents="none">
        <AppText variant="small" color="rgba(255,255,255,0.7)" style={{ fontWeight: '700', fontSize: scaled(13) }}>
          A
        </AppText>
        <AppText variant="small" color="rgba(255,255,255,0.7)" style={{ fontWeight: '700', fontSize: scaled(10) }}>
          A
        </AppText>
      </View>
      <View
        style={[
          styles.sendButton,
          { width: scaled(36), height: scaled(36), borderRadius: scaled(18) },
        ]}
      >
        <Ionicons name="send" size={scaled(18)} color="#FFFFFF" />
      </View>
      {unread > 0 ? (
        <View style={styles.chatUnreadBadge} pointerEvents="none">
          <AppText variant="small" color="#FFFFFF" style={styles.chatUnreadBadgeText}>
            {unread > 9 ? '9+' : unread}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  messageInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    // Sohbet composer'ıyla aynı dil: yarı saydam koyu zemin, arka plan görünür kalır.
    backgroundColor: 'rgba(0,0,0,0.32)',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  messageInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  translateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  sendButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatUnreadBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: '#0B0D10',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatUnreadBadgeText: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
  },
});
