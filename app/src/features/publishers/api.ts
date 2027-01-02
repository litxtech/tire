import { adminRpc } from '@/features/admin/api';
import type { UserCallsResponse } from '@/features/admin/callRecordings';
import type {
  AdminChatSendResult,
  PersonSocialResponse,
  PublisherGroupMembersResponse,
} from './types';

/** Sigo Yayıncılar grubunun üyeleri + yönetici canlı özeti. */
export function adminPublishersGroupMembers(
  conversationId?: string | null
): Promise<PublisherGroupMembersResponse> {
  return adminRpc<PublisherGroupMembersResponse>('admin_publishers_group_members', {
    p_conversation_id: conversationId ?? null,
  });
}

/** Kişi kartının sosyal/oturum bölümü (engeller, arkadaşlar, itibar, cihaz, oturumlar). */
export function adminPersonSocial(userId: string): Promise<PersonSocialResponse> {
  return adminRpc<PersonSocialResponse>('admin_person_social', {
    p_user_id: userId,
  });
}

/** Yöneticinin herhangi bir sohbete kendi hesabından metin mesajı yazması. */
export function adminChatSendMessage(
  conversationId: string,
  clientId: string,
  body: string
): Promise<AdminChatSendResult> {
  return adminRpc<AdminChatSendResult>('admin_chat_send_message', {
    p_conversation_id: conversationId,
    p_client_id: clientId,
    p_body: body,
  });
}

/** Kişinin görüşme kayıtları (`calls.recordings.manage` gerekir). */
export function adminPersonCallRecordings(
  userId: string,
  limit = 20
): Promise<UserCallsResponse> {
  return adminRpc<UserCallsResponse>('admin_list_user_call_recordings', {
    p_user_id: userId,
    p_limit: limit,
    p_offset: 0,
  });
}
