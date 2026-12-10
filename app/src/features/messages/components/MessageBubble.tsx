import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { GeoPoint } from '@/features/maps/types';
import { staticMapUrl } from '@/features/maps/api';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import type { ChatMessage, MessageKind } from '../types';

interface MessageBubbleProps {
  message: ChatMessage;
  isOwn: boolean;
  viewerId: string | null;
  replyTo: ChatMessage | null;
  translation: string | null;
  translating: boolean;
  onLongPress: (message: ChatMessage) => void;
  onRetry: (message: ChatMessage) => void;
  onOpenLocation?: (point: GeoPoint, label: string | null) => void;
}

const KIND_ICONS: Partial<Record<MessageKind, 'image-outline' | 'videocam-outline' | 'mic-outline' | 'document-outline'>> = {
  image: 'image-outline',
  video: 'videocam-outline',
  audio: 'mic-outline',
  file: 'document-outline',
};

function kindKey(kind: MessageKind): TranslationKey {
  if (kind === 'image') return 'messages.previewPhoto';
  if (kind === 'video') return 'messages.previewVideo';
  if (kind === 'audio') return 'messages.previewVoice';
  if (kind === 'location') return 'messages.previewLocation';
  return 'messages.previewFile';
}

function StatusIcon({ status }: { status: ChatMessage['status'] }) {
  if (status === 'queued' || status === 'sending') {
    return <Ionicons name="time-outline" size={12} color={colors.accentSoft} />;
  }
  if (status === 'failed') {
    return <Ionicons name="alert-circle" size={13} color={colors.danger} />;
  }
  if (status === 'read') {
    return <Ionicons name="checkmark-done" size={13} color={colors.onPrimary} />;
  }
  if (status === 'delivered') {
    return <Ionicons name="checkmark-done" size={13} color={colors.accentSoft} />;
  }
  return <Ionicons name="checkmark" size={13} color={colors.accentSoft} />;
}

