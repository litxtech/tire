/**
 * Uygulamanın açılış ekranı seçenekleri.
 *
 * Aynı liste üç yerde tutulur ve birebir örtüşmek zorundadır:
 *  - sunucu: platform_settings.app_launch_screen check kısıtı
 *    (supabase/migrations/20270228600000_app_launch_screen.sql)
 *  - web yönetim paneli: admin/src/lib/appLaunch.ts (ayrı arayüz kodu)
 *  - mobil yönetim paneli: bu dosyayı doğrudan kullanır
 *
 * `featureKeys` Özellik Kontrolü anahtarlarıdır: listeden herhangi biri kapalıysa
 * o açılış ekranı kullanılamaz sayılır ve yedek ekrana düşülür.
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

export interface AppLaunchConfig {
  screen: AppLaunchKey;
  fallback: AppLaunchKey;
  mode: AppLaunchMode;
}

export interface AppLaunchOption {
  key: AppLaunchKey;
  /** Yönetim panelinde gösterilir (uygulama içi çeviri kullanılmaz). */
  label: string;
  group: 'tab' | 'screen';
  /** Uygulamanın yönleneceği rota. */
  route: string;
  /** Keşfet ekranı iki görünümü de paylaşır: Akış seçilirse görünüm açılır. */
  viewMode?: 'feed' | 'list';
  /** Alt menüde kendi sekmesi var mı (sekme hedefleri replace, ekranlar push edilir). */
  tab?: boolean;
  /** Kapalıysa bu hedef kullanılamaz sayılır. */
  featureKeys: string[];
  /**
   * Sekme düzeninin kendi kuralı featureKeys'in önüne geçer. Keşfet ve Akış aynı
   * ekranın iki görünümü olduğundan `(tabs)` düzenindeki showDiscover/showFeed
   * hesabıyla birebir aynı olmalı, yoksa yönlendirme sekme düzeniyle çelişir.
   */
  available?: (isEnabled: (key: string) => boolean) => boolean;
}

export const DEFAULT_APP_LAUNCH_CONFIG: AppLaunchConfig = {
  screen: 'discover',
  fallback: 'discover',
  mode: 'every_open',
};

/**
 * Sekme düzeninin keşfet alanı hesabı. (tabs)/_layout.tsx ile birebir aynı olmalı:
 * tüm sekmeler kapatılsa bile en az bir sekme görünür kalır.
 */
function discoverAreaEnabled(on: (key: string) => boolean): boolean {
  const anyTab = on('tab.discover') || on('tab.messages') || on('tab.profile');
  return on('tab.discover') || !anyTab;
}

export const APP_LAUNCH_OPTIONS: readonly AppLaunchOption[] = [
  {
    key: 'discover',
    label: 'Keşfet',
    group: 'tab',
    route: '/',
    viewMode: 'list',
    tab: true,
    featureKeys: ['tab.discover', 'discover.tab_list'],
    available: (on) => discoverAreaEnabled(on) && (on('discover.tab_list') || !on('discover.tab_feed')),
  },
  {
    key: 'feed',
    label: 'Akış',
    group: 'tab',
    route: '/',
    viewMode: 'feed',
    tab: true,
    featureKeys: ['tab.discover', 'discover.tab_feed'],
    available: (on) => discoverAreaEnabled(on) && on('discover.tab_feed'),
  },
  { key: 'messages', label: 'Mesajlar', group: 'tab', route: '/messages', tab: true, featureKeys: ['tab.messages'] },
  { key: 'profile', label: 'Profil', group: 'tab', route: '/profile', tab: true, featureKeys: ['tab.profile'] },
  {
    key: 'notifications',
    label: 'Bildirimler',
    group: 'screen',
    route: '/notifications',
    featureKeys: ['tab.notifications'],
  },
  { key: 'calls', label: 'Arama geçmişi', group: 'screen', route: '/calls', featureKeys: ['calls.screen'] },
  { key: 'wallet', label: 'Cüzdan', group: 'screen', route: '/wallet', featureKeys: ['wallet.screen'] },
  { key: 'tasks', label: 'Görevler', group: 'screen', route: '/tasks', featureKeys: ['tasks.screen'] },
  { key: 'star', label: 'SIGO STAR', group: 'screen', route: '/star', featureKeys: ['star.screen'] },
  { key: 'vip', label: 'VIP', group: 'screen', route: '/vip', featureKeys: ['vip.screen'] },
  { key: 'friends', label: 'Arkadaşlar', group: 'screen', route: '/friends', featureKeys: ['friends.screen'] },
  { key: 'wealth', label: 'Zenginler', group: 'screen', route: '/wealth', featureKeys: ['wealth.screen'] },
  { key: 'frames', label: 'Avatar çerçeveleri', group: 'screen', route: '/frames', featureKeys: ['frames.screen'] },
  { key: 'invite', label: 'Davet', group: 'screen', route: '/invite', featureKeys: ['invite.screen'] },
  { key: 'world_clock', label: 'Dünya saati', group: 'screen', route: '/world-clock', featureKeys: [] },
  { key: 'help', label: 'Yardım merkezi', group: 'screen', route: '/help', featureKeys: ['help.screen'] },
  { key: 'settings', label: 'Ayarlar', group: 'screen', route: '/settings', featureKeys: ['settings.screen'] },
];

