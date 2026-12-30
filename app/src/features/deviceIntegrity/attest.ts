import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { trackAction } from '@/features/activity/tracker';
import { mediaApiFetch } from '@/services/apiClient';
import { requestIntegrityTokenAsync } from '../../../modules/sigo-play-integrity';

/**
 * Play Integrity cihaz beyanı (Android).
 *
 * Akış:
 *   1. İstemci 16 karakterlik tek kullanımlık nonce üretir.
 *   2. Yerel modül Google'dan imzalı integrity token'ı alır (`modules/sigo-play-integrity`).
 *   3. Token Worker'a POST `/integrity/attest` ile gider; Worker Google'ın
 *      `decodeIntegrityToken` ucuyla çözer, nonce'u karşılaştırır ve sonucu
 *      `user_device_integrity` tablosuna service_role ile yazar.
 *   4. Ödül RPC'leri (görev/referral) tabloyu OKUR; istemcinin bildirdiği
 *      hiçbir yargıya güvenilmez.
 *
 * Bu fonksiyon hiçbir akışı kırmaz: Play servisi yoksa, sideload ise, ağ
 * hatası varsa `null` döner ve sunucu tarafı "bilinmeyen" görür. Zorunlu
 * kapı (enforcement) veritabanındaki bayrağa bağlıdır ve varsayılan olarak kapalıdır.
 */

const LAST_ATTEMPT_KEY = 'sigo.integrity.lastAttempt.v1';
const RETRY_MS = 12 * 60 * 60 * 1000;
const NONCE_MAX = 16;

export type IntegrityVerdict = 'pass' | 'fail' | 'unknown';

export interface IntegrityAttestResponse {
  ok: boolean;
  verdict: IntegrityVerdict;
  licensing?: string | null;
  recognition?: string | null;
  device?: string | null;
  reason?: string | null;
}

async function randomNonce(): Promise<string> {
  const bytes = await Crypto.getRandomBytesAsync(NONCE_MAX / 2);
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, NONCE_MAX);
}

async function retryAllowed(): Promise<boolean> {
  try {
    const last = Number((await AsyncStorage.getItem(LAST_ATTEMPT_KEY)) ?? 0) || 0;
    return !last || Date.now() - last >= RETRY_MS;
  } catch {
    return true;
  }
}

async function markAttempt(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_ATTEMPT_KEY, String(Date.now()));
  } catch {
    // sayaç yazılamazsa bir sonraki oturumda tekrar denenir; akış etkilenmez
  }
}

/** Android dışında her zaman `null`; hata durumunda da `null`. */
export async function attestPlayIntegrity(force = false): Promise<IntegrityAttestResponse | null> {
  if (Platform.OS !== 'android') return null;
  if (!force && !(await retryAllowed())) return null;
  await markAttempt();
  let nonce = '';
  try {
    nonce = await randomNonce();
  } catch {
    return null;
  }
  const token = await requestIntegrityTokenAsync(nonce);
  if (!token) {
    trackAction('integrity.token_missing', { platform: 'android' });
    return null;
  }
  try {
    const result = await mediaApiFetch<IntegrityAttestResponse>('/integrity/attest', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, nonce }),
    });
    trackAction('integrity.attested', { verdict: result?.verdict ?? 'unknown' });
    return result;
  } catch {
    trackAction('integrity.attest_failed', { platform: 'android' });
    return null;
  }
}
