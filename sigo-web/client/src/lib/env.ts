export interface WebEnv {
  supabaseUrl: string;
  supabaseKey: string;
  mediaApiUrl: string;
}

function read(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing web environment variable ${name}`);
  }
  return value;
}

export const env: WebEnv = {
  supabaseUrl: read('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL),
  supabaseKey: read('VITE_SUPABASE_ANON_KEY', import.meta.env.VITE_SUPABASE_ANON_KEY),
  mediaApiUrl: read('VITE_MEDIA_API_URL', import.meta.env.VITE_MEDIA_API_URL).replace(/\/+$/, ''),
};
