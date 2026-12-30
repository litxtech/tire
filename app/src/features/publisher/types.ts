import type { CryptoAsset, CryptoNetwork } from '@/features/earnings/types';

/** Yayıncılık başvurusunun sunucudaki durumu. */
export type PublisherApplicationStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'withdrawn';

/** Ödeme makbuzunun kullanıcı tarafındaki durumu. */
export type PublisherPayoutStatus = 'sent' | 'acknowledged' | 'disputed' | 'resolved';

export interface PublisherCondition {
  code: string;
  textTr: string;
  textEn: string;
  required: boolean;
}

/** Fotoğraf inceleme durumu; sunucu 'submitted' | 'accepted' | 'rejected' yazar. */
export type PublisherPhotoReview = 'submitted' | 'accepted' | 'rejected';

export interface PublisherPhoto {
  id: string;
  path: string;
  mimeType: string;
  sizeBytes: number;
  ordinal: number;
  reviewStatus: PublisherPhotoReview;
  reviewNote: string | null;
}

export interface PublisherApplication {
  id: string;
  status: PublisherApplicationStatus;
  countryCode: string | null;
  contactEmail: string | null;
  payoutAsset: CryptoAsset | null;
  payoutNetwork: CryptoNetwork | null;
  /** Yalnız maskeli değer; ham adres istemciye hiç gönderilmez. */
  payoutAddressMasked: string | null;
  about: string | null;
  conditionVersion: string | null;
  acceptedConditions: string[];
  submittedAt: string | null;
  reviewedAt: string | null;
  decisionNote: string | null;
  photoCount: number;
}

export interface PublisherWallet {
  availableMinor: number;
  pendingMinor: number;
  receivableMinor: number;
  withdrawnMinor: number;
}

export interface PublisherState {
  applicationsOpen: boolean;
  requiredPhotos: number;
  conditionVersion: string;
  conditions: PublisherCondition[];
  payoutOptions: { assets: CryptoAsset[]; networks: CryptoNetwork[] };
  application: PublisherApplication | null;
  photos: PublisherPhoto[];
  wallet: PublisherWallet;
}

export interface PublisherPayout {
  id: string;
  amountMinor: number;
  currency: string;
  asset: CryptoAsset | null;
  network: CryptoNetwork | null;
  addressMasked: string | null;
  reference: string | null;
  status: PublisherPayoutStatus;
  note: string | null;
  sentAt: string | null;
  acknowledgedAt: string | null;
  disputedAt: string | null;
  disputeReason: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
}

export interface PublisherPayoutList {
  payouts: PublisherPayout[];
  totalPaidMinor: number;
  awaitingConfirm: number;
}

export interface PublisherApplyResult {
  id: string;
  status: PublisherApplicationStatus;
  photoCount: number;
  requiredPhotos: number;
  missingConditions: number;
}

export interface PublisherPhotoResult {
  id: string;
  ordinal: number;
  path: string;
  applicationId: string;
  photoCount: number;
  requiredPhotos: number;
}

