// Karakter gardırobu: uygulamaya build almadan yeni giysi, ayakkabı, terlik,
// saç ve sakal parçaları eklemek için yönetici onaylı uzaktan katalog sayfası.
// Yönetici parçayı taban manken üzerinde canlı önizler, taslak olarak kaydeder
// ve yayına alır; uygulama katalogu get_avatar_wardrobe_catalog RPC'sinden
// çeker. Yazma işlemleri sunucuda wardrobe.manage yetkisi ve admin_log ile
// korunur; yayındaki parça doğrudan taslağa çekilemez (önce gizlenir).

import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, PointerEvent as ReactPointerEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  Segmented,
} from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';

type Gender = 'female' | 'male';
type Slot = 'top' | 'bottom' | 'shoes' | 'slippers' | 'hair' | 'beard';
type Status = 'draft' | 'published' | 'hidden';
type Localized = { tr?: string; en?: string };

interface WardrobeRow {
  id: string;
  code: string;
  gender: Gender;
  slot: Slot;
  name: Localized;
  color_name: Localized;
  swatch: string;
  layer_url: string;
  layer_x: number;
  layer_y: number;
  layer_w: number;
  layer_h: number;
  status: Status;
  sort_order: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

interface Draft {
  id: string | null;
  /** Mevcut parçada kayıtlı kod; yeni parçada cinsiyet + kategori + kısa addan üretilir. */
  code: string | null;
  /** Kayıttaki son durum; yayındaki parçada "taslak" seçimini kilitler. */
  savedStatus: Status;
  gender: Gender;
  slot: Slot;
  slug: string;
  nameTr: string;
  nameEn: string;
  colorTr: string;
  colorEn: string;
  swatch: string;
  layerUrl: string;
  x: string;
  y: string;
  w: string;
  h: string;
  status: Status;
  sortOrder: string;
}

const CANVAS_W = 768;
const CANVAS_H = 1024;
const THUMB_WIDTH = 84;
const EDITOR_STAGE_WIDTH = 300;
const MAX_LAYER_BYTES = 4 * 1024 * 1024;
const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,47}$/;
const SWATCH_RE = /^#[0-9A-F]{6}$/;
const SLOTS: Slot[] = ['top', 'bottom', 'shoes', 'slippers', 'hair', 'beard'];

const SLOT_LABELS: Record<Slot, string> = {
  top: 'Üst giyim',
  bottom: 'Alt giyim',
  shoes: 'Ayakkabı',
  slippers: 'Terlik',
  hair: 'Saç',
  beard: 'Sakal',
};

const STATUS_META: Record<Status, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'amber' },
  published: { label: 'Yayında', tone: 'green' },
  hidden: { label: 'Gizli', tone: 'slate' },
};

const STATUS_HINTS: Record<Status, string> = {
  draft: 'Taslak: uygulamada listelenmez; yalnızca bu ekranda önizlenir.',
  published: 'Yayında: uygulama kataloğu bir sonraki yenilemede parçayı gardıropta listeler.',
  hidden: 'Gizli: yeni seçimlerde listelenmez; bu parçayı kullanan mevcut karakterlerde görünür kalır.',
};

function codeFor(gender: Gender, slot: Slot, slug: string): string {
  return `${gender === 'female' ? 'f' : 'm'}-${slot}-${slug.trim().toLowerCase()}`;
}

