/**
 * Uygulamanın açılış ekranı seçenekleri (web yönetim paneli kopyası).
 *
 * Aynı liste üç yerde tutulur ve birebir örtüşmek zorundadır:
 *  - sunucu: platform_settings.app_launch_screen check kısıtı
 *    (supabase/migrations/20270228600000_app_launch_screen.sql)
 *  - mobil uygulama + mobil yönetim paneli: app/src/features/appLaunch/catalog.ts
 *  - bu dosya
 *
 * Yönlendirmenin gerçekten uygulanıp uygulanmayacağına istemci karar verir:
 * seçilen ekran Özellik Kontrolü ile kapalıysa yedek ekrana düşülür.
 */
export const APP_LAUNCH_KEYS = [
  'discover',
  'feed',
  'messages',
  'profile',
  'notifications',
  'calls',
  'wallet',
  'tasks',
  'star',
  'vip',
  'friends',
  'wealth',
  'frames',
  'invite',
  'world_clock',
  'help',
  'settings',
] as const;

export type AppLaunchKey = (typeof APP_LAUNCH_KEYS)[number];

export const APP_LAUNCH_MODES_KEYS = ['every_open', 'first_open', 'resume_last'] as const;
export type AppLaunchMode = (typeof APP_LAUNCH_MODES_KEYS)[number];

export interface AppLaunchOption {
  key: AppLaunchKey;
  label: string;
  group: 'tab' | 'screen';
  route: string;
}

export const APP_LAUNCH_OPTIONS: readonly AppLaunchOption[] = [
  { key: 'discover', label: 'Keşfet', group: 'tab', route: '/' },
  { key: 'feed', label: 'Akış', group: 'tab', route: '/' },
  { key: 'messages', label: 'Mesajlar', group: 'tab', route: '/messages' },
  { key: 'profile', label: 'Profil', group: 'tab', route: '/profile' },
  { key: 'notifications', label: 'Bildirimler', group: 'screen', route: '/notifications' },
  { key: 'calls', label: 'Arama geçmişi', group: 'screen', route: '/calls' },
  { key: 'wallet', label: 'Cüzdan', group: 'screen', route: '/wallet' },
  { key: 'tasks', label: 'Görevler', group: 'screen', route: '/tasks' },
  { key: 'star', label: 'SIGO STAR', group: 'screen', route: '/star' },
  { key: 'vip', label: 'VIP', group: 'screen', route: '/vip' },
  { key: 'friends', label: 'Arkadaşlar', group: 'screen', route: '/friends' },
  { key: 'wealth', label: 'Zenginler', group: 'screen', route: '/wealth' },
  { key: 'frames', label: 'Avatar çerçeveleri', group: 'screen', route: '/frames' },
  { key: 'invite', label: 'Davet', group: 'screen', route: '/invite' },
  { key: 'world_clock', label: 'Dünya saati', group: 'screen', route: '/world-clock' },
  { key: 'help', label: 'Yardım merkezi', group: 'screen', route: '/help' },
  { key: 'settings', label: 'Ayarlar', group: 'screen', route: '/settings' },
];

export const APP_LAUNCH_MODES: readonly {
  key: AppLaunchMode;
  label: string;
  description: string;
}[] = [
  {
    key: 'every_open',
    label: 'Her açılışta',
    description: 'Uygulama ne zaman sıfırdan açılırsa seçilen ekranla açılır.',
  },
  {
    key: 'first_open',
    label: 'Yalnızca ilk açılışta',
    description: 'Seçilen ekran sadece ilk açılışta gösterilir; sonra normal akış devam eder.',
  },
  {
    key: 'resume_last',
    label: 'Son kullanılan sekme',
    description: 'İlk açılıştan sonra kullanıcı kapattığı ekranda yeniden açılır.',
  },
];

const OPTION_BY_KEY = new Map<string, AppLaunchOption>(
  APP_LAUNCH_OPTIONS.map((option) => [option.key, option])
);
const MODE_BY_KEY = new Map<string, AppLaunchMode>(
  APP_LAUNCH_MODES.map((mode) => [mode.key, mode.key])
);

export function appLaunchKeyOr(value: unknown, fallback: AppLaunchKey = 'discover'): AppLaunchKey {
  return typeof value === 'string' && OPTION_BY_KEY.has(value.trim().toLowerCase())
    ? (value.trim().toLowerCase() as AppLaunchKey)
    : fallback;
}

export function appLaunchModeOr(value: unknown, fallback: AppLaunchMode = 'every_open'): AppLaunchMode {
  const key = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return MODE_BY_KEY.has(key) ? (MODE_BY_KEY.get(key) as AppLaunchMode) : fallback;
}

export function appLaunchLabel(key: unknown): string {
  const normalized = typeof key === 'string' ? key.trim().toLowerCase() : '';
  return OPTION_BY_KEY.get(normalized)?.label ?? '—';
}

export function appLaunchModeLabel(key: unknown): string {
  const mode = typeof key === 'string' ? key.trim().toLowerCase() : '';
  return APP_LAUNCH_MODES.find((item) => item.key === mode)?.label ?? '—';
}