/** Başvuru formunun sunucuya gönderilen alanları. */
export interface PublisherApplyInput {
  countryCode: string | null;
  contactEmail: string;
  payoutAsset: CryptoAsset;
  payoutNetwork: CryptoNetwork;
  payoutAddress: string;
  about: string;
  acceptedConditions: string[];
  termsAccepted: boolean;
  submit: boolean;
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

function int(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : 0;
}

function bool(value: unknown): boolean {
  return value === true || value === 'true';
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function mapCondition(row: Record<string, unknown>): PublisherCondition {
  return {
    code: text(row.code),
    textTr: text(row.text_tr),
    textEn: text(row.text_en),
    required: bool(row.required),
  };
}

function mapPhoto(row: Record<string, unknown>): PublisherPhoto {
  const review = text(row.review_status, 'submitted');
  return {
    id: text(row.id),
    path: text(row.path),
    mimeType: text(row.mime_type, 'image/jpeg'),
    sizeBytes: int(row.size_bytes),
    ordinal: int(row.ordinal),
    reviewStatus: review === 'accepted' || review === 'rejected' ? review : 'submitted',
    reviewNote: nullableText(row.review_note),
  };
}

function mapApplication(row: Record<string, unknown> | null): PublisherApplication | null {
  if (!row || !row.id) return null;
  return {
    id: text(row.id),
    status: (text(row.status, 'draft') as PublisherApplicationStatus) || 'draft',
    countryCode: nullableText(row.country_code),
    contactEmail: nullableText(row.contact_email),
    payoutAsset: (nullableText(row.payout_asset) as CryptoAsset | null) ?? null,
    payoutNetwork: (nullableText(row.payout_network) as CryptoNetwork | null) ?? null,
    payoutAddressMasked: nullableText(row.payout_address_masked),
    about: nullableText(row.about),
    conditionVersion: nullableText(row.condition_version),
    acceptedConditions: stringList(row.accepted_conditions),
    submittedAt: nullableText(row.submitted_at),
    reviewedAt: nullableText(row.reviewed_at),
    decisionNote: nullableText(row.decision_note),
    photoCount: int(row.photo_count),
  };
}

function mapWallet(row: Record<string, unknown> | null | undefined): PublisherWallet {
  const source = (row ?? {}) as Record<string, unknown>;
  return {
    availableMinor: int(source.available_minor),
    pendingMinor: int(source.pending_minor),
    receivableMinor: int(source.receivable_minor),
    withdrawnMinor: int(source.withdrawn_minor),
  };
}

export function mapPublisherState(raw: unknown): PublisherState {
  const row = (raw ?? {}) as Record<string, unknown>;
  const options = (row.payout_options ?? {}) as Record<string, unknown>;
  const conditions = Array.isArray(row.conditions) ? row.conditions : [];
  const photos = Array.isArray(row.photos) ? row.photos : [];
  return {
    applicationsOpen: bool(row.applications_open),
    requiredPhotos: Math.max(1, int(row.required_photos) || 5),
    conditionVersion: text(row.condition_version, '2026-12'),
    conditions: conditions.map((item) => mapCondition(item as Record<string, unknown>)),
    payoutOptions: {
      assets: stringList(options.assets) as CryptoAsset[],
      networks: stringList(options.networks) as CryptoNetwork[],
    },
    application: mapApplication(
      row.application && typeof row.application === 'object'
        ? (row.application as Record<string, unknown>)
        : null
    ),
    photos: photos.map((item) => mapPhoto(item as Record<string, unknown>)),
    wallet: mapWallet(row.wallet as Record<string, unknown> | undefined),
  };
}

export function mapPayoutList(raw: unknown): PublisherPayoutList {
  const row = (raw ?? {}) as Record<string, unknown>;
  const payouts = Array.isArray(row.payouts) ? row.payouts : [];
  return {
    payouts: payouts.map((item) => mapPayout(item as Record<string, unknown>)),
    totalPaidMinor: int(row.total_paid_minor),
    awaitingConfirm: int(row.awaiting_confirm),
  };
}

function mapPayout(row: Record<string, unknown>): PublisherPayout {
  return {
    id: text(row.id),
    amountMinor: int(row.amount_minor),
    currency: text(row.currency, 'USD'),
    asset: (nullableText(row.asset) as CryptoAsset | null) ?? null,
    network: (nullableText(row.network) as CryptoNetwork | null) ?? null,
    addressMasked: nullableText(row.address_masked),
    reference: nullableText(row.reference),
    status: (text(row.status, 'sent') as PublisherPayoutStatus) || 'sent',
    note: nullableText(row.note),
    sentAt: nullableText(row.sent_at),
    acknowledgedAt: nullableText(row.acknowledged_at),
    disputedAt: nullableText(row.disputed_at),
    disputeReason: nullableText(row.dispute_reason),
    resolvedAt: nullableText(row.resolved_at),
    resolutionNote: nullableText(row.resolution_note),
  };
}

export function mapApplyResult(raw: unknown): PublisherApplyResult {
  const row = (raw ?? {}) as Record<string, unknown>;
  return {
    id: text(row.id),
    status: (text(row.status, 'draft') as PublisherApplicationStatus) || 'draft',
    photoCount: int(row.photo_count),
    requiredPhotos: Math.max(1, int(row.required_photos) || 5),
    missingConditions: int(row.missing_conditions),
  };
}

export function mapPhotoResult(raw: unknown): PublisherPhotoResult {
  const row = (raw ?? {}) as Record<string, unknown>;
  return {
    id: text(row.id),
    ordinal: int(row.ordinal),
    path: text(row.path),
    applicationId: text(row.application_id),
    photoCount: int(row.photo_count),
    requiredPhotos: Math.max(1, int(row.required_photos) || 5),
  };
}
