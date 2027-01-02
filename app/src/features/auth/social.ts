import {
  GoogleSignin,
  isErrorWithCode,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { Platform } from 'react-native';
import { env } from '@/config/env';
import { supabase } from '@/services/supabase';
import { createSessionFromTokens } from './api';
import { authRedirectUrl, parseAuthRedirect } from './redirect';

type WebBrowserModule = typeof import('expo-web-browser');
let webBrowserModule: WebBrowserModule | null | undefined;

/** Native modül eski/dev derlemede yoksa paketi hiç `require` etmeyiz. */
function webBrowser(): WebBrowserModule | null {
  if (Platform.OS === 'web') return null;
  if (webBrowserModule !== undefined) return webBrowserModule;
  try {
    if (requireOptionalNativeModule('ExpoWebBrowser') == null) {
      webBrowserModule = null;
      return null;
    }
    webBrowserModule = require('expo-web-browser') as WebBrowserModule;
  } catch {
    webBrowserModule = null;
  }
  return webBrowserModule;
}

let googleConfigured = false;

/**
 * iOS giriş onay penceresi ("… şununla giriş yapmak istiyor") açılan URL'nin
 * domainini gösterir. Flow'u kendi domainimizden başlatınca "supabase.co"
 * yerine "sigochat.com" görünür; worker yalnızca kendi Supabase authorize
 * adresine yönlendirir (bkz. sigo-web/src/worker.js).
 */
const SSO_START_URL = 'https://sigochat.com/auth/start';
const SSO_AUTHORIZE_PATH = '/auth/v1/authorize';

function ssoStartUrl(target: string): string {
  try {
    const url = new URL(target);
    const supabaseHost = new URL(env.supabaseUrl).hostname;
    if (url.protocol !== 'https:' || url.hostname !== supabaseHost) return target;
    if (url.pathname !== SSO_AUTHORIZE_PATH) return target;
    return `${SSO_START_URL}?to=${encodeURIComponent(target)}`;
  } catch {
    return target;
  }
}

function configureGoogle() {
  if (googleConfigured) return;
  GoogleSignin.configure({
    webClientId: env.googleWebClientId ?? undefined,
    iosClientId: env.googleIosClientId ?? undefined,
    offlineAccess: false,
  });
  googleConfigured = true;
}

/**
 * Google girişi: varsayılan olarak uygulama içi tarayıcıda tek hesap seçimi.
 * Native seçici yalnızca `EXPO_PUBLIC_GOOGLE_NATIVE=1` ile açılır (bkz. aşağıdaki not).
 */
export async function signInWithGoogle(): Promise<boolean> {
  if (Platform.OS === 'web') {
    const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: origin ? { redirectTo: `${origin}/` } : undefined,
    });
    if (error) throw error;
    return true;
  }

  if (nativeGoogleAvailable()) {
    try {
      return await signInWithGoogleNative();
    } catch (error) {
      if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) return false;
      // SHA-1 imzası GCP'de kayıtlı değilse (DEVELOPER_ERROR) veya istemci kimliği
      // eksikse uygulama içi tarayıcıdaki Supabase OAuth akışına düşeriz.
      if (webBrowser() === null) throw error;
    }
  }
  return signInWithBrowserOAuth('google');
}

/**
 * Native seçici yalnızca açıkça etkinleştirildiyse denenir. Android imza
 * parmak izi Google Cloud'da kayıtlı değilken native çağrı hesap seçiminden
 * sonra hata veriyor ve ardından web seçicisi açıldığı için kullanıcı
 * e-postasını iki kez seçmek zorunda kalıyordu.
 */
function nativeGoogleAvailable(): boolean {
  if (!env.googleNative || !env.googleWebClientId) return false;
  if (Platform.OS === 'ios') return Boolean(env.googleIosClientId);
  return Platform.OS === 'android';
}

async function signInWithGoogleNative(): Promise<boolean> {
  if (!env.googleWebClientId) throw new Error('google_not_configured');
  if (Platform.OS === 'ios' && !env.googleIosClientId) {
    throw new Error('google_not_configured');
  }

  configureGoogle();
  if (Platform.OS === 'android') {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  }

  let result: Awaited<ReturnType<typeof GoogleSignin.signIn>>;
  try {
    result = await GoogleSignin.signIn();
  } catch (error) {
    if (isErrorWithCode(error) && error.code === statusCodes.SIGN_IN_CANCELLED) {
      return false;
    }
    throw error;
  }

  if (result.type === 'cancelled') return false;
  const idToken = result.data.idToken;
  if (!idToken) throw new Error('google_token_missing');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'google',
    token: idToken,
  });
  if (error) throw error;
  return true;
}

