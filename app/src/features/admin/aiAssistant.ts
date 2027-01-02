import { mediaApiFetch } from '@/services/apiClient';
import { ApiError } from '@/services/errors';

/**
 * DeepSeek yönetim asistanı istemcisi.
 *
 * Ağır işler Cloudflare Worker'da (`/ai/*` ve `/admin/call-recordings/transcribe`)
 * döner; bu modül yalnızca Supabase JWT'siyle istek atar ve yanıt tiplerini taşır.
 */

export interface AdminAiMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AdminAiAction {
  rpc: string;
  args: Record<string, unknown>;
  summary: string;
  reason: string;
  label: string;
  danger: boolean;
}

export interface AdminAiChatReply {
  reply: string;
  actions: AdminAiAction[];
}

export interface AdminAiTraining {
  instructions: string;
  updated_at: string | null;
  updated_by: string | null;
  can_manage: boolean;
  max_chars: number;
}

export interface AdminAiReplySuggestion {
  reply: string;
  reply_tr: string;
  reasoning_tr: string;
  /** Sohbetin kısa analizi ve yöneticiye ne yazması gerektiği (Türkçe). */
  analysis_tr?: string;
  risks: string[];
  alternatives: { label: string; text: string }[];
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
  generated_at: string | null;
  transcription_model: string | null;
  transcript: string;
  detected_language: string | null;
  summary_tr: string;
  summary_en: string;
  risk_flags: string[];
  advice_tr: string;
  turns: RecordingTranscriptTurn[];
}

/** İstemcinin onaylamasına izin verilen işlem RPC'leri (Worker AI_ACTIONS aynası). */
export const ADMIN_AI_ACTION_RPCS = new Set<string>([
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

const AI_ERRORS: Record<string, string> = {
  ai_not_configured: 'Yapay zekâ sağlayıcısı yapılandırılmamış. Web panelinde AI bağlantısını kontrol edin.',
  ai_unavailable: 'Yapay zekâ servisine ulaşılamadı. Biraz sonra tekrar deneyin.',
  ai_invalid_response: 'Yapay zekâ geçersiz bir yanıt döndürdü. Soruyu sadeleştirip tekrar deneyin.',
  invalid_messages: 'Gönderilecek mesaj geçersiz.',
  invalid_training: 'Eğitim metni geçersiz.',
  forbidden: 'Bu işlem için yetkiniz yok.',
  not_authenticated: 'Oturum bulunamadı. Yeniden giriş yapın.',
  network_error: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.',
  timeout: 'İstek zaman aşımına uğradı. Tekrar deneyin.',
  recordings_not_configured: 'Görüşme kaydı sistemi yapılandırılmamış.',
  invalid_recording_id: 'Geçersiz kayıt kimliği.',
  recording_not_found: 'Görüşme kaydı bulunamadı.',
  recording_not_ready: 'Kayıt henüz hazır değil; dosya işlendikten sonra tekrar deneyin.',
  recording_file_missing: 'Kayıt dosyası depoda bulunamadı.',
  recording_too_large_for_transcription:
    'Kayıt dosyası otomatik analiz için çok büyük (6 MB sınırı). Dosyayı indirip inceleyebilirsiniz.',
  transcription_unavailable: 'Deşifre modeli şu anda kullanılamıyor.',
  transcription_failed: 'Kayıt deşifre edilemedi. Ses içermeyen veya bozuk kayıt olabilir.',
  mfa_required: 'Kapı kodu doğrulaması gerekli. Yönetim paneline yeniden giriş yapın.',
};

export function adminAiErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const code = error.message?.trim() ?? '';
    if (AI_ERRORS[code]) return AI_ERRORS[code];
    if (error.message?.includes('İstek başarısız')) return 'Sunucuya ulaşılamadı. Tekrar deneyin.';
  }
  if (error instanceof Error && error.message) {
    const code = error.message.trim();
    if (AI_ERRORS[code]) return AI_ERRORS[code];
    return error.message;
  }
  return 'İşlem tamamlanamadı. Tekrar deneyin.';
}

function jsonInit(body: unknown, timeoutMs: number) {
  return {
    method: 'POST' as const,
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    timeoutMs,
  };
}

export function chatWithAdminAi(messages: AdminAiMessage[]): Promise<AdminAiChatReply> {
  const cleaned = messages.slice(-24).map((message) => ({
    role: message.role,
    content: message.content.slice(0, 6000),
  }));
  return mediaApiFetch<AdminAiChatReply>('/ai/chat', jsonInit({ messages: cleaned }, 150000));
}

export function fetchAdminAiTraining(): Promise<AdminAiTraining> {
  return mediaApiFetch<AdminAiTraining>('/ai/training', { timeoutMs: 30000 });
}

export function saveAdminAiTraining(instructions: string): Promise<AdminAiTraining> {
  return mediaApiFetch<AdminAiTraining>('/ai/training', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ instructions }),
    timeoutMs: 30000,
  });
}

export function suggestAdminReply(input: {
  kind: 'ticket' | 'official' | 'fastcoin' | 'chat';
  context?: string;
  /** Yöneticinin kendi dilinde yazdığı taslak; hedef dile çevrilip öneriye dönüşür. */
  draft?: string;
  /** Grup sohbetinde yanıt verilecek kişinin görünen adı ("Ali (@ali)"). */
  targetName?: string;
  messages: { role: 'user' | 'admin'; text: string; author?: string }[];
}): Promise<AdminAiReplySuggestion> {
  const payload = {
    kind: input.kind,
    context: input.context,
    draft: input.draft?.trim() ? input.draft.trim().slice(0, 2000) : undefined,
    target_name: input.targetName?.trim() ? input.targetName.trim().slice(0, 120) : undefined,
    messages: input.messages,
  };
  return mediaApiFetch<AdminAiReplySuggestion>('/ai/suggest-reply', jsonInit(payload, 90000));
}

export function analyzeCallRecording(
  recordingId: string,
  refresh = false
): Promise<RecordingTranscript> {
  return mediaApiFetch<RecordingTranscript>(
    '/admin/call-recordings/transcribe',
    jsonInit({ recordingId, refresh }, 300000)
  );
}
