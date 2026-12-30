import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  BADGE_ICONS,
  BadgeInfoPreview,
  BadgePlacementPreview,
  BadgePreview,
  COLOR_GROUPS,
  TICK_DESIGNS,
  TITLE_DESIGNS,
  badgeDescription,
  badgeLabel,
  badgeTextColor,
  kindLabel,
  placementSummary,
  type NameBadgeKind,
  type NameBadgeRow,
  type NameBadgeSide,
} from '../components/NameBadgePreview';
import { BADGE_EXTRA_LANGUAGES, BADGE_LANGUAGES, languageName } from '../lib/badgeLanguages';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  PageHeader,
  ReasonModal,
} from '../components/ui';
import { useAsync } from '../lib/hooks';
import { formatNumber } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';

type ColorField = 'color' | 'colorSecondary' | 'textColor';

interface BadgeForm {
  id: string | null;
  code: string;
  codeLocked: boolean;
  kind: NameBadgeKind;
  /** Dil koduna göre unvan metni (tr/en zorunlu alanlar, kalan 15 dil çeviri). */
  labels: Record<string, string>;
  /** Dil koduna göre bilgi kartı açıklaması. */
  descriptions: Record<string, string>;
  design: string;
  icon: string;
  color: string;
  colorSecondary: string;
  textColor: string;
  placementProfile: NameBadgeSide;
  placementFeed: NameBadgeSide;
  placementMessage: NameBadgeSide;
  placementList: NameBadgeSide;
  tickOrder: NameBadgeSide;
  sortOrder: string;
  isActive: boolean;
  reason: string;
}

const EMPTY_BADGE: BadgeForm = {
  id: null,
  code: '',
  codeLocked: false,
  kind: 'tick',
  labels: {},
  descriptions: {},
  design: 'plain',
  icon: 'checkmark-circle',
  color: '#7C3AED',
  colorSecondary: '',
  textColor: '',
  placementProfile: 'after',
  placementFeed: 'after',
  placementMessage: 'after',
  placementList: 'after',
  tickOrder: 'after',
  sortOrder: '',
  isActive: true,
  reason: '',
};

const COLOR_TARGETS: { key: ColorField; label: string; optional: boolean }[] = [
  { key: 'color', label: 'Ana renk', optional: false },
  { key: 'colorSecondary', label: 'İkincil renk', optional: true },
  { key: 'textColor', label: 'Yazı / ikon rengi', optional: true },
];

const DESCRIPTION_MAX = 240;
const LABEL_MAX = 40;

function isHex(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

/** Yalnızca uygulamanın desteklediği 17 dili, kırpılmış ve boş olmayan hâliyle döndürür. */
function cleanLocalized(source: Record<string, string>, maxLength: number): Record<string, string> {
  const result: Record<string, string> = {};
  for (const language of BADGE_LANGUAGES) {
    const value = source[language.code]?.trim();
    if (value) result[language.code] = value.slice(0, maxLength);
  }
  return result;
}

function countFilled(
  values: Record<string, string | undefined> | null | undefined,
  codes?: string[],
): number {
  return codes
    ? codes.filter((code) => (values?.[code] ?? '').trim().length > 0).length
    : Object.values(values ?? {}).filter((value) => typeof value === 'string' && value.trim()).length;
}

/** Sunucudan gelen (tanımsız değer içerebilen) sözlüğü forma kopyalar. */
function toLocalizedMap(
  source: Record<string, string | undefined> | null | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(source ?? {})) {
    if (typeof value === 'string' && value.trim()) result[key] = value;
  }
  return result;
}

/** Formdaki değerleri önizleme çizimi için rozet satırına çevirir. */
function formToRow(form: BadgeForm): NameBadgeRow {
  return {
    id: form.id ?? 'preview',
    code: form.code,
    kind: form.kind,
    label: form.labels,
    description: form.descriptions,
    design: form.design,
    icon: form.icon || null,
    color: form.color,
    color_secondary: form.colorSecondary || null,
    text_color: form.textColor || null,
    placement_profile: form.placementProfile,
    placement_feed: form.placementFeed,
    placement_message: form.placementMessage,
    placement_list: form.placementList,
    tick_order: form.tickOrder,
    sort_order: 0,
    is_active: form.isActive,
  };
}

/**
 * Tüm renkler için gruplanmış palet seçici. Üç hedef (ana renk, ikincil renk,
 * yazı/ikon rengi) arasında sekme gibi geçilir; seçili hedefin hem serbest
 * renk girdisi hem de hazır palet renkleri gösterilir. Her hedefin güncel
 * rengi düğmede canlı önizlenir.
 */
