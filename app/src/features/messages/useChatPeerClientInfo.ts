/**
 * Yönetici sohbet görünümü: karşı tarafın kayıtlı cihazı ve uygulama sürümü.
 *
 * `user_client_info` tablosu istemciye kapalıdır; veri `admin_get_chat_client_info`
 * RPC'siyle gelir ve yetki kararı sunucuda `chats.view` izniyle verilir.
 * Uygulamadaki `enabled` bayrağı yalnızca yönetici hesapta isteği başlatmak
 * içindir; yetkisiz çağrı sunucuda reddedilir ve şerit sessizce gizlenir.
 */
import { useEffect, useState } from 'react';
import { adminRpc } from '@/features/admin/api';

export interface ChatClientInfo {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
  updated_at: string | null;
}

interface ChatClientInfoParticipant {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  left_at: string | null;
  client: ChatClientInfo | null;
}

interface ChatClientInfoResponse {
  conversation_id: string;
  participants: ChatClientInfoParticipant[];
}

export type ChatClientInfoStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ChatPeerClientInfoState {
  status: ChatClientInfoStatus;
  client: ChatClientInfo | null;
}

interface FetchResult {
  /** Sonucun ait olduğu sohbet + karşı taraf anahtarı. */
  key: string;
  ok: boolean;
  client: ChatClientInfo | null;
}

export function useChatPeerClientInfo(
  conversationId: string | null,
  enabled: boolean,
  peerId: string | null
): ChatPeerClientInfoState {
  const key = enabled && conversationId && peerId ? `${conversationId}:${peerId}` : null;
  const [result, setResult] = useState<FetchResult | null>(null);

  useEffect(() => {
    if (!key || !conversationId || !peerId) return;
    let active = true;
    adminRpc<ChatClientInfoResponse>('admin_get_chat_client_info', {
      p_conversation_id: conversationId,
    })
      .then((data) => {
        if (!active) return;
        const participants = Array.isArray(data?.participants) ? data.participants : [];
        const match = participants.find((row) => row && row.user_id === peerId && !row.left_at);
        setResult({ key, ok: true, client: match?.client ?? null });
      })
      .catch(() => {
        if (active) setResult({ key, ok: false, client: null });
      });
    return () => {
      active = false;
    };
  }, [conversationId, key, peerId]);

  if (!key) return { status: 'idle', client: null };
  if (!result || result.key !== key) return { status: 'loading', client: null };
  return result.ok
    ? { status: 'ready', client: result.client }
    : { status: 'error', client: null };
}
