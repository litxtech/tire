// Özellik tanıtım pencereleri: Web Duyuruları ve uygulama duyuru merkezinden
// bağımsız, önizlemeli duyuru/tanıtım sistemi. Yönetici resim/video yükler ya
// da YouTube linki ekler, metin yazar, yatay genişliği (tek / 2 pencere / tam)
// seçer; sağdaki canlı simülasyon Akış ve Kişiler yüzeylerinde pencerelerin
// nasıl duracağını gösterir. Sıralama, gizleme, düzenleme ve kaldırma anında
// yapılır; yazma sunucuda feature_intros.* yetkisi ve admin_log ile korunur.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  IconButton,
  InfoBanner,
  Loading,
  PageHeader,
  Segmented,
} from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';

type Surface = 'feed' | 'people' | 'both';
type MediaKind = 'none' | 'image' | 'video' | 'youtube';
type Status = 'draft' | 'published' | 'hidden';
type WidthColumns = 1 | 2 | 3;

interface IntroRow {
  id: string;
  title: string;
  body: string | null;
  surface: Surface;
  media_kind: MediaKind;
  media_url: string | null;
  youtube_id: string | null;
  width_columns: number;
  status: Status;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface Draft {
  id: string | null;
  title: string;
  body: string;
  surface: Surface;
  mediaKind: MediaKind;
  mediaUrl: string | null;
  youtubeInput: string;
  widthColumns: WidthColumns;
  status: Status;
}

interface SimItem {
  id: string;
  title: string;
  body: string | null;
  surface: Surface;
  mediaKind: MediaKind;
  mediaUrl: string | null;
  youtubeId: string | null;
  widthColumns: WidthColumns;
  status: Status;
  isDraft?: boolean;
}

const STATUS_META: Record<Status, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Taslak', tone: 'amber' },
  published: { label: 'Yayında', tone: 'green' },
  hidden: { label: 'Gizli', tone: 'slate' },
};

const SURFACE_LABELS: Record<Surface, string> = {
  both: 'Akış + Kişiler',
  feed: 'Akış',
  people: 'Kişiler',
};

const SURFACE_SHORT: Record<Surface, string> = {
  both: 'İkisi',
  feed: 'Akış',
  people: 'Kişiler',
};

const MEDIA_LABELS: Record<MediaKind, string> = {
  none: 'Sadece metin',
  image: 'Resim',
  video: 'Video',
  youtube: 'YouTube',
};

function parseYouTubeId(input: string | null | undefined): string | null {
  const raw = (input ?? '').trim();
  if (!raw) return null;
  if (/^[A-Za-z0-9_-]{11}$/.test(raw)) return raw;
  const match = raw.match(
    /(?:youtu\.be\/|\/watch\?(?:.*&)?v=|\/embed\/|\/shorts\/|\/live\/)([A-Za-z0-9_-]{11})/
  );
  return match?.[1] ?? null;
}

function youtubeEmbedUrl(
  id: string,
  options: { autoplay?: boolean; muted?: boolean; loop?: boolean; controls?: boolean } = {}
): string {
  const params = new URLSearchParams({ playsinline: '1', rel: '0', modestbranding: '1' });
  if (options.autoplay) params.set('autoplay', '1');
  if (options.muted) params.set('mute', '1');
  if (options.loop) {
    params.set('loop', '1');
    params.set('playlist', id);
  }
  if (options.controls === false) params.set('controls', '0');
  return `https://www.youtube.com/embed/${encodeURIComponent(id)}?${params.toString()}`;
}

function emptyDraft(): Draft {
  return {
    id: null,
    title: '',
    body: '',
    surface: 'both',
    mediaKind: 'none',
    mediaUrl: null,
    youtubeInput: '',
    widthColumns: 1,
    status: 'draft',
  };
}

function draftFromRow(row: IntroRow): Draft {
  const width: WidthColumns = row.width_columns >= 3 ? 3 : row.width_columns === 2 ? 2 : 1;
  return {
    id: row.id,
    title: row.title,
    body: row.body ?? '',
    surface: row.surface,
    mediaKind: row.media_kind,
    mediaUrl: row.media_url,
    youtubeInput: row.youtube_id ? `https://www.youtube.com/watch?v=${row.youtube_id}` : '',
    widthColumns: width,
    status: row.status,
  };
}

