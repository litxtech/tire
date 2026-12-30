import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/services/supabase';

/**
 * Kampanya bannerları sunucudaki `campaign_banners` tablosundan okunur.
 * RLS politikası yalnızca yayındaki ve zaman penceresi açık satırları gösterir;
 * istemci ek bir yoklama yapmaz: önbellek + uygulama öne gelince (en az 10 dk
 * arayla) tek istek. Böylece Keşfet başlığındaki pano trafiği yükseltmez.
 *
 * İki konum vardır:
 *   * discover_header — Keşfet başlığındaki dönen pano (dar pill).
 *   * discover_grid   — Keşfet pencere ızgarasına sabitlenen bannerlar;
 *     şekli `layout`, yeri `slot` belirler.
 */
export interface CampaignBannerRow {
  id: string;
  code: string;
  placement: string;
  /** Izgaradaki şekil: strip (yatay), window (pencere), portrait (dikdörtgen). */
  layout: string;
  /** Kaçıncı pencereden sonra görüneceği; yalnız ızgara konumunda anlamlı. */
  slot: number | null;
  template: string;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  badge: string | null;
  /** Kampanya ayrıntısı; ızgara bannerında görselin altında gösterilir. */
  note: string | null;
  note_en: string | null;
  /** Yöneticinin yüklediği kampanya görseli; yoksa şablon gradyanı kullanılır. */
  image_url: string | null;
  /** Medya türü: 'image' (varsayılan) veya 'video'. */
  media_kind?: string | null;
  /** Video medyasının https adresi; image_url doluysa kapak resmi olur. */
  video_url?: string | null;
  title_en: string | null;
  subtitle_en: string | null;
  cta_label_en: string | null;
  badge_en: string | null;
  /** route = uygulama içi ekran, web = uygulama İÇİNDE açılan web sayfası. */
  target_kind: string;
  target_key: string;
  target_route: string | null;
  web_url: string | null;
  ends_at: string | null;
  priority: number;
}

/** Başlık panosunda dönecek en fazla banner sayısı. */
const MAX_HEADER_BANNERS = 6;
/** Izgaraya aynı anda sabitlenebilecek en fazla banner; akış reklam boğulmasın. */
const MAX_GRID_BANNERS = 3;
const STORAGE_KEY = 'sigo.campaign-banners.v2';
/** Zorlanmadıkça iki çekim arasındaki en kısa süre. */
const FETCH_COOLDOWN_MS = 60_000;

const SELECT_COLUMNS = [
  'id',
  'code',
  'placement',
  'layout',
  'slot',
  'template',
  'title',
  'subtitle',
  'cta_label',
  'badge',
  'note',
  'note_en',
  'image_url',
  'media_kind',
  'video_url',
  'title_en',
  'subtitle_en',
  'cta_label_en',
  'badge_en',
  'target_kind',
  'target_key',
  'target_route',
  'web_url',
  'ends_at',
  'priority',
].join(', ');

interface BannerSnapshot {
  header: CampaignBannerRow[];
  grid: CampaignBannerRow[];
}

let snapshot: BannerSnapshot = { header: [], grid: [] };
let loadedAt = 0;
let hydrated = false;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
/** Bu oturumda görüntülenmesi ölçülmüş bannerlar; tek seferlik impression. */
const impressionSeen = new Set<string>();

function emit(): void {
  for (const listener of listeners) listener();
}

function normalize(value: unknown, limit: number): CampaignBannerRow[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is CampaignBannerRow => {
      const row = item as Partial<CampaignBannerRow>;
      // Hedef ya uygulama içi bir ekran, ya https bir web adresi, ya da
      // bağlantısız medya olmalı (dokununca tam ekran açılır). Video satırı
      // geçerli bir video adresi taşımıyorsa çizilmez.
      const web =
        row.target_kind === 'web' &&
        typeof row.web_url === 'string' &&
        row.web_url.startsWith('https://');
      const route = typeof row.target_route === 'string' && row.target_route.startsWith('/');
      const video =
        row.media_kind === 'video' &&
        typeof row.video_url === 'string' &&
        row.video_url.startsWith('https://');
      const image = typeof row.image_url === 'string' && row.image_url.startsWith('https://');
      const mediaOnly = row.target_kind === 'none' && (video || image);
      const mediaOk = row.media_kind !== 'video' || video;
      return typeof row?.id === 'string' && typeof row?.title === 'string' && mediaOk && (web || route || mediaOnly);
    })
    .slice(0, limit);
}

