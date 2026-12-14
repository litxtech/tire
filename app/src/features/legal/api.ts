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
