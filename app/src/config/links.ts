/**
 * Uygulamanın dış bağlantıları — elle düzenlenecek tek yer.
 *
 * Mağaza bağlantıları (App Store / Google Play) ile normal web bağlantıları
 * ayrı bölümlerde durur; birini değiştirmek diğerini etkilemez. Hikâye mağaza
 * rozeti, güncelleme kapısı, mağaza puanı ve web coin mağazası buradaki
 * adresleri kullanır.
 */

// ── Mağaza bağlantıları (App Store / Google Play) ────────────────────────────
export const APP_STORE_URL = 'https://apps.apple.com/app/sigo-video-call/id6845802520';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.sigo.litxtech';

// ── Normal web bağlantıları ──────────────────────────────────────────────────
export const WEBSITE_URL = 'https://sigochat.com';
export const WEB_COIN_STORE_URL = `${WEBSITE_URL}/app/coins`;
/** Uygulamayı paylaş sayfası: uygulama içi ekranın ve paylaşılan bağlantının adresi. */
export const APP_SHARE_URL = `${WEBSITE_URL}/sigo/app`;
/**
 * Android APK indirme sayfası. Google Play dışından kurulan cihazlarda (Huawei,
 * doğrudan APK) güncelleme ekranı Play bağlantısı yerine bu adresi açar.
 */
export const ANDROID_DOWNLOAD_URL = `${WEBSITE_URL}/indir`;
