import { supabase } from '@/services/supabase';
import type { ContentBundle, ContentModule, ContentNote, ContentNoteSeverity } from './types';

const MODULES: ContentModule[] = ['wallet', 'invite', 'agency'];
const SEVERITIES: ContentNoteSeverity[] = ['info', 'warning', 'critical'];

function normalizeNote(raw: unknown): ContentNote | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<ContentNote>;
  if (typeof item.id !== 'string' || typeof item.body !== 'string') return null;
  if (!item.body.trim()) return null;
  if (!MODULES.includes(item.module as ContentModule)) return null;
  return {
    id: item.id,
    module: item.module as ContentModule,
    severity: SEVERITIES.includes(item.severity as ContentNoteSeverity)
      ? (item.severity as ContentNoteSeverity)
      : 'info',
    title: typeof item.title === 'string' ? item.title : '',
    body: item.body,
  };
}

/**
 * Canlı içerik paketi: modül notları (istenen dile çözülmüş) ve o dildeki metin ezmeleri.
 * Sunucu RPC'si `app_content_bundle(p_locale)` anon + authenticated için açıktır.
 */
export async function fetchContentBundle(locale: string): Promise<ContentBundle> {
  const { data, error } = await supabase.rpc('app_content_bundle', { p_locale: locale });
  if (error) throw new Error(`app_content_bundle: ${error.message}`);
  const raw = (data ?? null) as Partial<ContentBundle> | null;

  const notes = Array.isArray(raw?.notes)
    ? (raw!.notes as unknown[]).map(normalizeNote).filter((note): note is ContentNote => note !== null)
    : [];

  const texts: Record<string, string> = {};
  if (raw?.texts && typeof raw.texts === 'object') {
    for (const [key, value] of Object.entries(raw.texts)) {
      if (typeof value === 'string' && value.trim().length > 0) texts[key] = value;
    }
  }

  return {
    locale: typeof raw?.locale === 'string' && raw.locale ? raw.locale : locale,
    notes,
    texts,
  };
}
