import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { UserName } from '@/features/nameBadges/components/UserName';
import { SupporterBadge } from '@/features/supporter/components/SupporterBadge';
import { useVipFlags } from '@/features/vip/flagsCache';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { CAPS_PREVIEW_MARKER } from '@/features/stickers/types';
import type { ConversationSummary } from '../types';
import { peerName } from '../utils';

interface ConversationRowProps {
  conversation: ConversationSummary;
  onPress: (conversation: ConversationSummary) => void;
  onLongPress: (conversation: ConversationSummary) => void;
  selectable?: boolean;
  selected?: boolean;
}

function previewFor(
  conversation: ConversationSummary,
  t: (key: TranslationKey) => string
): string {
  // Arama kaydının listedeki özeti her zaman görüntüleyenin dilinde olur;
  // eski istemciler için saklanan yedek metin burada kullanılmaz.
  if (conversation.lastMessageKind === 'call') return t('messages.callRecord');
  const rawPreview = conversation.lastMessagePreview?.trim() ?? '';
  // Caps mesajı: sunucu özet yerine işaret yazar; kullanıcıya kendi dilinde
  // "sana caps gönderdi" denir.
  if (rawPreview === CAPS_PREVIEW_MARKER) return t('messages.previewCaps');
  if (rawPreview && rawPreview !== `[${conversation.lastMessageKind ?? ''}]`) return rawPreview;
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
    case 'gift':
      return t('messages.previewGift');
    default:
      return conversation.kind === 'direct' ? '' : t('rooms.noMessagesYet');
  }
}

export const ConversationRow = memo(function ConversationRow({
  conversation,
  onPress,
  onLongPress,
  selectable = false,
  selected = false,
}: ConversationRowProps) {
  const { t, formatTime, formatShortDate } = useI18n();
  const vip = useVipFlags(conversation.peer.id);
  // Oda satırlarında `peer` odanın kendisiyle eşlenmiş gösterim nesnesidir;
  // kişiye özgü hiçbir gösterge (VIP, çevrimiçi, fiyat) oda için çizilmez.
  const room = conversation.room;
  const isRoom = conversation.kind !== 'direct';
  const name = (isRoom ? room?.title : null) || peerName(conversation.peer);
  const preview = previewFor(conversation, t);
  const unread = conversation.unreadCount > 0;

  const stamp = conversation.lastMessageAt ?? room?.createdAt ?? null;
  const timestamp = stamp
    ? new Date(stamp).toDateString() === new Date().toDateString()
      ? formatTime(stamp)
      : formatShortDate(stamp)
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={selectable ? { selected } : undefined}
      onPress={() => onPress(conversation)}
      onLongPress={() => onLongPress(conversation)}
      delayLongPress={300}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xs,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: selected ? colors.surface : pressed ? colors.surface : 'transparent',
      })}
    >
      <View>
        <Avatar
          uri={isRoom ? room?.avatarUrl ?? room?.agencyLogoUrl ?? null : conversation.peer.avatarUrl}
          name={name}
          size={52}
          userId={isRoom ? null : conversation.peer.id}
        />
        {selectable ? (
          <View
            style={{
              position: 'absolute',
              right: -3,
              bottom: -3,
              borderRadius: radius.full,
              backgroundColor: colors.background,
            }}
          >
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={21}
              color={selected ? colors.accent : colors.muted}
            />
          </View>
        ) : !isRoom && conversation.online ? (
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
          <UserName
            name={name}
            userId={isRoom ? null : conversation.peer.id}
            surface="message"
            badgeSize="sm"
            variant="body"
            numberOfLines={1}
            gap={4}
            style={{ fontWeight: unread ? '700' : '600', flexShrink: 1 }}
            rowStyle={{ flexShrink: 1, minWidth: 0 }}
            trailing={
              <>
                {isRoom ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Ionicons name="people-outline" size={12} color={colors.muted} />
                    <AppText variant="small" color={colors.muted}>
                      {room?.memberCount ?? 0}
                    </AppText>
                  </View>
                ) : conversation.peer.identityVerified ? (
                  <VerifiedBadge size={13} gender={conversation.peer.identityGender} />
                ) : null}
                {!isRoom && conversation.peer.supporterTier ? (
                  <SupporterBadge tier={conversation.peer.supporterTier} size="xs" iconOnly />
                ) : null}
                {!isRoom && vip.showBadge ? <VipBadge size="xs" /> : null}
                {isRoom && room?.kind === 'agency' ? (
                  <Ionicons name="ribbon-outline" size={12} color={colors.accent} />
                ) : null}
              </>
            }
          />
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
          {conversation.lastMessageStatus ? (
            <Ionicons
              name={conversation.lastMessageStatus === 'sent' ? 'checkmark' : 'checkmark-done'}
              size={conversation.lastMessageStatus === 'read' ? 15 : 14}
              color={conversation.lastMessageStatus === 'read' ? colors.readTick : colors.muted}
            />
          ) : null}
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
});
