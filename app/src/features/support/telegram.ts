import { Linking } from 'react-native';

/**
 * Yönetici panelinden gelen destek bağlantısını (ör. Telegram grubu) uygulama
 * dışında açar. Yalnızca https adresleri kabul edilir; açılamazsa hata
 * uygulamayı etkilemez.
 */
export function openSupportLink(url: string): void {
  const target = url.trim();
  if (!/^https:\/\/\S+$/i.test(target)) return;
  void Linking.openURL(target).catch(() => undefined);
}

/** Bağlantının ekranda gösterilecek kısa hâli (protokol olmadan). */
export function supportLinkDisplay(url: string): string {
  return url
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
}
