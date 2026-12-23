import { supabase } from './supabase';
import { AI_API_URL } from './ai';

export interface AdminLiveToken {
  token: string;
  url: string;
  identity: string;
  room: string;
}

export class LiveCallError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = 'LiveCallError';
  }
}

export async function fetchAdminLiveToken(callId: string): Promise<AdminLiveToken> {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) throw new LiveCallError('not_authenticated', 401);

  let res: Response;
  try {
    res = await fetch(`${AI_API_URL}/livekit/admin-token`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ callId }),
    });
  } catch {
    throw new LiveCallError('network_error', 0);
  }

  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const code = typeof payload?.error === 'string' ? payload.error : 'live_error';
    throw new LiveCallError(code, res.status);
  }
  if (
    typeof payload?.token !== 'string' ||
    typeof payload?.url !== 'string' ||
    typeof payload?.identity !== 'string' ||
    typeof payload?.room !== 'string'
  ) {
    throw new LiveCallError('invalid_response', res.status);
  }
  return {
    token: payload.token,
    url: payload.url,
    identity: payload.identity,
    room: payload.room,
  };
}

const ERROR_MESSAGES: Record<string, string> = {
  not_authenticated: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
  forbidden: 'Canlı görüşme izleme yetkiniz yok.',
  mfa_required: 'Kapı kodu doğrulaması gerekli. Yönetim paneline yeniden giriş yapın.',
  network_error: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.',
  call_not_found: 'Görüşme kaydı bulunamadı.',
  call_not_active: 'Görüşme artık aktif değil.',
  call_not_live: 'Görüşme odası şu anda canlı değil.',
  invalid_room: 'Görüşme odası geçersiz.',
  audit_log_failed: 'Denetim kaydı yazılamadığı için izleme başlatılmadı.',
  admin_service_not_configured: 'Sunucu yönetici bağlantısı yapılandırılmamış.',
  invalid_response: 'Sunucudan geçersiz yanıt geldi.',
  live_error: 'İzleme başlatılamadı. Tekrar deneyin.',
};

export function liveCallErrorMessage(error: unknown): string {
  if (error instanceof LiveCallError) {
    return ERROR_MESSAGES[error.code] ?? ERROR_MESSAGES.live_error;
  }
  if (error instanceof Error && error.message) {
    // LiveKit bağlantı hatalarını olduğu gibi göstermek yerine anlaşılır tut.
    if (/permission|not allowed/i.test(error.message)) {
      return 'Odaya bağlanma izni reddedildi. Görüşme sona ermiş olabilir.';
    }
    if (/connect|websocket|signal/i.test(error.message)) {
      return 'Görüşme odasına bağlanılamadı. Görüşme sona ermiş olabilir.';
    }
  }
  return 'İzleme sırasında bir hata oluştu.';
}