function baseUrl(gender: Gender): string {
  return `${import.meta.env.BASE_URL}characters/wardrobe/base-${gender}.png`;
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function parseIntStrict(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

function parseBox(draft: Draft): { x: number; y: number; w: number; h: number; ok: boolean } {
  const x = parseIntStrict(draft.x);
  const y = parseIntStrict(draft.y);
  const w = parseIntStrict(draft.w);
  const h = parseIntStrict(draft.h);
  if (x === null || y === null || w === null || h === null) {
    return { x: 0, y: 0, w: 8, h: 8, ok: false };
  }
  const ok =
    x >= 0 && y >= 0 && w >= 8 && h >= 8 && x + w <= CANVAS_W && y + h <= CANVAS_H;
  return { x, y, w, h, ok };
}

function emptyDraft(gender: Gender, slot: Slot): Draft {
  return {
    id: null,
    code: null,
    savedStatus: 'draft',
    gender,
    slot,
    slug: '',
    nameTr: '',
    nameEn: '',
    colorTr: '',
    colorEn: '',
    swatch: '#FFFFFF',
    layerUrl: '',
    x: '',
    y: '',
    w: '',
    h: '',
    status: 'draft',
    sortOrder: '',
  };
}

function draftFromRow(row: WardrobeRow): Draft {
  return {
    id: row.id,
    code: row.code,
    savedStatus: row.status,
    gender: row.gender,
    slot: row.slot,
    slug: '',
    nameTr: row.name?.tr ?? '',
    nameEn: row.name?.en ?? '',
    colorTr: row.color_name?.tr ?? '',
    colorEn: row.color_name?.en ?? '',
    swatch: (row.swatch || '').toUpperCase(),
    layerUrl: row.layer_url,
    x: String(row.layer_x),
    y: String(row.layer_y),
    w: String(row.layer_w),
    h: String(row.layer_h),
    status: row.status,
    sortOrder: String(row.sort_order),
  };
}

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium' }).format(date);
}

function shortFileName(url: string): string {
  const clean = url.split('?')[0] ?? url;
  const parts = clean.split('/');
  return parts[parts.length - 1] || clean;
}

function fitToCanvas(width: number, height: number): { w: number; h: number } {
  let w = Math.max(8, Math.round(width));
  let h = Math.max(8, Math.round(height));
  if (w > CANVAS_W) {
    h = Math.max(8, Math.round((h * CANVAS_W) / w));
    w = CANVAS_W;
  }
  if (h > CANVAS_H) {
    w = Math.max(8, Math.round((w * CANVAS_H) / h));
    h = CANVAS_H;
  }
  return { w, h };
}

function readImageSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      URL.revokeObjectURL(objectUrl);
      if (!width || !height) reject(new Error('Görselin boyutu okunamadı.'));
      else resolve({ width, height });
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Görsel açılamadı; dosya bozuk olabilir.'));
    };
    image.src = objectUrl;
  });
}

