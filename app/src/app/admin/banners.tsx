import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import {
  bannerImageErrorMessage,
  campaignVideoErrorMessage,
  CAMPAIGN_PRESETS,
  CAMPAIGN_TEMPLATE_LIST,
  CampaignBannerPreview,
  CampaignGridTile,
  invalidateCampaignBanners,
  openCampaignMedia,
  openCampaignWebSheet,
  pickCampaignBannerImage,
  pickCampaignBannerVideo,
  refreshCampaignBanners,
  uploadCampaignBannerImage,
  uploadCampaignBannerVideo,
  type CampaignBannerContent,
  type CampaignGridLayout,
} from '@/features/campaigns';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtDateTime } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  ReasonSheet,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';
import { ALL_FEATURES } from '@/features/featureControls/catalog';

type BannerStatus = 'draft' | 'live' | 'paused' | 'expired';
type Placement = 'discover_header' | 'discover_grid';
type TargetKind = 'route' | 'web' | 'none';
type MediaKind = 'image' | 'video';

interface AdminBanner {
  id: string;
  code: string;
  placement: string;
  layout: string | null;
  slot: number | null;
  template: string;
  title: string;
  subtitle: string | null;
  cta_label: string | null;
  badge: string | null;
  note: string | null;
  note_en: string | null;
  image_url: string | null;
  media_kind: string | null;
  video_url: string | null;
  title_en: string | null;
  subtitle_en: string | null;
  cta_label_en: string | null;
  badge_en: string | null;
  target_kind: string | null;
  target_key: string;
  target_route: string | null;
  web_url: string | null;
  status: BannerStatus;
  priority: number;
  starts_at: string;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Draft {
  id: string;
  code: string;
  placement: Placement;
  layout: CampaignGridLayout;
  slot: string;
  template: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  badge: string;
  note: string;
  noteEn: string;
  imageUrl: string;
  mediaKind: MediaKind;
  videoUrl: string;
  titleEn: string;
  subtitleEn: string;
  ctaLabelEn: string;
  badgeEn: string;
  targetKind: TargetKind;
  targetKey: string;
  targetRoute: string;
  webUrl: string;
  status: Exclude<BannerStatus, 'expired'>;
  duration: string;
  priority: string;
  originalStartsAt: string | null;
  originalEndsAt: string | null;
}

const DAY_MS = 86_400_000;

const DURATION_OPTIONS = [
  { value: '3', label: '3 gün' },
  { value: '7', label: '7 gün' },
  { value: '14', label: '14 gün' },
  { value: '30', label: '30 gün' },
  { value: '0', label: 'Süresiz' },
];

const PLACEMENT_OPTIONS: { value: Placement; label: string; hint: string }[] = [
  { value: 'discover_header', label: 'Keşfet başlığı', hint: 'Başlıktaki dönen panoya katılır; 10 saniyede bir sıradakine geçer.' },
  {
    value: 'discover_grid',
    label: 'Keşfet penceresi',
    hint: 'Pencere ızgarasının içine, seçtiğin sıraya sabitlenir; kullanıcı kaydırdıkça görür.',
  },
];

/** Izgara şeklinin adı ve ne kadar yer kapladığı. */
const LAYOUT_OPTIONS: { value: CampaignGridLayout; label: string; hint: string }[] = [
  { value: 'strip', label: 'Yatay bant', hint: 'Tam genişlik; görsel solda, yazı sağda. En çok ayrıntı sığar.' },
  { value: 'window', label: 'Tek pencere', hint: 'Bir gönderi karosu kadar; kısa ve net kampanyalar için.' },
  { value: 'portrait', label: 'Dikdörtgen', hint: 'İki pencere yüksekliğinde; uzun not ve büyük görsel için.' },
];

/**
 * `slot` kaç pencereden SONRA gelineceğini söyler (0 = en baş); etiketler bu
 * anlamla birebir aynı olmalı, yoksa yönetici bannerı sandığı yere girmez.
 */
const SLOT_OPTIONS = [
  { value: '0', label: 'En başa' },
  { value: '2', label: '2. pencereden sonra' },
  { value: '5', label: '5. pencereden sonra' },
  { value: '8', label: '8. pencereden sonra' },
  { value: '12', label: '12. pencereden sonra' },
  { value: '20', label: '20. pencereden sonra' },
];

const TARGET_KIND_OPTIONS: { value: TargetKind; label: string; hint: string }[] = [
  { value: 'route', label: 'Uygulama ekranı', hint: 'Sekme, sayfa veya özellik seç; dokununca uygulama içinde açılır.' },
  {
    value: 'web',
    label: 'Web sayfası',
    hint: 'Adresi yaz; dokununca ekranın altından UYGULAMA İÇİNDE sayfa yükselir, harici tarayıcı açılmaz.',
  },
  {
    value: 'none',
    label: 'Bağlantı yok',
    hint: 'Bağlantı eklenmez; dokununca görsel veya video uygulama içinde TAM EKRAN açılır. Karo "SIGO" rozetiyle Sigo adına paylaşım olarak görünür.',
  },
];

const MEDIA_KIND_OPTIONS: { value: MediaKind; label: string; hint: string }[] = [
  {
    value: 'image',
    label: 'Görsel',
    hint: 'Resim yükle; karo resmi kaplar. Bağlantı yoksa dokununca tam ekran açılır.',
  },
  {
    value: 'video',
    label: 'Video',
    hint: 'En fazla 1 dakikalık, 120 MB altı video yükle. Karo sessizce ilk 3 saniyeyi oynatıp durur; dokununca tam ekran hemen oynar.',
  },
];

function isValidVideoUrl(value: string): boolean {
  const url = value.trim();
  return /^https:\/\/\S+$/.test(url) && url.length >= 12 && url.length <= 1000;
}

const STATUS_TONES: Record<BannerStatus, 'success' | 'warning' | 'neutral'> = {
  live: 'success',
  paused: 'warning',
  draft: 'neutral',
  expired: 'neutral',
};

const STATUS_LABELS: Record<BannerStatus, string> = {
  live: 'Yayında',
  paused: 'Duraklatıldı',
  draft: 'Taslak',
  expired: 'Süresi doldu',
};

const PRIORITY_OPTIONS = [
  { value: '10', label: 'En önce' },
  { value: '100', label: 'Normal' },
  { value: '200', label: 'Sonra' },
];

/** Web hedefleri için kayıt anahtarı; yalnızca ölçümde kullanılır. */
const WEB_TARGET_KEY = 'web.link';

/**
 * Sunucu kuralının aynısı (20270228615000_campaign_banner_web_url_regex):
 * adres https:// ile başlar, boşluk içermez, 12–500 karakterdir. Uzunluk
 * regex içinde {5,500} gibi sayılmıyor; PostgreSQL tekrar üst sınırı 255
 * olduğu için o desen hiç derlenemiyor, bu yüzden burada ayrı bakılır.
 */
function isValidWebUrl(value: string): boolean {
  const url = value.trim();
  return (
    /^https:\/\/\S+$/.test(url) && url.length >= 12 && url.length <= 500
  );
}

/**
 * Izgara önizlemeleri Keşfet'teki oranlarla aynı tutulur (ExploreMasonry:
 * pencere 1.55, bant 0.42 oranında), böylece yönetici ne yüklediğini olduğu
 * gibi görür.
 */
const TILE_WIDTH = 132;
const TILE_RATIO = 1.55;
const TILE_GAP = 2;
const STRIP_WIDTH = 300;
const STRIP_RATIO = 0.42;

function gridPreviewSize(layout: CampaignGridLayout): { width: number; height: number } {
  if (layout === 'strip') {
    return { width: STRIP_WIDTH, height: Math.round(STRIP_WIDTH * STRIP_RATIO) };
  }
  const tileHeight = Math.round(TILE_WIDTH * TILE_RATIO);
  return {
    width: TILE_WIDTH,
    height: layout === 'portrait' ? tileHeight * 2 + TILE_GAP : tileHeight,
  };
}

function normalizeLayout(value: string | null | undefined): CampaignGridLayout {
  return value === 'window' || value === 'portrait' ? value : 'strip';
}

function normalizePlacement(value: string | null | undefined): Placement {
  return value === 'discover_grid' ? 'discover_grid' : 'discover_header';
}

function slotLabel(slot: number | null): string {
  if (slot === null) return 'ızgara yeri seçilmedi';
  if (slot === 0) return 'en başta';
  return `${slot}. pencereden sonra`;
}

function placementLabel(placement: string): string {
  return placement === 'discover_grid' ? 'Keşfet penceresi' : 'Keşfet başlığı';
}

function hostOf(url: string): string {
  return url.replace(/^https:\/\//i, '').replace(/\/$/, '');
}

/** Bannerın açabileceği hedefler: uygulama kataloğunda rotası olan özellikler. */
const TARGETS = ALL_FEATURES.filter(
  (feature) => typeof feature.route === 'string' && !feature.route.includes('[')
);

const TARGET_GROUPS = TARGETS.reduce<{ title: string; items: typeof TARGETS }[]>((groups, item) => {
  const found = groups.find((group) => group.title === item.groupTitle);
  if (found) found.items.push(item);
  else groups.push({ title: item.groupTitle, items: [item] });
  return groups;
}, []);

const TARGET_BY_KEY = new Map(TARGETS.map((item) => [item.key, item]));

function targetLabel(key: string, route: string | null): string {
  if (!route) return 'web sayfası';
  return TARGET_BY_KEY.get(key)?.label ?? route;
}

function priorityLabel(value: number): string {
  if (value <= 10) return 'öncelik: en önce';
  if (value >= 200) return 'öncelik: sonra';
  return 'öncelik: normal';
}

const TR_MAP: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  İ: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
};

function slugify(value: string): string {
  const lowered = value.toLocaleLowerCase('tr-TR').replace(/[çğıİöşü]/g, (char) => TR_MAP[char] ?? char);
  const words = lowered
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter(Boolean)
    .slice(0, 3);
  const base = words.join('-');
  return base.length >= 3 ? base : 'banner';
}

function newCode(title: string): string {
  const stamp = Date.now().toString(36).slice(-4);
  return `${slugify(title)}-${stamp}`.slice(0, 64);
}

function emptyDraft(): Draft {
  return {
    id: '',
    code: '',
    placement: 'discover_grid',
    layout: 'strip',
    slot: '5',
    template: 'coin',
    title: '',
    subtitle: '',
    ctaLabel: '',
    badge: '',
    note: '',
    noteEn: '',
    imageUrl: '',
    mediaKind: 'image',
    videoUrl: '',
    titleEn: '',
    subtitleEn: '',
    ctaLabelEn: '',
    badgeEn: '',
    targetKind: 'route',
    targetKey: '',
    targetRoute: '',
    webUrl: '',
    status: 'draft',
    duration: '7',
    priority: '100',
    originalStartsAt: null,
    originalEndsAt: null,
  };
}

function toDraft(row: AdminBanner): Draft {
  return {
    id: row.id,
    code: row.code,
    placement: normalizePlacement(row.placement),
    layout: normalizeLayout(row.layout),
    slot: row.slot === null ? '0' : String(row.slot),
    template: row.template,
    title: row.title,
    subtitle: row.subtitle ?? '',
    ctaLabel: row.cta_label ?? '',
    badge: row.badge ?? '',
    note: row.note ?? '',
    noteEn: row.note_en ?? '',
    imageUrl: row.image_url ?? '',
    mediaKind: row.media_kind === 'video' ? 'video' : 'image',
    videoUrl: row.video_url ?? '',
    titleEn: row.title_en ?? '',
    subtitleEn: row.subtitle_en ?? '',
    ctaLabelEn: row.cta_label_en ?? '',
    badgeEn: row.badge_en ?? '',
    targetKind: row.target_kind === 'web' ? 'web' : row.target_kind === 'none' ? 'none' : 'route',
    targetKey: row.target_key,
    targetRoute: row.target_route ?? '',
    webUrl: row.web_url ?? '',
    status: row.status === 'expired' ? 'draft' : row.status,
    duration: row.ends_at ? 'keep' : '7',
    priority: String(row.priority ?? 100),
    originalStartsAt: row.starts_at,
    originalEndsAt: row.ends_at,
  };
}

function durationChoices(draft: Draft): { value: string; label: string }[] {
  if (!draft.originalEndsAt) return DURATION_OPTIONS;
  return [
    { value: 'keep', label: `Mevcut: ${fmtDateTime(draft.originalEndsAt)}` },
    ...DURATION_OPTIONS,
  ];
}

function clampSlot(value: string): number {
  const parsed = Math.round(Number(value));
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(60, Math.max(0, parsed));
}

/**
 * Kısa alanlar sunucu kurallarıyla aynı alt sınıra sahiptir; tek karakter
 * yazılmış bir İngilizce çeviri boş sayılır ki kayıt reddedilmesin.
 */
function optionalText(value: string, min = 2): string | null {
  const trimmed = value.trim();
  return trimmed.length >= min ? trimmed : null;
}

export default function AdminBannersScreen() {
  const { has } = useAdmin();
  const canView = has('campaigns.view');
  const canManage = has('campaigns.manage');

  const query = useAdminQuery(
    useCallback(() => adminRpc<AdminBanner[]>('admin_list_campaign_banners'), []),
    canView
  );
  const rows = useMemo(() => query.data ?? [], [query.data]);
  const liveCount = rows.filter((row) => row.status === 'live').length;
  const gridLiveCount = rows.filter((row) => row.status === 'live' && row.placement === 'discover_grid').length;

  const [draft, setDraft] = useState<Draft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminBanner | null>(null);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [targetGroup, setTargetGroup] = useState(TARGET_GROUPS[0]?.title ?? '');
  const [targetSearch, setTargetSearch] = useState('');
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const patch = (changes: Partial<Draft>) => setDraft((current) => (current ? { ...current, ...changes } : current));

  const afterChange = () => {
    invalidateCampaignBanners();
    void refreshCampaignBanners(true);
    query.reload();
  };

  const openNew = () => {
    setError(null);
    setReason('');
    setImageError(null);
    setImageBusy(false);
    setVideoError(null);
    setVideoProgress(0);
    setVideoBusy(false);
    setTargetGroup(TARGET_GROUPS[0]?.title ?? '');
    setTargetSearch('');
    setDraft(emptyDraft());
  };

  const openEdit = (row: AdminBanner) => {
    setError(null);
    setReason('');
    setImageError(null);
    setImageBusy(false);
    setVideoError(null);
    setVideoProgress(0);
    setVideoBusy(false);
    const group = TARGET_BY_KEY.get(row.target_key)?.groupTitle;
    setTargetGroup(group && TARGET_GROUPS.some((item) => item.title === group) ? group : (TARGET_GROUPS[0]?.title ?? ''));
    setTargetSearch('');
    setDraft(toDraft(row));
  };

  const applyPreset = (presetId: string) => {
    const preset = CAMPAIGN_PRESETS.find((item) => item.id === presetId);
    const target = TARGET_BY_KEY.get(preset?.targetKey ?? '');
    if (!preset || !target) return;
    patch({
      template: preset.template,
      title: preset.title,
      subtitle: preset.subtitle,
      ctaLabel: preset.ctaLabel,
      badge: preset.badge ?? '',
      titleEn: preset.titleEn,
      subtitleEn: preset.subtitleEn,
      ctaLabelEn: preset.ctaLabelEn,
      badgeEn: preset.badgeEn ?? '',
      targetKind: 'route',
      targetKey: preset.targetKey,
      targetRoute: target.route ?? '',
      duration: String(preset.days),
    });
  };

  /** Görseli galeriden seçer, küçültür ve herkese açık kovaya yükler. */
  const chooseImage = async () => {
    setImageError(null);
    setImageBusy(true);
    try {
      const file = await pickCampaignBannerImage();
      if (!file) {
        setImageBusy(false);
        return;
      }
      const url = await uploadCampaignBannerImage(file);
      patch({ imageUrl: url });
      setImageBusy(false);
    } catch (caught) {
      setImageBusy(false);
      setImageError(bannerImageErrorMessage(caught));
    }
  };

  /** Videoyu galeriden seçer, sıkıştırıp herkese açık kovaya yükler. */
  const chooseVideo = async () => {
    setVideoError(null);
    setVideoProgress(0);
    setVideoBusy(true);
    try {
      const file = await pickCampaignBannerVideo();
      if (!file) {
        setVideoBusy(false);
        return;
      }
      const url = await uploadCampaignBannerVideo(file, (ratio) => setVideoProgress(ratio));
      patch({ videoUrl: url });
      setVideoBusy(false);
    } catch (caught) {
      setVideoBusy(false);
      setVideoError(campaignVideoErrorMessage(caught));
    }
  };

  const save = async () => {
    if (!draft) return;
    const title = draft.title.trim();
    if (title.length < 2) {
      setError('Banner metnini yazın (en az 2 karakter).');
      return;
    }
    const note = draft.note.trim();
    if (note.length > 0 && note.length < 2) {
      setError('Not en az 2 karakter olmalı ya da boş bırakılmalı.');
      return;
    }
    const webUrl = draft.webUrl.trim();
    if (draft.targetKind === 'web') {
      if (!isValidWebUrl(webUrl)) {
        setError('Web adresini tam yazın: https:// ile başlar, boşluk içermez, en fazla 500 karakter.');
        return;
      }
    } else if (draft.targetKind === 'route' && !draft.targetRoute) {
      setError('Bannerın dokununca açacağı sekmeyi veya özelliği seçin.');
      return;
    }
    const mediaKind: MediaKind = draft.placement === 'discover_grid' ? draft.mediaKind : 'image';
    if (mediaKind === 'video' && !isValidVideoUrl(draft.videoUrl)) {
      setError('Önce galeriden bir video yükleyin.');
      return;
    }
    if (draft.targetKind === 'none' && mediaKind !== 'video' && !draft.imageUrl.trim()) {
      setError('Bağlantı olmadan yayınlamak için önce bir görsel yükleyin ya da medyayı videoya çevirin.');
      return;
    }
    const endsAt =
      draft.duration === 'keep'
        ? draft.originalEndsAt
        : draft.duration === '0'
          ? null
          : new Date(Date.now() + Number(draft.duration) * DAY_MS).toISOString();
    const startsAt = draft.duration === 'keep' ? draft.originalStartsAt : new Date().toISOString();
    if (draft.status === 'live' && endsAt && new Date(endsAt).getTime() <= Date.now()) {
      setError('Bitiş tarihi geçmişte kaldı; yeni bir süre seçin.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_save_campaign_banner', {
        p_id: draft.id || null,
        p_code: draft.id ? draft.code : newCode(title),
        p_placement: draft.placement,
        p_layout: draft.layout,
        p_slot: draft.placement === 'discover_grid' ? clampSlot(draft.slot) : null,
        p_template: draft.template,
        p_title: title,
        p_subtitle: optionalText(draft.subtitle),
        p_cta_label: optionalText(draft.ctaLabel, 1),
        p_badge: optionalText(draft.badge, 1),
        p_note: note || null,
        p_note_en: optionalText(draft.noteEn),
        p_image_url: draft.imageUrl.trim() || null,
        p_media_kind: mediaKind,
        p_video_url: mediaKind === 'video' ? draft.videoUrl.trim() : null,
        p_title_en: optionalText(draft.titleEn),
        p_subtitle_en: optionalText(draft.subtitleEn),
        p_cta_label_en: optionalText(draft.ctaLabelEn, 1),
        p_badge_en: optionalText(draft.badgeEn, 1),
        p_target_kind: draft.targetKind,
        p_target_key:
          draft.targetKind === 'web'
            ? WEB_TARGET_KEY
            : draft.targetKind === 'none'
              ? 'none'
              : draft.targetKey,
        p_target_route: draft.targetKind === 'route' ? draft.targetRoute : null,
        p_web_url: draft.targetKind === 'web' ? webUrl : null,
        p_status: draft.status,
        p_priority: Number(draft.priority) || 100,
        p_starts_at: startsAt ?? new Date().toISOString(),
        p_ends_at: endsAt,
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      const reveal =
        draft.targetKind === 'none'
          ? mediaKind === 'video'
            ? ' Bağlantı yok: dokununca video tam ekran oynar.'
            : ' Bağlantı yok: dokununca görsel tam ekran açılır.'
          : '';
      const where =
        (draft.placement === 'discover_grid'
          ? `Keşfet penceresinde ${slotLabel(clampSlot(draft.slot))} sırasına yerleşir.`
          : 'Keşfet başlığında birkaç saniye içinde görünür.') + reveal;
      setDraft(null);
      setNotice(
        draft.status === 'live'
          ? `Banner yayında; ${where}`
          : `Kampanya kaydedildi. ${where} Yayına almanız gerekiyor.`
      );
      afterChange();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'Kaydedilemedi.');
    }
  };

  const setStatus = async (row: AdminBanner, status: BannerStatus) => {
    try {
      await adminRpc('admin_set_campaign_banner_status', {
        p_id: row.id,
        p_status: status,
        p_reason: null,
      });
      setNotice(`"${row.title}" ${STATUS_LABELS[status].toLocaleLowerCase('tr-TR')}.`);
      afterChange();
    } catch (caught) {
      setNotice(null);
      setError(caught instanceof Error ? caught.message : 'Durum güncellenemedi.');
    }
  };

  const remove = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await adminRpc('admin_delete_campaign_banner', {
        p_id: deleteTarget.id,
        p_reason: deleteReason.trim(),
      });
      setDeleteBusy(false);
      setDeleteTarget(null);
      setDeleteReason('');
      setNotice('Banner silindi.');
      afterChange();
    } catch (caught) {
      setDeleteBusy(false);
      setDeleteError(caught instanceof Error ? caught.message : 'Silinemedi.');
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Kampanya Bannerları" subtitle="Keşfet başlığında ve pencere ızgarasında dönen reklamlar" />
        <InfoBanner>Bu ekran için kampanya yetkisi gerekir.</InfoBanner>
      </AdminPage>
    );
  }

