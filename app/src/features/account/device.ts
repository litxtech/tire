import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';

type IconName = ComponentProps<typeof Ionicons>['name'];

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64UrlToBytes(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of normalized) {
    if (char === '=') break;
    const value = BASE64_ALPHABET.indexOf(char);
    if (value < 0) continue;
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

export function jwtSessionId(accessToken: string | null | undefined): string | null {
  if (!accessToken) return null;
  try {
    const payload = accessToken.split('.')[1];
    if (!payload) return null;
    const bytes = base64UrlToBytes(payload);
    let decoded = '';
    for (const byte of bytes) decoded += String.fromCharCode(byte);
    const json = JSON.parse(decoded) as { session_id?: string };
    return typeof json.session_id === 'string' ? json.session_id : null;
  } catch {
    return null;
  }
}

export interface DeviceInfo {
  icon: IconName;
  platform: string;
  browser: string | null;
  isApp: boolean;
}

export function parseUserAgent(userAgent: string | null | undefined): DeviceInfo {
  const ua = userAgent ?? '';
  let icon: IconName = 'desktop-outline';
  let platform = '';

  if (/iphone/i.test(ua)) {
    icon = 'phone-portrait-outline';
    platform = 'iPhone';
  } else if (/ipad/i.test(ua)) {
    icon = 'tablet-portrait-outline';
    platform = 'iPad';
  } else if (/android/i.test(ua)) {
    icon = 'phone-portrait-outline';
    platform = 'Android';
  } else if (/macintosh|mac os x/i.test(ua)) {
    icon = 'laptop-outline';
    platform = 'Mac';
  } else if (/windows/i.test(ua)) {
    icon = 'desktop-outline';
    platform = 'Windows';
  } else if (/linux/i.test(ua)) {
    icon = 'desktop-outline';
    platform = 'Linux';
  }

  const isApp = /sigo|expo|okhttp/i.test(ua);
  let browser: string | null = null;
  if (isApp) browser = null;
  else if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/chrome|crios/i.test(ua)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/safari/i.test(ua)) browser = 'Safari';

  return { icon, platform, browser, isApp };
}
