/**
 * Merkezi ortam değişkenleri.
 * NOT: Expo yalnızca `process.env.EXPO_PUBLIC_*` biçimindeki STATİK referansları
 * build sırasında inline eder; bu yüzden dinamik erişim (process.env[name]) kullanma.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_KEY;
const mediaApiUrl = process.env.EXPO_PUBLIC_MEDIA_API_URL;
const mapboxToken = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const googleIosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
const googleNative = process.env.EXPO_PUBLIC_GOOGLE_NATIVE;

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
  googleWebClientId: googleWebClientId?.trim() || null,
  googleIosClientId: googleIosClientId?.trim() || null,
  /**
   * Native Google hesap seçici yalnızca Google Cloud'da Android/iOS OAuth istemcisi
   * kayıtlıysa açılır. Kapalıyken tek seçim uygulama içi tarayıcıda yapılır.
   */
  googleNative: googleNative?.trim() === '1',
} as const;
