import Constants from 'expo-constants';
import { Image, Platform } from 'react-native';
import { uploadMedia } from '@/features/media/upload';

/**
 * Şikayet delilleri: kullanıcı şikayet formunu açtığı anda arka planda
 * ekran görüntüsü alınır, yüklenir ve yayın sohbeti gibi geçici yazışmaların
 * dökümü çıkarılır. Delil paketi sunucuya `p_context` olarak gider; orada
 * `report_evidence_sanitize` beyaz listesiyle süzülür ve şikayet kaydının
 * değişmez `content_snapshot` alanına yazılır. Böylece içerik sonradan
 * silinse bile yönetici şikayet ekranında görür.
 *
 * Ekran görüntüsü için `react-native-view-shot` isteğe bağlı yüklenir: paket
 * yeni derlemelerde yerel modülle gelir; eski bir derlemede modül yoksa
 * yakalama sessizce atlanır (şikayet yine de sunucu anlık görüntüsüyle
 * kaydedilir, akış bozulmaz).
 */

export type ReportEvidenceSurface =
  | 'live_stage'
  | 'chat'
  | 'room'
  | 'feed'
  | 'story'
  | 'private_photo'
  | 'profile';

export interface ReportScreenshot {
  url: string;
  width: number | null;
  height: number | null;
  label: string | null;
}

export interface ReportChatLine {
  sender_id: string | null;
  sender_name: string;
  body: string;
  at: string;
  kind: 'text' | 'gift' | 'system';
}

export interface ReportEvidenceContext {
  surface?: string;
  platform?: 'ios' | 'android' | 'web';
  app_version?: string;
  note?: string;
  screenshots?: ReportScreenshot[];
  chat?: ReportChatLine[];
}

const MAX_CHAT_LINES = 120;
const MAX_BODY_CHARS = 400;
const MAX_NAME_CHARS = 60;
const SCREENSHOT_CAPTURE_MS = 2500;
const MEDIA_UPLOAD_MS = 9000;
const EVIDENCE_WAIT_MS = 4000;
const MAX_PENDING_TOKENS = 8;
const APP_VERSION_RE = /^[0-9A-Za-z._+()-]{1,40}$/;

interface ViewShotModule {
  captureScreen?: (options?: {
    format?: 'jpg' | 'png';
    quality?: number;
    result?: 'tmpfile' | 'base64' | 'data-uri';
    fileName?: string;
  }) => Promise<string>;
}

function loadViewShot(): ViewShotModule | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-view-shot') as
      | (ViewShotModule & { default?: ViewShotModule })
      | null;
    if (!mod) return null;
    const candidate =
      typeof mod.captureScreen === 'function' ? mod : mod.default ?? null;
    return candidate && typeof candidate.captureScreen === 'function' ? candidate : null;
  } catch {
    return null;
  }
}

/** Süre biterse null döner; reddeden iş de null olur (delil akışı bloklamaz). */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);
    promise.then(
      (value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      },
      () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      }
    );
  });
}

function appVersion(): string | undefined {
  const version = Constants.expoConfig?.version;
  if (!version) return undefined;
  return APP_VERSION_RE.test(version) ? version : undefined;
}

/** Sunucu her şikayete eklenen temel bağlamı bekler (yüzey, platform, sürüm). */
export function baseEvidenceContext(surface?: string): ReportEvidenceContext {
  const out: ReportEvidenceContext = {};
  if (surface) out.surface = surface;
  if (Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web') {
    out.platform = Platform.OS;
  }
  const version = appVersion();
  if (version) out.app_version = version;
  return out;
}

function imageSize(uri: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    try {
      Image.getSize(
        uri,
        (width, height) =>
          resolve({ width: Math.round(width), height: Math.round(height) }),
        () => resolve(null)
      );
    } catch {
      resolve(null);
    }
  });
}

/**
 * O anki ekranı yakalar ve R2'ye yükler. Web'de, modül yoksa ya da yakalama
 * veya yükleme zaman aşımına uğrarsa null döner.
 */
export async function captureReportScreenshot(label: string): Promise<ReportScreenshot | null> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  const viewShot = loadViewShot();
  if (!viewShot?.captureScreen) return null;

  let tmpUri: string | null = null;
  try {
    tmpUri = await withTimeout(
      viewShot.captureScreen({
        format: 'jpg',
        quality: 0.7,
        result: 'tmpfile',
        fileName: `report-${Date.now()}`,
      }),
      SCREENSHOT_CAPTURE_MS
    );
  } catch {
    tmpUri = null;
  }
  if (!tmpUri) return null;

  const uploadWork = (async () => {
    const size = await withTimeout(imageSize(tmpUri as string), 800);
    const uploaded = await uploadMedia(
      { uri: tmpUri as string, name: `report-${Date.now()}.jpg`, contentType: 'image/jpeg' },
      'chat'
    );
    return { uploaded, size };
  })();
  const result = await withTimeout(uploadWork, MEDIA_UPLOAD_MS);
  if (!result) return null;
  return {
    url: result.uploaded.url,
    width: result.size?.width ?? null,
    height: result.size?.height ?? null,
    label: label.trim() ? label.trim().slice(0, 60) : null,
  };
}

