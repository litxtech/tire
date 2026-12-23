import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import {
  GIFT_BY_ID,
  GIFT_IMAGES,
  GIFT_NAME_KEYS,
  GIFT_RARITY_COLORS,
} from '@/features/gifts/catalog';
import type { GiftId } from '@/features/gifts/types';
import type { GeoPoint } from '@/features/maps/types';
import { staticMapUrl } from '@/features/maps/api';
import type { TranslationKey } from '@/i18n';
import { formatNumberValue } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import type { ChatMessage, GiftMessageInfo, MessageAttachment, MessageKind } from '../types';
import { formatMediaDuration } from '../utils';
import { MediaGroupGrid } from './MediaGroupGrid';
import { VideoFrame } from './VideoFrame';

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
  onOpenVideo?: (url: string) => void;
  onOpenImage?: (url: string) => void;
  /** Birden fazla fotoğraf/videodan oluşan mesaj grubunu açar. */
  onOpenMedia?: (attachments: MessageAttachment[], index: number) => void;
  selectable?: boolean;
  selected?: boolean;
  onToggleSelect?: (message: ChatMessage) => void;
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
  if (kind === 'gift') return 'messages.previewGift';
  return 'messages.previewFile';
}

function giftDisplayName(
  gift: GiftMessageInfo,
  t: (key: TranslationKey) => string
): string {
  const definition = GIFT_BY_ID[gift.giftId];
  return definition ? t(GIFT_NAME_KEYS[definition.id]) : t('messages.previewGift');
}

function StatusIcon({ status, frameless }: { status: ChatMessage['status']; frameless?: boolean }) {
  const soft = frameless ? colors.muted : colors.accentSoft;
  if (status === 'queued' || status === 'sending') {
    return <Ionicons name="time-outline" size={12} color={soft} />;
  }
  if (status === 'failed') {
    return <Ionicons name="alert-circle" size={13} color={colors.danger} />;
  }
  if (status === 'read') {
    return (
      <Ionicons
        name="checkmark-done"
        size={13}
        color={frameless ? colors.accent : colors.onPrimary}
      />
    );
  }
  if (status === 'delivered') {
    return <Ionicons name="checkmark-done" size={13} color={soft} />;
  }
  return <Ionicons name="checkmark" size={13} color={soft} />;
}

