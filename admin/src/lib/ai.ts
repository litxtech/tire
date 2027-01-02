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
  'admin_complete_withdrawal',
  'admin_reply_support_ticket',
  'admin_assign_support_ticket',
  'admin_adjust_coin_wallet',
  'admin_set_price_limits',
  'admin_schedule_commission',
  'admin_set_usd_per_coin',
  'admin_update_payout_settings',
  'admin_set_payout_batch_day',
  'admin_set_payout_weekday',
  'admin_upsert_coin_package',
  'admin_upsert_country',
  'admin_set_country_active',
  'admin_update_language',
  'admin_set_default_language',
  'admin_update_platform_settings',
  'admin_upsert_admin_member',
  'admin_deactivate_admin_member',
  'admin_ban_user',
  'admin_toggle_call_recording_user',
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

export interface PlatformProbeResult {
  ok: boolean;
  elapsed_ms?: number;
  error?: string;
  summary?: Record<string, unknown>;
  services?: string;
  sources?: Record<string, unknown>;
}

/**
 * tire-media-api üzerinden tek seferlik platform sağlığı ölçümü.
 * Ağır sayımlar veritabanında koşar; panel yalnızca sonucu okur.
 */
export function probePlatformHealth(): Promise<PlatformProbeResult> {
  return aiRequest<PlatformProbeResult>('/admin/platform-health/probe', {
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

export interface AiTraining {
  instructions: string;
  updated_at: string | null;
  updated_by: string | null;
  can_manage: boolean;
  max_chars: number;
}

export function fetchAiTraining(): Promise<AiTraining> {
  return aiRequest<AiTraining>('/ai/training');
}

export function saveAiTraining(instructions: string): Promise<AiTraining> {
  return aiRequest<AiTraining>('/ai/training', {
    method: 'PUT',
    body: JSON.stringify({ instructions }),
  });
}

export interface AiReplySuggestion {
  reply: string;
  reply_tr: string;
  reasoning_tr: string;
  risks: string[];
  alternatives: Array<{ label: string; text: string }>;
}

export function suggestAiReply(input: {
  kind: 'ticket' | 'official' | 'fastcoin' | 'chat';
  context?: string;
  messages: Array<{ role: 'user' | 'admin'; text: string }>;
}): Promise<AiReplySuggestion> {
  return aiRequest<AiReplySuggestion>('/ai/suggest-reply', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface RecordingTranscriptTurn {
  original: string;
  english: string;
  turkish: string;
  note_tr: string;
}

export interface RecordingTranscript {
  recording_id: string;
  call_id: string | null;
  duration_seconds: number | null;
  generated_at: string;
  transcription_model: string;
  transcript: string;
  detected_language: string;
  summary_tr: string;
  summary_en: string;
  risk_flags: string[];
  advice_tr: string;
  turns: RecordingTranscriptTurn[];
}

export function transcribeRecording(
  recordingId: string,
  refresh = false,
): Promise<RecordingTranscript> {
  return aiRequest<RecordingTranscript>('/admin/call-recordings/transcribe', {
    method: 'POST',
    body: JSON.stringify({ recordingId, refresh }),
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

/**
 * Destek/@sigo gelen kutusundaki kullanıcı iletilerini yöneticinin diline
 * çevirir. Sunucu tarafında (kaynak ileti, dil) anahtarıyla saklanır; aynı
 * balon ikinci açılışda yeniden çevrilmez. refresh=true tek balonluk
 * "yeniden çevir" içindir.
 */
export type SupportThreadKind = 'official' | 'ticket';

export interface SupportTranslationResponse {
  language: string;
  translations: Record<string, string>;
  cached: number;
  translated?: number;
  failed?: number;
}

/** Worker'ın MESSAGE_TRANSLATION_LANGUAGES tablosuyla birebir aynı liste. */
export const SUPPORT_TRANSLATION_LANGUAGES: { code: string; label: string }[] = [
  { code: 'tr', label: 'Türkçe' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'fil', label: 'Filipino' },
  { code: 'ko', label: '한국어' },
  { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' },
  { code: 'pt', label: 'Português' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'ja', label: '日本語' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ru', label: 'Русский' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'th', label: 'ไทย' },
  { code: 'ms', label: 'Bahasa Melayu' },
  { code: 'fa', label: 'فارسی' },
];

export async function translateSupportMessages(input: {
  kind: SupportThreadKind;
  language: string;
  items: { id: string; text: string }[];
  refresh?: boolean;
}): Promise<SupportTranslationResponse> {
  try {
    return await aiRequest<SupportTranslationResponse>('/admin/translations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  } catch (error) {
    const missingRoute =
      error instanceof AiError && (error.status === 404 || /not\s*found/i.test(error.code));
    if (!missingRoute) throw error;
    return translateSupportFallback(input);
  }
}

/**
 * Yedek çeviri hattı: yayındaki worker'da /admin/translations yoksa (eski
 * sürüm) uygulamanın normal mesaj çevirisi kullanılır. Sunucu önbelleği
 * yazılamaz, sonuç yalnızca bellekte durur. `admin: true` bayrağı eski worker
 * sürümleriyle uyumluluk için gönderilir; günlük kullanıcı çeviri kotası
 * kaldırıldığı için yeni worker bu alanı yok sayar. Worker yayınlandığında bu
 * yol devreye girmez.
 */
async function translateSupportFallback(input: {
  language: string;
  items: { id: string; text: string }[];
}): Promise<SupportTranslationResponse> {
  const queue = input.items.filter(
    (item) => item.text.trim().length > 0 && item.text.trim().length <= 2000
  );
  const translations: Record<string, string> = {};
  let failed = 0;
  let cursor = 0;

  const drain = async () => {
    while (cursor < queue.length) {
      const item = queue[cursor];
      cursor += 1;
      try {
        const data = await aiRequest<{ translation?: string }>('/messages/translate', {
          method: 'POST',
          body: JSON.stringify({ text: item.text.trim(), target: input.language, admin: true }),
        });
        if (data.translation) translations[item.id] = data.translation;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
  };

  await Promise.all([drain(), drain()]);

  if (Object.keys(translations).length === 0 && failed > 0) {
    throw new AiError('translation_unavailable', 502);
  }
  return {
    language: input.language,
    translations,
    cached: 0,
    translated: Object.keys(translations).length,
    failed,
  };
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
  invalid_text: 'Çevrilecek metin boş veya çok uzun.',
  invalid_item: 'Çeviri isteğindeki kayıt geçersiz.',
  too_many_items: 'Çeviri isteğinde çok fazla satır var; listeyi kısaltıp tekrar deneyin.',
  rate_limited: 'Çeviri isteği sınırına takıldı. Biraz bekleyip tekrar deneyin.',
  service_key_missing: 'Sunucu yapılandırması eksik; çeviri devre dışı.',
  storage_not_configured: 'Çeviri önbelleği sunucuda kapalı; çeviriler yalnızca bu oturum için tutulur.',
  translation_unavailable: 'Çeviri servisi şu anda çalışmıyor; birazdan tekrar deneyin.',
  // Ayraçları normalize edilmiş hâliyle de eşleşir ("not found" gibi).
  not_found: 'Bu özellik sunucuda hazır değil (worker henüz yayınlanmamış olabilir).',
};

export function aiErrorMessage(error: unknown): string {
  if (error instanceof AiError) {
    const normalized = error.code.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return (
      ERROR_MESSAGES[error.code] ??
      ERROR_MESSAGES[normalized] ??
      'İşlem tamamlanamadı. Tekrar deneyin.'
    );
  }
  return error instanceof Error ? error.message : 'İşlem tamamlanamadı.';
}