/**
 * Canlı yayın ve çağrı sohbeti dökümünün kabul ettiği en küçük mesaj şekli.
 * `LiveChatMessage` ve `CallChatMessage` bu yapıyı yapısal olarak karşılar.
 */
export interface ChatTranscriptGift {
  giftNameTr?: string | null;
  giftNameEn?: string | null;
  quantity?: number | null;
  senderDisplayName?: string | null;
  recipientDisplayName?: string | null;
}

export interface ChatTranscriptMessage {
  kind: 'text' | 'gift';
  senderId: string;
  body: string;
  createdAt: string;
  gift: ChatTranscriptGift | null;
}

export interface ChatTranscriptProfile {
  name: string;
}

/**
 * Canlı yayın / çağrı sohbetini (metin + hediyeler) sunucunun kabul ettiği
 * döküme çevirir. Son 120 satır alınır; gönderen adı profilden, yoksa hediye
 * olayından gelir.
 */
export function buildChatTranscript(
  messages: ChatTranscriptMessage[],
  profiles: Record<string, ChatTranscriptProfile>
): ReportChatLine[] {
  const lines: ReportChatLine[] = [];
  for (const message of messages.slice(-MAX_CHAT_LINES)) {
    const senderId = message.senderId ?? null;
    const profile = senderId ? profiles[senderId] : undefined;
    if (message.kind === 'gift') {
      const gift = message.gift;
      const giftName = (gift?.giftNameTr || gift?.giftNameEn || 'Hediye').trim();
      const quantity = gift?.quantity && gift.quantity > 1 ? ` x${gift.quantity}` : '';
      const recipient = gift?.recipientDisplayName ? ` → ${gift.recipientDisplayName}` : '';
      const senderName = (
        profile?.name ||
        gift?.senderDisplayName ||
        ''
      ).trim();
      lines.push({
        sender_id: senderId,
        sender_name: (senderName || 'Sigo').slice(0, MAX_NAME_CHARS),
        body: `${giftName}${quantity}${recipient}`.slice(0, MAX_BODY_CHARS),
        at: message.createdAt ?? '',
        kind: 'gift',
      });
      continue;
    }
    const text = (message.body ?? '').trim();
    if (!text) continue;
    const senderName = (profile?.name ?? '').trim();
    lines.push({
      sender_id: senderId,
      sender_name: (senderName || 'Sigo').slice(0, MAX_NAME_CHARS),
      body: text.slice(0, MAX_BODY_CHARS),
      at: message.createdAt ?? '',
      kind: 'text',
    });
  }
  return lines;
}

function evictOldTokens(): void {
  while (pendingEvidence.size > MAX_PENDING_TOKENS) {
    const oldest = pendingEvidence.keys().next().value;
    if (oldest === undefined) break;
    pendingEvidence.delete(oldest);
  }
}

const pendingEvidence = new Map<string, Promise<ReportEvidenceContext | null>>();

export function newEvidenceToken(): string {
  return `ev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Delil işini başlatır ve token'a bağlar. İş hemen (çağrı anında) yürümeye
 * başlar; kullanıcı şikayet formunu doldururken ekran görüntüsü yüklenir.
 */
export function stashEvidence(token: string, work: Promise<ReportEvidenceContext | null>): void {
  pendingEvidence.set(
    token,
    work.catch(() => null)
  );
  evictOldTokens();
}

/**
 * Form gönderilirken token'ın delilini bekler. Kayıt silinmez: gönderim
 * hata verip kullanıcı yeniden dener ise aynı delil tekrar kullanılabilir.
 */
export async function takeEvidence(
  token: string | null | undefined,
  timeoutMs: number = EVIDENCE_WAIT_MS
): Promise<ReportEvidenceContext | null> {
  if (!token) return null;
  const work = pendingEvidence.get(token);
  if (!work) return null;
  return withTimeout(work, timeoutMs);
}

export interface LiveEvidenceInput {
  chat: ReportChatLine[];
  screenshotLabel: string;
}

/** Canlı yayın / çağrı şikayeti: ekran görüntüsü + sohbet dökümü arka planda toplanır. */
export function startLiveEvidence(token: string, input: LiveEvidenceInput): void {
  const work = (async (): Promise<ReportEvidenceContext> => {
    const shot = await captureReportScreenshot(input.screenshotLabel);
    const context: ReportEvidenceContext = {};
    if (shot) context.screenshots = [shot];
    if (input.chat.length > 0) context.chat = input.chat.slice(-MAX_CHAT_LINES);
    return context;
  })();
  stashEvidence(token, work);
}