async function uploadLayerFile(
  file: File,
  codeHint: string,
): Promise<{ url: string; width: number; height: number }> {
  const type = (file.type || '').toLowerCase();
  if (type !== 'image/png' && type !== 'image/webp') {
    throw new Error('Yalnızca PNG veya WebP katman görseli yükleyebilirsiniz.');
  }
  if (file.size > MAX_LAYER_BYTES) {
    throw new Error('Katman görseli en fazla 4 MB olabilir.');
  }
  const ext = type === 'image/webp' ? 'webp' : 'png';
  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const path = `${codeHint}-${Date.now().toString(36)}-${suffix}.${ext}`;
  const { error } = await supabase.storage.from('wardrobe-layers').upload(path, file, {
    contentType: type,
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('wardrobe-layers').getPublicUrl(path);
  const natural = await readImageSize(file);
  return { url: data.publicUrl, width: natural.width, height: natural.height };
}

/**
 * 768×1024 kanvas koordinatlarını yüzdeye çevirerek gösteren manken önizlemesi.
 * `movable` açıkken katman fare/parmakla sürüklenir; konum gerçek tuval
 * pikseline çevrilip `onMove` ile geri bildirilir.
 */
function PreviewSurface({
  gender,
  layerUrl,
  x,
  y,
  w,
  h,
  width,
  showLayer = true,
  movable = false,
  onMove,
}: {
  gender: Gender;
  layerUrl: string;
  x: number;
  y: number;
  w: number;
  h: number;
  width: number;
  /** false iken katman (henüz geçerli konum yokken) gizlenir; taban manken görünür. */
  showLayer?: boolean;
  movable?: boolean;
  onMove?: (x: number, y: number) => void;
}) {
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    scale: number;
  } | null>(null);
  const boxOk =
    showLayer &&
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    Number.isFinite(w) &&
    Number.isFinite(h) &&
    x >= 0 &&
    y >= 0 &&
    w >= 8 &&
    h >= 8 &&
    x + w <= CANVAS_W &&
    y + h <= CANVAS_H;

  const handlePointerDown = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (!movable || !onMove || !boxOk) return;
    const stage = event.currentTarget.parentElement;
    const scale = stage ? stage.getBoundingClientRect().width / CANVAS_W : width / CANVAS_W;
    if (!scale || !Number.isFinite(scale)) return;
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture desteklenmezse sürükleme yine de pointermove ile sürer.
    }
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: x,
      originY: y,
      scale,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLImageElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId || !onMove) return;
    const nextX = clamp(
      Math.round(state.originX + (event.clientX - state.startX) / state.scale),
      0,
      CANVAS_W - w,
    );
    const nextY = clamp(
      Math.round(state.originY + (event.clientY - state.startY) / state.scale),
      0,
      CANVAS_H - h,
    );
    onMove(nextX, nextY);
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLImageElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  return (
    <div className="aw-stage" style={{ width }}>
      <img className="aw-stage-base" src={baseUrl(gender)} alt="" draggable={false} />
      {layerUrl && boxOk ? (
        <img
          className={`aw-stage-layer ${movable ? 'movable' : ''}`}
          src={layerUrl}
          alt=""
          draggable={false}
          style={{
            left: `${(x / CANVAS_W) * 100}%`,
            top: `${(y / CANVAS_H) * 100}%`,
            width: `${(w / CANVAS_W) * 100}%`,
            height: `${(h / CANVAS_H) * 100}%`,
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
        />
      ) : null}
    </div>
  );
}

export function AvatarWardrobe() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('wardrobe.manage');
  const { data, loading, error, reload } = useAsync<WardrobeRow[]>(async () => {
    const raw = await rpc<WardrobeRow[] | { items?: WardrobeRow[] }>(
      'admin_list_avatar_wardrobe_items',
    );
    return Array.isArray(raw) ? raw : raw?.items ?? [];
  }, []);

  const rows = useMemo(() => data ?? [], [data]);
  const [genderFilter, setGenderFilter] = useState<Gender>('female');
  const [slotFilter, setSlotFilter] = useState<Slot | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<Status | 'all'>('all');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const genderCounts = useMemo(
    () => ({
      female: rows.filter((row) => row.gender === 'female').length,
      male: rows.filter((row) => row.gender === 'male').length,
    }),
    [rows],
  );

  const genderRows = useMemo(
    () => rows.filter((row) => row.gender === genderFilter),
    [rows, genderFilter],
  );

  const slotCounts = useMemo(() => {
    const counts: Partial<Record<Slot, number>> = {};
    for (const row of genderRows) counts[row.slot] = (counts[row.slot] ?? 0) + 1;
    return counts;
  }, [genderRows]);

  const slotRows = useMemo(
    () => genderRows.filter((row) => slotFilter === 'all' || row.slot === slotFilter),
    [genderRows, slotFilter],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<Status, number> = { draft: 0, published: 0, hidden: 0 };
    for (const row of slotRows) counts[row.status] += 1;
    return counts;
  }, [slotRows]);

  const visible = useMemo(
    () => slotRows.filter((row) => statusFilter === 'all' || row.status === statusFilter),
    [slotRows, statusFilter],
  );

  const slotOptions = useMemo(() => {
    const ids: (Slot | 'all')[] = [
      'all',
      ...SLOTS.filter((slot) => !(slot === 'beard' && genderFilter === 'female')),
    ];
    return ids.map((id) => ({
      id,
      label: id === 'all' ? 'Tümü' : SLOT_LABELS[id],
      count: id === 'all' ? genderRows.length : slotCounts[id] ?? 0,
    }));
  }, [genderFilter, genderRows.length, slotCounts]);

  const previewBox = draft ? parseBox(draft) : { x: 0, y: 0, w: 8, h: 8, ok: false };
  const slugTrimmed = draft?.slug.trim().toLowerCase() ?? '';
  const codePreview = draft ? draft.code ?? (slugTrimmed ? codeFor(draft.gender, draft.slot, slugTrimmed) : '') : '';

  function patchDraft(patch: Partial<Draft>) {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  }

  function revealRow(gender: Gender, slot: Slot, status: Status) {
    setGenderFilter(gender);
    setSlotFilter((current) => (current === 'all' || current === slot ? current : 'all'));
    setStatusFilter((current) => (current === 'all' || current === status ? current : 'all'));
  }

  function openNew() {
    setFormError(null);
    setNotice(null);
    const slot: Slot =
      genderFilter === 'male' && slotFilter === 'beard'
        ? 'beard'
        : slotFilter !== 'all'
          ? slotFilter
          : 'top';
    setDraft(emptyDraft(genderFilter, slot));
  }

  function openEdit(row: WardrobeRow) {
    setFormError(null);
    setNotice(null);
    setDraft(draftFromRow(row));
  }

  function closeEditor() {
    if (busy !== null || uploading) return;
    setDraft(null);
    setFormError(null);
  }

  async function handleUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file || !draft || !canManage) return;
    setFormError(null);
    setNotice(null);
    setUploading(true);
    try {
      const codeHint =
        draft.code ??
        (slugTrimmed
          ? codeFor(draft.gender, draft.slot, slugTrimmed)
          : `${draft.gender === 'female' ? 'f' : 'm'}-${draft.slot}`);
      const uploaded = await uploadLayerFile(file, codeHint);
      setDraft((current) => {
        if (!current) return current;
        const fit = fitToCanvas(uploaded.width, uploaded.height);
        const box = parseBox(current);
        const x = box.ok
          ? Math.min(box.x, CANVAS_W - fit.w)
          : Math.max(0, Math.round((CANVAS_W - fit.w) / 2));
        const y = box.ok
          ? Math.min(box.y, CANVAS_H - fit.h)
          : Math.max(0, Math.round((CANVAS_H - fit.h) / 2));
        return {
          ...current,
          layerUrl: uploaded.url,
          x: String(x),
          y: String(y),
          w: String(fit.w),
          h: String(fit.h),
        };
      });
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setUploading(false);
    }
  }

  async function saveDraft(overrideStatus?: Status) {
    if (!draft || !canManage) return;
    setFormError(null);
    setNotice(null);

    const nameTr = draft.nameTr.trim();
    const nameEn = draft.nameEn.trim();
    if (!nameTr && !nameEn) {
      setFormError('Parça adı en az bir dilde doldurulmalıdır.');
      return;
    }

    let code = draft.code ?? '';
    if (!draft.id) {
      const slug = draft.slug.trim().toLowerCase();
      if (!SLUG_RE.test(slug)) {
        setFormError(
          'Kısa ad 1-48 karakter olmalı; küçük harf, rakam ve tire kullanın (ör. hoodie-cream).',
        );
        return;
      }
      code = codeFor(draft.gender, draft.slot, slug);
    }

    const swatch = draft.swatch.trim().toUpperCase();
    if (!SWATCH_RE.test(swatch)) {
      setFormError('Renk tonu #RRGGBB biçiminde olmalıdır (ör. #F4E3C4).');
      return;
    }

    if (!draft.layerUrl) {
      setFormError('Önce katman görselini (PNG/WebP) yükleyin.');
      return;
    }

    const x = parseIntStrict(draft.x);
    const y = parseIntStrict(draft.y);
    const w = parseIntStrict(draft.w);
    const h = parseIntStrict(draft.h);
    if (x === null || y === null || w === null || h === null) {
      setFormError('Konum ve boyut alanları tam sayı olmalıdır.');
      return;
    }
    if (w < 8 || h < 8 || x < 0 || y < 0 || x + w > CANVAS_W || y + h > CANVAS_H) {
      setFormError('Katman 768×1024 tuvalin dışına taşıyor. Konum ve boyutu düzeltin.');
      return;
    }

    const sortRaw = draft.sortOrder.trim();
    let sortOrder: number | null = null;
    if (sortRaw !== '') {
      const parsed = parseIntStrict(sortRaw);
      if (parsed === null || parsed < 0 || parsed > 100000) {
        setFormError('Sıra numarası 0 ile 100000 arasında tam sayı olmalıdır.');
        return;
      }
      sortOrder = parsed;
    }

    const status: Status = overrideStatus ?? draft.status;
    const mode = overrideStatus === 'published' ? 'publish' : 'save';
    setBusy(mode);
    try {
      const saved = await rpc<WardrobeRow>('admin_save_avatar_wardrobe_item', {
        p_id: draft.id,
        p_code: code,
        p_gender: draft.gender,
        p_slot: draft.slot,
        p_name: { tr: nameTr || null, en: nameEn || null },
        p_color_name: { tr: draft.colorTr.trim() || null, en: draft.colorEn.trim() || null },
        p_swatch: swatch,
        p_layer_url: draft.layerUrl,
        p_layer_x: x,
        p_layer_y: y,
        p_layer_w: w,
        p_layer_h: h,
        p_status: status,
        p_sort_order: sortOrder,
        p_reason: 'admin_panel',
      });
      if (saved && saved.id) {
        setDraft(draftFromRow(saved));
        const label = saved.name?.tr || saved.name?.en || saved.code;
        setNotice(
          saved.status === 'published'
            ? `“${label}” yayında. Uygulama kataloğu yenilendiğinde gardıropta listelenecek.`
            : saved.status === 'hidden'
              ? `“${label}” gizli olarak kaydedildi. Uygulamada yeni seçimlerde listelenmez.`
              : `“${label}” taslak olarak kaydedildi. Yayınlayınca uygulamada listelenir.`,
        );
        revealRow(saved.gender, saved.slot, saved.status);
      } else {
        setNotice('Kaydedildi.');
      }
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  }

  async function toggleStatus(row: WardrobeRow) {
    if (!canManage) return;
    const next: Status = row.status === 'published' ? 'hidden' : 'published';
    setBusy(`status-${row.id}`);
    setNotice(null);
    setFormError(null);
    try {
      await rpc<{ id: string; code: string; status: Status }>(
        'admin_set_avatar_wardrobe_item_status',
        {
          p_id: row.id,
          p_status: next,
          p_reason: 'admin_panel',
        },
      );
      const label = row.name?.tr || row.name?.en || row.code;
      setNotice(
        next === 'published'
          ? `“${label}” yayına alındı. Uygulama kataloğu yenilendiğinde gardıropta listelenecek.`
          : `“${label}” yayından gizlendi. Mevcut kombinlerde görünmeye devam eder.`,
      );
      revealRow(row.gender, row.slot, next);
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Karakter Gardırobu"
        subtitle="Uygulamaya build almadan giysi, ayakkabı, terlik, saç ve sakal parçaları ekleyin. Parçalar yalnızca yönetici yayınladıktan sonra kullanıcıların gardırobunda listelenir."
        actions={
          canManage ? (
            <button type="button" className="btn primary" onClick={openNew}>
              Yeni parça
            </button>
          ) : null
        }
      />

      {!canManage ? (
        <InfoBanner tone="warning" title="Salt görüntüleme">
          Parça eklemek, düzenlemek veya yayınlamak için Karakter gardırobu yönetimi yetkisi
          gerekir. Mevcut parçaları manken üzerinde önizleyebilirsiniz.
        </InfoBanner>
      ) : (
        <InfoBanner tone="info" title="Yayın akışı">
          Yeni parça önce Taslak olarak kaydedilir ve burada manken üzerinde önizlenir. Yayınla
          dediğinizde uygulama kataloğu bir sonraki yenilemede (uygulama açıldığında ya da ön plana
          döndüğünde) parçayı gardıropta listeler; kullanıcının uygulamasını güncellemesi gerekmez.
        </InfoBanner>
      )}

      <div className="aw-toolbar">
        <div className="aw-filter-row">
          <Segmented<Gender>
            ariaLabel="Cinsiyet"
            value={genderFilter}
            onChange={(next) => {
              setGenderFilter(next);
              if (next === 'female' && slotFilter === 'beard') setSlotFilter('all');
            }}
            options={[
              { id: 'female', label: 'Kadın', count: genderCounts.female },
              { id: 'male', label: 'Erkek', count: genderCounts.male },
            ]}
          />
          <Segmented<Status | 'all'>
            ariaLabel="Durum"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'Tümü', count: slotRows.length },
              { id: 'published', label: 'Yayında', count: statusCounts.published },
              { id: 'draft', label: 'Taslak', count: statusCounts.draft },
              { id: 'hidden', label: 'Gizli', count: statusCounts.hidden },
            ]}
          />
        </div>
        <div className="aw-filter-row">
          <Segmented<Slot | 'all'>
            ariaLabel="Kategori"
            value={slotFilter}
            onChange={setSlotFilter}
            options={slotOptions}
          />
        </div>
      </div>

      {notice ? (
        <div className="alert success" role="status">
          <div>{notice}</div>
        </div>
      ) : null}
      {formError && !draft ? (
        <div className="alert error" role="alert">
          <div>{formError}</div>
        </div>
      ) : null}

      {loading && !data ? (
        <Loading label="Gardırop parçaları yükleniyor…" />
      ) : error ? (
        <ErrorBox error={error} onRetry={reload} />
      ) : visible.length === 0 ? (
        <Empty
          title="Bu filtrede parça yok"
          hint={
            canManage
              ? '“Yeni parça” ile ilk uzaktan parçayı ekleyin; yüklenen katman hemen manken üzerinde önizlenir.'
              : 'Farklı bir kategori veya durum filtresi deneyin.'
          }
        />
      ) : (
        <div className="aw-list">
          {visible.map((row) => {
            const meta = STATUS_META[row.status];
            const statusBusy = busy === `status-${row.id}`;
            const label = row.name?.tr || row.name?.en || row.code;
            const altName =
              row.name?.tr && row.name?.en && row.name.tr !== row.name.en ? row.name.en : null;
            const colorLabel = row.color_name?.tr || row.color_name?.en || row.swatch;
            return (
              <div key={row.id} className="aw-card">
                <div className="aw-card-thumb">
                  <PreviewSurface
                    gender={row.gender}
                    layerUrl={row.layer_url}
                    x={row.layer_x}
                    y={row.layer_y}
                    w={row.layer_w}
                    h={row.layer_h}
                    width={THUMB_WIDTH}
                  />
                </div>
                <div className="aw-card-main">
                  <div className="aw-card-head">
                    <div className="aw-card-title">
                      <strong>{label}</strong>
                      {altName ? <span className="aw-card-alt">{altName}</span> : null}
                      <code className="aw-code">{row.code}</code>
                    </div>
                    <div className="aw-card-badges">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      <Badge tone="blue">{SLOT_LABELS[row.slot]}</Badge>
                      <Badge tone={row.gender === 'female' ? 'violet' : 'gray'}>
                        {row.gender === 'female' ? 'Kadın' : 'Erkek'}
                      </Badge>
                    </div>
                  </div>
                  <div className="aw-card-meta">
                    <span
                      className="aw-swatch"
                      style={{ background: row.swatch }}
                      title={`Renk kodu: ${row.swatch}`}
                      aria-hidden="true"
                    />
                    <span className="aw-color-label">{colorLabel}</span>
                    <span className="aw-coords">
                      Konum {row.layer_x},{row.layer_y} · Boyut {row.layer_w}×{row.layer_h}
                    </span>
                    <span>Sıra {row.sort_order}</span>
                    {row.published_at ? (
                      <span>Yayın: {formatDate(row.published_at)}</span>
                    ) : null}
                  </div>
                  <div className="aw-card-actions">
                    {canManage ? (
                      row.status === 'published' ? (
                        <button
                          type="button"
                          className="btn small subtle"
                          disabled={statusBusy || busy !== null}
                          onClick={() => void toggleStatus(row)}
                        >
                          {statusBusy ? 'Gizleniyor…' : 'Yayından gizle'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn small primary"
                          disabled={statusBusy || busy !== null}
                          onClick={() => void toggleStatus(row)}
                        >
                          {statusBusy ? 'Yayınlanıyor…' : 'Yayınla'}
                        </button>
                      )
                    ) : null}
                    <button
                      type="button"
                      className="btn small subtle"
                      disabled={busy !== null || uploading}
                      onClick={() => openEdit(row)}
                    >
                      {canManage ? 'Düzenle / Önizle' : 'Önizle'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={draft !== null}
        wide
        title={draft?.id ? 'Parçayı düzenle' : 'Yeni gardırop parçası'}
        subtitle="Katmanı mankenin üzerinde sürükleyerek hizalayın; kaydettiğinizde uygulamadaki gardıropta aynı konumla görünür."
        onClose={closeEditor}
        footer={
          draft ? (
            <div className="aw-editor-actions">
              {canManage && draft.status !== 'published' ? (
                <button
                  type="button"
                  className="btn"
                  disabled={busy !== null || uploading}
                  onClick={() => void saveDraft('published')}
                >
                  {busy === 'publish' ? 'Yayınlanıyor…' : 'Kaydet ve yayınla'}
                </button>
              ) : null}
              {canManage ? (
                <button
                  type="button"
                  className="btn primary"
                  disabled={busy !== null || uploading}
                  onClick={() => void saveDraft()}
                >
                  {busy === 'save' ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
              ) : null}
              <button
                type="button"
                className="btn subtle"
                disabled={busy !== null}
                onClick={closeEditor}
              >
                {canManage ? 'Vazgeç' : 'Kapat'}
              </button>
            </div>
          ) : null
        }
      >
        {draft ? (
          <div className="aw-editor">
            {formError ? (
              <div className="alert error" role="alert">
                <div>{formError}</div>
              </div>
            ) : null}
            {notice ? (
              <div className="alert success" role="status">
                <div>{notice}</div>
              </div>
            ) : null}
            <div className="aw-editor-grid">
              <div className="aw-editor-preview-col">
                <div className="aw-editor-stage">
                  <PreviewSurface
                    gender={draft.gender}
                    layerUrl={draft.layerUrl}
                    x={previewBox.x}
                    y={previewBox.y}
                    w={previewBox.w}
                    h={previewBox.h}
                    width={EDITOR_STAGE_WIDTH}
                    showLayer={previewBox.ok && draft.layerUrl !== ''}
                    movable={canManage && previewBox.ok && draft.layerUrl !== ''}
                    onMove={(nx, ny) => patchDraft({ x: String(nx), y: String(ny) })}
                  />
                </div>
                <p className="muted small">
                  768×1024 tuval · canlı önizleme.{' '}
                  {previewBox.ok
                    ? 'Katmanı fareyle ya da parmağınızla sürükleyerek taşıyabilirsiniz.'
                    : 'Katman görselini yükleyip konum ve boyut girin.'}
                </p>
              </div>

              <fieldset
                className="aw-fieldset"
                disabled={!canManage || busy !== null || uploading}
              >
                <div className="aw-form">
                  <div className="form-grid two">
                    <Field label="Cinsiyet" required>
                      {draft.id ? (
                        <input
                          value={draft.gender === 'female' ? 'Kadın' : 'Erkek'}
                          readOnly
                        />
                      ) : (
                        <select
                          value={draft.gender}
                          onChange={(event) => {
                            const next = event.target.value as Gender;
                            setDraft((current) =>
                              current
                                ? {
                                    ...current,
                                    gender: next,
                                    slot:
                                      next === 'female' && current.slot === 'beard'
                                        ? 'top'
                                        : current.slot,
                                  }
                                : current,
                            );
                          }}
                        >
                          <option value="female">Kadın</option>
                          <option value="male">Erkek</option>
                        </select>
                      )}
                    </Field>
                    <Field label="Kategori" required>
                      {draft.id ? (
                        <input value={SLOT_LABELS[draft.slot]} readOnly />
                      ) : (
                        <select
                          value={draft.slot}
                          onChange={(event) =>
                            patchDraft({ slot: event.target.value as Slot })
                          }
                        >
                          {SLOTS.filter(
                            (slot) => !(slot === 'beard' && draft.gender === 'female'),
                          ).map((slot) => (
                            <option key={slot} value={slot}>
                              {SLOT_LABELS[slot]}
                            </option>
                          ))}
                        </select>
                      )}
                    </Field>
                  </div>

                  {draft.id ? (
                    <Field label="Parça kodu" hint="Kod, kayıttan sonra değiştirilemez.">
                      <input value={draft.code ?? ''} readOnly />
                    </Field>
                  ) : (
                    <Field
                      label="Kısa ad (kod soneki)"
                      required
                      hint={
                        codePreview
                          ? `Oluşacak kod: ${codePreview}`
                          : `Ön izleme: ${draft.gender === 'female' ? 'f' : 'm'}-${draft.slot}-…`
                      }
                    >
                      <input
                        value={draft.slug}
                        placeholder="hoodie-cream"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        onChange={(event) =>
                          patchDraft({
                            slug: event.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9-]+/g, '-')
                              .slice(0, 48),
                          })
                        }
                      />
                    </Field>
                  )}

                  <div className="form-grid two">
                    <Field label="Ad (Türkçe)" hint="En az bir dilde ad zorunludur.">
                      <input
                        value={draft.nameTr}
                        maxLength={60}
                        placeholder="Krem Kapüşonlu"
                        onChange={(event) => patchDraft({ nameTr: event.target.value })}
                      />
                    </Field>
                    <Field label="Ad (English)">
                      <input
                        value={draft.nameEn}
                        maxLength={60}
                        placeholder="Cream Hoodie"
                        onChange={(event) => patchDraft({ nameEn: event.target.value })}
                      />
                    </Field>
                  </div>

                  <div className="form-grid two">
                    <Field label="Renk adı (Türkçe)" hint="İsteğe bağlı; gardırop kartında görünür.">
                      <input
                        value={draft.colorTr}
                        maxLength={40}
                        placeholder="Krem"
                        onChange={(event) => patchDraft({ colorTr: event.target.value })}
                      />
                    </Field>
                    <Field label="Renk adı (English)">
                      <input
                        value={draft.colorEn}
                        maxLength={40}
                        placeholder="Cream"
                        onChange={(event) => patchDraft({ colorEn: event.target.value })}
                      />
                    </Field>
                  </div>

                  <Field
                    label="Renk tonu"
                    required
                    hint="Gardırop kartındaki renk noktası (#RRGGBB)."
                  >
                    <div className="aw-color-row">
                      <input
                        type="color"
                        className="aw-color-picker"
                        aria-label="Renk seçici"
                        value={SWATCH_RE.test(draft.swatch) ? draft.swatch : '#000000'}
                        onChange={(event) =>
                          patchDraft({ swatch: event.target.value.toUpperCase() })
                        }
                      />
                      <input
                        value={draft.swatch}
                        maxLength={7}
                        placeholder="#FFFFFF"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        onChange={(event) =>
                          patchDraft({
                            swatch: event.target.value
                              .toUpperCase()
                              .replace(/\s+/g, '')
                              .slice(0, 7),
                          })
                        }
                      />
                      <span
                        className="aw-swatch"
                        style={{
                          background: SWATCH_RE.test(draft.swatch)
                            ? draft.swatch
                            : 'transparent',
                        }}
                        aria-hidden="true"
                      />
                    </div>
                  </Field>

                  <Field
                    label="Katman görseli (PNG / WebP)"
                    required
                    hint="Şeffaf katman önerilir. En fazla 4 MB; 768×1024 tuvalden büyükse orantılı küçültülür."
                  >
                    <div className="aw-upload">
                      <input
                        type="file"
                        accept="image/png,image/webp"
                        onChange={(event) => void handleUpload(event)}
                      />
                    </div>
                  </Field>
                  {uploading ? (
                    <p className="aw-upload-status">Görsel yükleniyor…</p>
                  ) : draft.layerUrl ? (
                    <p className="aw-upload-status ok">
                      Katman yüklendi: <code>{shortFileName(draft.layerUrl)}</code>
                    </p>
                  ) : (
                    <p className="aw-upload-status">
                      Henüz katman yüklenmedi; önizleme yalnızca taban mankeni gösterir.
                    </p>
                  )}

                  <div className="aw-box-grid">
                    <Field label="X (sol)" required>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={767}
                        placeholder="0"
                        value={draft.x}
                        onChange={(event) => patchDraft({ x: event.target.value })}
                      />
                    </Field>
                    <Field label="Y (üst)" required>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={1023}
                        placeholder="0"
                        value={draft.y}
                        onChange={(event) => patchDraft({ y: event.target.value })}
                      />
                    </Field>
                    <Field label="Genişlik" required>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={8}
                        max={768}
                        placeholder="256"
                        value={draft.w}
                        onChange={(event) => patchDraft({ w: event.target.value })}
                      />
                    </Field>
                    <Field label="Yükseklik" required>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={8}
                        max={1024}
                        placeholder="256"
                        value={draft.h}
                        onChange={(event) => patchDraft({ h: event.target.value })}
                      />
                    </Field>
                  </div>

                  <div className="form-grid two">
                    <Field label="Durum" required hint={STATUS_HINTS[draft.status]}>
                      <select
                        value={draft.status}
                        onChange={(event) =>
                          patchDraft({ status: event.target.value as Status })
                        }
                      >
                        <option
                          value="draft"
                          disabled={draft.savedStatus === 'published'}
                        >
                          Taslak — yalnızca yönetici görür
                        </option>
                        <option value="published">Yayında — uygulamada listelenir</option>
                        <option value="hidden">
                          Gizli — mevcut kombinlerde kalır, listede görünmez
                        </option>
                      </select>
                    </Field>
                    <Field
                      label="Sıra numarası"
                      hint="Boş bırakılırsa kategorideki yerini korur / sona eklenir."
                    >
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100000}
                        placeholder="Otomatik"
                        value={draft.sortOrder}
                        onChange={(event) => patchDraft({ sortOrder: event.target.value })}
                      />
                    </Field>
                  </div>
                  {draft.savedStatus === 'published' ? (
                    <p className="muted small">
                      Bu parça şu anda yayında. Doğrudan taslağa çekilemez; önce “Yayından gizle”
                      yapın.
                    </p>
                  ) : null}
                </div>
              </fieldset>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
