import { Redirect, useLocalSearchParams, type Href } from 'expo-router';

/**
 * Yönetim panelinden kaldırılan Destek gelen kutusunun eski adreslerini
 * uygulama içi /destek* ekranlarına taşır. Sorgu parametreleri (ticket,
 * conversation, channel) olduğu gibi korunur; böylece eski bildirim ve
 * bağlantılar doğrudan ilgili sohbete/talebe düşer.
 */
export function LegacyRedirect({ to }: { to: string }) {
  const params = useLocalSearchParams();
  const query = Object.entries(params)
    .filter(([, value]) => typeof value === 'string' && value.length > 0)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`)
    .join('&');
  return <Redirect href={(query ? `${to}?${query}` : to) as Href} />;
}
