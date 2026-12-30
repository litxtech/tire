export type ContentModule = 'wallet' | 'invite' | 'agency';

export type ContentNoteSeverity = 'info' | 'warning' | 'critical';

/** Sunucudaki content_notes satırının uygulamaya çözülmüş (tek dil) hali. */
export interface ContentNote {
  id: string;
  module: ContentModule;
  severity: ContentNoteSeverity;
  title: string;
  body: string;
}

/** app_content_bundle(p_locale) yanıtı. */
export interface ContentBundle {
  locale: string;
  notes: ContentNote[];
  /** Canlı metin ezmeleri: sözlük anahtarı → o dildeki yeni metin. */
  texts: Record<string, string>;
}
