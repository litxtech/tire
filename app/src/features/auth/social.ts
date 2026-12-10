import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '@/services/supabase';
import { createSessionFromTokens } from './api';
import { authRedirectUrl, parseAuthRedirect } from './redirect';

/** Tarayıcı üzerinden OAuth akışı kullanan sağlayıcılar. */
export type BrowserProvider = 'google' | 'twitter' | 'twitch';

export async function signInWithProvider(provider: BrowserProvider): Promise<boolean> {
  const redirectTo = authRedirectUrl('/auth/callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('oauth_url_missing');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;

  const parsed = parseAuthRedirect(result.url);
  if (parsed.error) throw new Error(parsed.errorDescription ?? parsed.error);
  if (parsed.accessToken && parsed.refreshToken) {
    await createSessionFromTokens(parsed.accessToken, parsed.refreshToken);
    return true;
  }
  if (parsed.code) {
    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(parsed.code);
    if (exchangeError) throw exchangeError;
    return true;
  }
  throw new Error('oauth_tokens_missing');
}

export async function signInWithApple(): Promise<boolean> {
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
