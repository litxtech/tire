import { supabase } from './supabase';
import type { AnnouncementBlock } from './announcements';

const configuredUrl = import.meta.env.VITE_AI_API_URL?.trim().replace(/\/+$/, '');
export const AI_API_URL = configuredUrl || 'https://tire.litxtech.com';

export class AiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code);
    this.name = 'AiError';
  }
}

export interface AiStatus {
  configured: boolean;
  source: 'panel' | 'server' | null;
  panel_key_saved: boolean;
  encryption_ready: boolean;
  updated_at: string | null;
  last_test_at: string | null;
  last_test_ok: boolean | null;
  can_manage: boolean;
}

export interface AiAction {
  rpc: string;
  args: Record<string, unknown>;
  summary: string;
  reason: string;
  label: string;
  danger: boolean;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiChatReply {
  reply: string;
  actions: AiAction[];
}

export interface TranslationDraft {
  lang: string;
  entries: Record<string, string>;
  updated_at: string | null;
}

export const AI_ACTION_RPCS = new Set([
  'admin_set_user_status',
  'admin_update_report',
  'admin_review_kyc_verification',
  'admin_transition_withdrawal',
  'admin_reply_support_ticket',
  'admin_assign_support_ticket',
  'admin_adjust_coin_wallet',
  'admin_set_price_limits',
  'admin_schedule_commission',
  'admin_set_usd_per_coin',
  'admin_update_payout_settings',
  'admin_set_payout_batch_day',
  'admin_upsert_coin_package',
  'admin_upsert_country',
  'admin_set_country_active',
  'admin_update_language',
  'admin_set_default_language',
  'admin_update_platform_settings',
  'admin_upsert_admin_member',
  'admin_deactivate_admin_member',
]);

async function aiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new AiError('not_authenticated', 401);

  let res: Response;
  try {
    res = await fetch(`${AI_API_URL}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  } catch {
    throw new AiError('network_error', 0);
  }

  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const code = typeof payload?.error === 'string' ? payload.error : 'ai_error';
    throw new AiError(code, res.status);
  }
  return payload as T;
}

export function fetchAiStatus(): Promise<AiStatus> {
  return aiRequest<AiStatus>('/ai/status');
}

export function saveAiConfig(input: {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}): Promise<AiStatus> {
  return aiRequest<AiStatus>('/ai/config', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function testAiConnection(): Promise<{ ok: boolean; latency_ms: number }> {
  return aiRequest<{ ok: boolean; latency_ms: number }>('/ai/config/test', {
    method: 'POST',
    body: '{}',
  });
}

export function chatWithAi(messages: AiChatMessage[]): Promise<AiChatReply> {
  return aiRequest<AiChatReply>('/ai/chat', {
    method: 'POST',
    body: JSON.stringify({ messages }),
  });
}

export function translateWithAi(input: {
  lang: string;
  label: string;
  tone: string;
  items: [string, string][];
}): Promise<{ translations: Record<string, string>; skipped: number }> {
  return aiRequest<{ translations: Record<string, string>; skipped: number }>('/ai/translate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function loadTranslationDraft(lang: string): Promise<TranslationDraft> {
  return aiRequest<TranslationDraft>(`/ai/translations?lang=${encodeURIComponent(lang)}`);
}

export function saveTranslationDraft(
  lang: string,
  entries: Record<string, string>,
): Promise<{ ok: boolean; count: number; updated_at: string }> {
  return aiRequest<{ ok: boolean; count: number; updated_at: string }>('/ai/translations', {
    method: 'PUT',
    body: JSON.stringify({ lang, entries }),
  });
}

export interface ContentTranslationPayload {
  title: string;
  excerpt: string;
  meta_title: string;
  meta_description: string;
  blocks: AnnouncementBlock[];
}

/** Web duyurusu içeriğini (blok yapısını koruyarak) hedef dile çevirir. */
export function translateAnnouncementContent(input: {
  source: string;
  target: string;
  content: ContentTranslationPayload;
}): Promise<{
  translation: ContentTranslationPayload;
  stats: { segments: number; batches: number; missing: number };
}> {
  return aiRequest('/content/translate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

const ERROR_MESSAGES: Record<string, string> = {
  ai_not_configured:
    'Yapay zekâ bağlantısı yapılandırılmadı. Bağlantı sekmesinden anahtar ekleyin.',
  ai_secret_not_configured:
    'Sunucu şifreleme anahtarı tanımlı değil. Panelden anahtar kaydetmek için sistem yöneticisine başvurun.',
  ai_unavailable: 'Yapay zekâ servisine ulaşılamadı. Bağlantıyı test edin ve tekrar deneyin.',
  ai_invalid_response: 'Yapay zekâ geçerli bir yanıt üretemedi. Tekrar deneyin.',
  forbidden: 'Bu işlem için yetkiniz yok.',
  mfa_required: 'Kapı kodu doğrulaması gerekli. Yönetim paneline yeniden giriş yapın.',
  network_error: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.',
  not_authenticated: 'Oturumunuz sona erdi. Yeniden giriş yapın.',
  invalid_api_key: 'API anahtarı geçersiz.',
  invalid_base_url: 'Sunucu adresi geçersiz. HTTPS kullanın.',
  invalid_model: 'Model adı geçersiz.',
  invalid_language: 'Dil seçimi geçersiz.',
  invalid_items: 'Çeviri verisi geçersiz.',
  items_too_large: 'Çeviri partisi çok büyük.',
  invalid_entries: 'Çeviri taslağı geçersiz.',
  content_too_large: 'İçerik çeviri için çok büyük. Metni kısaltıp tekrar deneyin.',
  invalid_content: 'Çeviri içeriği geçersiz.',
};

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) {
    return ERROR_MESSAGES[error.code] ?? 'İşlem tamamlanamadı. Tekrar deneyin.';
  }
  return error instanceof Error ? error.message : 'İşlem tamamlanamadı.';
}