export function MessageBubble({
  message,
  isOwn,
  viewerId,
  replyTo,
  translation,
  translating,
  onLongPress,
  onRetry,
  onOpenLocation,
}: MessageBubbleProps) {
  const { t, formatTime } = useI18n();
  const deleted = message.deletedForAll || Boolean(message.deletedAt);
  const attachment = message.attachments[0];
  const isImage = attachment?.kind === 'image';
  const location = attachment?.kind === 'location' ? attachment.metadata : null;
  const imageWidth = 220;
  const imageHeight =
    attachment?.width && attachment?.height
      ? Math.min(300, Math.max(120, Math.round((imageWidth * attachment.height) / attachment.width)))
      : 200;
  const mapImage =
    location && !deleted
      ? staticMapUrl(location, imageWidth, 130)
      : null;

  const reactions = message.reactions.reduce<Record<string, number>>((acc, reaction) => {
    acc[reaction.emoji] = (acc[reaction.emoji] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <View style={{ alignItems: isOwn ? 'flex-end' : 'flex-start', marginTop: spacing.sm }}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('messages.actions')}
        onPress={
          location
            ? () => onOpenLocation?.({ latitude: location.latitude, longitude: location.longitude }, location.label)
            : undefined
        }
        onLongPress={() => onLongPress(message)}
        delayLongPress={280}
        style={{
          maxWidth: '82%',
          borderRadius: radius.md,
          borderBottomRightRadius: isOwn ? 4 : radius.md,
          borderBottomLeftRadius: isOwn ? radius.md : 4,
          backgroundColor: isOwn ? colors.accent : colors.surface,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: 4,
        }}
      >
        {replyTo ? (
          <View
            style={{
              borderLeftWidth: 2,
              borderLeftColor: isOwn ? colors.onPrimary : colors.accent,
              paddingLeft: spacing.sm,
              opacity: 0.9,
            }}
          >
            <AppText variant="small" color={isOwn ? colors.onPrimary : colors.accent}>
              {replyTo.senderId === viewerId
                ? t('messages.you')
                : replyTo.sender.firstName || replyTo.sender.username}
            </AppText>
            <AppText
              variant="caption"
              color={isOwn ? colors.accentSoft : colors.textSecondary}
              numberOfLines={2}
            >
              {replyTo.deletedForAll
                ? t('messages.messageDeleted')
                : replyTo.body || t(kindKey(replyTo.kind))}
            </AppText>
          </View>
        ) : null}

        {!deleted && isImage && attachment ? (
          <Image
            source={{ uri: attachment.url }}
            style={{
              width: imageWidth,
              height: imageHeight,
              borderRadius: radius.sm,
              backgroundColor: colors.surfaceStrong,
            }}
            contentFit="cover"
            transition={120}
            accessibilityLabel={t('messages.previewPhoto')}
          />
        ) : null}

        {!deleted && location ? (
          <View style={{ gap: 6 }}>
            {mapImage ? (
              <Image
                source={{ uri: mapImage }}
                style={{
                  width: imageWidth,
                  height: 130,
                  borderRadius: radius.sm,
                  backgroundColor: colors.surfaceStrong,
                }}
                contentFit="cover"
                transition={120}
                accessibilityLabel={t('messages.previewLocation')}
              />
            ) : (
              <View
                style={{
                  width: imageWidth,
                  height: 130,
                  borderRadius: radius.sm,
                  backgroundColor: isOwn ? colors.accentSoft : colors.surfaceStrong,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="map-outline" size={30} color={colors.muted} />
              </View>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons
                name="location"
                size={14}
                color={isOwn ? colors.onPrimary : colors.accent}
              />
              <AppText
                variant="caption"
                color={isOwn ? colors.onPrimary : colors.text}
                numberOfLines={2}
                style={{ flexShrink: 1 }}
              >
                {location.label || t('messages.previewLocation')}
              </AppText>
            </View>
          </View>
        ) : null}

        {!deleted && !isImage && !location && attachment ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            <Ionicons
              name={KIND_ICONS[attachment.kind] ?? 'document-outline'}
              size={18}
              color={isOwn ? colors.onPrimary : colors.accent}
            />
            <AppText variant="body" color={isOwn ? colors.onPrimary : colors.text} numberOfLines={1}>
              {attachment.fileName || t(kindKey(attachment.kind))}
            </AppText>
          </View>
        ) : null}

        {deleted ? (
          <AppText
            variant="body"
            color={isOwn ? colors.accentSoft : colors.muted}
            style={{ fontStyle: 'italic' }}
          >
            {t('messages.deletedForEveryone')}
          </AppText>
        ) : message.body ? (
          <AppText variant="body" color={isOwn ? colors.onPrimary : colors.text}>
            {message.body}
          </AppText>
        ) : !attachment ? (
          <AppText variant="body" color={isOwn ? colors.accentSoft : colors.muted}>
            {t(kindKey(message.kind))}
          </AppText>
        ) : null}

        {!deleted && (translation || translating) ? (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: isOwn ? colors.accentSoft : colors.border,
              paddingTop: 4,
              gap: 2,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons
                name="language-outline"
                size={11}
                color={isOwn ? colors.accentSoft : colors.muted}
              />
              <AppText variant="small" color={isOwn ? colors.accentSoft : colors.muted}>
                {t('messages.translation')}
              </AppText>
            </View>
            {translation ? (
              <AppText variant="body" color={isOwn ? colors.onPrimary : colors.text}>
                {translation}
              </AppText>
            ) : (
              <AppText variant="caption" color={isOwn ? colors.accentSoft : colors.muted}>
                {t('messages.translating')}
              </AppText>
            )}
          </View>
        ) : null}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: 'flex-end',
            gap: 4,
          }}
        >
          {message.editedAt && !deleted ? (
            <AppText variant="small" color={isOwn ? colors.accentSoft : colors.muted}>
              {t('messages.edited')}
            </AppText>
          ) : null}
          <AppText variant="small" color={isOwn ? colors.accentSoft : colors.muted}>
            {formatTime(message.createdAt)}
          </AppText>
          {isOwn ? <StatusIcon status={message.status} /> : null}
        </View>
      </Pressable>

      {Object.keys(reactions).length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,
            marginTop: 3,
            justifyContent: isOwn ? 'flex-end' : 'flex-start',
          }}
        >
          {Object.entries(reactions).map(([emoji, count]) => (
            <View
              key={emoji}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                backgroundColor: colors.surfaceStrong,
                borderRadius: radius.full,
                paddingHorizontal: spacing.sm,
                paddingVertical: 1,
              }}
            >
              <AppText variant="small">{emoji}</AppText>
              {count > 1 ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {count}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {isOwn && message.status === 'failed' ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onRetry(message)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 }}
        >
          <Ionicons name="refresh" size={12} color={colors.danger} />
          <AppText variant="small" color={colors.danger}>
            {t('messages.retry')}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
