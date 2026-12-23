import { supabase } from '@/services/supabase';

/**
 * Web (litxtech.com) ile aynı kaynaktan, yani Sigo yasal politika CMS'inden
 * (legal_policies / legal_policy_translations) okunan herkese açık politika.
 */
export interface PublicLegalPolicy {
  slug: string;
  locale: string;
  requested_locale: string;
  fallback: boolean;
  title: string;
  body_md: string;
  updated_at: string | null;
  available_languages: string[];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export interface PendingLegalConsent {
  slug: string;
  title: string;
  version: string;
}

/** Kullanıcının güncel sürümünü kabul etmediği zorunlu politikalar. */
export async function fetchPendingLegalConsents(): Promise<PendingLegalConsent[]> {
  const { data, error } = await supabase.rpc('get_pending_legal_consents');
  if (error) throw error;
  if (!Array.isArray(data)) return [];
  return data
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      slug: asString(item.slug),
      title: asString(item.title),
      version: asString(item.version),
    }))
    .filter((item) => item.slug.length > 0);
}

/** Politikaların güncel sürümlerini kullanıcı adına kabul et ve sunucuya kaydet. */
export async function acceptLegalPolicies(slugs: string[]): Promise<void> {
  const { error } = await supabase.rpc('accept_legal_policies', { p_slugs: slugs });
  if (error) throw error;
}

export const CONTENT_CONSENT_VERSION = '2026-12-18';

/** Yükleme öncesi içerik hakları/rıza beyanını kullanıcı adına kaydeder. */
export async function acceptContentConsent(): Promise<void> {
  const { error } = await supabase.rpc('accept_content_consent', { p_version: CONTENT_CONSENT_VERSION });
  if (error) throw error;
}

export async function fetchPublicLegalPolicy(
  slug: string,
  locale: string
): Promise<PublicLegalPolicy | null> {
  const { data, error } = await supabase.rpc('get_public_legal_policy', {
    p_slug: slug,
    p_locale: locale,
  });
  if (error) throw error;
  if (!data || typeof data !== 'object') return null;

  const row = data as Record<string, unknown>;
  const title = asString(row.title);
  const body = asString(row.body_md);
  if (!title || !body) return null;

  return {
    slug: asString(row.slug) || slug,
    locale: asString(row.locale) || locale,
    requested_locale: asString(row.requested_locale) || locale,
    fallback: row.fallback === true,
    title,
    body_md: body,
    updated_at: typeof row.updated_at === 'string' ? row.updated_at : null,
    available_languages: Array.isArray(row.available_languages)
      ? row.available_languages.filter((item): item is string => typeof item === 'string')
      : [],
  };
}
