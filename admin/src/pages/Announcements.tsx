// Web duyuruları yönetimi: sigochat.com/duyurular/ bölümüne yayınlanan yazılar.
// Akış: Taslak oluştur → kaynak dilde yaz + görsel/video blokları ekle →
// eksik 17 dili otomatik çevir → kapak yükle → Yayınla.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent } from 'react';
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
  Modal,
  PageHeader,
  ReasonModal,
  Spinner,
} from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime } from '../lib/format';
import { AiError, aiErrorMessage, translateAnnouncementContent } from '../lib/ai';
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_LANGS,
  ANNOUNCEMENT_LANG_MAP,
  BLOCK_TYPE_LABELS,
  CATEGORY_LABELS,
  SLUG_PATTERN,
  STATUS_LABELS,
  TRANSLATION_STATUS_LABELS,
  announcementIndexUrl,
  announcementPostUrl,
  defaultSourceBlocks,
  emptyDraft,
  slugifyAnnouncement,
} from '../lib/announcements';
import type {
  AnnouncementBlock,
  AnnouncementCategory,
  AnnouncementDetail,
  AnnouncementListRow,
  AnnouncementStatus,
  BlockType,
  TranslationStatus,
} from '../lib/announcements';
import { scoreAnnouncement } from '../lib/announcementSeo';
import type { SeoResult } from '../lib/announcementSeo';

const STATUS_TONES: Record<AnnouncementStatus, BadgeTone> = {
  draft: 'amber',
  ready: 'blue',
  published: 'green',
};

const BLOCK_TYPES: BlockType[] = [
  'paragraph',
  'heading',
  'image',
  'video',
  'list',
  'quote',
  'cta',
  'divider',
];

const BLOCK_ICONS: Record<BlockType, string> = {
  paragraph: 'text',
  heading: 'heading',
  image: 'image',
  video: 'video',
  list: 'list',
  quote: 'quote',
  cta: 'cta',
  divider: 'divider',
};

function seoScoreTone(score: number): BadgeTone {
  if (score >= 80) return 'green';
  if (score >= 60) return 'blue';
  if (score >= 40) return 'amber';
  return 'red';
}

function seoScoreColor(score: number): string {
  if (score >= 80) return '#0f8f6c';
  if (score >= 60) return '#2563a8';
  if (score >= 40) return '#c98a12';
  return '#c23b3b';
}

function messageFor(error: unknown): string {
  if (error instanceof AiError) return aiErrorMessage(error);
  return friendlyError(error);
}

function measureImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => reject(new Error('Görsel okunamadı.'));
    image.src = url;
  });
}