function toSimItem(row: IntroRow): SimItem {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    surface: row.surface,
    mediaKind: row.media_kind,
    mediaUrl: row.media_url,
    youtubeId: row.youtube_id,
    widthColumns: row.width_columns >= 3 ? 3 : row.width_columns === 2 ? 2 : 1,
    status: row.status,
  };
}

async function uploadFeatureIntroMedia(file: File, kind: 'image' | 'video'): Promise<string> {
  if (kind === 'image') {
    if (!file.type.startsWith('image/')) {
      throw new Error('Yalnızca görsel dosyaları yüklenebilir (PNG, JPEG, WebP, GIF).');
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error('Görsel en fazla 10 MB olabilir.');
    }
  } else {
    if (!file.type.startsWith('video/')) {
      throw new Error('Yalnızca video dosyaları yüklenebilir (MP4, WebM, MOV).');
    }
    if (file.size > 50 * 1024 * 1024) {
      throw new Error('Video en fazla 50 MB olabilir.');
    }
  }
  const rawExtension = file.name.split('.').pop()?.toLowerCase() || (kind === 'image' ? 'png' : 'mp4');
  const extension = rawExtension.replace(/[^a-z0-9]/g, '') || (kind === 'image' ? 'png' : 'mp4');
  const path = `${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const { error } = await supabase.storage.from('feature-intros').upload(path, file, {
    contentType: file.type || (kind === 'image' ? 'image/png' : 'video/mp4'),
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from('feature-intros').getPublicUrl(path);
  return data.publicUrl;
}

function buildSimItems(rows: IntroRow[], draft: Draft | null): SimItem[] {
  const base = [...rows]
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title))
    .map(toSimItem);
  if (!draft) return base;
  const draftItem: SimItem = {
    id: draft.id ?? 'yeni-taslak',
    title: draft.title.trim() || 'Başlıksız pencere',
    body: draft.body.trim() || null,
    surface: draft.surface,
    mediaKind: draft.mediaKind,
    mediaUrl: draft.mediaUrl,
    youtubeId: draft.mediaKind === 'youtube' ? parseYouTubeId(draft.youtubeInput) : null,
    widthColumns: draft.widthColumns,
    status: draft.status,
    isDraft: true,
  };
  if (draft.id) {
    const index = base.findIndex((item) => item.id === draft.id);
    if (index >= 0) base[index] = draftItem;
    else base.push(draftItem);
  } else {
    base.push(draftItem);
  }
  return base;
}

function UploadBox({
  kind,
  url,
  onUploaded,
  onClear,
}: {
  kind: 'image' | 'video';
  url: string | null;
  onUploaded: (url: string) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const nextUrl = await uploadFeatureIntroMedia(file, kind);
      onUploaded(nextUrl);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fi-upload">
      <div className="fi-upload-row">
        <button
          type="button"
          className="btn small primary"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          <Icon name={kind === 'image' ? 'image' : 'video'} size={14} />
          {busy ? 'Yükleniyor…' : url ? (kind === 'image' ? 'Resmi değiştir' : 'Videoyu değiştir') : kind === 'image' ? 'Resim yükle' : 'Video yükle'}
        </button>
        {url ? (
          <button type="button" className="btn small subtle" disabled={busy} onClick={onClear}>
            Kaldır
          </button>
        ) : null}
        <input
          ref={inputRef}
          className="fi-file-input"
          type="file"
          accept={
            kind === 'image'
              ? 'image/png,image/webp,image/jpeg,image/gif'
              : 'video/mp4,video/webm,video/quicktime'
          }
          onChange={(event) => void handleFile(event)}
        />
      </div>
      {url ? (
        kind === 'image' ? (
          <img className="fi-upload-preview" src={url} alt="Yüklenen görsel önizlemesi" />
        ) : (
          <video className="fi-upload-preview" src={url} muted loop playsInline controls preload="metadata" />
        )
      ) : (
        <p className="fi-hint">
          {kind === 'image'
            ? 'PNG, JPEG, WebP veya GIF · en fazla 10 MB. Pencere kapağını doldurur.'
            : 'MP4, WebM veya MOV · en fazla 50 MB. Pencere üzerine gelince sessiz oynar.'}
        </p>
      )}
      {error ? <div className="fi-error">{error}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ simülasyon */

function SimTile({
  item,
  width,
  height,
  onOpen,
}: {
  item: SimItem;
  width: number;
  height: number;
  onOpen: (item: SimItem) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playable = item.mediaKind === 'video' || item.mediaKind === 'youtube';
  const preview = hovered && playable;
  const status = STATUS_META[item.status];
  const wide = width >= 220;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (preview) {
      video.play().catch(() => undefined);
    } else {
      video.pause();
      try {
        video.currentTime = 0;
      } catch {
        // henüz yüklenmemiş video
      }
    }
  }, [preview]);

  const imageUrl = item.mediaKind === 'image' ? item.mediaUrl : null;
  const videoUrl = item.mediaKind === 'video' ? item.mediaUrl : null;
  const youtubeId = item.mediaKind === 'youtube' ? item.youtubeId : null;

  return (
    <div
      role="button"
      tabIndex={0}
      className={`fi-sim-tile ${item.isDraft ? 'draft' : ''}`}
      style={{ width, height }}
      aria-label={`${item.title} — tam ekran önizle`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      onClick={() => onOpen(item)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(item);
        }
      }}
    >
      {imageUrl ? <img className="fi-sim-media" src={imageUrl} alt="" /> : null}
      {videoUrl ? (
        <video
          ref={videoRef}
          className="fi-sim-media"
          src={videoUrl}
          muted
          loop
          playsInline
          preload="metadata"
        />
      ) : null}
      {youtubeId ? (
        preview ? (
          <iframe
            className="fi-sim-media fi-sim-iframe"
            src={youtubeEmbedUrl(youtubeId, {
              autoplay: true,
              muted: true,
              loop: true,
              controls: false,
            })}
            title={item.title}
            allow="autoplay; encrypted-media; picture-in-picture"
          />
        ) : (
          <img
            className="fi-sim-media"
            src={`https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg`}
            alt=""
          />
        )
      ) : null}
      {!imageUrl && !videoUrl && !youtubeId ? (
        <span className="fi-sim-gradient">
          <Icon name="feature" size={wide ? 26 : 20} />
        </span>
      ) : null}

      <span className="fi-sim-scrim" />
      <span className="fi-sim-top">
        <span className="fi-sim-new">
          <Icon name="feature" size={9} />
          YENİ
        </span>
        {playable ? (
          <span className="fi-sim-play" aria-hidden="true">
            <Icon name="video" size={10} />
          </span>
        ) : null}
      </span>
      {item.status !== 'published' ? (
        <span className={`fi-sim-status ${item.status}`}>{status.label}</span>
      ) : null}
      <span className="fi-sim-bottom">
        <strong style={{ fontSize: wide ? 13 : 10.5, lineHeight: wide ? 1.25 : 1.2 }}>
          {item.title}
        </strong>
        {item.body ? (
          <small
            style={{
              display: '-webkit-box',
              WebkitLineClamp: wide ? 2 : 1,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {item.body}
          </small>
        ) : null}
      </span>
    </div>
  );
}

function FullscreenPreview({ item, onClose }: { item: SimItem | null; onClose: () => void }) {
  useEffect(() => {
    if (!item) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('modal-open');
    };
  }, [item, onClose]);

  if (!item) return null;
  const imageUrl = item.mediaKind === 'image' ? item.mediaUrl : null;
  const videoUrl = item.mediaKind === 'video' ? item.mediaUrl : null;
  const youtubeId = item.mediaKind === 'youtube' ? item.youtubeId : null;
  const hasMedia = Boolean(imageUrl || videoUrl || youtubeId);

  return (
    <div className="fi-fullscreen" role="dialog" aria-modal="true" onMouseDown={onClose}>
      <button
        type="button"
        className="fi-fullscreen-close"
        aria-label="Kapat"
        onMouseDown={(event) => event.stopPropagation()}
        onClick={onClose}
      >
        <Icon name="close" size={20} />
      </button>
      <div className="fi-fullscreen-body" onMouseDown={(event) => event.stopPropagation()}>
        <div className="fi-fullscreen-media">
          {imageUrl ? <img src={imageUrl} alt={item.title} /> : null}
          {videoUrl ? <video src={videoUrl} autoPlay loop playsInline controls muted /> : null}
          {youtubeId ? (
            <iframe
              src={youtubeEmbedUrl(youtubeId, { autoplay: true, controls: true })}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : null}
          {!hasMedia ? (
            <span className="fi-fullscreen-hero">
              <Icon name="feature" size={36} />
            </span>
          ) : null}
        </div>
        <div className="fi-fullscreen-info">
          <span className="fi-fullscreen-kicker">
            <Icon name="feature" size={11} />
            YENİ
          </span>
          <h2>{item.title}</h2>
          {item.body ? <p>{item.body}</p> : null}
        </div>
      </div>
    </div>
  );
}

function FeatureIntroSimulator({ items, draft }: { items: SimItem[]; draft: Draft | null }) {
  const [surface, setSurface] = useState<'feed' | 'people'>('feed');
  const [previewWidth, setPreviewWidth] = useState(390);
  const [fullItem, setFullItem] = useState<SimItem | null>(null);

  const visible = useMemo(
    () => items.filter((item) => item.surface === 'both' || item.surface === surface),
    [items, surface]
  );

  const innerWidth = Math.max(240, previewWidth - 8);
  // Akış: uygulamadaki 3 sütunlu ızgara geometrisi (yan boşluk 12px, aralık 8px).
  const feedPad = 12;
  const feedGap = 8;
  const feedCol = Math.floor((innerWidth - feedPad * 2 - feedGap * 2) / 3);
  const feedHeight = Math.round(feedCol * 1.55);
  // Kişiler: iki sütun, yan boşluk 12px, sütun arası 10px.
  const peoplePadding = 12;
  const peopleGap = 10;
  const peopleCol = Math.max(80, Math.floor((innerWidth - peoplePadding * 2 - peopleGap) / 2));

  const mismatch =
    draft && draft.surface !== 'both' && draft.surface !== surface ? draft.surface : null;

  const feedTiles: ReactNode[] = [];
  visible.forEach((item) => {
    const span = Math.min(3, Math.max(1, item.widthColumns));
    const width =
      span === 3 ? innerWidth - feedPad * 2 : span === 2 ? feedCol * 2 + feedGap : feedCol;
    feedTiles.push(
      <SimTile key={item.id} item={item} width={width} height={feedHeight} onOpen={setFullItem} />
    );
  });
  // Akışın geri kalanı gerçek gönderi karolarını temsil eden örnek pencereler.
  for (let i = 0; i < 12; i += 1) {
    feedTiles.push(
      <span
        key={`feed-sample-${i}`}
        className="fi-sim-sample"
        style={{ width: feedCol, height: feedHeight }}
        aria-hidden="true"
      >
        <span className="fi-sim-sample-eye" />
      </span>
    );
  }

  const peopleTiles: ReactNode[] = [];
  visible.forEach((item) => {
    const full = item.widthColumns >= 2;
    const width = full ? innerWidth - peoplePadding * 2 : peopleCol;
    const height = full ? Math.round(width * 0.58) : Math.round(peopleCol * 1.28);
    peopleTiles.push(
      <SimTile key={item.id} item={item} width={width} height={height} onOpen={setFullItem} />
    );
  });
  for (let i = 0; i < 6; i += 1) {
    peopleTiles.push(
      <span
        key={`people-sample-${i}`}
        className="fi-sim-person"
        style={{ width: peopleCol }}
        aria-hidden="true"
      >
        <span className="fi-sim-person-media" />
        <span className="fi-sim-person-line" />
        <span className="fi-sim-person-line short" />
      </span>
    );
  }

  return (
    <Card
      title="Canlı Simülasyon"
      subtitle="Yaptığın her değişiklik anında burada görünür. Pencereye tıklayarak tam ekran önizlemeyi aç."
      className="fi-sim-card"
    >
      <div className="fi-sim-controls">
        <div className="fi-sim-control-group">
          <span className="fi-control-label">Yüzey</span>
          <Segmented
            options={[
              { id: 'feed', label: 'Akış' },
              { id: 'people', label: 'Kişiler' },
            ]}
            value={surface}
            onChange={setSurface}
            ariaLabel="Önizleme yüzeyi"
          />
        </div>
        <div className="fi-sim-control-group fi-width-control">
          <span className="fi-control-label">Yatay genişlik: {previewWidth}px</span>
          <input
            type="range"
            min={300}
            max={560}
            step={10}
            value={previewWidth}
            aria-label="Telefon önizleme genişliği"
            onChange={(event) => setPreviewWidth(Number(event.target.value))}
          />
          <div className="fi-width-presets">
            {[340, 390, 460, 540].map((value) => (
              <button
                key={value}
                type="button"
                className={`fi-preset ${previewWidth === value ? 'active' : ''}`}
                onClick={() => setPreviewWidth(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>
      </div>

      {mismatch ? (
        <div className="fi-sim-note">
          Taslak yalnızca <strong>{SURFACE_LABELS[mismatch]}</strong> yüzeyinde görünür.
        </div>
      ) : null}

      <div className="fi-phone-scroll">
        <div className="fi-phone" style={{ width: previewWidth }}>
          <div className="fi-phone-bar">
            <span className="fi-phone-brand">Sigo</span>
            <span className="fi-phone-title">{surface === 'feed' ? 'Keşfet · Akış' : 'Keşfet · Kişiler'}</span>
          </div>
          <div className="fi-phone-screen">
            {surface === 'feed' ? (
              <div
                className="fi-sim-feed"
                style={{ gap: feedGap, width: innerWidth - feedPad * 2 }}
              >
                {feedTiles}
              </div>
            ) : (
              <div
                className="fi-sim-people"
                style={{ gap: peopleGap, padding: `8px ${peoplePadding}px 12px` }}
              >
                {peopleTiles}
              </div>
            )}
          </div>
        </div>
      </div>
      <p className="fi-sim-foot">
        Akışta 3 sütun, Kişilerde 2 sütun vardır. Video önizlemesi üzerine gelince sessiz oynar;
        mobilde ilk video penceresi kendiliğinden oynar.
      </p>

      <FullscreenPreview item={fullItem} onClose={() => setFullItem(null)} />
    </Card>
  );
}

/* ------------------------------------------------------------------ sayfa */

export function FeatureIntros() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('feature_intros.manage');
  const { data, loading, error, reload } = useAsync<IntroRow[]>(
    async () => {
      const raw = await rpc<IntroRow[] | { items?: IntroRow[] }>('admin_list_feature_intros');
      const list = Array.isArray(raw) ? raw : raw?.items ?? [];
      return [...list].sort(
        (a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)
      );
    },
    []
  );

  const rows = useMemo(() => data ?? [], [data]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const simItems = useMemo(() => buildSimItems(rows, draft), [rows, draft]);

  const openEditor = (next: Draft) => {
    setDraft(next);
    setFormError(null);
    setNotice(null);
    window.setTimeout(() => {
      editorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const closeEditor = () => {
    if (draft && (draft.title.trim() || draft.body.trim() || draft.mediaUrl || draft.youtubeInput.trim())) {
      if (!window.confirm('Kaydedilmemiş değişiklikler var. Düzenleyiciden çıkılsın mı?')) return;
    }
    setDraft(null);
    setFormError(null);
  };

  const saveDraft = async (overrideStatus?: Status) => {
    if (!draft || !canManage) return;
    setFormError(null);
    setNotice(null);
    const title = draft.title.trim();
    if (!title) {
      setFormError('Başlık gerekli.');
      return;
    }
    const mediaKind = draft.mediaKind;
    let youtubeId: string | null = null;
    if (mediaKind === 'image' || mediaKind === 'video') {
      if (!draft.mediaUrl) {
        setFormError(mediaKind === 'image' ? 'Resim yükleyin veya medya türünü değiştirin.' : 'Video yükleyin veya medya türünü değiştirin.');
        return;
      }
    } else if (mediaKind === 'youtube') {
      youtubeId = parseYouTubeId(draft.youtubeInput);
      if (!youtubeId) {
        setFormError('Geçerli bir YouTube linki girin (ör. https://youtu.be/xxxxxxxxxxx).');
        return;
      }
    }
    const status = overrideStatus ?? draft.status;
    setBusy('save');
    try {
      const saved = await rpc<IntroRow>('admin_save_feature_intro', {
        p_id: draft.id,
        p_title: title,
        p_body: draft.body.trim() || null,
        p_surface: draft.surface,
        p_media_kind: mediaKind,
        p_media_url: mediaKind === 'image' || mediaKind === 'video' ? draft.mediaUrl : null,
        p_youtube_id: youtubeId,
        p_width_columns: draft.widthColumns,
        p_status: status,
        p_reason: 'admin_panel',
      });
      setDraft(
        saved
          ? draftFromRow(saved)
          : { ...draft, id: draft.id, title, status }
      );
      setNotice(status === 'published' ? 'Kaydedildi ve yayına alındı.' : 'Kaydedildi.');
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const toggleStatus = async (row: IntroRow) => {
    if (!canManage) return;
    const next: Status = row.status === 'published' ? 'hidden' : 'published';
    setBusy(`status-${row.id}`);
    setNotice(null);
    try {
      await rpc('admin_set_feature_intro_status', {
        p_id: row.id,
        p_status: next,
        p_reason: 'admin_panel',
      });
      if (draft?.id === row.id) setDraft({ ...draft, status: next });
      setNotice(next === 'published' ? `“${row.title}” yayına alındı.` : `“${row.title}” gizlendi.`);
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const moveRow = async (index: number, delta: -1 | 1) => {
    if (!canManage) return;
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(target, 0, moved);
    setBusy('reorder');
    setNotice(null);
    try {
      await rpc('admin_reorder_feature_intros', {
        p_ids: next.map((row) => row.id),
        p_reason: 'admin_panel',
      });
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const removeRow = async (row: IntroRow) => {
    if (!canManage) return;
    if (!window.confirm(`“${row.title}” penceresi kalıcı olarak kaldırılsın mı?`)) return;
    setBusy(`delete-${row.id}`);
    setNotice(null);
    try {
      await rpc('admin_delete_feature_intro', { p_id: row.id, p_reason: 'admin_panel' });
      if (draft?.id === row.id) setDraft(null);
      setNotice(`“${row.title}” kaldırıldı.`);
      reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  };

  const youtubeIdPreview =
    draft?.mediaKind === 'youtube' ? parseYouTubeId(draft.youtubeInput) : null;
  const draftHasUnsaved = Boolean(draft);
  const editorTitle = draft?.id ? 'Pencereyi Düzenle' : 'Yeni Pencere';

  return (
    <>
      <PageHeader
        title="Özellik Tanıtımı"
        subtitle="Keşfet'te Akış ve Kişiler içinde görünen, önizlemeli tanıtım pencereleri. Yükle, yaz, genişliği seç, sırala; canlı simülasyonda anında gör."
        actions={
          canManage ? (
            <button type="button" className="btn primary" onClick={() => openEditor(emptyDraft())}>
              <Icon name="plus" size={15} />
              Yeni pencere
            </button>
          ) : undefined
        }
      />

      {!canManage ? (
        <InfoBanner tone="warning" title="Görüntüleme yetkisi">
          Bu sayfada yalnızca görüntüleme yetkiniz var. Değişiklik için yöneticiye
          <code> feature_intros.manage </code> yetkisi verilmelidir.
        </InfoBanner>
      ) : (
        <InfoBanner tone="info" title="Ayrı duyuru sistemi">
          Buradaki pencereler Web Duyuruları ve uygulama duyuru merkezinden bağımsızdır. Yayında olan
          pencereler kullanıcılara Keşfet'te gösterilir; tıklayınca tam ekran izleyici açılır.
        </InfoBanner>
      )}

      {formError && !draft ? <ErrorBox error={formError} /> : null}
      {notice ? <div className="fi-notice">{notice}</div> : null}

      <div className="fi-layout">
        <div className="fi-col-main">
          {draft ? (
            <div ref={editorRef} className="fi-editor-anchor">
              <Card
                title={editorTitle}
                subtitle={
                  draft.id
                    ? 'Değişiklikler kaydedilene kadar yalnızca simülasyonda görünür.'
                    : 'Kaydettiğinde sıranın sonuna eklenir; yukarı/aşağı oklarla istediğin yere taşıyabilirsin.'
                }
                actions={
                  <button type="button" className="btn small subtle" onClick={closeEditor}>
                    Vazgeç
                  </button>
                }
              >
                <form
                  className="fi-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveDraft();
                  }}
                >
                  <Field label="Başlık" required hint={`${draft.title.length}/120`}>
                    <input
                      type="text"
                      maxLength={120}
                      value={draft.title}
                      placeholder="Ör. Canlı yayında yeni hediye efektleri"
                      onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                    />
                  </Field>

                  <Field label="Metin" hint="Tam ekran izleyicide başlığın altında görünür.">
                    <textarea
                      rows={4}
                      maxLength={2000}
                      value={draft.body}
                      placeholder="Kullanıcıya neyi tanıtmak istiyorsun? Kısa ve net yaz."
                      onChange={(event) => setDraft({ ...draft, body: event.target.value })}
                    />
                  </Field>

                  <div className="fi-form-row">
                    <Field label="Nerede görünsün?">
                      <select
                        value={draft.surface}
                        onChange={(event) =>
                          setDraft({ ...draft, surface: event.target.value as Surface })
                        }
                      >
                        <option value="both">Akış + Kişiler</option>
                        <option value="feed">Yalnız Akış</option>
                        <option value="people">Yalnız Kişiler</option>
                      </select>
                    </Field>
                    <Field label="Durum">
                      <select
                        value={draft.status}
                        onChange={(event) =>
                          setDraft({ ...draft, status: event.target.value as Status })
                        }
                      >
                        <option value="draft">Taslak (uygulamada görünmez)</option>
                        <option value="published">Yayında (uygulamada görünür)</option>
                        <option value="hidden">Gizli (kaldırmadan sakla)</option>
                      </select>
                    </Field>
                  </div>

                  <Field
                    label="Yatay genişlik"
                    hint={
                      draft.widthColumns === 1
                        ? 'Akışta tek pencere; Kişilerde yarım genişlik.'
                        : draft.widthColumns === 2
                          ? 'Akışta iki pencere kaplar (yanına bir pencere daha sığar); Kişilerde tam genişlik.'
                          : 'Akışta tam genişlik (3 pencere); Kişilerde tam genişlik.'
                    }
                  >
                    <Segmented
                      options={[
                        { id: '1', label: 'Tek pencere' },
                        { id: '2', label: '2 pencere' },
                        { id: '3', label: 'Tam genişlik' },
                      ]}
                      value={String(draft.widthColumns) as '1' | '2' | '3'}
                      onChange={(value) =>
                        setDraft({ ...draft, widthColumns: Number(value) as WidthColumns })
                      }
                      ariaLabel="Pencere genişliği"
                    />
                  </Field>

                  <Field label="Medya" hint="Resim veya video yükle ya da isteğe bağlı YouTube linki ekle.">
                    <div className="fi-media-kind">
                      <Segmented<MediaKind>
                        options={[
                          { id: 'image', label: 'Resim' },
                          { id: 'video', label: 'Video' },
                          { id: 'youtube', label: 'YouTube' },
                          { id: 'none', label: 'Yok' },
                        ]}
                        value={draft.mediaKind}
                        onChange={(kind) =>
                          setDraft({
                            ...draft,
                            mediaKind: kind,
                            mediaUrl:
                              kind === 'image' || kind === 'video' ? draft.mediaUrl : null,
                          })
                        }
                        ariaLabel="Medya türü"
                      />
                    </div>
                    {draft.mediaKind === 'image' ? (
                      <UploadBox
                        kind="image"
                        url={draft.mediaUrl}
                        onUploaded={(url) => setDraft({ ...draft, mediaUrl: url })}
                        onClear={() => setDraft({ ...draft, mediaUrl: null })}
                      />
                    ) : null}
                    {draft.mediaKind === 'video' ? (
                      <UploadBox
                        kind="video"
                        url={draft.mediaUrl}
                        onUploaded={(url) => setDraft({ ...draft, mediaUrl: url })}
                        onClear={() => setDraft({ ...draft, mediaUrl: null })}
                      />
                    ) : null}
                    {draft.mediaKind === 'youtube' ? (
                      <div className="fi-youtube">
                        <input
                          type="text"
                          value={draft.youtubeInput}
                          placeholder="https://www.youtube.com/watch?v=… veya https://youtu.be/…"
                          onChange={(event) =>
                            setDraft({ ...draft, youtubeInput: event.target.value })
                          }
                        />
                        {draft.youtubeInput.trim() ? (
                          youtubeIdPreview ? (
                            <div className="fi-youtube-preview">
                              <img
                                src={`https://i.ytimg.com/vi/${youtubeIdPreview}/hqdefault.jpg`}
                                alt="YouTube video önizlemesi"
                              />
                              <span>Video bulundu. Pencerede sessiz, tam ekranda sesli oynar.</span>
                            </div>
                          ) : (
                            <div className="fi-error">
                              Link tanınamadı. YouTube video linkini kopyalayıp yapıştır.
                            </div>
                          )
                        ) : (
                          <p className="fi-hint">
                            İsteğe bağlı: YouTube linki eklersen pencere içinde otomatik oynar.
                          </p>
                        )}
                      </div>
                    ) : null}
                    {draft.mediaKind === 'none' ? (
                      <p className="fi-hint">Medya olmadan yalnızca renkli zemin, başlık ve metin görünür.</p>
                    ) : null}
                  </Field>

                  {formError ? <div className="fi-error">{formError}</div> : null}

                  <div className="fi-form-actions">
                    <button
                      type="submit"
                      className="btn primary"
                      disabled={busy === 'save' || !canManage}
                    >
                      {busy === 'save' ? 'Kaydediliyor…' : 'Kaydet'}
                    </button>
                    {draft.status !== 'published' ? (
                      <button
                        type="button"
                        className="btn"
                        disabled={busy === 'save' || !canManage}
                        onClick={() => void saveDraft('published')}
                      >
                        Kaydet ve yayınla
                      </button>
                    ) : null}
                    <button type="button" className="btn subtle" onClick={closeEditor}>
                      Kapat
                    </button>
                  </div>
                </form>
              </Card>
            </div>
          ) : null}

          <Card
            title="Pencereler"
            subtitle="Sıra, görünürlük ve düzenleme. Sıra uygulamada Akış ve Kişiler için ortaktır."
          >
            {loading ? (
              <Loading />
            ) : error ? (
              <ErrorBox error={error} onRetry={reload} />
            ) : rows.length === 0 && !draft ? (
              <Empty
                title="Henüz pencere yok"
                hint={
                  canManage
                    ? '“Yeni pencere” ile ilk tanıtım penceresini oluştur; simülasyonda anında görürsün.'
                    : 'Yönetici henüz bir tanıtım penceresi eklemedi.'
                }
              />
            ) : (
              <div className="fi-list">
                {rows.map((row, index) => {
                  const status = STATUS_META[row.status];
                  const editing = draft?.id === row.id;
                  const widthLabel =
                    row.width_columns >= 3
                      ? 'Tam genişlik'
                      : row.width_columns === 2
                        ? '2 pencere'
                        : 'Tek pencere';
                  const mediaLabel = MEDIA_LABELS[row.media_kind] ?? row.media_kind;
                  return (
                    <div key={row.id} className={`fi-row ${editing ? 'editing' : ''}`}>
                      <div className="fi-row-order">
                        <IconButton
                          icon="chevronUp"
                          label="Yukarı taşı"
                          size="xs"
                          disabled={!canManage || busy !== null || index === 0}
                          onClick={() => void moveRow(index, -1)}
                        />
                        <span className="fi-order-index">{index + 1}</span>
                        <IconButton
                          icon="chevronDown"
                          label="Aşağı taşı"
                          size="xs"
                          disabled={!canManage || busy !== null || index === rows.length - 1}
                          onClick={() => void moveRow(index, 1)}
                        />
                      </div>
                      <div className="fi-row-info">
                        <strong>{row.title}</strong>
                        <div className="fi-row-badges">
                          <Badge tone={status.tone}>{status.label}</Badge>
                          <Badge tone="blue">{SURFACE_SHORT[row.surface] ?? row.surface}</Badge>
                          <Badge tone="violet">{widthLabel}</Badge>
                          <Badge tone="gray">{mediaLabel}</Badge>
                        </div>
                        {row.body ? <p className="fi-row-body">{row.body}</p> : null}
                      </div>
                      {canManage ? (
                        <div className="fi-row-actions">
                          <IconButton
                            icon={row.status === 'published' ? 'eyeOff' : 'eye'}
                            label={row.status === 'published' ? 'Gizle' : 'Yayınla'}
                            size="sm"
                            disabled={busy !== null}
                            onClick={() => void toggleStatus(row)}
                          />
                          <IconButton
                            icon="edit"
                            label="Düzenle"
                            size="sm"
                            tone="outline"
                            disabled={busy !== null}
                            onClick={() => openEditor(draftFromRow(row))}
                          />
                          <IconButton
                            icon="trash"
                            label="Kaldır"
                            size="sm"
                            tone="danger"
                            disabled={busy !== null}
                            onClick={() => void removeRow(row)}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {draftHasUnsaved && !draft?.id ? (
                  <div className="fi-row-draft-note">
                    Yeni taslak kaydedilmeyi bekliyor — listede kaydettikten sonra yerini değiştirebilirsin.
                  </div>
                ) : null}
              </div>
            )}
          </Card>
        </div>

        <aside className="fi-col-side">
          <FeatureIntroSimulator items={simItems} draft={draft} />
        </aside>
      </div>
    </>
  );
}
