/**
 * Merkezi ortam değişkenleri.
 * NOT: Expo yalnızca `process.env.EXPO_PUBLIC_*` biçimindeki STATİK referansları
 * build sırasında inline eder; bu yüzden dinamik erişim (process.env[name]) kullanma.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const mediaApiUrl = process.env.EXPO_PUBLIC_MEDIA_API_URL;
const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Ortam değişkeni eksik: ${name} (app/.env dosyasını kontrol et)`);
  }
  return value;
}

/** Mapbox istemci token'ı public (pk.) olmalıdır; secret (sk.) token asla bundle'a girmez. */
function publicMapboxToken(value: string | undefined): string | null {
  const token = value?.trim();
  return token && token.startsWith('pk.') ? token : null;
}

export const env = {
  supabaseUrl: required('EXPO_PUBLIC_SUPABASE_URL', supabaseUrl),
  supabaseKey: required('EXPO_PUBLIC_SUPABASE_KEY', supabaseKey),
  mediaApiUrl: required('EXPO_PUBLIC_MEDIA_API_URL', mediaApiUrl),
  mapboxToken: publicMapboxToken(mapboxToken),
} as const;
