import { mediaApiFetch } from '@/services/apiClient';

export interface LiveKitToken {
  token: string;
  url: string;
  identity: string;
  room: string;
}

/**
 * Token yalnızca sunucuda doğrulanmış, kabul edilmiş bir çağrı için üretilir.
 * LiveKit API anahtarı/secret istemcide bulunmaz.
 */
export function fetchLivekitToken(callId: string): Promise<LiveKitToken> {
  return mediaApiFetch<LiveKitToken>('/livekit/token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId }),
  });
}

export function checkLivekitStatus(): Promise<{ ok: boolean }> {
  return mediaApiFetch<{ ok: boolean }>('/livekit/status');
}

/**
 * Yönetici canlı denetim gözlemcisi token'ı: yalnızca abone olabilen, yayın
 * yapamayan kısa ömürlü gözlemci kimliği. Sunucu rol/yetki ve denetim kaydını
 * doğrular.
 */
export function fetchAdminLiveToken(callId: string): Promise<LiveKitToken> {
  return mediaApiFetch<LiveKitToken>('/livekit/admin-token', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId }),
  });
}
