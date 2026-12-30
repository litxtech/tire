import type { AdminChatMessage, AdminChatParticipant } from './api';

/**
 * Sohbet Denetimi ekranları için ortak etiket ve ad yardımcıları.
 * Web `admin/src/pages/ChatAudit.tsx` içindeki karşılıklarla aynı dili kullanır.
 */

export const CHAT_KIND_LABELS: Record<string, string> = {
  direct: 'Birebir',
  group: 'Grup',
  agency: 'Ajans',
};

export const CHAT_MESSAGE_KIND_LABELS: Record<string, string> = {
  text: 'Metin',
  image: 'Görsel',
  video: 'Video',
  audio: 'Sesli mesaj',
  file: 'Dosya',
  gift: 'Hediye',
  call: 'Arama',
  location: 'Konum',
  system: 'Sistem',
};

const CHAT_MEMBER_ROLE_LABELS: Record<string, string> = {
  owner: 'Sahip',
  admin: 'Yönetici',
  moderator: 'Moderatör',
  agency_admin: 'Ajans yöneticisi',
  agency_owner: 'Ajans sahibi',
};

export function chatMemberRoleLabel(role: string | null | undefined): string | null {
  if (!role || role === 'member') return null;
  return CHAT_MEMBER_ROLE_LABELS[role] ?? role;
}

export function chatPersonName(p: {
  first_name?: string | null;
  last_name?: string | null;
  username?: string | null;
}): string {
  const full = [p.first_name, p.last_name].filter(Boolean).join(' ').trim();
  return full || p.username || 'Silinmiş kullanıcı';
}

export function chatPersonHandle(p: { username?: string | null }): string {
  return p.username ? `@${p.username}` : '';
}

/** Sohbet başlığı: başlık yoksa katılımcı adları; odak kişi varsa diğer taraf öne çıkar. */
export function chatRoomTitle(
  row: { kind?: string | null; title?: string | null; participants: AdminChatParticipant[] },
  focusUserId?: string | null
): string {
  const title = row.title?.trim();
  if (title) return title;
  const others = row.participants.filter((p) => !focusUserId || p.id !== focusUserId);
  const list = (others.length > 0 ? others : row.participants)
    .map(chatPersonName)
    .filter(Boolean);
  if (list.length > 0) {
    if (list.length <= 2) return list.join(' ↔ ');
    return `${list.slice(0, 3).join(', ')} +${list.length - 3}`;
  }
  if (row.kind === 'direct') return 'Birebir sohbet';
  return 'Sohbet';
}

const CHAT_CALL_STATUS_LABELS: Record<string, string> = {
  completed: 'tamamlandı',
  ended: 'tamamlandı',
  missed: 'cevapsız',
  declined: 'reddedildi',
  rejected: 'reddedildi',
  canceled: 'iptal edildi',
  cancelled: 'iptal edildi',
  failed: 'başarısız',
};

export function chatCallSummary(call: Record<string, unknown> | null): string {
  if (!call) return 'Arama kaydı';
  const status = String(call.status ?? '');
  const label = CHAT_CALL_STATUS_LABELS[status] ?? (status || 'kayıt');
  const duration = Number(call.duration_seconds ?? call.duration ?? 0);
  const seconds = Number.isFinite(duration) && duration > 0 ? ` · ${Math.round(duration)} sn` : '';
  return `Arama kaydı · ${label}${seconds}`;
}

export function chatGiftSummary(gift: Record<string, unknown> | null): string {
  if (!gift) return 'Hediye';
  const name = typeof gift.name === 'string' ? gift.name : null;
  const coins = Number(gift.coins ?? gift.price_coins ?? 0);
  return `Hediye: ${name ?? 'hediye'}${Number.isFinite(coins) && coins > 0 ? ` · ${coins} coin` : ''}`;
}

export function chatMessageSender(m: {
  sender_first_name?: string | null;
  sender_last_name?: string | null;
  sender_username?: string | null;
}): string {
  const full = [m.sender_first_name, m.sender_last_name].filter(Boolean).join(' ').trim();
  if (full) return full;
  return m.sender_username ? `@${m.sender_username}` : 'Silinmiş kullanıcı';
}

/** Mesajın gösterilecek ana metni ve yer tutucu olup olmadığı. */
export function chatMessagePreview(message: AdminChatMessage): { main: string; isPlaceholder: boolean } {
  if (message.deleted_for_all || message.deleted_at) {
    return { main: 'silinmiş mesaj', isPlaceholder: true };
  }
  if (message.kind === 'call' && message.call) {
    return { main: chatCallSummary(message.call), isPlaceholder: false };
  }
  if (message.kind === 'gift' && message.gift) {
    return { main: chatGiftSummary(message.gift), isPlaceholder: false };
  }
  if (message.body) {
    return { main: message.body, isPlaceholder: false };
  }
  return {
    main: `[${CHAT_MESSAGE_KIND_LABELS[message.kind] ?? message.kind}]`,
    isPlaceholder: true,
  };
}
