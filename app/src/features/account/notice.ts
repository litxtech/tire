import AsyncStorage from '@react-native-async-storage/async-storage';
import type { TranslationKey, TranslationParams } from '@/i18n';

/**
 * Yönetici işlemi (ban / askı / kapatma / silme) sonrası cihazda saklanan hesap
 * bildirimi. Oturum sunucuda kapatıldığı ve hesap silindiğinde bildirim merkezi
 * okunamadığı için tek kalıcı kanal bu kayıttır: lobi süreyi ve gerekçeyi
 * gösterir, kullanıcı yeniden giriş denese bile mesaj ekranda kalır.
 */
const STORAGE_KEY = 'sigo.account.notice.v1';

export type AccountNoticeKind = 'banned' | 'suspended' | 'closed' | 'deleted';

export interface AccountNotice {
  kind: AccountNoticeKind;
  /** Süreli işlemlerde bitiş (ISO); kalıcı işlemlerde null. */
  until: string | null;
  reason: string | null;
  /** Otomatik banlarda gerekçe kodu; uygulama gerekçeyi kendi dilinde yazar. */
  reasonCode?: string | null;
  createdAt: string;
}

const KINDS: AccountNoticeKind[] = ['banned', 'suspended', 'closed', 'deleted'];

/**
 * Sunucunun otomatik güvenlik banları için gönderdiği gerekçe kodları.
 * Yöneticinin yazdığı serbest gerekçelerde kod yoktur ve metin olduğu gibi kalır.
 */
const AUTO_REASON_KEYS: Record<string, TranslationKey> = {
  call_pattern_auto_ban: 'sessionGuard.autoReasonCallPattern',
  device_auto_ban: 'sessionGuard.autoReasonDevice',
  signup_ip_block: 'sessionGuard.autoReasonSignupIpBlock',
};

function parseNotice(raw: string | null): AccountNotice | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const record = parsed as Record<string, unknown>;
    const kind = record.kind;
    if (typeof kind !== 'string' || !KINDS.includes(kind as AccountNoticeKind)) return null;
    return {
      kind: kind as AccountNoticeKind,
      until: typeof record.until === 'string' && record.until ? record.until : null,
      reason: typeof record.reason === 'string' && record.reason ? record.reason : null,
      reasonCode:
        typeof record.reasonCode === 'string' && record.reasonCode ? record.reasonCode : null,
      createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function saveAccountNotice(notice: Omit<AccountNotice, 'createdAt'>): Promise<void> {
  const payload: AccountNotice = { ...notice, createdAt: new Date().toISOString() };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => undefined);
}

export async function loadAccountNotice(): Promise<AccountNotice | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  return parseNotice(raw);
}

export async function clearAccountNotice(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
}

export interface AccountNoticeText {
  title: string;
  body: string;
}

/**
 * Bildirimi kullanıcının dilinde ve tarih biçiminde metne çevirir. Süreli
 * işlemlerde bitiş tarihi, kalıcı işlemlerde kalıcı ifade kullanılır; gerekçe
 * varsa gövdeye eklenir.
 */
export function describeAccountNotice(
  notice: Pick<AccountNotice, 'kind' | 'until' | 'reason'> & { reasonCode?: string | null },
  t: (key: TranslationKey, params?: TranslationParams) => string,
  formatDateTime: (iso: string) => string
): AccountNoticeText {
  const timed = notice.until !== null && !Number.isNaN(Date.parse(notice.until));
  let titleKey: TranslationKey;
  let bodyKey: TranslationKey;
  const params: TranslationParams = {};

  if (notice.kind === 'deleted') {
    titleKey = 'sessionGuard.deletedTitle';
    bodyKey = 'sessionGuard.deletedBody';
  } else if (notice.kind === 'closed') {
    titleKey = 'sessionGuard.closedTitle';
    bodyKey = 'sessionGuard.closedBody';
  } else if (notice.kind === 'suspended') {
    titleKey = 'sessionGuard.suspendedTitle';
    bodyKey = timed ? 'sessionGuard.suspendedTimedBody' : 'sessionGuard.suspendedPermanentBody';
    if (timed && notice.until) params.until = formatDateTime(notice.until);
  } else {
    titleKey = 'sessionGuard.bannedTitle';
    bodyKey = timed ? 'sessionGuard.bannedTimedBody' : 'sessionGuard.bannedPermanentBody';
    if (timed && notice.until) params.until = formatDateTime(notice.until);
  }

  // Otomatik banlarda gerekçe kodu uygulamanın diline çevrilir; kod yoksa
  // (yöneticinin yazdığı serbest gerekçe) sunucudan gelen metin aynen gösterilir.
  const autoKey = notice.reasonCode ? AUTO_REASON_KEYS[notice.reasonCode] : undefined;
  const reason = autoKey ? t(autoKey) : notice.reason?.trim();
  const body = t(bodyKey, params);
  return {
    title: t(titleKey),
    body: reason ? `${body}\n${t('sessionGuard.reasonLabel', { reason })}` : body,
  };
}
