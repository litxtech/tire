import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { bindPendingAgencyCode } from '@/features/agency/bindReferral';
import { readAcquisition, savePendingAgencyCode } from '@/features/attribution/capture';
import { applyReferralCode } from './api';
import { parseClipboardInvite } from './deepLink';
import type { ReferralApplyResult, ReferralLinkInfo } from './types';

const PENDING_KEY = 'sigo.referral.pending';
const VISITOR_KEY = 'sigo.referral.visitor';
const CLIPBOARD_CHECK_KEY = 'sigo.referral.clipboardCheckedAt';
const PENDING_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ATTEMPT_COOLDOWN_MS = 30 * 60 * 1000;
const CLIPBOARD_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export type ReferralAttributionSource = 'link' | 'deeplink' | 'store' | 'manual' | 'code';

interface StoredPendingInvite extends ReferralLinkInfo {
  savedAt: number;
  source: ReferralAttributionSource;
  attempts: number;
  lastAttemptAt: number | null;
}

export interface PendingInviteInfo extends ReferralLinkInfo {
  savedAt: number;
  source: ReferralAttributionSource;
}

function isStoredInvite(value: unknown): value is StoredPendingInvite {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<StoredPendingInvite>;
  return (
    typeof record.code === 'string' &&
    typeof record.savedAt === 'number' &&
    typeof record.source === 'string'
  );
}

async function readStored(): Promise<StoredPendingInvite | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isStoredInvite(parsed)) {
      await AsyncStorage.removeItem(PENDING_KEY);
      return null;
    }
    if (Date.now() - parsed.savedAt > PENDING_TTL_MS) {
      await AsyncStorage.removeItem(PENDING_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function writeStored(invite: StoredPendingInvite): Promise<void> {
  try {
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(invite));
  } catch {
    // Depolama başarısız olsa da bu oturumdaki davet akışı sürer.
  }
}

/** Bağlantıdan gelen daveti, oturum açılana kadar saklar. */
export async function savePendingInvite(
  link: ReferralLinkInfo,
  source: ReferralAttributionSource
): Promise<void> {
  const existing = await readStored();
  if (
    existing &&
    existing.code === link.code &&
    existing.token === link.token &&
    existing.source === source
  ) {
    return;
  }

  await writeStored({
    code: link.code,
    token: link.token,
    savedAt: Date.now(),
    source,
    attempts: 0,
    lastAttemptAt: null,
  });
}

/**
 * Play install referrer'ı `invite_code` taşıyorsa (davet açılış sayfasının
 * mağaza yönlendirmesi) daveti bekleyen davetlere ekler. Bekleyen bir davet
 * zaten varsa ona dokunulmaz: bağlantıdan gelen kod mağaza referrer'ından
 * önce gelir. Uygulama yüklü değilken Play'den kurulum yapan davetlinin kodu
 * böylece ilk oturum açılışında otomatik uygulanır.
 */
export async function syncStoreInviteFromAcquisition(): Promise<boolean> {
  const snapshot = await readAcquisition();
  const code = (snapshot.invite_code ?? '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6,12}$/.test(code)) return false;
  const existing = await readStored();
  if (existing) return existing.code === code;
  await savePendingInvite({ code, token: null }, 'store');
  return true;
}

export async function loadPendingInvite(): Promise<PendingInviteInfo | null> {  const stored = await readStored();
  if (!stored) return null;
  return {
    code: stored.code,
    token: stored.token,
    savedAt: stored.savedAt,
    source: stored.source,
  };
}

export async function clearPendingInvite(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
    // yoksay
  }
}

/** Cihazlar arası tıklama parmak izi için kuruluma özgü ziyaretçi kimliği. */
export async function referralVisitorId(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(VISITOR_KEY);
    if (stored && stored.length >= 16) return stored;
    const created = Crypto.randomUUID();
    await AsyncStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    return Crypto.randomUUID();
  }
}

/** Uygulama açılışında panodaki `SIGO-INVITE:CODE[:TOKEN]` metnini en fazla günde bir kontrol eder. */
export async function captureClipboardInvite(): Promise<ReferralLinkInfo | null> {
  try {
    const last = Number((await AsyncStorage.getItem(CLIPBOARD_CHECK_KEY)) ?? 0);
    if (Number.isFinite(last) && Date.now() - last < CLIPBOARD_COOLDOWN_MS) return null;
    await AsyncStorage.setItem(CLIPBOARD_CHECK_KEY, String(Date.now()));

    const text = await Clipboard.getStringAsync();
    const parsed = parseClipboardInvite(text);
    if (!parsed) return null;
    await savePendingInvite(parsed, 'link');
    return parsed;
  } catch {
    return null;
  }
}

export interface PendingApplyOutcome {
  status: 'applied' | 'already' | 'flagged' | 'retry' | 'none' | 'agency';
  result?: ReferralApplyResult;
  errorKey?: TranslationKey;
  agencyName?: string | null;
  agencyAlready?: boolean;
}

const TERMINAL_CODES = new Set([
  'invalid_invite_code',
  'referral_campaign_inactive',
  'invite_apply_failed',
  'invite_not_eligible',
]);

/**
 * Bekleyen daveti uygular. Ağ/hazırlık hatalarında kayıt korunur ve daha sonra
 * yeniden denenir; geçersiz kod gibi kalıcı hatalarda kayıt temizlenir.
 */
export async function applyPendingInvite(
  options: { force?: boolean } = {}
): Promise<PendingApplyOutcome> {
  const stored = await readStored();
  if (!stored) return { status: 'none' };

  if (
    !options.force &&
    stored.lastAttemptAt !== null &&
    Date.now() - stored.lastAttemptAt < ATTEMPT_COOLDOWN_MS
  ) {
    return { status: 'retry' };
  }

  try {
    const result = await applyReferralCode(stored.code, stored.token, stored.source);
    await clearPendingInvite();
    if (result.flagged) return { status: 'flagged', result };
    if (result.already_applied) return { status: 'already', result };
    return { status: 'applied', result };
  } catch (caught) {
    const errorKey =
      caught instanceof DataError ? caught.messageKey : ('referral.error.applyFailed' as const);
    const code = caught instanceof DataError ? caught.code : undefined;
    if (code && TERMINAL_CODES.has(code)) {
      await clearPendingInvite();
      // Kullanıcılar ajans davet kodunu kişisel davet alanına/bağlantısına
      // yazabiliyor. Kod bir kişisel davet kodu değilse (invalid_invite_code)
      // aynı kodu ajans atfı olarak denemek akışı kurtarır.
      if (code === 'invalid_invite_code' && /^[A-Z0-9]{6,16}$/.test(stored.code)) {
        try {
          await savePendingAgencyCode(stored.code, stored.source);
          const agency = await bindPendingAgencyCode({ force: true });
          if (agency.outcome === 'applied' || agency.outcome === 'already') {
            return {
              status: 'agency',
              agencyName: agency.agencyName ?? null,
              agencyAlready: agency.outcome === 'already',
            };
          }
        } catch {
          // Ajans denemesi ikincil; sonucu ne olursa olsun davet hatası döner.
        }
      }
      return { status: 'none', errorKey };
    }
    await writeStored({
      ...stored,
      attempts: stored.attempts + 1,
      lastAttemptAt: Date.now(),
    });
    return { status: 'retry', errorKey };
  }
}
