import { toFeedError } from '@/features/feed/api';
import type { TranslationKey } from '@/i18n';
import { supabase } from '@/services/supabase';

/** Kampanyanın içinde bulunabileceği durumlar (sunucu `user_blasts.status`). */
export type BlastStatus = 'queued' | 'running' | 'paused' | 'done' | 'canceled' | 'failed';

export interface BlastTemplate {
  id: string;
  body: string;
  updatedAt: string | null;
}

export interface BlastProgress {
  blastId: string;
  status: BlastStatus;
  total: number;
  sent: number;
  skipped: number;
  failed: number;
  remaining: number;
  body: string;
}

export interface BlastState {
  allowed: boolean;
  reason: BlastBlockReason | null;
  nextAt: string | null;
  audience: number;
  audienceLimit: number;
  bodyMax: number;
  templateLimit: number;
  active: BlastProgress | null;
  templates: BlastTemplate[];
  /** Kullanıcının otomatik mesajında kayıtlı metin; tek dokunuşla yüklenir. */
  savedBody: string | null;
}

/** Sunucunun `state.reason` değerleri; hepsi birer çeviri anahtarına eşlenir. */
export type BlastBlockReason = 'feature_disabled' | 'not_eligible' | 'blast_active' | 'cooling_down';

const STATUSES: BlastStatus[] = ['queued', 'running', 'paused', 'done', 'canceled', 'failed'];
const REASONS: BlastBlockReason[] = ['feature_disabled', 'not_eligible', 'blast_active', 'cooling_down'];

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function asNumber(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function statusOf(value: unknown): BlastStatus {
  const raw = asString(value);
  return STATUSES.includes(raw as BlastStatus) ? (raw as BlastStatus) : 'queued';
}

function reasonOf(value: unknown): BlastBlockReason | null {
  const raw = asString(value);
  return REASONS.includes(raw as BlastBlockReason) ? (raw as BlastBlockReason) : null;
}

function isTerminal(status: BlastStatus): boolean {
  return status === 'done' || status === 'canceled' || status === 'failed';
}

/** Kampanya ilerlemesinin bitip bitmediği: zamanlayıcı bunu bekler. */
export function blastFinished(progress: BlastProgress | null): boolean {
  return progress === null || isTerminal(progress.status) || progress.remaining === 0;
}

function parseProgress(raw: unknown): BlastProgress | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const blastId = asString(value.blast_id);
  if (!blastId) return null;
  return {
    blastId,
    status: statusOf(value.status),
    total: asNumber(value.total),
    sent: asNumber(value.sent),
    skipped: asNumber(value.skipped),
    failed: asNumber(value.failed),
    remaining: asNumber(value.remaining),
    body: asString(value.body),
  };
}

function parseTemplates(raw: unknown): BlastTemplate[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const value = (item ?? {}) as Record<string, unknown>;
      const id = asString(value.id);
      return id ? { id, body: asString(value.body), updatedAt: asNullableString(value.updated_at) } : null;
    })
    .filter((item): item is BlastTemplate => item !== null);
}

function parseState(raw: unknown): BlastState {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    allowed: value.allowed === true,
    reason: reasonOf(value.reason),
    nextAt: asNullableString(value.next_at),
    audience: asNumber(value.audience),
    audienceLimit: asNumber(value.audience_limit) || 1000,
    bodyMax: asNumber(value.body_max) || 500,
    templateLimit: asNumber(value.template_limit) || 5,
    active: parseProgress(value.active),
    templates: parseTemplates(value.templates),
    savedBody: asNullableString(value.saved_body),
  };
}

async function call(rpc: string, params?: Record<string, unknown>, fallback: TranslationKey = 'errors.unknown') {
  const { data, error } = await supabase.rpc(rpc, params);
  if (error) throw toFeedError(error, fallback);
  return data;
}

/**
 * Arayüz kapısı: özellik açık ve hesap toplu mesaj gönderebiliyor mu?
 * Sekme her açıldığında sorgu atmasın diye oturum başına bir kez önbelleğe alınır;
 * hata durumunda "görünmez" kabul edilir (kapı sıkı, davetkâr değil).
 */
let accessCache: Promise<boolean> | null = null;

export function fetchBulkSendAccess(): Promise<boolean> {
  if (!accessCache) {
    // Supabase'in sorgu yürütücüsü tam bir Promise değil, PromiseLike döndürür.
    accessCache = Promise.resolve(
      supabase.rpc('user_blast_access').then(({ data, error }) => !error && data === true)
    ).catch(() => false);
  }
  return accessCache;
}

/** Profil cinsiyeti/özellik anahtarı değiştiğinde kapı yeniden sorulur. */
export function resetBulkSendAccess(): void {
  accessCache = null;
}

export async function fetchBlastState(): Promise<BlastState> {
  return parseState(await call('user_blast_state', undefined, 'bulkMessage.errors.load'));
}

export async function saveBlastTemplate(body: string, id?: string | null): Promise<BlastTemplate> {
  const data = await call('user_blast_template_save', { p_body: body, p_id: id ?? null }, 'bulkMessage.errors.save');
  const value = (data ?? {}) as Record<string, unknown>;
  return { id: asString(value.id), body: asString(value.body), updatedAt: asNullableString(value.updated_at) };
}

export async function deleteBlastTemplate(id: string): Promise<void> {
  await call('user_blast_template_delete', { p_id: id }, 'bulkMessage.errors.save');
}

/** Kampanyayı oluşturur ve ilk partiyi anında gönderir. */
export async function createBlast(body: string): Promise<BlastProgress | null> {
  return parseProgress(await call('user_blast_create', { p_body: body }, 'bulkMessage.errors.send'));
}

/** Uygulama açıkken gönderimi ilerletir (ilerleme çubuğu bundan beslenir). */
export async function runBlast(blastId: string, batch = 60): Promise<BlastProgress | null> {
  return parseProgress(
    await call('user_blast_run', { p_blast_id: blastId, p_batch: batch }, 'bulkMessage.errors.send'),
  );
}

export async function fetchBlastStatus(blastId: string): Promise<BlastProgress | null> {
  const data = await call('user_blast_status', { p_blast_id: blastId }, 'bulkMessage.errors.load');
  return parseProgress((data as Record<string, unknown> | null)?.blast);
}

export async function cancelBlast(blastId: string): Promise<BlastProgress | null> {
  return parseProgress(await call('user_blast_cancel', { p_blast_id: blastId }, 'bulkMessage.errors.send'));
}