function persist(next: BannerSnapshot): void {
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => undefined);
}

/** Önbelleği disken okur; ağ yoksa pano yine boş kalmaz. */
export async function hydrateCampaignBanners(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<BannerSnapshot> | null;
    const header = normalize(parsed?.header, MAX_HEADER_BANNERS);
    const grid = normalize(parsed?.grid, MAX_GRID_BANNERS);
    if (header.length || grid.length) {
      snapshot = { header, grid };
      emit();
    }
  } catch {
    // bozuk önbellek yok sayılır
  }
}

/** Bir konumun yayındaki satırlarını çeker; hata olursa eski liste korunur. */
async function fetchPlacement(
  placement: string,
  limit: number,
  orderBy: 'priority' | 'slot'
): Promise<CampaignBannerRow[]> {
  let query = supabase
    .from('campaign_banners')
    .select(SELECT_COLUMNS)
    .eq('placement', placement);
  if (orderBy === 'slot') {
    query = query.order('slot', { ascending: true }).order('priority', { ascending: true });
  } else {
    query = query.order('priority', { ascending: true });
  }
  const { data, error } = await query.limit(limit);
  if (error) throw new Error(error.message);
  return normalize(data, limit);
}

/**
 * Sunucudan yayındaki bannerları çeker. Eşzamanlı çağrılar tek istekte
 * birleştirilir; `force` verilmezse 60 saniyelik soğuma uygulanır.
 */
export function refreshCampaignBanners(force = false): Promise<void> {
  if (inflight) return inflight;
  if (!force && Date.now() - loadedAt < FETCH_COOLDOWN_MS) return Promise.resolve();

  inflight = (async () => {
    try {
      // İki konum ayrı sorulur: öncelik sıralaması tek sorguda bir konimin
      // diğerinin önüne geçmesine (ızgara bannerının hiç gelmemesine) yol açar.
      const [header, grid] = await Promise.all([
        fetchPlacement('discover_header', MAX_HEADER_BANNERS, 'priority').catch(() => snapshot.header),
        fetchPlacement('discover_grid', MAX_GRID_BANNERS, 'slot').catch(() => snapshot.grid),
      ]);
      snapshot = { header, grid };
      loadedAt = Date.now();
      persist(snapshot);
      emit();
    } catch {
      // erişilemezse önbellekteki bannerlar kullanılmaya devam eder
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}

/** Yönetici kendi bannerını yayına alır almaz panonun tazelenmesi için. */
export function invalidateCampaignBanners(): void {
  loadedAt = 0;
}

export function getCampaignBanners(): CampaignBannerRow[] {
  return snapshot.header;
}

export function getCampaignGridBanners(): CampaignBannerRow[] {
  return snapshot.grid;
}

export function subscribeCampaignBanners(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Bir bannerın gösterimi oturum başına bir kez ölçülür. */
export function markCampaignImpression(id: string): boolean {
  if (impressionSeen.has(id)) return false;
  impressionSeen.add(id);
  return true;
}

/** Pano ve ızgaranın paylaştığı abone: listeler değişince yeniden çizilir. */
function useCampaignSnapshot(): BannerSnapshot {
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let mounted = true;
    const bump = () => {
      if (mounted) setRevision((value) => value + 1);
    };
    const unsubscribe = subscribeCampaignBanners(bump);

    void hydrateCampaignBanners().then(() => refreshCampaignBanners());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshCampaignBanners();
    });

    return () => {
      mounted = false;
      unsubscribe();
      subscription.remove();
    };
  }, []);

  return useMemo(() => {
    // `revision` hesaplamaya girmez; kasa gibi paylaşılan liste değiştiğinde
    // bileşenin yeniden çizilmesini sağlar.
    void revision;
    return snapshot;
  }, [revision]);
}

/** Keşfet başlığındaki pano bileşeninin kullandığı abone. */
export function useCampaignBanners(): CampaignBannerRow[] {
  return useCampaignSnapshot().header;
}

/** Keşfet ızgarasına sabitlenen bannerlar (slot sırasıyla, en fazla 3). */
export function useCampaignGridBanners(): CampaignBannerRow[] {
  return useCampaignSnapshot().grid;
}
