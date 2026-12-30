import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { mediaApiFetch } from '@/services/apiClient';

export interface RecordingUserRow {
  user_id: string;
  username: string;
  public_id: string | null;
  full_name: string | null;
  country_code: string | null;
  avatar_url: string | null;
  status: string | null;
  created_at: string;
  recording_enabled: boolean;
  recording_updated_at: string | null;
  recording_updated_by?: string | null;
  /** Hazır kayıt (video) sayısı; kullanıcının katıldığı görüşmelerdeki hazır kayıtlar. */
  video_count?: number;
  /** Yöneticinin bu kullanıcının görüşmelerini son açışından sonra hazır olan kayıtlar. */
  new_video_count?: number;
  /** En son hazır kaydın zamanı. */
  last_video_at?: string | null;
}

/** "Takipte olanlar" özeti: takipteki kullanıcılar ve yeni video sayısı. */
export interface RecordingTrackingSummary {
  tracked_count: number;
  video_count: number;
  new_video_count: number;
}

export interface RecordingUsersResponse {
  total: number;
  limit: number;
  offset: number;
  rows: RecordingUserRow[];
}

export interface UserCallRow {
  call_id: string;
  room_name: string;
  status: string;
  created_at: string;
  answered_at: string | null;
  ended_at: string | null;
  duration_seconds: number | null;
  end_reason: string | null;
  user_role: 'caller' | 'callee';
  caller_id: string;
  caller_username: string;
  callee_id: string;
  callee_username: string;
  recording_id: string | null;
  recording_status: string | null;
  recording_file_size_bytes: number | null;
  recording_duration_seconds: number | null;
  recording_started_at: string | null;
  recording_ended_at: string | null;
  recording_ready_at: string | null;
  recording_error: string | null;
}

export interface UserCallsResponse {
  total: number;
  limit: number;
  offset: number;
  user: RecordingUserRow;
  rows: UserCallRow[];
}

export interface RecordingLink {
  url: string;
  fileName?: string;
  expiresAt?: number;
}

/** Worker üzerinden kısa süreli imzalı görüşme kaydı bağlantısı ister. */
export function requestRecordingLink(recordingId: string, download: boolean): Promise<RecordingLink> {
  return mediaApiFetch<RecordingLink>('/admin/call-recordings/link', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ recordingId, download }),
    timeoutMs: 30000,
  });
}

/** Kaydı uygulama içi tarayıcıda oynatır (imzalı bağlantı kısa ömürlüdür). */
export async function openRecordingLink(link: RecordingLink): Promise<void> {
  await WebBrowser.openBrowserAsync(link.url);
}

/**
 * Kaydı indirir: web'de tarayıcı indirmesi başlar, mobilde dosya önbelleğe
 * indirilip cihazın paylaşım/kaydetme menüsü açılır.
 */
export async function downloadRecordingLink(
  link: RecordingLink,
  fallbackName: string
): Promise<void> {
  if (Platform.OS === 'web') {
    await WebBrowser.openBrowserAsync(link.url);
    return;
  }
  const FileSystem = await import('expo-file-system/legacy');
  const Sharing = await import('expo-sharing');
  const directory = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!directory) throw new Error('Cihazda geçici dosya alanı bulunamadı.');
  const raw = link.fileName || fallbackName || 'sigo-gorusme.mp4';
  const safe = raw.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/-+/g, '-').slice(0, 120);
  const name = safe.toLowerCase().endsWith('.mp4') ? safe : `${safe}.mp4`;
  const target = `${directory}${name}`;
  const downloaded = await FileSystem.downloadAsync(link.url, target);
  if (downloaded.status < 200 || downloaded.status >= 300) {
    throw new Error('Görüşme kaydı indirilemedi.');
  }
  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Bu cihazda dosya paylaşımı kullanılamıyor.');
  await Sharing.shareAsync(downloaded.uri, {
    mimeType: 'video/mp4',
    UTI: 'public.mpeg-4',
    dialogTitle: 'Görüşme kaydını kaydet veya paylaş',
  });
}

export function recordingFileName(callId: string): string {
  return `sigo-gorusme-${callId.slice(0, 8)}.mp4`;
}

/** Sunucudaki kayıt hatası kodunu kısa Türkçe açıklamaya çevirir. */
export function recordingFailureText(code: string | null | undefined): string | null {
  const raw = (code ?? '').trim();
  if (!raw) return null;
  if (raw.startsWith('start_failed')) return 'Kayıt başlatılamadı.';
  if (raw === 'room_closed_before_start') return 'Görüşme, kayıt başlamadan kapandı.';
  if (raw === 'egress_not_started' || raw === 'egress_id_missing') {
    return 'Kayıt başlatma doğrulanamadı.';
  }
  if (raw === 'egress_not_found') return 'Kayıt oturumu LiveKit üzerinde bulunamadı.';
  if (raw.startsWith('egress_lookup_failed') || raw.startsWith('egress_http')) {
    return 'LiveKit kayıt servisine ulaşılamadı.';
  }
  if (raw === 'recording_file_missing') return 'Kayıt dosyası depoda bulunamadı.';
  if (raw === 'egress_failed' || raw === 'egress_aborted' || raw === 'egress_limit_reached') {
    return 'Kayıt başarısız oldu veya iptal edildi.';
  }
  return 'Kayıt başarısız oldu.';
}
