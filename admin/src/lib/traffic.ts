import type { BadgeTone } from '../components/ui';

// Trafik kanalı sözlüğü. Kanal adları supabase/migrations/
// 20270312000000_traffic_source_channels.sql içindeki acquisition_classify
// tarafından üretilen değerlerdir; burada yalnızca Türkçe görünürlüğü tutulur.
export const CHANNEL_LABELS: Record<string, string> = {
  ai_assistant: 'Yapay zekâ asistanı',
  organic_search: 'Arama motoru',
  app_store: 'Uygulama mağazası',
  direct: 'Direkt giriş',
  telegram: 'Telegram',
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  facebook: 'Facebook',
  twitter_x: 'X (Twitter)',
  threads: 'Threads',
  linkedin: 'LinkedIn',
  pinterest: 'Pinterest',
  reddit: 'Reddit',
  discord: 'Discord',
  snapchat: 'Snapchat',
  email: 'E-posta',
  paid_ads: 'Ücretli reklam',
  campaign: 'Kampanya linki',
  referral_site: 'Başka site',
  app_open: 'Uygulama içi giriş',
  unknown: 'Sınıflandırılmamış',
};

// acquisition_classify sub_channel değerleri (yapay zekâ asistanları).
export const AI_LABELS: Record<string, string> = {
  chatgpt: 'ChatGPT',
  gemini: 'Gemini',
  perplexity: 'Perplexity',
  copilot: 'Copilot',
  claude: 'Claude',
  grok: 'Grok',
  deepseek: 'DeepSeek',
  meta_ai: 'Meta AI',
  le_chat: 'Le Chat',
  other_ai: 'Diğer yapay zekâ',
};

// Uygulama mağazası alt kanalları ve beacon'un store_click "store" değeri.
export const STORE_LABELS: Record<string, string> = {
  play: 'Google Play',
  google_play: 'Google Play',
  'play.google.com': 'Google Play',
  'market.android.com': 'Google Play',
  app_store: 'App Store',
  'apps.apple.com': 'App Store',
  'itunes.apple.com': 'App Store',
  play_installer: 'Play Installer',
  play_intent: 'Play Intent',
};

const CHANNEL_TONES: Record<string, BadgeTone> = {
  ai_assistant: 'violet',
  organic_search: 'blue',
  app_store: 'green',
  direct: 'gray',
  paid_ads: 'amber',
  campaign: 'amber',
  email: 'blue',
  telegram: 'blue',
  whatsapp: 'green',
  instagram: 'violet',
  tiktok: 'slate',
  youtube: 'red',
  facebook: 'blue',
  twitter_x: 'slate',
  unknown: 'slate',
};

// Ziyaretçi listesindeki filtre için en anlamlı sıralama.
export const CHANNEL_FILTER_ORDER: string[] = [
  'ai_assistant',
  'organic_search',
  'app_store',
  'direct',
  'app_open',
  'campaign',
  'paid_ads',
  'email',
  'telegram',
  'whatsapp',
  'instagram',
  'tiktok',
  'youtube',
  'facebook',
  'twitter_x',
  'threads',
  'linkedin',
  'pinterest',
  'reddit',
  'discord',
  'snapchat',
  'referral_site',
  'unknown',
];

export function channelLabel(channel: string | null | undefined): string {
  if (!channel) return CHANNEL_LABELS.unknown;
  return CHANNEL_LABELS[channel] ?? channel;
}

export function channelTone(channel: string | null | undefined): BadgeTone {
  if (!channel) return 'slate';
  return CHANNEL_TONES[channel] ?? 'slate';
}

export function subChannelLabel(
  channel: string | null | undefined,
  sub: string | null | undefined,
): string {
  if (!sub) return channelLabel(channel);
  if (channel === 'ai_assistant') return AI_LABELS[sub] ?? sub;
  if (channel === 'app_store') return STORE_LABELS[sub] ?? sub;
  if (channel === 'direct' && sub === 'oauth') return 'Direkt giriş (oturum yönlendirmesi)';
  return sub;
}

// Oturum satırında gösterilecek tek satırlık kaynak özeti.
export function sourceSummary(row: {
  channel?: string | null;
  sub_channel?: string | null;
  referrer_host?: string | null;
  utm_source?: string | null;
}): string {
  const main = channelLabel(row.channel);
  const detail = row.sub_channel && row.sub_channel !== row.referrer_host
    ? subChannelLabel(row.channel, row.sub_channel)
    : null;
  const host = row.referrer_host ?? (row.utm_source ? `utm:${row.utm_source}` : null);
  return [main, detail && detail !== main ? detail : null, host && host !== detail ? host : null]
    .filter(Boolean)
    .join(' · ');
}