/** Uygulama içi tarayıcı (Custom Tabs / ASWebAuthenticationSession) ile OAuth. */
async function signInWithBrowserOAuth(
  provider: 'google' | 'apple' | 'x' | 'twitch'
): Promise<boolean> {
  const browser = webBrowser();
  if (!browser) throw new Error(`${provider}_web_browser_missing`);
  // Android'de Custom Tab'ı önceden ısıt; ilk açılış gecikmesini azaltır.
  void browser.warmUpAsync().catch(() => undefined);

  const redirectUrl = authRedirectUrl('/auth/callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: redirectUrl, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error(`${provider}_oauth_failed`);

  const result = await browser.openAuthSessionAsync(ssoStartUrl(data.url), redirectUrl, {
    // Android Custom Tab'ı son kullanılanlar listesinde bırakma.
    showInRecents: false,
  });
  if (result.type !== 'success' || !result.url) return false;

  const parsed = parseAuthRedirect(result.url);
  // Kullanıcı sağlayıcı ekranında vazgeçtiyse hata gösterilmez.
  if (parsed.error === 'access_denied') return false;
  if (parsed.error || !parsed.accessToken || !parsed.refreshToken) {
    throw new Error(parsed.errorDescription ?? parsed.error ?? `${provider}_oauth_failed`);
  }
  await createSessionFromTokens(parsed.accessToken, parsed.refreshToken);
  return true;
}

/** X (Twitter) ve Twitch: Supabase'deki OAuth 2.0 sağlayıcıları. */
async function signInWithExternalProvider(provider: 'x' | 'twitch'): Promise<boolean> {
  if (Platform.OS === 'web') {
    const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: origin ? { redirectTo: `${origin}/` } : undefined,
    });
    if (error) throw error;
    return true;
  }
  return signInWithBrowserOAuth(provider);
}

export function signInWithX(): Promise<boolean> {
  return signInWithExternalProvider('x');
}

export function signInWithTwitch(): Promise<boolean> {
  return signInWithExternalProvider('twitch');
}

/**
 * Oturum açık kullanıcıya sosyal sağlayıcı bağlar (Google/Apple/X/Twitch).
 * Supabase manuel kimlik bağlama akışı kullanılır; dönen URL doğrudan
 * uygulama içi tarayıcıda açılır (linkIdentity uç noktası farklı yoldadır).
 */
export async function linkSocialIdentity(provider: 'google' | 'apple' | 'x' | 'twitch'): Promise<boolean> {
  if (Platform.OS === 'web') {
    const origin = (globalThis as { location?: { origin?: string } }).location?.origin;
    const { error } = await supabase.auth.linkIdentity({
      provider,
      options: origin ? { redirectTo: `${origin}/auth/callback` } : undefined,
    });
    if (error) throw error;
    return true;
  }

  const browser = webBrowser();
  if (!browser) throw new Error(`${provider}_web_browser_missing`);
  void browser.warmUpAsync().catch(() => undefined);

  const redirectUrl = authRedirectUrl('/auth/callback');
  const { data, error } = await supabase.auth.linkIdentity({
    provider,
    options: { redirectTo: redirectUrl, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error(`${provider}_oauth_failed`);

  const result = await browser.openAuthSessionAsync(data.url, redirectUrl, {
    showInRecents: false,
  });
  if (result.type !== 'success' || !result.url) return false;

  const parsed = parseAuthRedirect(result.url);
  if (parsed.error === 'access_denied') return false;
  if (parsed.error) {
    throw new Error(parsed.errorDescription ?? parsed.error);
  }

  if (parsed.accessToken && parsed.refreshToken) {
    await createSessionFromTokens(parsed.accessToken, parsed.refreshToken);
    return true;
  }
  if (parsed.code) {
    const flowId = data.flowId ?? undefined;
    let exchanged = await supabase.auth.exchangeCodeForSession(
      parsed.code,
      flowId ? { flowId } : undefined
    );
    if (exchanged.error && flowId) {
      exchanged = await supabase.auth.exchangeCodeForSession(parsed.code);
    }
    if (exchanged.error) throw exchanged.error;
    return true;
  }
  throw new Error(`${provider}_oauth_failed`);
}

/**
 * Apple OAuth akışının sunucu tarafında hazır olup olmadığı (Android için).
 * Supabase'de Apple sağlayıcısının "OAuth secret" alanı boşsa authorize isteği
 * 400 döner; bu durumda buton gösterilmez. Sonuç uygulama çalıştığı sürece
 * önbellekte tutulur (giriş ekranına her gelişte tek istek).
 */
let appleWebProbe: Promise<boolean> | null = null;

export function appleWebOAuthAvailable(): Promise<boolean> {
  if (appleWebProbe) return appleWebProbe;
  appleWebProbe = (async () => {
    const url = `${env.supabaseUrl}/auth/v1/authorize?provider=apple&redirect_to=${encodeURIComponent(
      authRedirectUrl('/auth/callback')
    )}`;
    let timeout: ReturnType<typeof setTimeout> | null = null;
    try {
      const response = await Promise.race([
        fetch(url, { headers: { apikey: env.supabaseKey }, redirect: 'manual' }),
        new Promise<never>((_resolve, reject) => {
          timeout = setTimeout(() => reject(new Error('apple_probe_timeout')), 6000);
        }),
      ]);
      // Yönlendirme izlenmediğinde RN status 0 döndürür; ikisinde de sağlayıcı hazırdır.
      return response.status === 0 || (response.status >= 200 && response.status < 400);
    } catch {
      return false;
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  })();
  return appleWebProbe;
}

/** iOS'ta yerel Sheet, Android'de (veya yerel modül yoksa) tarayıcı OAuth akışı. */
export async function signInWithApple(): Promise<boolean> {
  if (Platform.OS !== 'ios') return signInWithBrowserOAuth('apple');

  const available = await AppleAuthentication.isAvailableAsync();
  if (!available) throw new Error('apple_unavailable');

  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce
  );

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw error;
  }

  if (!credential.identityToken) throw new Error('apple_token_missing');

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;
  return true;
}
