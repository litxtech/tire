/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
  readonly VITE_AI_API_URL?: string;
  /** Medya işçisi; destek yanıtlarındaki resim/video buradan yüklenir. */
  readonly VITE_MEDIA_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
