import { Platform } from 'react-native';

/**
 * Google Play "External Content Links" (ECL) link-out akışı.
 *
 * Program kuralları, mağaza dışı ödemeye giden bağlantının düz bir tarayıcı
 * çağrısıyla açılmasını DEĞİL, Play Billing Library'nin external content links
 * API'leriyle açılmasını zorunlu kılıyor (minimum 8.2.1; bu projede
 * openiap-google 4.4.1 üzerinden Play Billing 9.1.0 çözülüyor). Sadece Play
 * şu üç şeyi yapabiliyor:
 *   1. kullanıcıyı bilgi ekranıyla bilgilendirmek (ve ebeveyn ayarlarını uygulamak),
 *   2. her link-out için taze bir externalTransactionToken üretmek,
 *   3. işlemin Google'a bildirilebilmesinin zincirini kurmak.
 * Token olmadan web'de tamamlanan satın alma bildirilemez; bildirim zorunlu ve
 * son raporlama tarihi 1 Şubat 2027.
 *
 * Bu yüzden burada "API çalışmazsa düz tarayıcıyla açalım" seçeneği YOK: o yol
 * doğrudan steering ihlali. Play uygun değilse bağlantı hiç açılmaz ve
 * kart sessizce kaybolur (sunucu kapısı gibi istemci de fail-closed).
 *
 * Yalnızca Android kullanılır. iOS'un StoreKit external purchase entitlement'ı
 * yok (ve bölgesi AB + BR + JP; Türkiye/ABD değil), o yüzden iOS'ta kart
 * zaten çizilmiyor; bkz. WebLinkoutCard.
 */

const ECL_PROGRAM = 'external-content-link';
const ECL_TOKEN_PARAM = 'ecl_token';

export type EclOpenReason =
  | 'opened'
  | 'cancelled'
  | 'not_android'
  | 'module_missing'
  | 'api_missing'
  | 'not_available'
  | 'no_token'
  | 'launch_refused'
  | 'error';

export interface EclOpenResult {
  opened: boolean;
  reason: EclOpenReason;
  detail?: string;
}

interface ProgramAvailabilityLike {
  isAvailable?: boolean | null;
}

interface ReportingDetailsLike {
  externalTransactionToken?: string | null;
}

interface LaunchExternalLinkParamsLike {
  billingProgram: string;
  externalTransactionToken?: string | null;
  launchMode: string;
  linkType: string;
  linkUri: string;
}

/**
 * expo-iap'ın ECL yüzeyi. Modül bilinçli olarak lazy ve gevşek tipli: native
 * modülün olmadığı bir derlemede (ör. web) import patlamasın, tek bir
 * fonksiyonun eksikliği tüm coin akışını kırmasın.
 */
interface EclIapModule {
  isBillingProgramAvailableAndroid?: (program: string) => Promise<ProgramAvailabilityLike>;
  createBillingProgramReportingDetailsAndroid?: (program: string) => Promise<ReportingDetailsLike>;
  launchExternalLinkAndroid?: (params: LaunchExternalLinkParamsLike) => Promise<boolean>;
}

let cachedModule: EclIapModule | null | undefined;

function iapModule(): EclIapModule | null {
  if (cachedModule !== undefined) return cachedModule;
  try {
    cachedModule = require('expo-iap') as EclIapModule;
  } catch {
    cachedModule = null;
  }
  return cachedModule;
}

/**
 * Token'ı hedef adrese taşır. Google'ın istediği tam olarak bu: token
 * link-out anında harici siteye verilir, web tarafı ödemenin Google'a
 * bildirilmesinde kullanır.
 */
export function withEclToken(url: string, token: string): string {
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}${ECL_TOKEN_PARAM}=${encodeURIComponent(token)}`;
}

function errorDetail(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return '';
}

/**
 * Kullanıcıyı web mağazasına Play'in kendi API'siyle yönlendirir.
 * opened=false dönen her durumda hiçbir tarayıcı açılmaz.
 */
export async function openExternalContentLink(url: string): Promise<EclOpenResult> {
  if (Platform.OS !== 'android') return { opened: false, reason: 'not_android' };
  const iap = iapModule();
  if (!iap) return { opened: false, reason: 'module_missing' };
  if (
    !iap.isBillingProgramAvailableAndroid ||
    !iap.createBillingProgramReportingDetailsAndroid ||
    !iap.launchExternalLinkAndroid
  ) {
    return { opened: false, reason: 'api_missing' };
  }

  try {
    // Uygunluk cihazda ve hesapta Play tarafından belirlenir: kayıt onaylanmamışsa,
    // kullanıcı ABD dışındaysa veya Play Store sürümü API'yi desteklemiyorsa
    // bağlantı burada kapanır. Sunucu kapısı buna güvenmek zorunda değildir;
    // ikisi birlikte çalışır.
    const availability = await iap.isBillingProgramAvailableAndroid(ECL_PROGRAM);
    if (!availability?.isAvailable) return { opened: false, reason: 'not_available' };

    // Token önbelleğe alınmaz; Google her link-out için yenisini ister.
    const details = await iap.createBillingProgramReportingDetailsAndroid(ECL_PROGRAM);
    const token = (details?.externalTransactionToken ?? '').trim();
    if (!token) return { opened: false, reason: 'no_token' };

    const launched = await iap.launchExternalLinkAndroid({
      billingProgram: ECL_PROGRAM,
      externalTransactionToken: token,
      // Play yönlendirmeyi kendisi yapar: bilgi ekranı + harici tarayıcı.
      launchMode: 'launch-in-external-browser-or-app',
      linkType: 'link-to-digital-content-offer',
      linkUri: withEclToken(url, token),
    });

    return launched ? { opened: true, reason: 'opened' } : { opened: false, reason: 'launch_refused' };
  } catch (error) {
    const detail = errorDetail(error);
    // Kullanıcı Play'in bilgi ekranını iptal etti: hata değil, beklenen durum.
    if (/cancel/i.test(detail)) return { opened: false, reason: 'cancelled', detail };
    return { opened: false, reason: 'error', detail };
  }
}
