import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { ConversationSummary } from '../types';
import { peerName } from '../utils';

interface ConversationRowProps {
  conversation: ConversationSummary;
  onPress: () => void;
  onLongPress: () => void;
}

function previewFor(
  conversation: ConversationSummary,
  t: (key: TranslationKey) => string
): string {
  if (conversation.lastMessagePreview) return conversation.lastMessagePreview;
  switch (conversation.lastMessageKind) {
    case 'image':
      return t('messages.previewPhoto');
    case 'video':
      return t('messages.previewVideo');
    case 'audio':
      return t('messages.previewVoice');
    case 'file':
      return t('messages.previewFile');
    case 'location':
      return t('messages.previewLocation');
    default:
      return '';
  }
}

export function ConversationRow({ conversation, onPress, onLongPress }: ConversationRowProps) {
  const { t, formatTime, formatShortDate } = useI18n();
  const name = peerName(conversation.peer);
  const preview = previewFor(conversation, t);
  const unread = conversation.unreadCount > 0;

  const timestamp = conversation.lastMessageAt
    ? new Date(conversation.lastMessageAt).toDateString() === new Date().toDateString()
      ? formatTime(conversation.lastMessageAt)
      : formatShortDate(conversation.lastMessageAt)
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: pressed ? colors.surface : 'transparent',
      })}
    >
      <View>
        <Avatar uri={conversation.peer.avatarUrl} name={name} size={52} />
        {conversation.online ? (
          <View
            style={{
              position: 'absolute',
              right: -1,
              bottom: -1,
              width: 14,
              height: 14,
              borderRadius: radius.full,
              backgroundColor: colors.success,
              borderWidth: 2,
              borderColor: colors.background,
            }}
          />
        ) : null}
      </View>

      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText
            variant="body"
            style={{ fontWeight: unread ? '700' : '600', flexShrink: 1 }}
            numberOfLines={1}
          >
            {name}
          </AppText>
          {conversation.pinned ? (
            <Ionicons name="pin" size={12} color={colors.muted} />
          ) : null}
          {conversation.muted ? (
            <Ionicons name="notifications-off-outline" size={12} color={colors.muted} />
          ) : null}
          <View style={{ flex: 1 }} />
          {timestamp ? (
            <AppText variant="small" color={unread ? colors.accent : colors.muted}>
              {timestamp}
            </AppText>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            variant="caption"
            color={unread ? colors.textSecondary : colors.muted}
            numberOfLines={1}
            style={{ flex: 1, fontWeight: unread ? '600' : '400' }}
          >
            {preview}
          </AppText>
          {unread ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                borderRadius: radius.full,
                paddingHorizontal: 5,
                backgroundColor: colors.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppText variant="small" color={colors.onPrimary}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