export const APP_LAUNCH_MODES: readonly { key: AppLaunchMode; label: string; description: string }[] = [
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

const OPTIONS_BY_KEY = new Map(APP_LAUNCH_OPTIONS.map((option) => [option.key, option]));
const MODE_KEYS = new Set<string>(APP_LAUNCH_MODES_KEYS);

export function appLaunchOption(key: AppLaunchKey | string | null | undefined): AppLaunchOption | null {
  if (typeof key !== 'string') return null;
  return OPTIONS_BY_KEY.get(key.trim().toLowerCase() as AppLaunchKey) ?? null;
}

export function appLaunchLabel(key: AppLaunchKey | string | null | undefined): string {
  return appLaunchOption(key)?.label ?? '—';
}

export function isAppLaunchKey(value: unknown): value is AppLaunchKey {
  if (typeof value !== 'string') return false;
  return OPTIONS_BY_KEY.has(value.trim().toLowerCase() as AppLaunchKey);
}

export function isAppLaunchMode(value: unknown): value is AppLaunchMode {
  return typeof value === 'string' && MODE_KEYS.has(value.trim().toLowerCase());
}

/**
 * Hedefin kullanılabilirliği. Sekme düzeninin kendi kuralı (available) Özellik
 * Kontrolü anahtarlarının önüne geçer; kural yoksa tüm anahtarların açık olması yeter.
 */
export function isAppLaunchAvailable(
  option: AppLaunchOption,
  isEnabled: (key: string) => boolean
): boolean {
  if (option.available) return option.available(isEnabled);
  return option.featureKeys.every((key) => isEnabled(key));
}

/** Yapılandırılan hedefi kullanılabilirlik süzgecinden geçirerek çözer (yoksa null). */
export function resolveAppLaunchKey(
  key: AppLaunchKey | string | null | undefined,
  isEnabled: (key: string) => boolean
): AppLaunchKey | null {
  const option = appLaunchOption(key);
  if (!option) return null;
  return isAppLaunchAvailable(option, isEnabled) ? option.key : null;
}

/** Rota + akış/keşfet görünümünden açılış anahtarını türetir (son ekranı hatırlamak için). */
export function appLaunchKeyForRoute(pathname: string, viewMode: 'feed' | 'list'): AppLaunchKey | null {
  const clean = (pathname.split('?')[0] || '/').replace(/\/+$/, '') || '/';
  if (clean === '/') return viewMode === 'feed' ? 'feed' : 'discover';
  const exact = APP_LAUNCH_OPTIONS.find((option) => option.route === clean);
  if (exact) return exact.key;
  const nested = APP_LAUNCH_OPTIONS.find(
    (option) => option.route !== '/' && clean.startsWith(`${option.route}/`)
  );
  return nested ? nested.key : null;
}

/** Sunucudan gelen serbest nesneyi güvenli varsayılanlara indirger. */
export function normalizeAppLaunchConfig(input: unknown): AppLaunchConfig {
  const row = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  const screen = isAppLaunchKey(row.screen) ? row.screen : DEFAULT_APP_LAUNCH_CONFIG.screen;
  const fallback = isAppLaunchKey(row.fallback_screen)
    ? row.fallback_screen
    : DEFAULT_APP_LAUNCH_CONFIG.fallback;
  const mode = isAppLaunchMode(row.mode) ? row.mode : DEFAULT_APP_LAUNCH_CONFIG.mode;
  return { screen, fallback, mode };
}
