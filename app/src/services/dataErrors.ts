import type { TranslationKey } from '@/i18n';

/** PostgREST/Supabase hatalarını kullanıcıya gösterilebilir anahtarlara çevirir. */
export class DataError extends Error {
  constructor(
    public readonly messageKey: TranslationKey,
    public readonly code?: string,
    cause?: unknown
  ) {
    super(messageKey);
    this.name = 'DataError';
    if (cause) this.cause = cause;
  }
}

interface PostgrestLike {
  code?: string;
  message?: string;
  status?: number;
}

export function toDataError(error: unknown, fallback: TranslationKey): DataError {
  if (error instanceof DataError) return error;
  const e = error as PostgrestLike | undefined;
  const message = (e?.message ?? (error instanceof Error ? error.message : '')).toLowerCase();
  // AbortController ile kesilen istekler (süre sınırı) tarayıcıya göre
  // "Aborted", "The operation was aborted" veya name=AbortError üretir.
  const aborted =
    (error as { name?: string } | null | undefined)?.name === 'AbortError' ||
    e?.code === 'ABORT_ERR' ||
    /\babort(ed)?\b/.test(message);

  if (
    aborted ||
    /network request failed|failed to fetch|networkerror|load failed|timed out|timeout|network connection was lost|internet connection appears to be offline/.test(
      message
    )
  ) {
    return new DataError('errors.network', e?.code, error);
  }
  if (e?.status === 401 || message.includes('jwt expired') || message.includes('invalid jwt')) {
    return new DataError('errors.sessionRequired', e?.code, error);
  }
  if (e?.code === '23505' || message.includes('duplicate key')) {
    return new DataError('errors.usernameTaken', e?.code, error);
  }
  if (e?.code === '42501' || message.includes('row-level security') || message.includes('permission denied')) {
    return new DataError('errors.sessionRequired', e?.code, error);
  }
  return new DataError(fallback, e?.code, error);
}
