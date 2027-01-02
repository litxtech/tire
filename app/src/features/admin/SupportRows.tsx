import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, radius, spacing } from '@/constants/theme';
import { ImpersonateIconButton } from '@/features/impersonation/ImpersonateIconButton';
import type { SupportInboxRow } from './api';
import { fmtNumber, fmtRelative } from './format';
import { ticketCategory, ticketStatus } from './labels';
import {
  SUPPORT_CHANNELS,
  channelColor,
  channelSoft,
  type SupportChannelKey,
} from './supportChannels';
import { StatusBadge } from './ui';

function rowName(row: SupportInboxRow): string {
  return (
    [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—'
  );
}

const rowPressStyle = ({ pressed }: { pressed: boolean }) => ({
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: spacing.md,
  paddingVertical: spacing.md,
  borderBottomWidth: 1,
  borderBottomColor: colors.border,
  backgroundColor: pressed ? colors.surface : 'transparent',
});

function RowAvatar({ row, online }: { row: SupportInboxRow; online?: boolean }) {
  const name = rowName(row);
  return (
    <View>
      <Avatar uri={row.avatar_url} name={name} userId={row.user_id} size={52} />
      {online && row.is_online ? (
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
  );
}

/**
 * Kanal şeridi: ekranın hangi kanalda olduğunu ve o kanalda yanıtın ne anlama
 * geldiğini tek bakışta söyler. Renk, simge ve ad kanal başına sabittir.
 */
export function SupportChannelBanner({ channel }: { channel: SupportChannelKey }) {
  const meta = SUPPORT_CHANNELS[channel];
  const accent = channelColor(channel);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.md,
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.md,
      }}
    >
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: radius.full,
          backgroundColor: channelSoft(channel),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={meta.icon} size={19} color={accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color={accent} style={{ fontWeight: '700' }}>
          {meta.label}
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {meta.description}
        </AppText>
      </View>
    </View>
  );
}

/**
 * @sigo sohbeti satırı: kim yazdı, ne zaman, kaç okunmamış var. Talep
 * satırından ayırt edilebilmesi için durum/kategori gibi talep alanları yoktur.
 */
export function OfficialChatRow({
  row,
  onOpen,
  onImpersonate,
  badgeLabel,
}: {
  row: SupportInboxRow;
  onOpen: () => void;
  onImpersonate?: () => void;
  /** Satırın türünü belirten kısa etiket (örn. "Destek"). */
  badgeLabel?: string;
}) {
  const name = rowName(row);
  const unread = row.unread_count > 0;
  const bold = unread || row.waiting;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} ${badgeLabel ?? 'Sigo sohbeti'}`}
      onPress={onOpen}
      style={rowPressStyle}
    >
      <RowAvatar row={row} online />
      {onImpersonate ? <ImpersonateIconButton onPress={onImpersonate} /> : null}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText
            variant="body"
            numberOfLines={1}
            style={{ fontWeight: bold ? '700' : '600', flexShrink: 1 }}
          >
            {name}
          </AppText>
          {badgeLabel ? <StatusBadge label={badgeLabel} tone="accent" /> : null}
          {row.is_vip ? <StatusBadge label="VIP" tone="accent" /> : null}
          <View style={{ flex: 1 }} />
          <AppText variant="small" color={unread ? colors.accent : colors.muted}>
            {fmtRelative(row.last_inbound_at ?? row.last_message_at)}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText
            variant="caption"
            color={unread ? colors.textSecondary : colors.muted}
            numberOfLines={1}
            style={{ flex: 1, fontWeight: unread ? '600' : '400' }}
          >
            {row.last_preview || '—'}
          </AppText>
          {unread ? <StatusBadge label={fmtNumber(row.unread_count)} tone="danger" /> : null}
        </View>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}
        >
          {row.waiting ? (
            <StatusBadge label="yanıt bekliyor" tone="warning" />
          ) : row.inbound_count > 0 ? (
            <StatusBadge label="yanıtlandı" tone="success" />
          ) : (
            <StatusBadge label="kullanıcı yazmadı" tone="neutral" />
          )}
          {row.inbound_count > 0 ? (
            <StatusBadge label={`${fmtNumber(row.inbound_count)} mesaj`} tone="accent" />
          ) : null}
          <AppText variant="small" color={colors.muted}>
            @{row.username ?? '—'}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

/**
 * Destek talebi satırı: başlık = talep konusu; altında durum, kategori,
 * cevap bekliyor/öncelikli ve atanan yönetici görünür.
 */
export function TicketRow({
  row,
  onOpen,
  onImpersonate,
  badgeLabel,
}: {
  row: SupportInboxRow;
  onOpen: () => void;
  onImpersonate?: () => void;
  /** Satırın türünü belirten kısa etiket (örn. "Destek"). */
  badgeLabel?: string;
}) {
  const name = rowName(row);
  const status = ticketStatus(row.ticket_status);
  const category = ticketCategory(row.category);
  const bold = row.waiting || row.ticket_status === 'open';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name} ${badgeLabel ?? 'destek talebi'}`}
      onPress={onOpen}
      style={rowPressStyle}
    >
      <RowAvatar row={row} />
      {onImpersonate ? <ImpersonateIconButton onPress={onImpersonate} /> : null}
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {badgeLabel ? <StatusBadge label={badgeLabel} tone="accent" /> : null}
          <AppText
            variant="body"
            numberOfLines={1}
            style={{ fontWeight: bold ? '700' : '600', flexShrink: 1 }}
          >
            {row.subject || 'Destek'}
          </AppText>
          {row.is_vip ? <StatusBadge label="VIP" tone="accent" /> : null}
          <View style={{ flex: 1 }} />
          <AppText variant="small" color={row.waiting ? colors.accent : colors.muted}>
            {fmtRelative(row.last_inbound_at ?? row.last_message_at)}
          </AppText>
        </View>
        <AppText
          variant="caption"
          color={row.waiting ? colors.textSecondary : colors.muted}
          numberOfLines={1}
          style={{ fontWeight: row.waiting ? '600' : '400' }}
        >
          {row.last_preview || '—'}
        </AppText>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}
        >
          <StatusBadge label={status.label} tone={status.tone} />
          <StatusBadge label={category.label} tone={category.tone} />
          {row.waiting ? <StatusBadge label="cevap bekliyor" tone="warning" /> : null}
          {row.priority ? <StatusBadge label="öncelikli" tone="warning" /> : null}
        </View>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' }}
        >
          <AppText variant="small" color={colors.muted}>
            @{row.username ?? '—'} · {name}
          </AppText>
          <AppText variant="small" color={colors.muted}>
            {row.assigned_username ? `· @${row.assigned_username} atandı` : '· atanmadı'}
          </AppText>
          {row.inbound_count > 0 ? (
            <AppText variant="small" color={colors.muted}>
              · {fmtNumber(row.inbound_count)} kullanıcı mesajı
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}
