import { Ionicons } from '@expo/vector-icons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { sellerPeerName, type SellerInboxEntry } from '../team';

interface FastcoinInboxRowProps {
  entry: SellerInboxEntry;
  onPress: (entry: SellerInboxEntry) => void;
  /** Satıcı rozeti her satırda gösterilsin mi (birden çok satıcı / karma liste). */
  showSeller?: boolean;
  /** Listenin son satırıysa alt ayırıcı çizilmez. */
  last?: boolean;
  /** Satıcı adı yerine gösterilecek tür etiketi (örn. "Fastcoin"). */
  badgeLabel?: string;
}

function previewFor(
  entry: SellerInboxEntry,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string
): string {
  const raw = entry.lastPreview?.trim() ?? '';
  return raw || t('fastcoin.team.emptyPreview');
}

/**
 * Mesajlar sekmesindeki Fastcoin gelen kutusu satırı: satıcı hesabına yazan
 * kullanıcı, son mesaj özeti, okunmamış sayısı ve bekleyen/açık sipariş işareti.
 */
export const FastcoinInboxRow = memo(function FastcoinInboxRow({
  entry,
  onPress,
  showSeller = false,
  last = false,
  badgeLabel,
}: FastcoinInboxRowProps) {
  const { t, formatTime, formatShortDate } = useI18n();
  const name = sellerPeerName(entry) || (entry.username ? `@${entry.username}` : '—');
  const unread = entry.unreadCount > 0;
  const preview = previewFor(entry, t);
  const stamp = entry.lastMessageAt ?? entry.lastInboundAt;
  const timestamp = stamp
    ? new Date(stamp).toDateString() === new Date().toDateString()
      ? formatTime(stamp)
      : formatShortDate(stamp)
    : '';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}${badgeLabel || entry.sellerName ? ` · ${badgeLabel || entry.sellerName}` : ''}${unread ? ` · ${t('fastcoin.team.unreadCount', { count: entry.unreadCount })}` : ''}`}
      onPress={() => onPress(entry)}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.xs,
        borderBottomWidth: last ? 0 : StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <View>
        <Avatar
          uri={entry.avatarUrl}
          name={name}
          size={50}
          userId={entry.peerUserId}
        />
        {entry.isOnline ? (
          <View
            style={{
              position: 'absolute',
              right: 1,
              bottom: 1,
              width: 12,
              height: 12,
              borderRadius: 6,
              backgroundColor: colors.success,
              borderWidth: 2,
              borderColor: colors.background,
            }}
          />
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontSize: 15,
              fontWeight: unread ? '700' : '600',
              color: colors.text,
            }}
          >
            {name}
          </AppText>
          {badgeLabel || showSeller ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 1.5,
                borderRadius: radius.full,
                backgroundColor: colors.accentSoft,
              }}
            >
              <Ionicons name="flash" size={10} color={colors.accent} />
              <AppText style={{ fontSize: 10.5, fontWeight: '700', color: colors.accent }}>
                {badgeLabel ?? entry.sellerName}
              </AppText>
            </View>
          ) : null}
          <View style={{ flex: 1 }} />
          {timestamp ? (
            <AppText
              variant="small"
              color={unread ? colors.accent : colors.muted}
              style={{ fontSize: 11, fontWeight: unread ? '700' : '400' }}
            >
              {timestamp}
            </AppText>
          ) : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <AppText
            numberOfLines={1}
            style={{
              flex: 1,
              fontSize: 13,
              color: unread ? colors.text : colors.textSecondary,
              fontWeight: unread ? '600' : '400',
            }}
          >
            {preview}
          </AppText>
          {entry.waiting ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 6,
                paddingVertical: 1.5,
                borderRadius: radius.full,
                backgroundColor: colors.warningSoft,
              }}
            >
              <Ionicons name="time-outline" size={10} color={colors.warning} />
              <AppText style={{ fontSize: 10, fontWeight: '700', color: colors.warning }}>
                {t('fastcoin.team.badgeWaiting')}
              </AppText>
            </View>
          ) : null}
          {entry.openOrders > 0 ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 2,
                paddingHorizontal: 6,
                paddingVertical: 1.5,
                borderRadius: radius.full,
                backgroundColor: colors.coinSoft,
              }}
            >
              <Ionicons name="cart-outline" size={10} color={colors.coin} />
              <AppText style={{ fontSize: 10, fontWeight: '700', color: colors.coin }}>
                {entry.openOrders}
              </AppText>
            </View>
          ) : null}
          {unread ? (
            <View
              style={{
                minWidth: 20,
                height: 20,
                paddingHorizontal: 6,
                borderRadius: 10,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.accent,
              }}
            >
              <AppText style={{ fontSize: 11, fontWeight: '800', color: colors.onPrimary }}>
                {entry.unreadCount > 99 ? '99+' : entry.unreadCount}
              </AppText>
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
});