function BadgeColorEditor({
  color,
  colorSecondary,
  textColor,
  textFallback,
  onChange,
}: {
  color: string;
  colorSecondary: string;
  textColor: string;
  textFallback: string;
  onChange: (field: ColorField, value: string) => void;
}) {
  const [target, setTarget] = useState<ColorField>('color');
  const values: Record<ColorField, string> = {
    color,
    colorSecondary,
    textColor,
  };
  const active = COLOR_TARGETS.find((entry) => entry.key === target) ?? COLOR_TARGETS[0];
  const activeValue = values[target].trim();
  const nativeValue = isHex(activeValue)
    ? activeValue
    : target === 'color'
      ? '#7C3AED'
      : target === 'textColor'
        ? textFallback
        : isHex(color)
          ? color
          : '#7C3AED';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {COLOR_TARGETS.map((entry) => {
          const value = values[entry.key].trim();
          const selected = entry.key === target;
          const shown = isHex(value)
            ? value
            : entry.key === 'textColor'
              ? textFallback
              : 'transparent';
          return (
            <button
              key={entry.key}
              type="button"
              onClick={() => setTarget(entry.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 12px 7px 8px',
                borderRadius: 12,
                border: selected
                  ? '2px solid var(--accent, #5b45e0)'
                  : '1px solid var(--line-strong, #d8d3c9)',
                background: selected ? 'var(--accent-soft, #efecff)' : 'var(--surface, #fff)',
                color: 'var(--ink, #191821)',
                cursor: 'pointer',
                fontWeight: 650,
                fontSize: 13,
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 8,
                  background: shown,
                  border: '1px solid rgba(127,127,127,0.4)',
                  flexShrink: 0,
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                {shown === 'transparent' ? (
                  <span
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background:
                        'repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%) 50% / 8px 8px',
                    }}
                  />
                ) : null}
              </span>
              <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.15 }}>
                <span>{entry.label}</span>
                <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--muted, #736f7e)' }}>
                  {isHex(value) ? value.toUpperCase() : entry.optional ? 'Otomatik / boş' : 'Seçilmedi'}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="row gap" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="color"
          value={nativeValue}
          onChange={(event) => onChange(target, event.target.value)}
          aria-label={`${active.label} seç`}
          style={{ width: 46, height: 36, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
        />
        <input
          value={values[target]}
          maxLength={7}
          onChange={(event) => onChange(target, event.target.value)}
          placeholder={target === 'color' ? '#7C3AED' : 'Boş = otomatik'}
          style={{ width: 130, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }}
        />
        {active.optional && activeValue ? (
          <button className="btn tiny subtle" type="button" onClick={() => onChange(target, '')}>
            {target === 'textColor' ? 'Otomatiğe dön' : 'Temizle'}
          </button>
        ) : null}
        <span className="muted small">
          {target === 'color'
            ? 'Rozetin ana rengi: zemin, çerçeve, ikon ve degrade başlangıcı.'
            : target === 'colorSecondary'
              ? 'Degrade, hologram, krom, kuzey ışığı, prizma, çift halka, baklava ve buzlu cam tasarımlarında ikinci ton.'
              : 'Boş = otomatik kontrast (koyu zeminde beyaz, açık zeminde koyu).'}
        </span>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          padding: 10,
          borderRadius: 12,
          background: 'var(--surface-soft, rgba(127,127,127,0.06))',
          border: '1px solid var(--line, #e8e4dc)',
        }}
      >
        {COLOR_GROUPS.map((group) => (
          <div key={group.label} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <span className="muted small" style={{ fontWeight: 700 }}>
              {group.label}
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
              {group.colors.map((hex) => {
                const selected = isHex(activeValue) && activeValue.toLowerCase() === hex.toLowerCase();
                return (
                  <button
                    key={hex}
                    type="button"
                    title={`${hex} — ${active.label}`}
                    aria-label={`${active.label}: ${hex}`}
                    onClick={() => onChange(target, hex)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 7,
                      padding: 0,
                      background: hex,
                      border: selected
                        ? '2px solid var(--accent, #5b45e0)'
                        : '1px solid rgba(127,127,127,0.35)',
                      boxShadow: selected ? '0 0 0 2px var(--accent-soft, #efecff)' : undefined,
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Tasarım şablonlarını mini önizlemeli kutucuklar hâlinde sunar. */
function BadgeDesignPicker({
  form,
  onChange,
}: {
  form: BadgeForm;
  onChange: (design: string) => void;
}) {
  const designs = form.kind === 'title' ? TITLE_DESIGNS : TICK_DESIGNS;
  const titleText =
    form.labels.tr?.trim() ||
    form.labels.en?.trim() ||
    Object.values(form.labels).find((value) => value.trim())?.trim() ||
    'Unvan';
  return (
    <div
      role="radiogroup"
      aria-label="Tasarım"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
        gap: 8,
      }}
    >
      {designs.map((design) => {
        const selected = form.design === design.key;
        return (
          <button
            key={design.key}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(design.key)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 6,
              padding: '10px 8px 7px',
              minHeight: 72,
              borderRadius: 12,
              border: selected
                ? '2px solid var(--accent, #5b45e0)'
                : '1px solid var(--line-strong, #d8d3c9)',
              background: selected ? 'var(--accent-soft, #efecff)' : 'var(--surface, #fff)',
              color: 'var(--ink, #191821)',
              cursor: 'pointer',
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 30,
                maxWidth: '100%',
                overflow: 'hidden',
              }}
            >
              <BadgePreview
                badge={{
                  kind: form.kind,
                  label: form.kind === 'title' ? { tr: titleText, en: titleText } : {},
                  design: design.key,
                  icon: form.icon || (form.kind === 'tick' ? 'checkmark-circle' : null),
                  color: form.color,
                  color_secondary: form.colorSecondary || null,
                  text_color: form.textColor || null,
                }}
                boxHeight={26}
              />
            </span>
            <span style={{ fontSize: 11.5, fontWeight: 600, lineHeight: 1.2, textAlign: 'center' }}>
              {design.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function NameBadges() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('name_badges.manage');
  const { data, loading, error, reload } = useAsync<{ badges: NameBadgeRow[] }>(
    () => rpc('admin_list_name_badges'),
    [],
  );
  const [form, setForm] = useState<BadgeForm | null>(null);
  const [translationsOpen, setTranslationsOpen] = useState(false);
  const [translateLanguage, setTranslateLanguage] = useState('tr');
  const [toggleRow, setToggleRow] = useState<NameBadgeRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function startCreate() {
    setActionError(null);
    setTranslationsOpen(false);
    setForm({ ...EMPTY_BADGE, labels: {}, descriptions: {} });
  }

  function startEdit(row: NameBadgeRow) {
    setActionError(null);
    setTranslationsOpen(false);
    setForm({
      id: row.id,
      code: row.code,
      codeLocked: row.code === 'publisher',
      kind: row.kind,
      labels: toLocalizedMap(row.label),
      descriptions: toLocalizedMap(row.description),
      design: row.design,
      icon: row.icon ?? '',
      color: row.color,
      colorSecondary: row.color_secondary ?? '',
      textColor: row.text_color ?? '',
      placementProfile: row.placement_profile,
      placementFeed: row.placement_feed,
      placementMessage: row.placement_message ?? 'after',
      placementList: row.placement_list,
      tickOrder: row.tick_order,
      sortOrder: String(row.sort_order),
      isActive: row.is_active,
      reason: '',
    });
  }

  function changeKind(kind: NameBadgeKind) {
    setForm((current) =>
      current
        ? {
            ...current,
            kind,
            design: kind === 'title' ? 'pill' : 'plain',
            icon: kind === 'title' ? '' : current.icon || 'checkmark-circle',
          }
        : current,
    );
  }

  function changeColor(field: ColorField, value: string) {
    setForm((current) => (current ? { ...current, [field]: value } : current));
  }

  function setLocalized(field: 'labels' | 'descriptions', code: string, value: string) {
    setForm((current) =>
      current ? { ...current, [field]: { ...current[field], [code]: value } } : current,
    );
  }

  async function save() {
    if (!form) return;
    const code = form.codeLocked ? 'publisher' : form.code.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,40}$/.test(code)) {
      setActionError('Kod 3-40 karakter olmalı; küçük harf, rakam ve alt çizgi kullanın.');
      return;
    }
    const labels = cleanLocalized(form.labels, LABEL_MAX);
    const descriptions = cleanLocalized(form.descriptions, DESCRIPTION_MAX);
    if (form.kind === 'title' && Object.keys(labels).length === 0) {
      setActionError('Unvan için en az bir dilde metin zorunludur.');
      return;
    }
    if (Object.values(form.descriptions).some((value) => value.trim().length > DESCRIPTION_MAX)) {
      setActionError(`Açıklama en fazla ${DESCRIPTION_MAX} karakter olabilir (dil başına).`);
      return;
    }
    if (!isHex(form.color)) {
      setActionError('Ana renk #RRGGBB biçiminde olmalıdır.');
      return;
    }
    if (form.colorSecondary.trim() && !isHex(form.colorSecondary.trim())) {
      setActionError('İkincil renk #RRGGBB biçiminde olmalıdır veya boş bırakılmalıdır.');
      return;
    }
    if (form.textColor.trim() && !isHex(form.textColor.trim())) {
      setActionError('Yazı rengi #RRGGBB biçiminde olmalıdır veya boş bırakılmalıdır.');
      return;
    }
    const sortValue = form.sortOrder.trim() === '' ? null : Number(form.sortOrder);
    if (sortValue !== null && (!Number.isInteger(sortValue) || sortValue < 1 || sortValue > 1000)) {
      setActionError('Sıra 1-1000 arasında bir tam sayı olmalıdır.');
      return;
    }
    if (form.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_name_badge', {
        p_id: form.id,
        p_code: code,
        p_kind: form.kind,
        p_label: labels,
        p_description: descriptions,
        p_design: form.design,
        p_icon: form.icon || null,
        p_color: form.color.toLowerCase(),
        p_color_secondary: form.colorSecondary.trim() ? form.colorSecondary.trim().toLowerCase() : null,
        p_text_color: form.textColor.trim() ? form.textColor.trim().toLowerCase() : null,
        p_placement_profile: form.placementProfile,
        p_placement_feed: form.placementFeed,
        p_placement_list: form.placementList,
        p_placement_message: form.placementMessage,
        p_tick_order: form.tickOrder,
        p_sort_order: sortValue,
        p_is_active: form.isActive,
        p_reason: form.reason.trim(),
      });
      setForm(null);
      setNotice(form.isActive ? 'Rozet kaydedildi ve yayına alındı.' : 'Rozet kaydedildi (taslak olarak pasif).');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(reason: string) {
    if (!toggleRow) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_name_badge', {
        p_id: toggleRow.id,
        p_code: toggleRow.code,
        p_kind: toggleRow.kind,
        p_label: cleanLocalized(toLocalizedMap(toggleRow.label), LABEL_MAX),
        p_description: cleanLocalized(toLocalizedMap(toggleRow.description), DESCRIPTION_MAX),
        p_design: toggleRow.design,
        p_icon: toggleRow.icon,
        p_color: toggleRow.color,
        p_color_secondary: toggleRow.color_secondary,
        p_text_color: toggleRow.text_color,
        p_placement_profile: toggleRow.placement_profile,
        p_placement_feed: toggleRow.placement_feed,
        p_placement_list: toggleRow.placement_list,
        p_placement_message: toggleRow.placement_message ?? 'after',
        p_tick_order: toggleRow.tick_order,
        p_sort_order: toggleRow.sort_order,
        p_is_active: !toggleRow.is_active,
        p_reason: reason,
      });
      setNotice(
        toggleRow.is_active
          ? 'Rozet yayından kaldırıldı; atanmış kullanıcılarda artık görünmez.'
          : 'Rozet yayına alındı; atanmış kullanıcılarda hemen görünür.',
      );
      setToggleRow(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const rows = data?.badges ?? [];
  const previewRow = form ? formToRow(form) : null;
  const previewKind = previewRow?.kind ?? 'tick';
  const textFallback = previewRow ? badgeTextColor(previewRow) : '#7C3AED';
  const extraCodes = BADGE_EXTRA_LANGUAGES.map((language) => language.code);
  const extraLabelCount = form ? countFilled(form.labels, extraCodes) : 0;
  const extraDescriptionCount = form ? countFilled(form.descriptions, extraCodes) : 0;

  return (
    <>
      <PageHeader
        title="Unvan ve Tikler"
        subtitle="İsim yanında gösterilen özel unvan ve tik tasarımlarını oluşturun, yayınlayın ve kullanıcılara atayın."
        actions={
          canManage ? (
            <button className="btn primary" onClick={startCreate}>
              Yeni rozet
            </button>
          ) : undefined
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="Kullanıcıya atama kullanıcı sayfasından yapılır" tone="info">
        Burada oluşturduğunuz rozeti yayına alın, sonra Kullanıcılar sayfasında ilgili kullanıcının
        kartından atayın. Atanan rozet; profilde, akışta, sohbet ve listelerde kullanıcının ismi
        görünen her yerde hemen görünür. Yerleşim (isimden önce/sonra) profil, akış, mesaj ve liste
        yüzeyleri için ayrı ayrı, yerleşik tiklerin (mavi onay) önünde mi arkasında mı duracağı da
        ayrıca seçilir. Bir kullanıcıya birden fazla rozet atandığında hangisinin hangi yüzeyde
        görünüp hangisinde gizleneceğini Kullanıcılar sayfasındaki kullanıcı kartından rozet başına
        seçebilirsiniz; gizlenen rozet o yüzeyde hiç çizilmez. Uygulamada rozete
        dokununca ekranı kaplamayan küçük bir bilgi kartı açılır ve burada yazdığınız açıklamayı
        gösterir. Unvan ve açıklama 17 dile çevrilebilir; rozet yazısı da bilgi kartı da kullanıcının
        uygulama diline göre gösterilir (o dil boşsa İngilizce, sonra Türkçe). Unvanlar kartlarda
        daralınca önce yazı tipi küçülür, sonra üç noktayla kısalır; isim sıkıştırılmaz, tikler
        ezilmez.
      </InfoBanner>

      <InfoBanner title="Hazır makam unvanları: Sahip, Yazılımcı, Yetkili, Sigo Kızı" tone="info">
        <strong>Platformun Sahibi</strong>, <strong>Platformun Yazılımcısı</strong>,{' '}
        <strong>Yetkili</strong> ve <strong>Sigo Kızı</strong> unvanları ağır çerçeveli
        tasarımlarla (kraliyet, kod çerçevesi, alev çerçeve, şeker puantiye) hazır gelir ve 17 dilde
        çevrilidir; Kullanıcılar sayfasındaki kullanıcı kartından atanır. Farklı unvan ifadeleri
        (ör. “Topluluk Lideri”) için “Yeni rozet” ile kendi metninizi yazabilir, aynı ağır çerçeveli
        tasarımları seçebilirsiniz.
      </InfoBanner>

      <InfoBanner title="Yayıncı unvanı otomatik atanır" tone="info">
        <strong>Yayıncı</strong> kartı (<code>publisher</code>) Sigo yayıncılık başvurusu onaylanan
        kullanıcılara otomatik atanır; yayıncılık sonlandırılırsa kaldırılır. İsmini, açıklamasını,
        renklerini, tasarımını ve ikonunu buradan düzenleyebilirsiniz; sistem kodu sabittir.
        {rows.some((row) => row.code === 'publisher') ? (
          <>
            {' '}
            <button
              className="btn tiny subtle"
              type="button"
              onClick={() => {
                const publisher = rows.find((row) => row.code === 'publisher');
                if (publisher) startEdit(publisher);
              }}
            >
              Yayıncı kartını düzenle
            </button>
          </>
        ) : null}
      </InfoBanner>

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && (
        <div className="package-grid">
          {rows.map((row) => {
            const description = badgeDescription(row);
            const labelLocales = countFilled(row.label);
            const descriptionLocales = countFilled(row.description);
            return (
              <Card key={row.id} className={row.is_active ? 'package-card' : 'package-card inactive'}>
                <div className="row gap" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
                  <div className="row gap" style={{ alignItems: 'center', minWidth: 0 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        width: 44,
                        height: 44,
                        borderRadius: 12,
                        background: 'rgba(127,127,127,0.1)',
                        flexShrink: 0,
                      }}
                    >
                      <BadgePreview badge={row} boxHeight={30} />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <div className="row gap" style={{ flexWrap: 'wrap' }}>
                        <h3>{badgeLabel(row) || kindLabel(row.kind)}</h3>
                        <Badge tone={row.kind === 'title' ? 'violet' : 'blue'}>
                          {kindLabel(row.kind)}
                        </Badge>
                        <Badge tone={row.is_active ? 'green' : 'gray'}>
                          {row.is_active ? 'Yayında' : 'Pasif'}
                        </Badge>
                        {row.code === 'publisher' ? <Badge tone="violet">Otomatik</Badge> : null}
                        {Math.max(labelLocales, descriptionLocales) > 1 ? (
                          <Badge tone="gray">
                            {Math.max(labelLocales, descriptionLocales)} dilde çeviri
                          </Badge>
                        ) : null}
                      </div>
                      <code>{row.code}</code>
                      {row.code === 'publisher' ? (
                        <div className="muted small">
                          Onaylı yayıncılara otomatik atanır; isim, renk, tasarım ve ikon buradan
                          değiştirilebilir.
                        </div>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div style={{ padding: '6px 0' }}>
                  <BadgePlacementPreview badge={row} surface="list" />
                </div>

                <dl className="kv compact">
                  <div>
                    <dt>Tasarım</dt>
                    <dd>{(row.kind === 'title' ? TITLE_DESIGNS : TICK_DESIGNS).find((d) => d.key === row.design)?.label ?? row.design}</dd>
                  </div>
                  <div>
                    <dt>Renkler</dt>
                    <dd>
                      <span className="row gap" style={{ flexWrap: 'wrap', gap: 4 }}>
                        {[row.color, row.color_secondary, row.text_color]
                          .filter((c): c is string => Boolean(c))
                          .map((c, index) => (
                            <span
                              key={`${c}-${index}`}
                              title={c}
                              style={{
                                display: 'inline-block',
                                width: 14,
                                height: 14,
                                borderRadius: 4,
                                background: c,
                                border: '1px solid rgba(127,127,127,0.35)',
                              }}
                            />
                          ))}
                        <span className="muted small">
                          {row.color}
                          {row.color_secondary ? ` → ${row.color_secondary}` : ''}
                        </span>
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Atanan</dt>
                    <dd>{formatNumber(row.assigned_count ?? 0)} kullanıcı</dd>
                  </div>
                  <div>
                    <dt>Sıra</dt>
                    <dd>{row.sort_order}</dd>
                  </div>
                </dl>

                <div className="muted small">
                  {description
                    ? `Dokunma açıklaması: ${description}`
                    : 'Dokunma açıklaması girilmedi — bilgi kartında türüne göre genel açıklama gösterilir.'}
                  {labelLocales > 0
                    ? ` (${labelLocales} dilde unvan, ${descriptionLocales} dilde açıklama)`
                    : ''}
                </div>
                <div className="muted small">{placementSummary(row)}</div>

                {canManage && (
                  <div className="row gap">
                    <button className="btn small" onClick={() => startEdit(row)}>
                      Düzenle
                    </button>
                    <button
                      className={`btn small ${row.is_active ? 'danger' : ''}`}
                      onClick={() => {
                        setActionError(null);
                        setToggleRow(row);
                      }}
                    >
                      {row.is_active ? 'Yayından kaldır' : 'Yayınla'}
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
          {rows.length === 0 && (
            <Empty
              title="Henüz rozet yok"
              hint="Yeni rozet ile ilk unvan veya tiki oluşturun. Oluşturduğunuzda hemen yayına alınabilir."
            />
          )}
        </div>
      )}

      <Modal
        open={Boolean(form)}
        wide
        title={form?.id ? 'Rozeti düzenle' : 'Yeni rozet'}
        subtitle="Tik (ikon) veya unvan (metin rozeti). Tasarım, tüm renkler, ikon ve yerleşim canlı önizlemeyle seçilir."
        onClose={() => {
          if (!busy) setForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void save()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : form?.isActive ? 'Kaydet ve yayınla' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {form && previewRow && (
          <>
            <div
              className="card"
              style={{
                padding: 12,
                borderRadius: 12,
                background: 'rgba(127,127,127,0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <span className="muted small" style={{ fontWeight: 600 }}>
                Canlı önizleme
              </span>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 16,
                  alignItems: 'flex-start',
                }}
              >
                <div
                  style={{
                    flex: '1 1 240px',
                    minWidth: 220,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  {(['profile', 'feed', 'message', 'list'] as const).map((surface) => (
                    <div key={surface} className="row gap" style={{ alignItems: 'center' }}>
                      <span className="muted small" style={{ width: 44, flexShrink: 0 }}>
                        {surface === 'profile'
                          ? 'Profil'
                          : surface === 'feed'
                            ? 'Akış'
                            : surface === 'message'
                              ? 'Mesaj'
                              : 'Liste'}
                      </span>
                      <BadgePlacementPreview badge={previewRow} surface={surface} />
                    </div>
                  ))}
                  <span className="muted small">
                    Uygulamada rozetler yumuşak bir animasyonla belirir; kartlarda unvanlar daralınca
                    önce yazı küçülür, sonra üç noktayla kısalır.
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span className="muted small" style={{ fontWeight: 600 }}>
                    Dokununca açılan bilgi kartı
                  </span>
                  <BadgeInfoPreview badge={previewRow} />
                </div>
              </div>
            </div>

            <div className="form-grid two">
              <Field
                label="Kod"
                required
                hint={
                  form.codeLocked
                    ? 'Sistem kodu: onaylı yayıncılara otomatik atama bu kodla yapılır; değiştirilemez.'
                    : '3-40 karakter; küçük harf, rakam, alt çizgi.'
                }
              >
                <input
                  value={form.code}
                  disabled={form.codeLocked}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                  placeholder="gold_legend"
                />
              </Field>
              <Field
                label="Tür"
                required
                hint={
                  form.codeLocked
                    ? 'Otomatik yayıncı rozeti unvan türündedir; rengi, metni, tasarımı ve ikonu değiştirilebilir.'
                    : 'Tik = simge; Unvan = metin rozeti.'
                }
              >
                <select
                  value={form.kind}
                  disabled={form.codeLocked}
                  onChange={(event) => changeKind(event.target.value as NameBadgeKind)}
                >
                  <option value="tick">Tik (simge)</option>
                  <option value="title">Unvan (metin rozeti)</option>
                </select>
              </Field>
              <Field
                label="Unvan metni (TR)"
                required={form.kind === 'title'}
                hint={form.kind === 'tick' ? 'Tik için okunur etiket; erişilebilirlikte kullanılır.' : 'En fazla 40 karakter.'}
              >
                <input
                  value={form.labels.tr ?? ''}
                  maxLength={LABEL_MAX}
                  onChange={(event) => setLocalized('labels', 'tr', event.target.value)}
                  placeholder={form.kind === 'title' ? 'Efsane Yayıncı' : 'Onaylı hesap'}
                />
              </Field>
              <Field
                label="Unvan metni (EN)"
                required={form.kind === 'title' && !(form.labels.tr ?? '').trim()}
                hint="TR boşsa İngilizce metin kullanılır."
              >
                <input
                  value={form.labels.en ?? ''}
                  maxLength={LABEL_MAX}
                  onChange={(event) => setLocalized('labels', 'en', event.target.value)}
                  placeholder={form.kind === 'title' ? 'Legend Publisher' : 'Verified'}
                />
              </Field>
              <Field
                label="Açıklama (TR)"
                hint="Rozete dokununca açılan bilgi kartında görünür. Boşsa türüne göre genel açıklama gösterilir."
              >
                <textarea
                  rows={2}
                  maxLength={DESCRIPTION_MAX}
                  value={form.descriptions.tr ?? ''}
                  onChange={(event) => setLocalized('descriptions', 'tr', event.target.value)}
                  placeholder={
                    form.kind === 'title'
                      ? 'Bu unvan, topluluğa katkı sağlayan yayıncılara verilir.'
                      : 'Kimliği doğrulanmış resmî hesapları gösterir.'
                  }
                />
              </Field>
              <Field
                label="Açıklama (EN)"
                hint={`TR boşsa İngilizce açıklama kullanılır. En fazla ${DESCRIPTION_MAX} karakter.`}
              >
                <textarea
                  rows={2}
                  maxLength={DESCRIPTION_MAX}
                  value={form.descriptions.en ?? ''}
                  onChange={(event) => setLocalized('descriptions', 'en', event.target.value)}
                  placeholder={
                    form.kind === 'title'
                      ? 'Awarded to publishers who contribute to the community.'
                      : 'Marks verified official accounts.'
                  }
                />
              </Field>
            </div>

            <details
              className="disclosure"
              open={translationsOpen}
              onToggle={(event) => setTranslationsOpen(event.currentTarget.open)}
            >
              <summary>
                Diğer dillerde çeviri — {extraLabelCount} dilde unvan, {extraDescriptionCount} dilde
                açıklama dolduruldu ({BADGE_EXTRA_LANGUAGES.length} dil)
              </summary>
              {(() => {
                const language =
                  BADGE_EXTRA_LANGUAGES.find((entry) => entry.code === translateLanguage) ??
                  BADGE_EXTRA_LANGUAGES[0];
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 4 }}>
                    <span className="muted small">
                      Uygulama rozeti ve bilgi kartını kullanıcının uygulama diline göre gösterir; o
                      dilde metin boşsa İngilizce, sonra Türkçe metne düşer. Doldurduğunuz diller
                      işaretlidir.
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {BADGE_EXTRA_LANGUAGES.map((entry) => {
                        const filled =
                          (form.labels[entry.code] ?? '').trim().length > 0 ||
                          (form.descriptions[entry.code] ?? '').trim().length > 0;
                        const selected = entry.code === language.code;
                        return (
                          <button
                            key={entry.code}
                            type="button"
                            onClick={() => setTranslateLanguage(entry.code)}
                            aria-pressed={selected}
                            title={`${languageName(entry.code)} (${entry.code})${filled ? ' — dolduruldu' : ''}`}
                            style={{
                              padding: '5px 10px',
                              borderRadius: 999,
                              border: selected
                                ? '2px solid var(--accent, #5b45e0)'
                                : '1px solid var(--line-strong, #d8d3c9)',
                              background: selected
                                ? 'var(--accent-soft, #efecff)'
                                : 'var(--surface, #fff)',
                              color: 'var(--ink, #191821)',
                              cursor: 'pointer',
                              fontWeight: 600,
                              fontSize: 12,
                            }}
                          >
                            {entry.label}
                            {filled ? ' ✓' : ''}
                          </button>
                        );
                      })}
                    </div>
                    <div className="form-grid two">
                      <Field
                        label={`Unvan metni — ${language.label} (${language.code})`}
                        hint={`En fazla ${LABEL_MAX} karakter. Boşsa İngilizce, sonra Türkçe metne düşer.`}
                      >
                        <input
                          value={form.labels[language.code] ?? ''}
                          maxLength={LABEL_MAX}
                          dir={language.code === 'ar' || language.code === 'fa' ? 'rtl' : undefined}
                          onChange={(event) =>
                            setLocalized('labels', language.code, event.target.value)
                          }
                          placeholder={
                            (form.labels.en ?? '').trim() ||
                            (form.labels.tr ?? '').trim() ||
                            'Unvan çevirisi'
                          }
                        />
                      </Field>
                      <Field
                        label={`Açıklama — ${language.label} (${language.code})`}
                        hint={`En fazla ${DESCRIPTION_MAX} karakter. Boşsa İngilizce, sonra Türkçe açıklamaya düşer.`}
                      >
                        <textarea
                          rows={2}
                          maxLength={DESCRIPTION_MAX}
                          dir={language.code === 'ar' || language.code === 'fa' ? 'rtl' : undefined}
                          value={form.descriptions[language.code] ?? ''}
                          onChange={(event) =>
                            setLocalized('descriptions', language.code, event.target.value)
                          }
                          placeholder={
                            (form.descriptions.en ?? '').trim() ||
                            (form.descriptions.tr ?? '').trim() ||
                            'Bilgi kartı açıklaması çevirisi'
                          }
                        />
                      </Field>
                    </div>
                  </div>
                );
              })()}
            </details>

            <div className="field">
              <span>
                Tasarım<em className="req"> *</em>
              </span>
              <BadgeDesignPicker
                form={form}
                onChange={(design) => setForm({ ...form, design })}
              />
              <small>
                Kutucuklara tıklayarak tasarımı seçin; önizlemeler seçtiğiniz renklerle canlı
                güncellenir. Parıltılı tasarımlar (parıltı, hologram, krom, kuzey ışığı, prizma,
                yörünge…) uygulamada yumuşak animasyonludur; cihazda "hareketi azalt" açıksa ve en
                küçük boyutta sabit parlamayla görünür.
              </small>
            </div>

            <div className="form-grid two">
              <Field
                label="İkon"
                hint={
                  form.kind === 'tick'
                    ? 'Seçilen ikon tik içinde çizilir; boşsa tasarıma göre onay ikonu kullanılır.'
                    : 'Unvan metninin önünde küçük bir ikon olarak çizilir (isteğe bağlı).'
                }
              >
                <select
                  value={form.icon}
                  onChange={(event) => setForm({ ...form, icon: event.target.value })}
                >
                  <option value="">Yok (varsayılan)</option>
                  {BADGE_ICONS.map((icon) => (
                    <option key={icon.key} value={icon.key}>
                      {icon.glyph} {icon.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Sıra" hint="Aynı kullanıcıda çoklu rozet sırası; boşsa sona eklenir.">
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={form.sortOrder}
                  onChange={(event) => setForm({ ...form, sortOrder: event.target.value })}
                />
              </Field>
            </div>

            <div className="field">
              <span>
                Renkler<em className="req"> *</em>
              </span>
              <BadgeColorEditor
                color={form.color}
                colorSecondary={form.colorSecondary}
                textColor={form.textColor}
                textFallback={textFallback}
                onChange={changeColor}
              />
              <small>
                Üstteki hedeflerden birini seçip paletten renge dokunun ya da kendi renginizi yazın.
                Seçimler yukarıdaki önizlemlere anında yansır.
              </small>
            </div>

            <div className="form-grid two">
              <Field label="Profil yerleşimi" hint="Profil sayfası ve profil önizleme kartı.">
                <select
                  value={form.placementProfile}
                  onChange={(event) =>
                    setForm({ ...form, placementProfile: event.target.value as NameBadgeSide })
                  }
                >
                  <option value="after">İsimden sonra</option>
                  <option value="before">İsimden önce</option>
                </select>
              </Field>
              <Field label="Akış yerleşimi" hint="Keşfet akışı ve gönderi ekranı.">
                <select
                  value={form.placementFeed}
                  onChange={(event) =>
                    setForm({ ...form, placementFeed: event.target.value as NameBadgeSide })
                  }
                >
                  <option value="after">İsimden sonra</option>
                  <option value="before">İsimden önce</option>
                </select>
              </Field>
              <Field
                label="Mesaj yerleşimi"
                hint="Sohbet ekranı başlığı, sohbet listesi ve mesajlar sekmesindeki kişiler."
              >
                <select
                  value={form.placementMessage}
                  onChange={(event) =>
                    setForm({ ...form, placementMessage: event.target.value as NameBadgeSide })
                  }
                >
                  <option value="after">İsimden sonra</option>
                  <option value="before">İsimden önce</option>
                </select>
              </Field>
              <Field label="Liste yerleşimi" hint="Keşfet kartları, arkadaş önerileri, arama ve listeler.">
                <select
                  value={form.placementList}
                  onChange={(event) =>
                    setForm({ ...form, placementList: event.target.value as NameBadgeSide })
                  }
                >
                  <option value="after">İsimden sonra</option>
                  <option value="before">İsimden önce</option>
                </select>
              </Field>
              <Field
                label="Yerleşik tiklere göre sıra"
                hint="Rozet isimden sonra duruyorsa mavi onay tikinin önünde mi arkasında mı?"
              >
                <select
                  value={form.tickOrder}
                  onChange={(event) =>
                    setForm({ ...form, tickOrder: event.target.value as NameBadgeSide })
                  }
                >
                  <option value="after">Yerleşik tiklerin arkasında</option>
                  <option value="before">Yerleşik tiklerin önünde</option>
                </select>
              </Field>
            </div>

            <div className="muted small">
              {previewKind === 'title'
                ? 'Unvan rozeti metin olarak çizilir; seçilen tasarım (kapsül, çerçeve, degrade, parıltılı, hologram, krom, kuzey ışığı, prizma, buzlu cam, neon, çift çerçeve, ağır makam çerçeveleri: kraliyet, çizgi roman, şeker puantiye, kod çerçevesi, alev çerçeve…) uygulamada birebir uygulanır. Ağır çerçeveler kalın çerçeve, parlak metal kenar, gölge ve parıltı animasyonuyla eğlenceli bir görünüm verir. Uzun unvanlar kartlarda otomatik kısalır, ismi sıkıştırmaz.'
                : 'Tik rozeti simge olarak çizilir; daire, kare, çerçeve, çift halka, baklava, degrade, parıltılı, hologram, krom, kuzey ışığı, ışık halkası, plazma, yörünge, prizma, parıldayan ikon, çıkartma, neon, buzlu cam veya sade ikon olarak görünür. Tikler kartlarda asla ezilmez.'}
            </div>

            <label className="check-row">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              />
              <span>Yayında (atanmış kullanıcılarda hemen görünür)</span>
            </label>

            <Field label="Gerekçe" required hint="Denetim kaydına yazılır.">
              <textarea
                rows={3}
                value={form.reason}
                onChange={(event) => setForm({ ...form, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(toggleRow)}
        title={toggleRow?.is_active ? 'Rozeti yayından kaldır' : 'Rozeti yayına al'}
        description={
          toggleRow
            ? `${badgeLabel(toggleRow) || kindLabel(toggleRow.kind)} (${toggleRow.code})`
            : undefined
        }
        danger={Boolean(toggleRow?.is_active)}
        confirmLabel={toggleRow?.is_active ? 'Yayından kaldır' : 'Yayına al'}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleRow(null)}
        onConfirm={toggleActive}
      />
    </>
  );
}
