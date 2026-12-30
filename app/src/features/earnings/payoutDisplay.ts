import type { TranslationKey } from '@/i18n';
import { maskCryptoAddress, maskIban } from './format';
import { CRYPTO_NETWORK_STANDARD } from './crypto';
import type { PayoutMethod, PayoutSnapshot } from './types';

/**
 * Serbest yazılan ödeme bilgisinin tek satırlık özeti. Tam metin yalnızca
 * kullanıcının kendi kayıt formunda ve yetkili finans ekranında görünür;
 * listelerde satır sonları tek boşluğa indirilip kısaltılır.
 */
export function customDetailsPreview(
  details: string | null | undefined,
  maxLength = 48
): string {
  const compact = (details ?? '').replace(/\s+/g, ' ').trim();
  if (!compact) return '—';
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`;
}

/**
 * Ödeme hesabının maskeli tek satırlık gösterimi. Üç kanal için de tam
 * değer hiçbir zaman listelere taşınmaz: IBAN yıldızlanır, banka hesabı son
 * 4 haneye indirilir, kripto adresi ilk/son 6 karaktere. Serbest yazılan
 * bilgi bu kurala sığmadığı için kısaltılmış önizleme gösterilir.
 */
export function accountMask(method: PayoutMethod): string {
  if (method.method === 'crypto') return maskCryptoAddress(method.address);
  if (method.method === 'iban') return maskIban(method.iban);
  if (method.method === 'custom') return customDetailsPreview(method.payoutDetails);
  return `•••• ${method.accountNumber?.slice(-4) ?? ''}`;
}

/** Başlık satırı: banka kanalında banka adı, kripto kanalında varlık + standart. */
export function accountTitle(method: PayoutMethod): string {
  if (method.method !== 'crypto') return method.bankName ?? '';
  const asset = (method.asset ?? 'usdt').toUpperCase();
  const standard = method.network ? CRYPTO_NETWORK_STANDARD[method.network] : '';
  return standard ? `${asset} · ${standard}` : asset;
}

export function accountKindKey(kind: PayoutMethod['method']): TranslationKey {
  if (kind === 'crypto') return 'earnings.methods.type.crypto';
  if (kind === 'local_transfer') return 'earnings.methods.type.localTransfer';
  if (kind === 'custom') return 'earnings.methods.type.custom';
  return 'earnings.methods.type.iban';
}

/** Donmuş payout_snapshot'un kullanıcıya gösterilecek hedef satırı. */
export function snapshotDestination(snapshot: PayoutSnapshot): string {
  if (snapshot.method === 'crypto') {
    const asset = (snapshot.asset ?? 'usdt').toUpperCase();
    const standard = snapshot.network ? CRYPTO_NETWORK_STANDARD[snapshot.network] : '';
    const head = standard ? `${asset} · ${standard}` : asset;
    return `${head} · ${snapshot.address_masked ?? maskCryptoAddress(snapshot.address)}`;
  }
  if (snapshot.method === 'custom') {
    const preview = customDetailsPreview(snapshot.payout_details);
    return [snapshot.bank_name, preview].filter(Boolean).join(' · ');
  }
  const masked = snapshot.iban_masked
    ? snapshot.iban_masked
    : `•••• ${snapshot.account_last4 ?? ''}`;
  return [snapshot.bank_name, masked].filter(Boolean).join(' · ');
}

export function snapshotKindKey(snapshot: PayoutSnapshot): TranslationKey {
  if (snapshot.method === 'crypto') return 'earnings.methods.type.crypto';
  if (snapshot.method === 'local_transfer') return 'earnings.methods.type.localTransfer';
  if (snapshot.method === 'custom') return 'earnings.methods.type.custom';
  return 'earnings.methods.type.iban';
}