function VideoPreview({
  url,
  width,
  height,
  duration,
  accessibilityLabel,
}: {
  url: string;
  width: number;
  height: number;
  duration: string | null;
  accessibilityLabel: string;
}) {
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius.sm,
        overflow: 'hidden',
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <VideoFrame url={url} width={width} height={height} accessibilityLabel={accessibilityLabel} />
      <View
        style={{
          position: 'absolute',
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: 'rgba(0,0,0,0.32)',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />
      </View>
      {duration ? (
        <View
          style={{
            position: 'absolute',
            right: 8,
            bottom: 8,
            borderRadius: radius.full,
            paddingHorizontal: 8,
            paddingVertical: 2,
            backgroundColor: 'rgba(0,0,0,0.55)',
          }}
        >
          <AppText variant="small" color="#fff">
            {duration}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

export const MessageBubble = memo(function MessageBubble({
  message,
  isOwn,
  viewerId,
  replyTo,
  translation,
  translating,
  onLongPress,
  onRetry,
  onOpenLocation,
  onOpenVideo,
  onOpenImage,
  onOpenMedia,
  selectable = false,
  selected = false,
  onToggleSelect,
}: MessageBubbleProps) {
  const { t, formatTime, locale } = useI18n();
  const deleted = message.deletedForAll || Boolean(message.deletedAt);
  const attachment = message.attachments[0];
  const mediaAttachments = deleted
    ? []
    : message.attachments.filter(
        (entry) => entry.kind === 'image' || entry.kind === 'video'
      );
  const isMediaGroup = mediaAttachments.length > 1;
  const gift = deleted ? null : message.gift;
  const giftDefinition = gift ? GIFT_BY_ID[gift.giftId] : null;
  const giftImage = giftDefinition ? GIFT_IMAGES[giftDefinition.id as GiftId] : null;
  const giftColor = GIFT_RARITY_COLORS[giftDefinition?.rarity ?? gift?.rarity ?? 'mini'];
  const isImage = !isMediaGroup && attachment?.kind === 'image';
  const isVideo = !isMediaGroup && attachment?.kind === 'video';
  const location = attachment?.kind === 'location' ? attachment.metadata : null;
  // Fotoğraf/video mesajlarında renkli balon çerçevesi gösterilmez; medya
  // doğrudan sohbet zemininde, şeffaf arka planla görünür.
  const frameless = !deleted && (isMediaGroup || isImage || isVideo);
  const imageWidth = 220;
  const imageHeight =
    attachment?.width && attachment?.height
      ? Math.min(300, Math.max(120, Math.round((imageWidth * attachment.height) / attachment.width)))
      : 200;
  const videoDuration =
    isVideo && attachment?.durationMs ? formatMediaDuration(attachment.durationMs) : null;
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
        accessibilityLabel={
          selectable || deleted
            ? undefined
            : isVideo
              ? t('messages.playVideo')
              : isImage
                ? t('profile.avatar.view')
                : isMediaGroup
                  ? t('messages.mediaSelectedCount', { count: mediaAttachments.length })
                  : undefined
        }
        onPress={
          selectable
            ? () => onToggleSelect?.(message)
            : deleted
              ? undefined
              : location
                ? () =>
                    onOpenLocation?.(
                      { latitude: location.latitude, longitude: location.longitude },
                      location.label
                    )
                : isMediaGroup
                  ? undefined
                  : isVideo && attachment
                    ? () => onOpenVideo?.(attachment.url)
                    : isImage && attachment
                      ? () => onOpenImage?.(attachment.url)
                      : undefined
        }
        onLongPress={() => onLongPress(message)}
        delayLongPress={280}
        style={{
          maxWidth: '82%',
          borderRadius: radius.md,
          borderBottomRightRadius: isOwn ? 4 : radius.md,
          borderBottomLeftRadius: isOwn ? radius.md : 4,
          backgroundColor: frameless ? 'transparent' : isOwn ? colors.accent : colors.surface,
          paddingHorizontal: frameless ? 0 : spacing.md,
          paddingVertical: frameless ? 0 : spacing.sm,
          gap: 4,
          borderWidth: selectable ? 2 : 0,
          borderColor: selected ? colors.accent : 'transparent',
          opacity: selectable && !selected ? 0.72 : 1,
        }}
      >
        {replyTo ? (
          <View
            style={{
              borderLeftWidth: 2,
              borderLeftColor: frameless ? colors.accent : isOwn ? colors.onPrimary : colors.accent,
              paddingLeft: spacing.sm,
              opacity: 0.9,
            }}
          >
            <AppText
              variant="small"
              color={frameless ? colors.accent : isOwn ? colors.onPrimary : colors.accent}
            >
              {replyTo.senderId === viewerId
                ? t('messages.you')
                : replyTo.sender.firstName || replyTo.sender.username}
            </AppText>
            <AppText
              variant="caption"
              color={frameless ? colors.textSecondary : isOwn ? colors.accentSoft : colors.textSecondary}
              numberOfLines={2}
            >
              {replyTo.deletedForAll
                ? t('messages.messageDeleted')
                : replyTo.body ||
                  (replyTo.gift
                    ? giftDisplayName(replyTo.gift, t)
                    : t(kindKey(replyTo.kind)))}
            </AppText>
          </View>
        ) : null}

        {!deleted && isMediaGroup ? (
          <MediaGroupGrid
            attachments={mediaAttachments}
            onOpen={(index) => onOpenMedia?.(mediaAttachments, index)}
          />
        ) : null}

        {!deleted && isImage && attachment ? (
          <Image
            source={{ uri: attachment.url }}
            style={{
              width: imageWidth,
              height: imageHeight,
              borderRadius: radius.sm,
            }}
            contentFit="cover"
            transition={120}
            accessibilityLabel={t('messages.previewPhoto')}
          />
        ) : null}

        {!deleted && isVideo && attachment ? (
          <VideoPreview
            url={attachment.url}
            width={imageWidth}
            height={imageHeight}
            duration={videoDuration}
            accessibilityLabel={t('messages.previewVideo')}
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

        {!deleted && gift ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              padding: 8,
              borderRadius: radius.sm,
              borderWidth: 1,
              borderColor: `${giftColor.main}55`,
              backgroundColor: isOwn ? 'rgba(255,255,255,0.14)' : colors.surfaceStrong,
            }}
          >
            {giftImage ? (
              <Image
                source={giftImage}
                style={{ width: 44, height: 44 }}
                contentFit="contain"
                accessibilityLabel={giftDisplayName(gift, t)}
              />
            ) : (
              <Ionicons name="gift" size={30} color={giftColor.main} />
            )}
            <View style={{ flexShrink: 1, gap: 3 }}>
              <AppText
                variant="body"
                color={isOwn ? colors.onPrimary : colors.text}
                numberOfLines={1}
                style={{ fontWeight: '700' }}
              >
                {giftDisplayName(gift, t)}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 5,
                    backgroundColor: '#FFC94A',
                  }}
                />
                <AppText
                  variant="small"
                  color={isOwn ? colors.accentSoft : colors.textSecondary}
                >
                  {formatNumberValue(gift.totalCoins, locale)}
                </AppText>
                {gift.quantity > 1 ? (
                  <AppText variant="small" color={isOwn ? colors.accentSoft : colors.muted}>
                    ×{gift.quantity}
                  </AppText>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}

        {!deleted && !isImage && !isVideo && !location && attachment ? (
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
          <AppText variant="body" color={frameless ? colors.text : isOwn ? colors.onPrimary : colors.text}>
            {message.body}
          </AppText>
        ) : !attachment && !gift ? (
          <AppText variant="body" color={isOwn ? colors.accentSoft : colors.muted}>
            {t(kindKey(message.kind))}
          </AppText>
        ) : null}

        {!deleted && (translation || translating) ? (
          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: frameless ? colors.border : isOwn ? colors.accentSoft : colors.border,
              paddingTop: 4,
              gap: 2,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons
                name="language-outline"
                size={11}
                color={frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted}
              />
              <AppText
                variant="small"
                color={frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted}
              >
                {t('messages.translation')}
              </AppText>
            </View>
            {translation ? (
              <AppText variant="body" color={frameless ? colors.text : isOwn ? colors.onPrimary : colors.text}>
                {translation}
              </AppText>
            ) : (
              <AppText
                variant="caption"
                color={frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted}
              >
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
          {selectable ? (
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={15}
              color={isOwn ? colors.onPrimary : colors.accent}
            />
          ) : null}
          {message.editedAt && !deleted ? (
            <AppText variant="small" color={frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted}>
              {t('messages.edited')}
            </AppText>
          ) : null}
          <AppText variant="small" color={frameless ? colors.muted : isOwn ? colors.accentSoft : colors.muted}>
            {formatTime(message.createdAt)}
          </AppText>
          {isOwn ? <StatusIcon status={message.status} frameless={frameless} /> : null}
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
});