async function uploadAnnouncementImage(
  file: File,
  prefix: string,
): Promise<{ url: string; width?: number; height?: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Yalnızca görsel dosyaları yüklenebilir (PNG, JPEG, WebP, GIF).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Görsel en fazla 10 MB olabilir.');
  }
  const rawExtension = file.name.split('.').pop()?.toLowerCase() || 'png';
  const extension = rawExtension.replace(/[^a-z0-9]/g, '') || 'png';
  const path = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${extension}`;
  const { error } = await supabase.storage
    .from('site-announcements')
    .upload(path, file, { contentType: file.type || 'image/png', upsert: false });
  if (error) throw error;
  const { data } = supabase.storage.from('site-announcements').getPublicUrl(path);
  const url = data.publicUrl;
  const dims = await measureImage(url).catch(() => null);
  return { url, width: dims?.width, height: dims?.height };
}

function createBlock(type: BlockType): AnnouncementBlock {
  switch (type) {
    case 'heading':
      return { type: 'heading', level: 2, text: '' };
    case 'image':
      return { type: 'image', url: '', alt: '', caption: '' };
    case 'video':
      return { type: 'video', url: '', title: '', caption: '' };
    case 'list':
      return { type: 'list', ordered: false, items: [''] };
    case 'quote':
      return { type: 'quote', text: '', cite: '' };
    case 'cta':
      return { type: 'cta', title: '', text: '', button_label: '', button_url: '' };
    case 'divider':
      return { type: 'divider' };
    case 'paragraph':
    default:
      return { type: 'paragraph', text: '' };
  }
}

/* ------------------------------------------------------------------ upload */

function AssetUpload({
  label,
  busyLabel = 'Yükleniyor…',
  onUpload,
  className = 'btn small',
}: {
  label: string;
  busyLabel?: string;
  onUpload: (file: File) => Promise<void>;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
      >
        <Icon name="image" size={14} />
        {uploading ? busyLabel : label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        style={{ display: 'none' }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          setUploading(true);
          onUpload(file)
            .catch(() => undefined)
            .finally(() => setUploading(false));
        }}
      />
    </>
  );
}

/* ------------------------------------------------------------------ blocks */

function BlockFields({
  block,
  onChange,
  disabled,
  onError,
}: {
  block: AnnouncementBlock;
  onChange: (next: AnnouncementBlock) => void;
  disabled: boolean;
  onError: (message: string) => void;
}) {
  switch (block.type) {
    case 'heading':
      return (
        <div className="ann-row2">
          <Field label="Başlık metni" hint="Arama sonuçlarında ve sayfa içi gezinmede yapı sağlar.">
            <input
              value={block.text}
              maxLength={200}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, text: event.target.value })}
              placeholder="Bölüm başlığı"
            />
          </Field>
          <Field label="Seviye">
            <select
              value={block.level === 3 ? '3' : '2'}
              disabled={disabled}
              onChange={(event) =>
                onChange({ ...block, level: Number(event.target.value) === 3 ? 3 : 2 })
              }
            >
              <option value="2">H2 — ana bölüm başlığı</option>
              <option value="3">H3 — alt başlık</option>
            </select>
          </Field>
        </div>
      );
    case 'image': {
      const handleUpload = async (file: File) => {
        try {
          const { url, width, height } = await uploadAnnouncementImage(file, 'inline');
          onChange({ ...block, url, width, height });
        } catch (caught) {
          onError(`Görsel yüklenemedi: ${messageFor(caught)}`);
        }
      };
      return (
        <>
          {block.url ? (
            <img className="ann-img-thumb" src={block.url} alt={block.alt || ''} />
          ) : null}
          <Field
            label="Görsel"
            hint="Görseli yazı arasında istediğiniz yere yerleştirebilirsiniz. Dosya yükleyin veya doğrudan adres yazın."
          >
            <div className="row gap wrap">
              <AssetUpload
                label={block.url ? 'Görseli değiştir' : 'Görsel yükle'}
                onUpload={handleUpload}
              />
              <input
                value={block.url}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, url: event.target.value })}
                placeholder="https://…/gorsel.webp"
                style={{ flex: 1, minWidth: 200 }}
              />
            </div>
          </Field>
          <div className="ann-row2">
            <Field
              label="Alt metin (erişilebilirlik + SEO)"
              hint="Görseli kısaca betimleyin; ekran okuyucular ve Google Görseller kullanır."
            >
              <input
                value={block.alt || ''}
                maxLength={300}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, alt: event.target.value })}
                placeholder="Örn. Sigo keşfet ekranı"
              />
            </Field>
            <Field label="Altyazı (isteğe bağlı)">
              <input
                value={block.caption || ''}
                maxLength={400}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, caption: event.target.value })}
              />
            </Field>
          </div>
        </>
      );
    }
    case 'video':
      return (
        <>
          <Field
            label="Video adresi"
            hint="YouTube (youtu.be, youtube.com/watch veya youtube.com/shorts), Vimeo ya da doğrudan .mp4 / .webm adresi yapıştırın. YouTube videoları gizlilik dostu nocookie oynatıcı ile gömülür."
          >
            <input
              value={block.url}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, url: event.target.value })}
              placeholder="https://www.youtube.com/watch?v=… veya https://youtube.com/shorts/…"
            />
          </Field>
          <div className="ann-row2">
            <Field label="Video başlığı">
              <input
                value={block.title || ''}
                maxLength={200}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, title: event.target.value })}
              />
            </Field>
            <Field label="Video altyazısı">
              <input
                value={block.caption || ''}
                maxLength={400}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, caption: event.target.value })}
              />
            </Field>
          </div>
          {block.url.trim() ? (
            <>
              <label className="ann-check-inline">
                <input
                  type="checkbox"
                  checked={Boolean(block.autoplay)}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...block, autoplay: event.target.checked })}
                />
                Sayfaya girişte otomatik oynat (sessiz başlar, döngüde oynar)
              </label>
              <Field
                label="Kapak (poster) adresi (isteğe bağlı)"
                hint="Yalnızca doğrudan video dosyaları için; YouTube ve Vimeo kapakları otomatik gelir."
              >
                <input
                  value={block.poster || ''}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...block, poster: event.target.value })}
                  placeholder="https://…/kapak.webp"
                />
              </Field>
            </>
          ) : null}
        </>
      );
    case 'list': {
      const items = block.items;
      const setItem = (index: number, value: string) => {
        const next = items.slice();
        next[index] = value;
        onChange({ ...block, items: next });
      };
      return (
        <>
          <div className="row gap wrap">
            <label className="ann-check-inline">
              <input
                type="checkbox"
                checked={Boolean(block.ordered)}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, ordered: event.target.checked })}
              />
              Numaralı liste
            </label>
            <button
              type="button"
              className="btn tiny subtle"
              disabled={disabled || items.length >= 60}
              onClick={() => onChange({ ...block, items: [...items, ''] })}
            >
              <Icon name="plus" size={13} /> Madde ekle
            </button>
          </div>
          {items.map((item, index) => (
            <div key={index} className="row gap">
              <span className="ann-list-marker">{block.ordered ? `${index + 1}.` : '•'}</span>
              <input
                value={item}
                maxLength={600}
                disabled={disabled}
                onChange={(event) => setItem(index, event.target.value)}
                style={{ flex: 1 }}
                placeholder="Liste maddesi"
              />
              <IconButton
                icon="trash"
                label="Maddeyi sil"
                size="xs"
                tone="danger"
                disabled={disabled || items.length <= 1}
                onClick={() =>
                  onChange({ ...block, items: items.filter((_, i) => i !== index) })
                }
              />
            </div>
          ))}
        </>
      );
    }
    case 'quote':
      return (
        <>
          <Field label="Alıntı metni">
            <textarea
              rows={3}
              value={block.text}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, text: event.target.value })}
            />
          </Field>
          <Field label="Alıntı sahibi (isteğe bağlı)">
            <input
              value={block.cite || ''}
              maxLength={200}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, cite: event.target.value })}
            />
          </Field>
        </>
      );
    case 'cta':
      return (
        <>
          <div className="ann-row2">
            <Field label="Kart başlığı">
              <input
                value={block.title || ''}
                maxLength={200}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, title: event.target.value })}
              />
            </Field>
            <Field label="Buton yazısı" hint="Düğmede görünen kısa metin.">
              <input
                value={block.button_label || ''}
                maxLength={120}
                disabled={disabled}
                onChange={(event) => onChange({ ...block, button_label: event.target.value })}
                placeholder="Hemen indir"
              />
            </Field>
          </div>
          <Field label="Kart açıklaması">
            <textarea
              rows={2}
              value={block.text || ''}
              maxLength={600}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, text: event.target.value })}
            />
          </Field>
          <Field
            label="Buton bağlantısı"
            hint="İç bağlantı SEO için değerlidir: /tr/indir/ veya https://sigochat.com/… biçiminde yazın."
          >
            <input
              value={block.button_url || ''}
              maxLength={2000}
              disabled={disabled}
              onChange={(event) => onChange({ ...block, button_url: event.target.value })}
              placeholder="/tr/indir/"
            />
          </Field>
        </>
      );
    case 'divider':
      return (
        <div className="muted small">Metin bölümleri arasına ince bir ayırıcı çizgi ekler.</div>
      );
    case 'paragraph':
    default: {
      const rows = Math.min(16, Math.max(3, Math.ceil(block.text.length / 90) + 1));
      return (
        <Field
          label="Paragraf metni"
          hint={`${block.text.length} karakter · Uzunluk sınırı yoktur; uzun yazıları paragraflara bölmek okunabilirliği artırır.`}
        >
          <textarea
            rows={rows}
            value={block.text}
            disabled={disabled}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
            placeholder="Metni buraya yazın…"
          />
        </Field>
      );
    }
  }
}

function BlockList({
  blocks,
  onChange,
  disabled = false,
  onError,
}: {
  blocks: AnnouncementBlock[];
  onChange: (blocks: AnnouncementBlock[]) => void;
  disabled?: boolean;
  onError: (message: string) => void;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragReady, setDragReady] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  function update(index: number, next: AnnouncementBlock) {
    const copy = blocks.slice();
    copy[index] = next;
    onChange(copy);
  }

  function remove(index: number) {
    onChange(blocks.filter((_, i) => i !== index));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= blocks.length || from === to) return;
    const copy = blocks.slice();
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    onChange(copy);
  }

  function handleDragStart(event: DragEvent<HTMLDivElement>, index: number) {
    setDragIndex(index);
    event.dataTransfer.effectAllowed = 'move';
    try {
      event.dataTransfer.setData('text/plain', String(index));
    } catch {
      /* yoksay */
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>, index: number) {
    if (dragIndex === null) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    if (overIndex !== index) setOverIndex(index);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>, index: number) {
    event.preventDefault();
    const from = dragIndex ?? Number(event.dataTransfer.getData('text/plain'));
    setDragIndex(null);
    setDragReady(null);
    setOverIndex(null);
    if (Number.isInteger(from)) move(from, index);
  }

  function endDrag() {
    setDragIndex(null);
    setDragReady(null);
    setOverIndex(null);
  }

  return (
    <div className="ann-blocks-wrap">
      {blocks.length === 0 ? (
        <div className="ann-empty-blocks">
          Henüz içerik bloğu yok. Aşağıdan paragraf, başlık, görsel veya video ekleyin.
        </div>
      ) : (
        <div className="ann-blocks">
          {blocks.map((block, index) => (
            <div
              key={index}
              className={`ann-block ${dragIndex === index ? 'dragging' : ''} ${
                overIndex === index && dragIndex !== null && dragIndex !== index ? 'dragover' : ''
              }`}
              draggable={!disabled && dragReady === index}
              onDragStart={(event) => handleDragStart(event, index)}
              onDragOver={(event) => handleDragOver(event, index)}
              onDrop={(event) => handleDrop(event, index)}
              onDragEnd={endDrag}
            >
              <div className="ann-block-head">
                <button
                  type="button"
                  className="ann-block-grip"
                  title="Sürükleyerek taşı"
                  aria-label="Sürükleyerek taşı"
                  disabled={disabled}
                  onMouseDown={() => {
                    if (!disabled) setDragReady(index);
                  }}
                  onMouseUp={() => setDragReady(null)}
                >
                  <Icon name="drag" size={16} />
                </button>
                <span className="ann-block-type">
                  <Icon name={BLOCK_ICONS[block.type]} size={14} />
                  {BLOCK_TYPE_LABELS[block.type]}
                  <span className="muted">#{index + 1}</span>
                </span>
                <IconButton
                  icon="chevronUp"
                  label="Yukarı taşı"
                  size="xs"
                  tone="outline"
                  disabled={disabled || index === 0}
                  onClick={() => move(index, index - 1)}
                />
                <IconButton
                  icon="chevronDown"
                  label="Aşağı taşı"
                  size="xs"
                  tone="outline"
                  disabled={disabled || index === blocks.length - 1}
                  onClick={() => move(index, index + 1)}
                />
                <IconButton
                  icon="trash"
                  label="Bloğu sil"
                  size="xs"
                  tone="danger"
                  disabled={disabled}
                  onClick={() => remove(index)}
                />
              </div>
              <div className="ann-block-body">
                <BlockFields
                  block={block}
                  disabled={disabled}
                  onError={onError}
                  onChange={(next) => update(index, next)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="ann-addbar">
        {BLOCK_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            className="btn small subtle"
            disabled={disabled}
            onClick={() => onChange([...blocks, createBlock(type)])}
          >
            <Icon name={BLOCK_ICONS[type]} size={14} />
            {BLOCK_TYPE_LABELS[type]}
          </button>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- new modal */

function NewAnnouncementModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [category, setCategory] = useState<AnnouncementCategory>('announcement');
  const [sourceLang, setSourceLang] = useState('en');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setSlug('');
    setSlugTouched(false);
    setCategory('announcement');
    setSourceLang('en');
    setError(null);
    setBusy(false);
  }, [open]);

  const effectiveSlug = slugTouched ? slug : slugifyAnnouncement(title);
  const langInfo = ANNOUNCEMENT_LANG_MAP.get(sourceLang);

  async function create() {
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('Başlık en az 2 karakter olmalıdır.');
      return;
    }
    if (!SLUG_PATTERN.test(effectiveSlug)) {
      setError('URL adresi yalnızca küçük harf, rakam ve tire içerebilir (2-80 karakter).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await rpc<{ id: string }>('admin_upsert_site_announcement', {
        p_id: null,
        p_slug: effectiveSlug,
        p_category: category,
        p_source_lang: sourceLang,
        p_cover_image_url: null,
        p_cover_image_alt: null,
      });
      await rpc('admin_upsert_site_announcement_translation', {
        p_id: created.id,
        p_locale: sourceLang,
        p_title: cleanTitle.slice(0, 200),
        p_excerpt: null,
        p_meta_title: null,
        p_meta_description: null,
        p_blocks: [],
        p_translation_status: null,
        p_seo_score: null,
      });
      onCreated(created.id);
    } catch (caught) {
      setError(friendlyError(caught));
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      title="Yeni duyuru"
      subtitle="Taslak oluşturulur; içerik, görseller ve çevirileri bir sonraki ekranda hazırlarsınız."
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="row gap end">
          <button className="btn subtle" onClick={onClose} disabled={busy}>
            Vazgeç
          </button>
          <button className="btn primary" onClick={() => void create()} disabled={busy}>
            {busy ? 'Oluşturuluyor…' : 'Oluştur ve düzenle'}
          </button>
        </div>
      }
    >
      <Field label="Başlık" required hint="Kaynak dilde yazın; diğer dillere otomatik çevrilir.">
        <input
          value={title}
          maxLength={200}
          autoFocus
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Örn. Sigo 1.3 güncellemesi yayında"
        />
      </Field>
      <Field
        label="URL adresi (slug)"
        required
        hint={
          <span>
            Yayın adresi:{' '}
            <span className="mono">
              sigochat.com/{sourceLang}/{langInfo?.slug || 'duyurular'}/
              {effectiveSlug || 'ornek-url'}/
            </span>
          </span>
        }
      >
        <input
          className="mono"
          value={effectiveSlug}
          onChange={(event) => {
            setSlugTouched(true);
            setSlug(
              event.target.value
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+/, '')
                .slice(0, 80),
            );
          }}
          placeholder="ornek-url"
        />
      </Field>
      <div className="form-grid two">
        <Field label="Kategori" required>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as AnnouncementCategory)}
          >
            {ANNOUNCEMENT_CATEGORIES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kaynak dil" required hint="İçeriği yazacağınız dil.">
          <select value={sourceLang} onChange={(event) => setSourceLang(event.target.value)}>
            {ANNOUNCEMENT_LANGS.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.label} ({lang.short})
              </option>
            ))}
          </select>
        </Field>
      </div>
      {error && <div className="alert error">{error}</div>}
    </Modal>
  );
}

/* ------------------------------------------------------------------ editor */

interface LocaleDraft {
  title: string;
  excerpt: string;
  meta_title: string;
  meta_description: string;
  blocks: AnnouncementBlock[];
  translation_status: TranslationStatus;
  exists: boolean;
  dirty: boolean;
}

function emptyLocaleDraft(locale: string, sourceLang: string): LocaleDraft {
  const base = emptyDraft();
  return {
    title: base.title,
    excerpt: base.excerpt,
    meta_title: base.meta_title,
    meta_description: base.meta_description,
    blocks: locale === sourceLang ? defaultSourceBlocks() : [],
    translation_status: locale === sourceLang ? 'source' : 'pending',
    exists: false,
    dirty: false,
  };
}

function buildDrafts(detail: AnnouncementDetail): Record<string, LocaleDraft> {
  const result: Record<string, LocaleDraft> = {};
  for (const lang of ANNOUNCEMENT_LANGS) {
    result[lang.code] = emptyLocaleDraft(lang.code, detail.source_lang);
  }
  for (const translation of detail.translations || []) {
    const blocks = Array.isArray(translation.blocks) ? translation.blocks : [];
    result[translation.locale] = {
      title: translation.title || '',
      excerpt: translation.excerpt || '',
      meta_title: translation.meta_title || '',
      meta_description: translation.meta_description || '',
      blocks:
        translation.locale === detail.source_lang && blocks.length === 0
          ? defaultSourceBlocks()
          : blocks,
      translation_status: translation.translation_status,
      exists: true,
      dirty: false,
    };
  }
  return result;
}

function localeState(
  code: string,
  draft: LocaleDraft | undefined,
  sourceLang: string,
): { dot: 'source' | 'ai' | 'edited' | 'pending'; label: string } {
  if (code === sourceLang) return { dot: 'source', label: 'Kaynak dil' };
  if (!draft || !draft.exists || draft.translation_status === 'pending') {
    return { dot: 'pending', label: 'Çevrilmedi' };
  }
  if (draft.translation_status === 'ai') return { dot: 'ai', label: 'AI çevirisi' };
  return { dot: 'edited', label: 'Elle düzenlendi' };
}

function AnnouncementEditor({
  id,
  onBack,
  onSaved,
}: {
  id: string;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [detail, setDetail] = useState<AnnouncementDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);

  const [slug, setSlug] = useState('');
  const [category, setCategory] = useState<AnnouncementCategory>('announcement');
  const [sourceLang, setSourceLang] = useState('en');
  const [coverUrl, setCoverUrl] = useState('');
  const [coverAlt, setCoverAlt] = useState('');
  const [metaDirty, setMetaDirty] = useState(false);

  const [drafts, setDrafts] = useState<Record<string, LocaleDraft> | null>(null);
  const [activeLocale, setActiveLocale] = useState('en');
  const [focusKeyword, setFocusKeyword] = useState(() => {
    try {
      return window.localStorage.getItem(`sigo.ann.focus.${id}`) || '';
    } catch {
      return '';
    }
  });

  const [status, setStatus] = useState<AnnouncementStatus>('draft');
  const [publishedAt, setPublishedAt] = useState<string | null>(null);

  const [busy, setBusy] = useState<
    'save' | 'publish' | 'status' | 'translate-one' | 'translate-all' | null
  >(null);
  const [translatingLocale, setTranslatingLocale] = useState<string | null>(null);
  const [progress, setProgress] = useState<{
    current: number;
    total: number;
    locale: string;
  } | null>(null);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(`sigo.ann.focus.${id}`, focusKeyword);
    } catch {
      /* yoksay */
    }
  }, [id, focusKeyword]);

  const applyDetail = useCallback((data: AnnouncementDetail, keepLocale: boolean) => {
    setDetail(data);
    setSlug(data.slug);
    setCategory(data.category);
    setSourceLang(data.source_lang);
    setCoverUrl(data.cover_image_url || '');
    setCoverAlt(data.cover_image_alt || '');
    setMetaDirty(false);
    setStatus(data.status);
    setPublishedAt(data.published_at);
    setDrafts(buildDrafts(data));
    setActiveLocale((prev) => (keepLocale && prev ? prev : data.source_lang));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await rpc<AnnouncementDetail>('admin_get_site_announcement', { p_id: id });
      applyDetail(data, true);
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught : new Error(String(caught)));
    } finally {
      setLoading(false);
    }
  }, [id, applyDetail]);

  useEffect(() => {
    void load();
  }, [load]);

  const sourceDraft = drafts?.[sourceLang] || null;
  const activeDraft = drafts?.[activeLocale] || null;

  const srcScore: SeoResult | null = useMemo(() => {
    if (!sourceDraft) return null;
    return scoreAnnouncement({
      slug,
      title: sourceDraft.title,
      excerpt: sourceDraft.excerpt,
      metaTitle: sourceDraft.meta_title,
      metaDescription: sourceDraft.meta_description,
      coverImageUrl: coverUrl,
      coverImageAlt: coverAlt,
      blocks: sourceDraft.blocks,
      focusKeyword: focusKeyword.trim() || undefined,
    });
  }, [sourceDraft, slug, coverUrl, coverAlt, focusKeyword]);

  const missingLocales = useMemo(() => {
    if (!drafts) return [] as string[];
    return ANNOUNCEMENT_LANGS.filter((lang) => {
      if (lang.code === sourceLang) return false;
      const draft = drafts[lang.code];
      if (!draft || !draft.exists || draft.translation_status === 'pending') return true;
      return draft.title.trim().length < 2 || draft.blocks.length === 0;
    }).map((lang) => lang.code);
  }, [drafts, sourceLang]);

  const sourceReady = Boolean(
    sourceDraft && sourceDraft.title.trim().length >= 2 && sourceDraft.blocks.length > 0,
  );
  const doneLocales = Math.max(
    0,
    ANNOUNCEMENT_LANGS.length - missingLocales.length - (sourceReady ? 0 : 1),
  );
  const coverReady = coverUrl.trim().length > 0;

  const anyDirty =
    metaDirty || (drafts ? Object.values(drafts).some((draft) => draft.dirty) : false);

  useEffect(() => {
    if (!anyDirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [anyDirty]);

  function patchMeta(patch: {
    slug?: string;
    category?: AnnouncementCategory;
    sourceLang?: string;
  }) {
    if (patch.slug !== undefined) setSlug(patch.slug);
    if (patch.category !== undefined) setCategory(patch.category);
    if (patch.sourceLang !== undefined) setSourceLang(patch.sourceLang);
    setMetaDirty(true);
  }

  function patchDraft(locale: string, patch: Partial<LocaleDraft>) {
    setDrafts((current) => {
      if (!current) return current;
      const base = current[locale] || emptyLocaleDraft(locale, sourceLang);
      return { ...current, [locale]: { ...base, ...patch, dirty: true } };
    });
  }

  function editDraft(locale: string, patch: Partial<LocaleDraft>) {
    const base = drafts?.[locale];
    const markEdited =
      locale !== sourceLang &&
      base &&
      (base.translation_status === 'ai' || base.translation_status === 'source') &&
      !('translation_status' in patch);
    patchDraft(locale, markEdited ? { ...patch, translation_status: 'edited' } : patch);
  }

  async function persistMeta() {
    const cleanSlug = slug.trim();
    if (!SLUG_PATTERN.test(cleanSlug)) throw new Error('invalid_slug');
    await rpc('admin_upsert_site_announcement', {
      p_id: id,
      p_slug: cleanSlug,
      p_category: category,
      p_source_lang: sourceLang,
      p_cover_image_url: coverUrl.trim() || null,
      p_cover_image_alt: coverAlt.trim() || null,
    });
    setMetaDirty(false);
  }

  async function persistLocale(locale: string, draft: LocaleDraft, seoScore: number | null) {
    const cleanTitle = draft.title.trim();
    if (cleanTitle.length < 2) throw new Error('invalid_title');
    const isSource = locale === sourceLang;
    const statusArg: TranslationStatus | null = isSource
      ? null
      : draft.translation_status === 'ai'
        ? 'ai'
        : 'edited';
    const result = await rpc<{ translation_status: TranslationStatus }>(
      'admin_upsert_site_announcement_translation',
      {
        p_id: id,
        p_locale: locale,
        p_title: cleanTitle.slice(0, 200),
        p_excerpt: draft.excerpt.trim().slice(0, 600) || null,
        p_meta_title: draft.meta_title.trim().slice(0, 200) || null,
        p_meta_description: draft.meta_description.trim().slice(0, 600) || null,
        p_blocks: draft.blocks,
        p_translation_status: statusArg,
        p_seo_score: isSource ? seoScore : null,
      },
    );
    const savedStatus: TranslationStatus = isSource
      ? 'source'
      : result.translation_status === 'ai'
        ? 'ai'
        : 'edited';
    setDrafts((current) => {
      if (!current) return current;
      const existing = current[locale];
      if (!existing) return current;
      if (existing.dirty && existing !== draft) {
        return {
          ...current,
          [locale]: { ...existing, exists: true, translation_status: savedStatus },
        };
      }
      return {
        ...current,
        [locale]: { ...existing, exists: true, translation_status: savedStatus, dirty: false },
      };
    });
    return savedStatus;
  }

  async function saveAll(): Promise<void> {
    if (!drafts) return;
    if (metaDirty) await persistMeta();
    const src = drafts[sourceLang];
    if (!src) return;
    const scoreNow = scoreAnnouncement({
      slug,
      title: src.title,
      excerpt: src.excerpt,
      metaTitle: src.meta_title,
      metaDescription: src.meta_description,
      coverImageUrl: coverUrl,
      coverImageAlt: coverAlt,
      blocks: src.blocks,
      focusKeyword: focusKeyword.trim() || undefined,
    }).score;

    const sourceNeedsSave = src.dirty || (metaDirty && src.title.trim().length >= 2);
    if (sourceNeedsSave) await persistLocale(sourceLang, src, scoreNow);

    for (const lang of ANNOUNCEMENT_LANGS) {
      if (lang.code === sourceLang) continue;
      const draft = drafts[lang.code];
      if (!draft || !draft.dirty) continue;
      if (!draft.exists && !draft.title.trim() && draft.blocks.length === 0) continue;
      if (draft.title.trim().length < 2) continue;
      await persistLocale(lang.code, draft, null);
    }
  }

  async function translateLocale(locale: string): Promise<{ missing: number }> {
    if (!drafts) throw new Error('İçerik yüklenmedi.');
    const src = drafts[sourceLang];
    if (!src) throw new Error('Kaynak dil bulunamadı.');
    const srcTitle = src.title.trim();
    if (srcTitle.length < 2) throw new Error('Önce kaynak dilde başlığı yazın.');
    if (!src.blocks.length) throw new Error('Önce kaynak dilde içerik ekleyin.');
    const result = await translateAnnouncementContent({
      source: sourceLang,
      target: locale,
      content: {
        title: srcTitle,
        excerpt: src.excerpt.trim(),
        meta_title: src.meta_title.trim(),
        meta_description: src.meta_description.trim(),
        blocks: src.blocks,
      },
    });
    const tr = result.translation;
    const nextDraft: LocaleDraft = {
      title: (tr.title || srcTitle).slice(0, 200),
      excerpt: (tr.excerpt || '').slice(0, 600),
      meta_title: (tr.meta_title || '').slice(0, 200),
      meta_description: (tr.meta_description || '').slice(0, 600),
      blocks: Array.isArray(tr.blocks) && tr.blocks.length ? tr.blocks : src.blocks,
      translation_status: 'ai',
      exists: true,
      dirty: true,
    };
    setDrafts((current) => (current ? { ...current, [locale]: nextDraft } : current));
    await persistLocale(locale, nextDraft, null);
    return { missing: result.stats?.missing || 0 };
  }

  async function handleSave() {
    if (busy) return;
    setBusy('save');
    setNotice(null);
    try {
      await saveAll();
      setNotice({ tone: 'success', text: 'Değişiklikler kaydedildi.' });
      onSaved();
    } catch (caught) {
      setNotice({ tone: 'error', text: messageFor(caught) });
    } finally {
      setBusy(null);
    }
  }

  async function handleCoverUpload(file: File) {
    try {
      const { url } = await uploadAnnouncementImage(file, 'cover');
      setCoverUrl(url);
      setMetaDirty(true);
    } catch (caught) {
      setNotice({ tone: 'error', text: `Kapak yüklenemedi: ${messageFor(caught)}` });
    }
  }

  async function handleTranslateOne(locale: string) {
    if (busy || !drafts) return;
    const lang = ANNOUNCEMENT_LANG_MAP.get(locale);
    setBusy('translate-one');
    setTranslatingLocale(locale);
    setNotice(null);
    try {
      await saveAll();
      const { missing } = await translateLocale(locale);
      setActiveLocale(locale);
      setNotice({
        tone: 'success',
        text: `${lang?.label || locale} çevirisi kaydedildi.${
          missing ? ` ${missing} parça kaynak dilde bırakıldı; gözden geçirin.` : ''
        } Gerekirse metni elle düzenleyebilirsiniz.`,
      });
      onSaved();
    } catch (caught) {
      setNotice({
        tone: 'error',
        text: `${lang?.label || locale} çevrilemedi: ${messageFor(caught)}`,
      });
    } finally {
      setBusy(null);
      setTranslatingLocale(null);
    }
  }

  async function handleTranslateMissing() {
    if (busy || !drafts) return;
    const targets = ANNOUNCEMENT_LANGS.filter((lang) => {
      if (lang.code === sourceLang) return false;
      const draft = drafts[lang.code];
      if (!draft || !draft.exists || draft.translation_status === 'pending') return true;
      return draft.title.trim().length < 2 || draft.blocks.length === 0;
    }).map((lang) => lang.code);
    if (!targets.length) {
      setNotice({
        tone: 'info',
        text: 'Tüm diller çevrilmiş görünüyor. Tek bir dili yeniden çevirmek için o dilin sekmesini açıp “Bu dili yeniden çevir” düğmesini kullanın.',
      });
      return;
    }
    setBusy('translate-all');
    setNotice(null);
    const failures: string[] = [];
    let done = 0;
    let missingParts = 0;
    try {
      await saveAll();
      for (let index = 0; index < targets.length; index += 1) {
        const code = targets[index];
        setProgress({ current: index + 1, total: targets.length, locale: code });
        try {
          const { missing } = await translateLocale(code);
          missingParts += missing;
          done += 1;
        } catch (caught) {
          failures.push(`${ANNOUNCEMENT_LANG_MAP.get(code)?.short || code} (${messageFor(caught)})`);
        }
      }
    } catch (caught) {
      failures.push(messageFor(caught));
    } finally {
      setProgress(null);
      setBusy(null);
    }
    if (!done && failures.length) {
      setNotice({ tone: 'error', text: `Çeviri tamamlanamadı: ${failures.join('; ')}` });
    } else if (failures.length) {
      setNotice({
        tone: 'info',
        text: `${done}/${targets.length} dil çevrildi. Başarısız: ${failures.join('; ')}. Tekrar deneyin.`,
      });
    } else {
      setNotice({
        tone: 'success',
        text: `${done} dil çevrildi ve kaydedildi.${
          missingParts ? ` ${missingParts} parça kaynak dilde bırakıldı.` : ''
        }`,
      });
    }
    onSaved();
  }

  async function handleStatus(next: AnnouncementStatus) {
    if (busy || !drafts) return;
    setBusy(next === 'published' ? 'publish' : 'status');
    setNotice(null);
    try {
      await saveAll();
      await rpc('admin_set_site_announcement_status', { p_id: id, p_status: next });
      const fresh = await rpc<AnnouncementDetail>('admin_get_site_announcement', { p_id: id });
      applyDetail(fresh, true);
      if (next === 'published') {
        setNotice({
          tone: 'success',
          text: 'Duyuru yayınlandı. sigochat.com duyurular sayfasında, ülke/şehir sayfalarında ve sitemap’te en fazla 5 dakika içinde görünür.',
        });
      } else if (next === 'ready') {
        setNotice({
          tone: 'success',
          text: 'Duyuru yayından kaldırıldı (Hazır durumunda). Siteden kalkması en fazla 5 dakika sürer.',
        });
      } else {
        setNotice({ tone: 'success', text: 'Duyuru taslağa alındı.' });
      }
      onSaved();
    } catch (caught) {
      setNotice({ tone: 'error', text: messageFor(caught) });
    } finally {
      setBusy(null);
    }
  }

  function handleBack() {
    if (
      anyDirty &&
      !window.confirm('Kaydedilmemiş değişiklikler var. Yine de listeye dönmek istiyor musunuz?')
    ) {
      return;
    }
    onBack();
  }

  if (loading && !detail) {
    return (
      <div className="stack">
        <PageHeader
          title="Web duyurusu"
          actions={
            <button className="btn subtle" onClick={onBack}>
              <Icon name="chevronLeft" size={16} /> Listeye dön
            </button>
          }
        />
        <Loading label="Duyuru yükleniyor…" />
      </div>
    );
  }

  if (loadError || !detail || !drafts) {
    return (
      <div className="stack">
        <PageHeader
          title="Web duyurusu"
          actions={
            <button className="btn subtle" onClick={onBack}>
              <Icon name="chevronLeft" size={16} /> Listeye dön
            </button>
          }
        />
        <ErrorBox
          error={loadError || new Error('Duyuru bulunamadı.')}
          onRetry={() => void load()}
        />
      </div>
    );
  }

  const activeIsSource = activeLocale === sourceLang;
  const langMeta = ANNOUNCEMENT_LANG_MAP.get(activeLocale);
  const fieldsDisabled = busy === 'translate-all';

  return (
    <div className="stack">
      <PageHeader
        title={sourceDraft?.title.trim() || 'Yeni duyuru'}
        subtitle={
          <span>
            Web duyurusu · <span className="mono">/{slug}</span> · Kaynak dil:{' '}
            {ANNOUNCEMENT_LANG_MAP.get(sourceLang)?.label || sourceLang} ·{' '}
            <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>
          </span>
        }
        actions={
          <div className="row gap wrap">
            <button className="btn subtle" onClick={handleBack} disabled={!!busy}>
              <Icon name="chevronLeft" size={16} /> Listeye dön
            </button>
            <button className="btn primary" onClick={() => void handleSave()} disabled={!!busy}>
              {busy === 'save' ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      />

      {notice && (
        <div
          className={`alert ${
            notice.tone === 'success' ? 'success' : notice.tone === 'error' ? 'error' : ''
          }`}
          style={{ marginBottom: 0 }}
        >
          {notice.text}
        </div>
      )}

      <div className="ann-layout">
        <div className="stack">
          <Card title="Duyuru bilgileri" subtitle="URL, kategori, kaynak dil ve kapak görseli">
            <div className="form-grid two">
              <Field
                label="URL adresi (slug)"
                required
                hint={
                  <span>
                    Yayın adresi:{' '}
                    <span className="mono">{announcementPostUrl(sourceLang, slug || 'ornek-url')}</span>
                  </span>
                }
              >
                <input
                  className="mono"
                  value={slug}
                  onChange={(event) =>
                    patchMeta({
                      slug: event.target.value
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '-')
                        .replace(/^-+/, '')
                        .slice(0, 80),
                    })
                  }
                />
              </Field>
              <Field label="Kategori">
                <select
                  value={category}
                  onChange={(event) =>
                    patchMeta({ category: event.target.value as AnnouncementCategory })
                  }
                >
                  {ANNOUNCEMENT_CATEGORIES.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Kaynak dil" hint="İçeriğin özgün dili; SEO puanı bu dilden hesaplanır.">
                <select
                  value={sourceLang}
                  onChange={(event) => patchMeta({ sourceLang: event.target.value })}
                >
                  {ANNOUNCEMENT_LANGS.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label} ({lang.short})
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Kapak alt metni"
                hint="Görselin ne anlattığını yazın (en az 10 karakter önerilir); ekran okuyucular ve Google Görseller kullanır."
              >
                <input
                  value={coverAlt}
                  maxLength={300}
                  onChange={(event) => {
                    setCoverAlt(event.target.value);
                    setMetaDirty(true);
                  }}
                />
              </Field>
            </div>
            <div className="ann-cover-row" style={{ marginTop: 12 }}>
              <div className="ann-cover-preview">
                {coverReady ? (
                  <img
                    src={coverUrl}
                    alt={coverAlt || 'Kapak görseli önizlemesi'}
                    onError={(event) => event.currentTarget.classList.add('broken')}
                  />
                ) : (
                  <span>Kapak görseli yok</span>
                )}
              </div>
              <div className="stack" style={{ gap: 8 }}>
                <div className="row gap wrap">
                  <AssetUpload
                    label="Kapak görseli yükle"
                    busyLabel="Yükleniyor…"
                    onUpload={handleCoverUpload}
                  />
                  {coverReady && (
                    <button
                      type="button"
                      className="btn small subtle"
                      onClick={() => {
                        setCoverUrl('');
                        setMetaDirty(true);
                      }}
                    >
                      Kaldır
                    </button>
                  )}
                </div>
                <Field
                  label="Kapak görseli adresi"
                  hint="Öneri: 16:9 (ör. 1200×675), WebP/JPEG, 300 KB altı. Yayınlamak için zorunludur; sosyal paylaşım (og:image) ve sitemap görseli olarak kullanılır."
                >
                  <input
                    value={coverUrl}
                    onChange={(event) => {
                      setCoverUrl(event.target.value);
                      setMetaDirty(true);
                    }}
                    placeholder="https://…/kapak.webp"
                  />
                </Field>
              </div>
            </div>
          </Card>

          <Card
            title="İçerik"
            subtitle="Blokları sol üstteki tutamaçtan sürükleyip bırakarak veya oklarla sıralayın."
            actions={
              <Badge tone={doneLocales >= 17 ? 'green' : 'amber'}>{doneLocales}/17 dil</Badge>
            }
          >
            <div className="ann-langbar" role="tablist" aria-label="Diller">
              {ANNOUNCEMENT_LANGS.map((lang) => {
                const draft = drafts[lang.code];
                const state = localeState(lang.code, draft, sourceLang);
                const title = `${lang.label} — ${state.label}${draft?.dirty ? ' (kaydedilmedi)' : ''}`;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    role="tab"
                    aria-selected={activeLocale === lang.code}
                    className={`ann-lang ${activeLocale === lang.code ? 'active' : ''}`}
                    title={title}
                    onClick={() => setActiveLocale(lang.code)}
                  >
                    <span
                      className={`ann-dot ${state.dot} ${draft?.dirty ? 'unsaved' : ''}`}
                    />
                    {lang.code === sourceLang ? `${lang.short} ★` : lang.short}
                  </button>
                );
              })}
            </div>
            <div className="ann-legend small muted">
              <span>
                <span className="ann-dot source" /> Kaynak
              </span>
              <span>
                <span className="ann-dot ai" /> AI çevirisi
              </span>
              <span>
                <span className="ann-dot edited" /> Elle düzenlendi
              </span>
              <span>
                <span className="ann-dot pending" /> Çevrilmedi
              </span>
              <span>
                <span className="ann-dot pending unsaved" /> Kaydedilmedi
              </span>
            </div>

            {activeDraft ? (
              <div className="stack ann-locale-panel">
                <div className="ann-locale-head">
                  <div className="row gap wrap">
                    <strong>{langMeta?.label || activeLocale}</strong>
                    <span className="small muted">
                      {activeIsSource
                        ? 'Kaynak dil'
                        : TRANSLATION_STATUS_LABELS[activeDraft.translation_status]}
                    </span>
                    {activeDraft.dirty && <Badge tone="amber">Kaydedilmedi</Badge>}
                  </div>
                  <div className="row gap wrap">
                    {status === 'published' && (
                      <a
                        className="btn small subtle"
                        href={announcementPostUrl(activeLocale, slug)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Icon name="external" size={14} /> Site adresi
                      </a>
                    )}
                    {!activeIsSource && (
                      <button
                        type="button"
                        className="btn small"
                        onClick={() => void handleTranslateOne(activeLocale)}
                        disabled={!!busy}
                        title="Kaynak dildeki içeriği bu dile yeniden çevirir ve kaydeder"
                      >
                        {translatingLocale === activeLocale
                          ? 'Çevriliyor…'
                          : activeDraft.exists && activeDraft.title.trim()
                            ? 'Bu dili yeniden çevir'
                            : 'Bu dili çevir'}
                      </button>
                    )}
                  </div>
                </div>

                <Field
                  label="Başlık"
                  required
                  hint={`${activeDraft.title.length}/200 karakter · Yazı sayfasında H1 olarak ve arama sonuçlarında görünür.`}
                >
                  <input
                    value={activeDraft.title}
                    maxLength={200}
                    disabled={fieldsDisabled}
                    onChange={(event) =>
                      editDraft(activeLocale, { title: event.target.value })
                    }
                    placeholder="Duyuru başlığı"
                  />
                </Field>
                <Field
                  label="Kısa açıklama (özet)"
                  hint={`${activeDraft.excerpt.length}/600 karakter · Liste kartlarında görünür; meta açıklama boşsa arama sonuçlarında da kullanılır.`}
                >
                  <textarea
                    rows={2}
                    value={activeDraft.excerpt}
                    maxLength={600}
                    disabled={fieldsDisabled}
                    onChange={(event) =>
                      editDraft(activeLocale, { excerpt: event.target.value })
                    }
                  />
                </Field>
                <div className="ann-row2">
                  <Field
                    label="Meta başlık (SEO)"
                    hint={`${activeDraft.meta_title.length}/200 karakter · Boşsa “${
                      activeDraft.title || 'Başlık'
                    } — Sigo” kullanılır. İdeal 30–60 karakter.`}
                  >
                    <input
                      value={activeDraft.meta_title}
                      maxLength={200}
                      disabled={fieldsDisabled}
                      onChange={(event) =>
                        editDraft(activeLocale, { meta_title: event.target.value })
                      }
                    />
                  </Field>
                  <Field
                    label="Meta açıklama (SEO)"
                    hint={`${activeDraft.meta_description.length}/600 karakter · İdeal 70–160 karakter; tıklanma oranını belirler.`}
                  >
                    <textarea
                      rows={2}
                      value={activeDraft.meta_description}
                      maxLength={600}
                      disabled={fieldsDisabled}
                      onChange={(event) =>
                        editDraft(activeLocale, { meta_description: event.target.value })
                      }
                    />
                  </Field>
                </div>
                {activeIsSource && (
                  <Field
                    label="Odak kelime / ifade (SEO puanı için)"
                    hint="Başlıkta, meta açıklamada, ilk paragrafta ve bir ara başlıkta geçmesi önerilir. Veritabanına kaydedilmez; bu tarayıcıda saklanır."
                  >
                    <input
                      value={focusKeyword}
                      onChange={(event) => setFocusKeyword(event.target.value)}
                      placeholder="örn. görüntülü sohbet"
                    />
                  </Field>
                )}

                <BlockList
                  blocks={activeDraft.blocks}
                  disabled={fieldsDisabled}
                  onChange={(blocks) => editDraft(activeLocale, { blocks })}
                  onError={(message) => setNotice({ tone: 'error', text: message })}
                />
              </div>
            ) : null}
          </Card>
        </div>

        <aside className="ann-side">
          <Card
            title="SEO puanı"
            subtitle="Kaynak dil içeriğine göre canlı hesaplanır"
            actions={
              srcScore ? (
                <Badge tone={seoScoreTone(srcScore.score)}>{srcScore.score}/100</Badge>
              ) : undefined
            }
          >
            {srcScore ? (
              <>
                <div className="ann-score-head">
                  <div
                    className="ann-score-ring"
                    style={{
                      background: `conic-gradient(${seoScoreColor(srcScore.score)} ${
                        srcScore.score * 3.6
                      }deg, #ece9f1 0deg)`,
                    }}
                  >
                    <span>{srcScore.score}</span>
                  </div>
                  <div>
                    <strong style={{ fontSize: 16 }}>{srcScore.level.label}</strong>
                    <div className="muted small">
                      {srcScore.stats.words} kelime · {srcScore.stats.characters} karakter
                    </div>
                    <div className="muted small">
                      {srcScore.stats.images} görsel · {srcScore.stats.headings} başlık ·{' '}
                      {srcScore.stats.internalLinks + srcScore.stats.externalLinks} bağlantı
                    </div>
                    <div className="muted small">
                      Ort. {srcScore.stats.avgSentenceWords} kelime/cümle
                    </div>
                  </div>
                </div>
                <div className="ann-checks">
                  {srcScore.checks.map((check) => (
                    <div key={check.id} className="ann-check">
                      <div className="ann-check-head">
                        <span className={`ann-check-mark ${check.status}`}>
                          {check.status === 'pass' ? '✓' : check.status === 'warn' ? '!' : '×'}
                        </span>
                        <span>{check.label}</span>
                        <span className="ann-check-score">
                          {Math.round(check.earned)}/{check.weight}
                        </span>
                      </div>
                      <div className="ann-check-msg">{check.message}</div>
                      {check.status !== 'pass' && check.tip && (
                        <div className="ann-check-tip">Öneri: {check.tip}</div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <Loading label="Puan hesaplanıyor…" />
            )}
          </Card>

          <Card title="Yayın" subtitle={`Durum: ${STATUS_LABELS[status]}`}>
            <div className="stack" style={{ gap: 10 }}>
              <ul className="ann-ready-list">
                <li className={doneLocales >= 17 ? 'ok' : 'miss'}>
                  {doneLocales >= 17 ? '✓' : '•'} 17 dil çevrildi ({doneLocales}/17)
                </li>
                <li className={coverReady ? 'ok' : 'miss'}>
                  {coverReady ? '✓' : '•'} Kapak görseli{' '}
                  {coverReady ? 'hazır' : 'eksik (yayın için zorunlu)'}
                </li>
                <li className={sourceReady ? 'ok' : 'miss'}>
                  {sourceReady ? '✓' : '•'} Kaynak dilde başlık ve içerik
                </li>
              </ul>
              {missingLocales.length > 0 && (
                <div className="small muted">
                  Eksik diller:{' '}
                  {missingLocales.map((code, index) => (
                    <span key={code}>
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => setActiveLocale(code)}
                      >
                        {ANNOUNCEMENT_LANG_MAP.get(code)?.short || code}
                      </button>
                      {index < missingLocales.length - 1 ? ', ' : ''}
                    </span>
                  ))}
                </div>
              )}
              {progress && (
                <div className="alert" style={{ marginBottom: 0 }}>
                  <Spinner />
                  <span>
                    {ANNOUNCEMENT_LANG_MAP.get(progress.locale)?.label || progress.locale}{' '}
                    çevriliyor… ({progress.current}/{progress.total})
                  </span>
                </div>
              )}
              <button className="btn" onClick={() => void handleSave()} disabled={!!busy}>
                {busy === 'save' ? 'Kaydediliyor…' : 'Kaydet'}
              </button>
              <button
                className="btn"
                onClick={() => void handleTranslateMissing()}
                disabled={!!busy}
              >
                {busy === 'translate-all'
                  ? 'Çevriliyor…'
                  : missingLocales.length
                    ? `Eksik ${missingLocales.length} dili çevir`
                    : 'Eksik dilleri çevir'}
              </button>
              {status === 'published' ? (
                <>
                  <div className="alert success" style={{ marginBottom: 0 }}>
                    Yayında{publishedAt ? ` · ${formatDateTime(publishedAt)}` : ''}
                  </div>
                  <a
                    className="btn small subtle"
                    href={announcementIndexUrl(sourceLang)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="external" size={14} /> Duyurular sayfası
                  </a>
                  <a
                    className="btn small subtle"
                    href={announcementPostUrl(sourceLang, slug)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="external" size={14} /> Yazı sayfası
                  </a>
                  <button
                    className="btn small"
                    onClick={() => void handleStatus('ready')}
                    disabled={!!busy}
                  >
                    {busy === 'status' ? 'İşleniyor…' : 'Yayından kaldır'}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="btn primary"
                    onClick={() => void handleStatus('published')}
                    disabled={!!busy || doneLocales < 17 || !coverReady}
                    title={
                      doneLocales < 17
                        ? 'Önce 17 dilin tamamını çevirin'
                        : !coverReady
                          ? 'Önce kapak görseli yükleyin'
                          : undefined
                    }
                  >
                    {busy === 'publish' ? 'Yayınlanıyor…' : 'Yayınla'}
                  </button>
                  {status === 'ready' && (
                    <button
                      className="btn small"
                      onClick={() => void handleStatus('draft')}
                      disabled={!!busy}
                    >
                      Taslağa al
                    </button>
                  )}
                </>
              )}
              <div className="muted small">
                Yayınlanan içerik sigochat.com’da en fazla 5 dakika içinde görünür. Yayındayken
                yapılan düzenlemeler de aynı süre içinde güncellenir.
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- page */

export function Announcements() {
  const list = useAsync(() => rpc<AnnouncementListRow[]>('admin_list_site_announcements'), []);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [deleting, setDeleting] = useState<AnnouncementListRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (editingId) {
    return (
      <AnnouncementEditor
        key={editingId}
        id={editingId}
        onBack={() => {
          setEditingId(null);
          list.reload();
        }}
        onSaved={list.reload}
      />
    );
  }

  const rows = list.data ?? [];

  async function confirmDelete(reason: string) {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await rpc('admin_delete_site_announcement', { p_id: deleting.id, p_reason: reason });
      setDeleting(null);
      list.reload();
    } catch (caught) {
      setDeleteError(friendlyError(caught));
    } finally {
      setDeleteBusy(false);
    }
  }

  function sourceTitle(row: AnnouncementListRow): string {
    const sourceTranslation = row.translations.find((t) => t.locale === row.source_lang);
    return sourceTranslation?.title || row.title || '(başlıksız)';
  }

  function readyCount(row: AnnouncementListRow): number {
    return row.translations.filter(
      (t) =>
        t.locale === row.source_lang ||
        (t.translation_status !== 'pending' && (t.title || '').trim().length > 0),
    ).length;
  }

  const hasRows = Boolean(list.data) && rows.length > 0 && !list.error;

  return (
    <div className="stack">
      <PageHeader
        title="Web Duyuruları"
        subtitle="sigochat.com duyurular bölümü: yazılar 17 dile çevrilir, ülke/şehir sayfalarında bağlantılanır ve sitemap’e eklenir."
        actions={
          <button className="btn primary" onClick={() => setCreateOpen(true)}>
            <Icon name="plus" size={16} /> Yeni duyuru
          </button>
        }
      />

      <InfoBanner title="Nasıl çalışır?">
        Taslak oluştur → kaynak dilde yaz, görsel ve videoları blok olarak istediğin yere ekle →{' '}
        <strong>Eksik dilleri çevir</strong> (17 dil tamamlanmalı) → kapak görselini yükle →{' '}
        <strong>Yayınla</strong>. Site önbelleği nedeniyle yayın en fazla 5 dakikada görünür.
      </InfoBanner>

      <Card
        title="Duyurular"
        subtitle={list.data ? `${rows.length} kayıt` : undefined}
        padded={!hasRows}
      >
        {list.loading && !list.data ? (
          <Loading label="Duyurular yükleniyor…" />
        ) : list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : rows.length === 0 ? (
          <Empty
            title="Henüz duyuru yok"
            hint="İlk duyuruyu oluşturup 17 dile çevirdiğinizde sigochat.com’da yayınlanır."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Duyuru</th>
                  <th>Kategori</th>
                  <th>Durum</th>
                  <th>Diller</th>
                  <th>SEO</th>
                  <th>Güncelleme</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const langsDone = readyCount(row);
                  return (
                    <tr key={row.id}>
                      <td>
                        <strong>{sourceTitle(row)}</strong>
                        <div className="mono small muted">/{row.slug}</div>
                      </td>
                      <td>
                        <Badge>{CATEGORY_LABELS[row.category] || row.category}</Badge>
                      </td>
                      <td>
                        <Badge tone={STATUS_TONES[row.status]}>
                          {STATUS_LABELS[row.status] || row.status}
                        </Badge>
                      </td>
                      <td>
                        <Badge tone={langsDone >= 17 ? 'green' : 'gray'}>
                          {Math.min(langsDone, 17)}/17
                        </Badge>
                      </td>
                      <td>
                        {row.seo_score !== null && row.seo_score !== undefined ? (
                          <Badge tone={seoScoreTone(row.seo_score)}>{row.seo_score}</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className="small muted">{formatDateTime(row.updated_at)}</td>
                      <td className="right">
                        <div className="row gap end">
                          <button
                            className="btn small"
                            onClick={() => setEditingId(row.id)}
                          >
                            <Icon name="edit" size={14} /> Düzenle
                          </button>
                          {row.status === 'published' && (
                            <a
                              className="btn small subtle"
                              href={announcementPostUrl(row.source_lang, row.slug)}
                              target="_blank"
                              rel="noreferrer"
                            >
                              <Icon name="external" size={14} /> Görüntüle
                            </a>
                          )}
                          <IconButton
                            icon="trash"
                            label="Sil"
                            tone="danger"
                            size="sm"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(row);
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <NewAnnouncementModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          setEditingId(id);
        }}
      />

      <ReasonModal
        open={Boolean(deleting)}
        title="Duyuruyu sil"
        description={
          deleting ? (
            <span>
              <strong>{sourceTitle(deleting)}</strong> duyurusu tüm dil çevirileri ve içeriğiyle
              kalıcı olarak silinecek. Yayındaysa siteden kaldırılması en fazla 5 dakika sürer.
            </span>
          ) : undefined
        }
        confirmLabel="Sil"
        danger
        busy={deleteBusy}
        error={deleteError}
        reasonLabel="Silme gerekçesi"
        reasonPlaceholder="Örn. test duyurusu"
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
        onConfirm={(reason) => void confirmDelete(reason)}
      />
    </div>
  );
}
