import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { normalizeCryptoAddress } from '@/features/earnings/crypto';
import type { TranslationKey } from '@/i18n';
import {
  mapApplyResult,
  mapPhotoResult,
  mapPayoutList,
  mapPublisherState,
  type PublisherApplyInput,
  type PublisherApplyResult,
  type PublisherPayoutList,
  type PublisherPhotoResult,
  type PublisherState,
} from './types';

/**
 * Kullanıcı tarafı yayıncılık başvurusu —
 * supabase/migrations/20270230400000_publisher_program_applications.sql ve
 * 20270230410000_publisher_admin_panel_and_payouts.sql sözleşmesi.
 * Tablolar RLS ile kapalıdır; tüm okuma/yazma bu RPC'lerden yapılır.
 */

const RPC_ERROR_KEYS: Record<string, TranslationKey> = {
  not_authenticated: 'errors.sessionRequired',
  forbidden: 'errors.sessionRequired',
  applications_closed: 'publisher.error.applicationsClosed',
  application_already_submitted: 'publisher.error.alreadySubmitted',
  application_not_found: 'publisher.error.noApplication',
  application_locked: 'publisher.error.locked',
  application_approved_locked: 'publisher.error.locked',
  conditions_required: 'publisher.error.conditionsRequired',
  photos_required: 'publisher.error.photosRequired',
  photo_limit_reached: 'publisher.error.photoLimit',
  photo_not_found: 'publisher.error.photoUpload',
  photo_already_registered: 'publisher.error.photoUpload',
  invalid_photo_path: 'publisher.error.photoUpload',
  invalid_mime_type: 'publisher.error.photoType',
  invalid_file_size: 'publisher.error.photoSize',
  invalid_country_code: 'publisher.error.country',
  invalid_contact_email: 'publisher.error.email',
  invalid_wallet_address: 'publisher.error.walletAddress',
  invalid_payout_asset: 'publisher.error.walletAddress',
  invalid_payout_network: 'publisher.error.walletAddress',
  account_not_active: 'publisher.error.accountNotActive',
  payout_not_found: 'publisher.error.payoutNotFound',
  payout_already_confirmed: 'publisher.error.alreadyConfirmed',
  payout_closed: 'publisher.error.payoutClosed',
  reason_required: 'publisher.error.reasonRequired',
  session_required: 'errors.sessionRequired',
};

export function publisherRpcError(
  error: { message?: string; code?: string },
  fallback: TranslationKey
): DataError {
  const message = (error.message ?? '').toLowerCase();
  const entry = Object.entries(RPC_ERROR_KEYS).find(([key]) => message.includes(key));
  return new DataError(entry ? entry[1] : fallback, error.code, error);
}

/** Başvuru ekranının tek yüklemesi: şartlar, fotoğraflar, durum ve cüzdan. */
export async function fetchPublisherState(): Promise<PublisherState> {
  const { data, error } = await supabase.rpc('publisher_application_state');
  if (error) throw publisherRpcError(error, 'errors.loadFailed');
  return mapPublisherState(data);
}

/** taslak = submit false; gönderim = submit true (sunucu eksikleri yeniden denetler). */
export async function submitPublisherApplication(
  input: PublisherApplyInput
): Promise<PublisherApplyResult> {
  const { data, error } = await supabase.rpc('publisher_apply', {
    p_data: {
      country_code: input.countryCode || null,
      contact_email: input.contactEmail.trim(),
      payout_asset: input.payoutAsset,
      payout_network: input.payoutNetwork,
      payout_address: normalizeCryptoAddress(input.payoutAddress),
      about: input.about.trim(),
      accepted_conditions: input.acceptedConditions,
      terms_accepted: input.termsAccepted,
      submit: input.submit,
    },
  });
  if (error) throw publisherRpcError(error, 'publisher.error.submit');
  return mapApplyResult(data);
}

/** Sunucuya kaydedilen fotoğrafın kotası ve sırası döner. */
export async function registerPublisherPhoto(
  storagePath: string,
  mimeType: string,
  sizeBytes: number
): Promise<PublisherPhotoResult> {
  const { data, error } = await supabase.rpc('publisher_register_photo', {
    p_storage_path: storagePath,
    p_mime_type: mimeType,
    p_size_bytes: sizeBytes,
  });
  if (error) throw publisherRpcError(error, 'publisher.error.photoUpload');
  return mapPhotoResult(data);
}

export async function deletePublisherPhoto(photoId: string): Promise<void> {
  const { error } = await supabase.rpc('publisher_delete_photo', { p_photo_id: photoId });
  if (error) throw publisherRpcError(error, 'publisher.error.photoDelete');
}

/** İncelemedeki başvuruyu kullanıcının geri çekmesi. */
export async function withdrawPublisherApplication(): Promise<void> {
  const { error } = await supabase.rpc('publisher_withdraw_application');
  if (error) throw publisherRpcError(error, 'publisher.error.withdraw');
}

export async function fetchPublisherPayouts(): Promise<PublisherPayoutList> {
  const { data, error } = await supabase.rpc('publisher_payouts_mine');
  if (error) throw publisherRpcError(error, 'errors.loadFailed');
  return mapPayoutList(data);
}

/** "Evet geldi, gördüm" onayı. */
export async function acknowledgePublisherPayout(payoutId: string): Promise<void> {
  const { error } = await supabase.rpc('publisher_payout_acknowledge', { p_payout_id: payoutId });
  if (error) throw publisherRpcError(error, 'publisher.error.acknowledge');
}

/** Ödeme ulaşmadıysa itiraz; yönetici paneline düşer. */
export async function disputePublisherPayout(payoutId: string, reason: string): Promise<void> {
  const { error } = await supabase.rpc('publisher_payout_dispute', {
    p_payout_id: payoutId,
    p_reason: reason.trim(),
  });
  if (error) throw publisherRpcError(error, 'publisher.error.dispute');
}
