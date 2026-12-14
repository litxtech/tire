import * as Linking from 'expo-linking';

/**
 * Supabase e-posta yönlendirmeleri.
 * Dashboard'da `uri_allow_list` içinde `sigo://**` (eski derlemeler için `six7://**`)
 * ve dev için `exp://**` bulunmalı.
 */
export function authRedirectUrl(path: '/auth/callback' | '/reset-password'): string {
  return Linking.createURL(path);
}

export interface AuthRedirectParams {
  accessToken: string | null;
  refreshToken: string | null;
  code: string | null;
  type: string | null;
  error: string | null;
  errorDescription: string | null;
}

function paramsFromSearch(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

/** E-posta bağlantıları token'ları URL fragment'ında (implicit flow) taşır. */
export function parseAuthRedirect(url: string | null | undefined): AuthRedirectParams {
  const empty: AuthRedirectParams = {
    accessToken: null,
    refreshToken: null,
    code: null,
    type: null,
    error: null,
    errorDescription: null,
  };
  if (!url) return empty;

  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const query = queryIndex >= 0 ? url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined) : '';

  const merged = new URLSearchParams();
  for (const source of [paramsFromSearch(query), paramsFromSearch(hash)]) {
    source.forEach((value, key) => {
      if (!merged.has(key)) merged.set(key, value);
    });
  }

  return {
    accessToken: merged.get('access_token'),
    refreshToken: merged.get('refresh_token'),
    code: merged.get('code'),
    type: merged.get('type'),
    error: merged.get('error'),
    errorDescription: merged.get('error_description') ?? merged.get('error_code'),
  };
}