  const visibleTargets = TARGETS.filter((item) => {
    const needle = targetSearch.trim().toLocaleLowerCase('tr-TR');
    if (!needle) return true;
    return `${item.label} ${item.key} ${item.route ?? ''}`.toLocaleLowerCase('tr-TR').includes(needle);
  });

  return (
    <AdminPage>
      <AdminHeader
        title="Kampanya Bannerları"
        subtitle={`${liveCount} kampanya yayında · ${gridLiveCount} tanesi Keşfet penceresine sabitli`}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }} keyboardShouldPersistTaps="handled">
        {notice ? <InfoBanner tone="info">{notice}</InfoBanner> : null}
        <InfoBanner>
          Keşfet penceresine istediğiniz zaman görsel veya video koyup yayınlayabilirsiniz. Bağlantı eklerseniz
          dokununca oraya gider (web adresi uygulama içinde açılır); “Bağlantı yok” derseniz dokununca görsel veya
          video tam ekran açılır ve karo “SIGO” rozetiyle Sigo adına paylaşım olarak görünür. Dilediğiniz an
          düzenleyebilir, duraklatabilir veya silebilirsiniz.
        </InfoBanner>

        {canManage ? (
          <ActionPill label="Yeni kampanya bannerı" icon="add-circle" onPress={openNew} />
        ) : null}

        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock title="Henüz kampanya yok" hint="Yeni kampanya bannerı oluşturun ve yayına alın." />
        ) : null}

        {rows.map((row) => {
          const grid = normalizePlacement(row.placement) === 'discover_grid';
          const layout = normalizeLayout(row.layout);
          const content: CampaignBannerContent = {
            id: row.id,
            template: row.template,
            title: row.title,
            subtitle: row.subtitle,
            ctaLabel: row.cta_label,
            badge: row.badge,
            note: row.note,
            image: row.image_url,
            mediaKind: row.media_kind === 'video' && row.video_url ? 'video' : 'image',
            videoUrl: row.video_url,
            linkless: row.target_kind === 'none',
          };
          const size = gridPreviewSize(layout);
          return (
            <SectionCard
              key={row.id}
              title={row.title}
              subtitle={
                grid
                  ? `${placementLabel(row.placement)} · ${slotLabel(row.slot)} · ${
                      row.target_kind === 'web'
                        ? `web: ${hostOf(row.web_url ?? '')}`
                        : row.target_kind === 'none'
                          ? `${row.media_kind === 'video' ? 'video' : 'görsel'} · bağlantı yok (tam ekran)`
                          : targetLabel(row.target_key, row.target_route)
                    }`
                  : `${targetLabel(row.target_key, row.target_route)} · ${priorityLabel(row.priority)}`
              }
              right={<StatusBadge label={STATUS_LABELS[row.status]} tone={STATUS_TONES[row.status]} />}
            >
              {grid ? (
                <View style={{ gap: spacing.xs }}>
                  <CampaignGridTile banner={content} layout={layout} width={size.width} height={size.height} autoplay={false} onPress={() => undefined} />
                  <AppText variant="small" color={colors.muted}>
                    {LAYOUT_OPTIONS.find((option) => option.value === layout)?.label} · ızgarada {slotLabel(row.slot)}
                  </AppText>
                </View>
              ) : (
                <CampaignBannerPreview banner={content} width={240} animated={false} />
              )}
              <AppText variant="small" color={colors.textSecondary}>
                {row.starts_at ? fmtDateTime(row.starts_at) : '—'}
                {row.ends_at ? ` → ${fmtDateTime(row.ends_at)}` : ' → süresiz'}
                {row.status === 'live'
                  ? grid
                    ? ' · Keşfet penceresinde duruyor'
                    : ' · Keşfet başlığında dönüyor'
                  : ''}
              </AppText>
              {canManage ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  <ActionPill label="Düzenle" icon="create" tone="neutral" onPress={() => openEdit(row)} />
                  {row.status !== 'live' ? (
                    <ActionPill label="Yayına al" icon="play" onPress={() => setStatus(row, 'live')} />
                  ) : (
                    <ActionPill label="Duraklat" icon="pause" tone="neutral" onPress={() => setStatus(row, 'paused')} />
                  )}
                  <ActionPill label="Sil" icon="trash-outline" tone="danger" onPress={() => { setDeleteError(null); setDeleteReason(''); setDeleteTarget(row); }} />
                </View>
              ) : null}
            </SectionCard>
          );
        })}
      </ScrollView>

      <Sheet
        visible={draft !== null}
        title={draft?.id ? 'Kampanya bannerını düzenle' : 'Yeni kampanya bannerı'}
        subtitle="Nerede görüneceğini, şeklini ve dokununca ne açacağını seç; önizleme olduğu gibi görünür."
        onClose={() => {
          if (!busy) {
            setDraft(null);
            setError(null);
          }
        }}
        footer={
          <View style={{ gap: spacing.xs }}>
            {error ? (
              <AppText variant="caption" color={colors.danger}>
                {error}
              </AppText>
            ) : null}
            <ActionPill
              label={draft?.status === 'live' ? 'Kaydet ve yayında tut' : 'Kaydet'}
              icon={busy ? 'hourglass-outline' : 'checkmark'}
              disabled={busy || imageBusy || videoBusy}
              onPress={save}
            />
          </View>
        }
      >
        {draft ? (
          <>
            <Block
              title="Canlı önizleme"
              hint={
                draft.placement === 'discover_grid'
                  ? 'Keşfet penceresinde bu şekilde durur. Aşağıdaki alanları değiştikçe önizleme de değişir.'
                  : 'Banner Keşfet başlığındaki panoda bu şekilde görünür.'
              }
            >
              {draft.placement === 'discover_grid' ? (
                <GridPreview draft={draft} />
              ) : (
                <CampaignBannerPreview banner={previewOf(draft)} width={260} />
              )}
            </Block>

            <Block title="Nerede görünsün?" hint="Aynı kampanyayı iki yerde birden göstermek için ayrı banner açın.">
              <View style={styles.chipWrap}>
                {PLACEMENT_OPTIONS.map((option) => {
                  const selected = draft.placement === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() =>
                        patch(
                          option.value === 'discover_header' && draft.targetKind === 'none'
                            ? { placement: option.value, targetKind: 'route' }
                            : { placement: option.value }
                        )
                      }
                      style={[styles.chip, selected ? styles.chipSelected : null]}
                    >
                      {selected ? <Ionicons name="checkmark-circle" size={13} color={colors.accent} /> : null}
                      <AppText variant="small" color={selected ? colors.accent : colors.text}>
                        {option.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
              <AppText variant="small" color={colors.muted}>
                {(PLACEMENT_OPTIONS.find((option) => option.value === draft.placement) ?? PLACEMENT_OPTIONS[0]).hint}
              </AppText>
            </Block>

            {draft.placement === 'discover_grid' ? (
              <Block title="Pencere şekli" hint="Üç biçim de ızgaranın akışını bozmadan yerine oturur.">
                <View style={styles.chipWrap}>
                  {LAYOUT_OPTIONS.map((option) => {
                    const selected = draft.layout === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => patch({ layout: option.value })}
                        style={[styles.chip, selected ? styles.chipSelected : null]}
                      >
                        {selected ? <Ionicons name="checkmark-circle" size={13} color={colors.accent} /> : null}
                        <AppText variant="small" color={selected ? colors.accent : colors.text}>
                          {option.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <AppText variant="small" color={colors.muted}>
                  {(LAYOUT_OPTIONS.find((option) => option.value === draft.layout) ?? LAYOUT_OPTIONS[0]).hint}
                </AppText>

                <View style={{ gap: spacing.xs }}>
                  <AppText variant="caption" color={colors.textSecondary}>
                    Kaçıncı pencereden sonra görünsün?
                  </AppText>
                  <View style={styles.chipWrap}>
                    {SLOT_OPTIONS.map((option) => {
                      const selected = clampSlot(draft.slot) === Number(option.value);
                      return (
                        <Pressable
                          key={option.value}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          onPress={() => patch({ slot: option.value })}
                          style={[styles.chip, selected ? styles.chipSelected : null]}
                        >
                          {selected ? <Ionicons name="pin" size={12} color={colors.accent} /> : null}
                          <AppText variant="small" color={selected ? colors.accent : colors.text}>
                            {option.label}
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <View style={{ width: 92 }}>
                      <TextInput
                        value={draft.slot}
                        onChangeText={(value) => patch({ slot: value.replace(/[^0-9]/g, '').slice(0, 2) })}
                        keyboardType="number-pad"
                        maxLength={2}
                        placeholder="0–60"
                        placeholderTextColor={colors.muted}
                        style={[styles.field, { textAlign: 'center' }]}
                      />
                    </View>
                    <AppText variant="small" color={colors.muted}>
                      {slotLabel(clampSlot(draft.slot))} · Keşfet penceresinde aynı anda en fazla 3 banner durur.
                    </AppText>
                  </View>
                </View>
              </Block>
            ) : null}

            <Block title="Hazır kampanyalar" hint="Tek dokunuşla şablon, metin ve hedef dolar.">
              <View style={styles.chipWrap}>
                {CAMPAIGN_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    onPress={() => applyPreset(preset.id)}
                    style={styles.chip}
                  >
                    <Ionicons name="sparkles-outline" size={13} color={colors.accent} />
                    <AppText variant="small" color={colors.text}>
                      {preset.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Block>

            <Block title="Banner görünümü" hint="Hazır parıltılı şablonlar; renkleri uygulama belirler.">
              <View style={styles.templateGrid}>
                {CAMPAIGN_TEMPLATE_LIST.map((template) => {
                  const selected = draft.template === template.id;
                  return (
                    <Pressable
                      key={template.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => patch({ template: template.id })}
                      style={[styles.templateCell, selected ? styles.templateCellActive : null]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <AppText variant="small" color={colors.text} style={{ fontWeight: '700' }}>
                          {template.label}
                        </AppText>
                        {selected ? <Ionicons name="checkmark-circle" size={15} color={colors.accent} /> : null}
                      </View>
                      {draft.placement === 'discover_grid' ? (
                        <CampaignGridTile
                          banner={{ ...previewOf(draft), id: `preview-${template.id}`, template: template.id }}
                          layout="window"
                          width={150}
                          height={Math.round(150 * TILE_RATIO)}
                          autoplay={false}
                          onPress={() => undefined}
                        />
                      ) : (
                        <CampaignBannerPreview
                          banner={{
                            id: `preview-${template.id}`,
                            template: template.id,
                            title: draft.title.trim() || 'Örnek kampanya',
                            subtitle: draft.subtitle.trim() || null,
                            ctaLabel: draft.ctaLabel.trim() || null,
                            badge: draft.badge.trim() || null,
                          }}
                          width={150}
                          animated={false}
                        />
                      )}
                      <AppText variant="small" color={colors.muted} numberOfLines={2}>
                        {template.hint}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </Block>

            {draft.placement === 'discover_grid' ? (
              <Block
                title="Medya"
                hint="Pencereye görsel ya da video koyun. Video en fazla 1 dakika ve 120 MB; dikey (9:16) en iyi görünür."
              >
                <View style={styles.chipWrap}>
                  {MEDIA_KIND_OPTIONS.map((option) => {
                    const selected = draft.mediaKind === option.value;
                    return (
                      <Pressable
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => patch({ mediaKind: option.value })}
                        style={[styles.chip, selected ? styles.chipSelected : null]}
                      >
                        {selected ? <Ionicons name="checkmark-circle" size={13} color={colors.accent} /> : null}
                        <AppText variant="small" color={selected ? colors.accent : colors.text}>
                          {option.label}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
                <AppText variant="small" color={colors.muted}>
                  {(MEDIA_KIND_OPTIONS.find((option) => option.value === draft.mediaKind) ?? MEDIA_KIND_OPTIONS[0]).hint}
                </AppText>

                {draft.mediaKind === 'video' ? (
                  <View style={{ gap: spacing.xs }}>
                    <ActionPill
                      label={
                        videoBusy
                          ? `Yükleniyor… %${Math.round(videoProgress * 100)}`
                          : draft.videoUrl
                            ? 'Videoyu değiştir'
                            : 'Galeriden video yükle'
                      }
                      icon={videoBusy ? 'hourglass-outline' : 'videocam-outline'}
                      tone={draft.videoUrl ? 'neutral' : 'accent'}
                      disabled={videoBusy}
                      onPress={() => void chooseVideo()}
                    />
                    {draft.videoUrl && !videoBusy ? (
                      <ActionPill
                        label="Videoyu kaldır"
                        icon="close-circle-outline"
                        tone="neutral"
                        disabled={videoBusy}
                        onPress={() => {
                          setVideoError(null);
                          setVideoProgress(0);
                          patch({ videoUrl: '' });
                        }}
                      />
                    ) : null}
                    <AppText variant="small" color={videoError ? colors.danger : colors.muted} numberOfLines={3}>
                      {videoError ??
                        (draft.videoUrl
                          ? 'Video yüklendi. Kare ilk 3 saniyeyi sessiz oynatıp durur; bağlantı yoksa dokununca tam ekran oynar.'
                          : 'MP4, MOV veya WebM · en fazla 1 dakika ve 120 MB.')}
                    </AppText>
                  </View>
                ) : null}

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void chooseImage()}
                    style={styles.imageTile}
                  >
                    {draft.imageUrl ? (
                      <Image
                        source={{ uri: draft.imageUrl }}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        transition={140}
                      />
                    ) : (
                      <View style={styles.imageTileInner}>
                        <Ionicons name="image-outline" size={22} color={colors.muted} />
                        <AppText variant="small" color={colors.muted}>
                          {imageBusy ? 'Yükleniyor…' : draft.mediaKind === 'video' ? 'Kapak seç' : 'Resim seç'}
                        </AppText>
                      </View>
                    )}
                    {imageBusy ? (
                      <View style={styles.imageTileOverlay}>
                        <ActivityIndicator color={colors.accent} />
                      </View>
                    ) : null}
                  </Pressable>
                  <View style={{ flex: 1, gap: spacing.xs }}>
                    <ActionPill
                      label={draft.imageUrl ? 'Resmi değiştir' : draft.mediaKind === 'video' ? 'Kapak resmi yükle (isteğe bağlı)' : 'Galeriden resim yükle'}
                      icon={imageBusy ? 'hourglass-outline' : 'cloud-upload-outline'}
                      tone={draft.imageUrl ? 'neutral' : 'accent'}
                      disabled={imageBusy}
                      onPress={() => void chooseImage()}
                    />
                    {draft.imageUrl ? (
                      <ActionPill
                        label="Resmi kaldır"
                        icon="close-circle-outline"
                        tone="neutral"
                        disabled={imageBusy}
                        onPress={() => {
                          setImageError(null);
                          patch({ imageUrl: '' });
                        }}
                      />
                    ) : null}
                    <AppText variant="small" color={imageError ? colors.danger : colors.muted} numberOfLines={3}>
                      {imageError ??
                        (draft.imageUrl
                          ? 'Yüklendi; kampanya yayına girince ızgarada görünür.'
                          : draft.mediaKind === 'video'
                            ? 'Kapak için JPG/PNG/WebP, en fazla 16 MB.'
                            : 'JPG/PNG/WebP, en fazla 16 MB.')}
                    </AppText>
                  </View>
                </View>
                {draft.mediaKind === 'video' ? (
                  <AppText variant="small" color={colors.muted}>
                    Kapak resmi (isteğe bağlı): yüklemezseniz kare koyu zemin ve oynat simgesiyle görünür.
                  </AppText>
                ) : null}
              </Block>
            ) : null}

            <Block title="Banner metni" hint="Kısa tutun; sığmayan yazı kendiliğinden kayar.">
              <Field label="Ana metin (zorunlu)" value={draft.title} maxLength={46} onChangeText={(value) => patch({ title: value })} placeholder="Örn: Coin bakiyeni yükle" />
              <Field label="Açıklama" value={draft.subtitle} maxLength={60} onChangeText={(value) => patch({ subtitle: value })} placeholder="Örn: Sohbet ve görüşmeler için" />
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <Field label="Buton yazısı" value={draft.ctaLabel} maxLength={18} onChangeText={(value) => patch({ ctaLabel: value })} placeholder="Örn: Yükle" />
                </View>
                <View style={{ flex: 1 }}>
                  <Field label="Rozet" value={draft.badge} maxLength={16} onChangeText={(value) => patch({ badge: value })} placeholder="Örn: YENİ" />
                </View>
              </View>
            </Block>

            {draft.placement === 'discover_grid' ? (
              <Block
                title="Kampanya notu (isteğe bağlı)"
                hint="Uzun ayrıntıyı buraya yazın; dikdörtgen ve yatay bannerlarda metnin altında gösterilir."
              >
                <Field
                  label="Not"
                  value={draft.note}
                  maxLength={220}
                  multiline
                  onChangeText={(value) => patch({ note: value })}
                  placeholder="Örn: Bu hafta 500 coin ve üzeri yüklemelerde %10 fazla coin bakiyene yansır."
                />
                <Field
                  label="Not (İngilizce, opsiyonel)"
                  value={draft.noteEn}
                  maxLength={220}
                  multiline
                  autoCapitalize="sentences"
                  onChangeText={(value) => patch({ noteEn: value })}
                  placeholder="Optional note shown to non-Turkish users"
                />
              </Block>
            ) : null}

            <Block title="İngilizce metin (opsiyonel)" hint="Dili Türkçe olmayan kullanıcılar bunu görür; boş bırakırsanız Türkçe metin kullanılır.">
              <Field label="Ana metin" value={draft.titleEn} maxLength={46} onChangeText={(value) => patch({ titleEn: value })} placeholder="Top up your coins" autoCapitalize="sentences" />
              <Field label="Açıklama" value={draft.subtitleEn} maxLength={60} onChangeText={(value) => patch({ subtitleEn: value })} placeholder="For chats and calls" autoCapitalize="sentences" />
              <Field label="Buton yazısı" value={draft.ctaLabelEn} maxLength={18} onChangeText={(value) => patch({ ctaLabelEn: value })} placeholder="Top up" autoCapitalize="sentences" />
            </Block>

            <Block
              title="Dokununca ne açılsın?"
              hint={(TARGET_KIND_OPTIONS.find((option) => option.value === draft.targetKind) ?? TARGET_KIND_OPTIONS[0]).hint}
            >
              <View style={styles.chipWrap}>
                {(draft.placement === 'discover_grid'
                  ? TARGET_KIND_OPTIONS
                  : TARGET_KIND_OPTIONS.filter((option) => option.value !== 'none')
                ).map((option) => {
                  const selected = draft.targetKind === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => patch({ targetKind: option.value })}
                      style={[styles.chip, selected ? styles.chipSelected : null]}
                    >
                      {selected ? <Ionicons name="checkmark-circle" size={13} color={colors.accent} /> : null}
                      <AppText variant="small" color={selected ? colors.accent : colors.text}>
                        {option.label}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>

              {draft.targetKind === 'none' ? (
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="small" color={colors.muted}>
                    {draft.mediaKind === 'video'
                      ? 'Bağlantı eklenmeyecek. Dokununca video uygulama içinde tam ekran oynar; karo "SIGO" rozetiyle resmi paylaşım olarak görünür.'
                      : 'Bağlantı eklenmeyecek. Dokununca görsel uygulama içinde tam ekran açılır; karo "SIGO" rozetiyle resmi paylaşım olarak görünür.'}
                  </AppText>
                  {hasLinklessMedia(draft) ? (
                    <ActionPill
                      label="Tam ekran dene"
                      icon="expand-outline"
                      tone="neutral"
                      onPress={() => openLinklessPreview(draft)}
                    />
                  ) : (
                    <AppText variant="small" color={colors.danger}>
                      {draft.mediaKind === 'video'
                        ? 'Önce yukarıdan bir video yükleyin.'
                        : 'Önce yukarıdan bir görsel yükleyin.'}
                    </AppText>
                  )}
                </View>
              ) : draft.targetKind === 'web' ? (
                <>
                  <Field
                    label="Web adresi (https:// ile)"
                    value={draft.webUrl}
                    maxLength={500}
                    keyboardType="url"
                    autoCapitalize="none"
                    onChangeText={(value) => patch({ webUrl: value.trim() })}
                    placeholder="Örn: https://siteadi.com/coin-kampanyasi"
                  />
                  {isValidWebUrl(draft.webUrl) ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
                      <ActionPill
                        label="Sayfayı uygulama içinde dene"
                        icon="open-outline"
                        tone="neutral"
                        onPress={() => openCampaignWebSheet(draft.webUrl.trim(), draft.title.trim() || 'Kampanya')}
                      />
                      <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1, minWidth: 140 }}>
                        {hostOf(draft.webUrl.trim())}
                      </AppText>
                    </View>
                  ) : (
                    <AppText variant="small" color={colors.muted}>
                      Adresi tam yazınca bağlantıyı burada deneyebilirsiniz.
                    </AppText>
                  )}
                </>
              ) : (
                <>
                  <TextInput
                    value={targetSearch}
                    onChangeText={setTargetSearch}
                    placeholder="Özellik ara: coin, VIP, görev…"
                    placeholderTextColor={colors.muted}
                    style={styles.field}
                  />
                  {targetSearch.trim() ? null : (
                    <ChipBar
                      options={TARGET_GROUPS.map((group) => ({ value: group.title, label: group.title }))}
                      value={targetGroup}
                      onChange={setTargetGroup}
                    />
                  )}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
                    <View style={styles.chipRow}>
                      {(targetSearch.trim() ? visibleTargets : (TARGET_GROUPS.find((group) => group.title === targetGroup)?.items ?? [])).map(
                        (item) => {
                          const selected = draft.targetKey === item.key;
                          return (
                            <Pressable
                              key={item.key}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              onPress={() => patch({ targetKey: item.key, targetRoute: item.route ?? '' })}
                              style={[styles.chip, selected ? styles.chipSelected : null]}
                            >
                              {selected ? <Ionicons name="checkmark-circle" size={13} color={colors.accent} /> : null}
                              <AppText variant="small" color={selected ? colors.accent : colors.text}>
                                {item.label}
                              </AppText>
                            </Pressable>
                          );
                        }
                      )}
                    </View>
                  </ScrollView>
                  <AppText variant="caption" color={draft.targetRoute ? colors.success : colors.danger}>
                    {draft.targetRoute
                      ? `Seçili: ${targetLabel(draft.targetKey, draft.targetRoute)}`
                      : 'Henüz ekran seçilmedi.'}
                  </AppText>
                </>
              )}
            </Block>

            <Block title="Ne kadar yayında kalsın?" hint="Süre bitince banner kendiliğinden kapanır.">
              <View style={styles.chipRow}>
                {durationChoices(draft).map((option) => (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.duration === option.value }}
                    onPress={() => patch({ duration: option.value })}
                    style={[styles.chip, draft.duration === option.value ? styles.chipSelected : null]}
                  >
                    <AppText variant="small" color={draft.duration === option.value ? colors.accent : colors.text}>
                      {option.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Block>

            <Block
              title="Sıralama"
              hint={
                draft.placement === 'discover_grid'
                  ? 'Aynı sıraya birden çok banner konursa bu alan hanginin öne çıkacağını belirler.'
                  : 'Birden çok kampanya yayındaysa pano 10 saniyede bir bunlar arasında döner.'
              }
            >
              <View style={styles.chipRow}>
                {PRIORITY_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.priority === option.value }}
                    onPress={() => patch({ priority: option.value })}
                    style={[styles.chip, draft.priority === option.value ? styles.chipSelected : null]}
                  >
                    <AppText variant="small" color={draft.priority === option.value ? colors.accent : colors.text}>
                      {option.label}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Block>

            <Block title="Durum" hint="Taslak kimseye görünmez.">
              <View style={styles.chipRow}>
                {(['live', 'draft', 'paused'] as const).map((status) => (
                  <Pressable
                    key={status}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draft.status === status }}
                    onPress={() => patch({ status })}
                    style={[styles.chip, draft.status === status ? styles.chipSelected : null]}
                  >
                    <AppText variant="small" color={draft.status === status ? colors.accent : colors.text}>
                      {STATUS_LABELS[status]}
                    </AppText>
                  </Pressable>
                ))}
              </View>
            </Block>

            <Field
              label="Yönetici notu (kimse görmez)"
              value={reason}
              onChangeText={setReason}
              placeholder="Örn: ay sonu coin kampanyası"
              multiline
            />
          </>
        ) : null}
      </Sheet>

      <ReasonSheet
        visible={deleteTarget !== null}
        title="Bannerı sil"
        description={deleteTarget ? `"${deleteTarget.title}" kalıcı olarak silinecek.` : undefined}
        reason={deleteReason}
        onChangeReason={setDeleteReason}
        confirmLabel="Sil"
        busy={deleteBusy}
        error={deleteError}
        confirmDisabled={deleteReason.trim().length < 3}
        onCancel={() => {
          if (!deleteBusy) {
            setDeleteTarget(null);
            setDeleteReason('');
          }
        }}
        onConfirm={remove}
      />
    </AdminPage>
  );
}

/**
 * Yöneticinin ızgara önizlemesi: seçili şekle göre gerçek boyut çizilir.
 * Yatay bant tam genişliğe yakın, dikdörtgen iki pencere yüksekliğinde durur.
 */
function GridPreview({ draft }: { draft: Draft }) {
  const size = gridPreviewSize(draft.layout);
  return (
    <View style={{ gap: spacing.xs }}>
      <CampaignGridTile
        banner={previewOf(draft)}
        layout={draft.layout}
        width={size.width}
        height={size.height}
        onPress={() => undefined}
      />
      <AppText variant="small" color={colors.muted}>
        {draft.targetKind === 'none'
          ? draft.mediaKind === 'video'
            ? 'Dokununca video tam ekran oynar.'
            : 'Dokununca görsel tam ekran açılır.'
          : draft.targetKind === 'web'
          ? draft.webUrl.trim()
            ? `Dokununca uygulama içinde ${hostOf(draft.webUrl.trim())} açılır.`
            : 'Dokununca uygulama içinde web sayfası açılır; adresi aşağıda yazın.'
          : draft.targetRoute
            ? `Dokununca ${targetLabel(draft.targetKey, draft.targetRoute)} ekranı açılır.`
            : 'Dokunma hedefini aşağıdan seçin.'}
      </AppText>
    </View>
  );
}

function previewOf(draft: Draft): CampaignBannerContent {
  return {
    id: draft.id || 'draft',
    template: draft.template,
    title: draft.title.trim() || 'Örnek kampanya',
    subtitle: draft.subtitle.trim() || null,
    ctaLabel: draft.ctaLabel.trim() || null,
    badge: draft.badge.trim() || null,
    note: draft.note.trim() || null,
    image: draft.imageUrl.trim() || null,
    mediaKind: draft.mediaKind === 'video' && draft.videoUrl.trim() ? 'video' : 'image',
    videoUrl: draft.videoUrl.trim() || null,
    linkless: draft.targetKind === 'none',
  };
}

/** Bağlantısız yayın için gösterilecek medya hazır mı? */
function hasLinklessMedia(draft: Draft): boolean {
  if (draft.mediaKind === 'video') return isValidVideoUrl(draft.videoUrl);
  return Boolean(draft.imageUrl.trim());
}

/** Yöneticinin "Bağlantı yok" yayınını kaydetmeden önce tam ekran denemesi. */
function openLinklessPreview(draft: Draft): void {
  openCampaignMedia({
    id: draft.id || 'preview',
    kind: draft.mediaKind === 'video' ? 'video' : 'image',
    title: draft.title.trim() || 'SIGO',
    subtitle: draft.subtitle.trim() || null,
    imageUrl: draft.imageUrl.trim() || null,
    videoUrl: draft.mediaKind === 'video' ? draft.videoUrl.trim() || null : null,
  });
}

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ fontWeight: '700' }}>
        {title}
      </AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
      <View style={{ gap: spacing.sm }}>{children}</View>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
  multiline,
  keyboardType,
  autoCapitalize = 'none',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  keyboardType?: 'default' | 'url' | 'number-pad';
  autoCapitalize?: 'none' | 'sentences';
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        maxLength={maxLength}
        multiline={multiline}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        keyboardType={keyboardType}
        style={[styles.field, multiline ? { height: 72, paddingTop: spacing.md, textAlignVertical: 'top' } : null]}
      />
    </View>
  );
}

const styles = themedStyles(() =>
  StyleSheet.create({
  field: {
    minHeight: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
  imageTile: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.surfaceStrong,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageTileInner: { alignItems: 'center', gap: 4 },
  imageTileOverlay: {
    position: 'absolute',
    top: 0,
    start: 0,
    end: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, flexGrow: 0 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  templateCell: {
    flexBasis: '47%',
    flexGrow: 1,
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  templateCellActive: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  })
);
