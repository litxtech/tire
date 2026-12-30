import { useEffect, useMemo, useState } from 'react';
import { formatDateTime } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { Icon } from './icons';
import { Badge, Card, ErrorBox, Field, Loading } from './ui';

interface DiscoverLayoutSettings {
  card_columns: number;
  updated_at: string | null;
}

/** Uygulamadaki cardGrid.ts ile birebir aynı kurallar. */
const COLUMNS_MIN = 1;
const COLUMNS_MAX = 3;
const COLUMNS_DEFAULT = 2;
const GRID_GAP = 10;
const SIDE_PADDING = 12;
/** Önizleme telefonu: ekran 390px, çerçeve iç boşluğu 8+8 ve 2px kenarlık. */
const PHONE_WIDTH = 390;
const PREVIEW_WINDOW_WIDTH = PHONE_WIDTH - 18;

function normalizeColumns(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(numeric)) return COLUMNS_DEFAULT;
  return Math.min(COLUMNS_MAX, Math.max(COLUMNS_MIN, Math.round(numeric)));
}

const SIZE_OPTIONS = [
  { columns: 3, name: 'Küçük', detail: '3 pencere yan yana' },
  { columns: 2, name: 'Orta', detail: '2 pencere — varsayılan' },
  { columns: 1, name: 'Büyük', detail: 'Tek pencere, tam genişlik' },
] as const;

function sizeName(columns: number): string {
  return SIZE_OPTIONS.find((option) => option.columns === normalizeColumns(columns))?.name ?? 'Orta';
}

function gridMetrics(windowWidth: number, columns: number) {
  const usable = Math.max(180, windowWidth - SIDE_PADDING * 2);
  const cardWidth = Math.floor((usable - GRID_GAP * (columns - 1)) / columns);
  return { usable, cardWidth };
}

const SAMPLE_PEOPLE = [
  { name: 'Elif, 24', country: '🇹🇷', variant: 'v1', online: true },
  { name: 'Merve, 27', country: '🇹🇷', variant: 'v2', online: false },
  { name: 'Zeynep, 22', country: '🇹🇷', variant: 'v3', online: true },
  { name: 'Deniz, 29', country: '🇹🇷', variant: 'v4', online: false },
  { name: 'Sude, 25', country: '🇹🇷', variant: 'v2', online: false },
  { name: 'Ece, 21', country: '🇹🇷', variant: 'v3', online: true },
  { name: 'Buse, 26', country: '🇹🇷', variant: 'v1', online: false },
];

const LIVE_TILES = ['Ayşe', 'Melis', 'Derya', 'Nazlı', 'Pelin'];
const LOVED_TILES = ['Elif', 'Merve', 'Zeynep', 'Deniz'];

/**
 * Kişiler (Keşfet) kişi penceresi boyutu: bir satırda kaç kişi kartının yan
 * yana duracağı (1 büyük / 2 orta / 3 küçük). Sağdaki telefon önizlemesi
 * seçilen boyutu canlı çizer; kaydedince uygulama değeri
 * get_discover_layout_settings ile en geç bir dakikada alır.
 */
export function DiscoverWindowSizeCard({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<DiscoverLayoutSettings>(
    () => rpc<DiscoverLayoutSettings>('admin_get_discover_layout_settings'),
    []
  );
  const [columns, setColumns] = useState(COLUMNS_DEFAULT);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setColumns(normalizeColumns(data.card_columns));
  }, [data]);

  const savedColumns = data ? normalizeColumns(data.card_columns) : null;
  const dirty = savedColumns !== null && savedColumns !== columns;

  const preview = useMemo(() => {
    const safeColumns = normalizeColumns(columns);
    const { cardWidth } = gridMetrics(PREVIEW_WINDOW_WIDTH, safeColumns);
    type SamplePerson = (typeof SAMPLE_PEOPLE)[number];
    const rows: SamplePerson[][] = [];
    for (let index = 0; index < SAMPLE_PEOPLE.length; index += safeColumns) {
      rows.push(SAMPLE_PEOPLE.slice(index, index + safeColumns));
    }
    const compact = cardWidth < 130;
    return { columns: safeColumns, cardWidth, rows, compact };
  }, [columns]);

  async function save() {
    if (!canManage || busy) return;
    if (reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    setNotice(null);
    try {
      await rpc('admin_update_discover_layout_settings', {
        p_card_columns: preview.columns,
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice(
        'Kişi penceresi boyutu güncellendi. Değişiklik açık uygulamalara en geç bir dakikada yansır.'
      );
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Kişi penceresi boyutu"
      subtitle="Kişiler (Keşfet) sayfasında bir satırda kaç kişi penceresinin yan yana duracağını belirler. Canlı yayın rayı listenin en üstünde, hemen altında En Sevilenler rayı ve altında kişi pencereleri durur."
      actions={
        data ? (
          <Badge tone={dirty ? 'amber' : 'violet'}>
            {dirty
              ? `Kayıtlı: ${sizeName(savedColumns ?? COLUMNS_DEFAULT)} (${savedColumns} sütun)`
              : `${sizeName(savedColumns ?? COLUMNS_DEFAULT)} · ${savedColumns} sütun`}
          </Badge>
        ) : undefined
      }
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}
      {data && (
        <>
          <div className="dw-layout">
            <div className="dw-controls">
              <div className="dw-size-options" role="group" aria-label="Pencere boyutu">
                {SIZE_OPTIONS.map((option) => (
                  <button
                    key={option.columns}
                    type="button"
                    className={`dw-size-option ${preview.columns === option.columns ? 'active' : ''}`}
                    disabled={!canManage || busy}
                    aria-pressed={preview.columns === option.columns}
                    onClick={() => setColumns(option.columns)}
                  >
                    <span className="dw-size-bars" aria-hidden="true">
                      {Array.from({ length: option.columns }, (_, index) => (
                        <i key={index} />
                      ))}
                    </span>
                    <strong>{option.name}</strong>
                    <small>{option.detail}</small>
                  </button>
                ))}
              </div>

              <div className="dw-slider-row">
                <span>Küçük</span>
                <input
                  type="range"
                  min={COLUMNS_MIN}
                  max={COLUMNS_MAX}
                  step={1}
                  value={COLUMNS_MAX + COLUMNS_MIN - preview.columns}
                  disabled={!canManage || busy}
                  aria-label="Pencere boyutu (küçükten büyüğe)"
                  onChange={(event) =>
                    setColumns(COLUMNS_MAX + COLUMNS_MIN - Number(event.target.value))
                  }
                />
                <span>Büyük</span>
              </div>

              <p className="muted small">
                Şu an: <strong>{sizeName(preview.columns)}</strong> — {preview.columns} sütun.
                Önizlemede bir pencere yaklaşık {preview.cardWidth} px genişlikte; gerçek telefonda
                pencere genişliği ekran genişliğine göre hesaplanır (390 px telefonda 2 sütun ≈ 178
                px, 3 sütun ≈ 115 px, tek sütun ≈ 366 px).
              </p>

              {data.updated_at && (
                <p className="muted small">Son güncelleme: {formatDateTime(data.updated_at)}</p>
              )}
              {actionError && <div className="alert error">{actionError}</div>}
              {notice && <div className="alert success">{notice}</div>}
              {canManage ? (
                <>
                  <Field label="Gerekçe" required>
                    <textarea
                      rows={2}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </Field>
                  <div>
                    <button
                      type="button"
                      className="btn primary"
                      onClick={save}
                      disabled={busy || !dirty}
                    >
                      {busy ? 'Kaydediliyor…' : 'Pencere boyutunu kaydet'}
                    </button>
                  </div>
                </>
              ) : (
                <p className="muted small">Değiştirmek için ayarları yönetme yetkisi gerekir.</p>
              )}
            </div>

            <div className="dw-preview">
              <div className="dw-phone" style={{ width: PHONE_WIDTH }}>
                <div className="dw-phone-bar">
                  <span className="dw-phone-brand">Sigo</span>
                  <span className="dw-phone-title">Keşfet · Kişiler</span>
                </div>
                <div className="dw-phone-screen">
                  <div className="dw-rails">
                    <div className="dw-rail">
                      <div className="dw-rail-head">
                        <span className="dw-rail-dot" />
                        Canlı Yayın
                      </div>
                      <div className="dw-rail-row">
                        {LIVE_TILES.map((name) => (
                          <div key={name} className="dw-rail-tile live">
                            <span>{name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="dw-rail">
                      <div className="dw-rail-head">⭐ En Sevilenler</div>
                      <div className="dw-rail-row">
                        {LOVED_TILES.map((name) => (
                          <div key={name} className="dw-rail-tile loved">
                            <span>{name}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div
                    className="dw-grid"
                    style={{ gap: GRID_GAP, padding: `4px ${SIDE_PADDING}px 12px` }}
                  >
                    {preview.rows.map((row, rowIndex) => (
                      <div
                        key={rowIndex}
                        className="dw-row"
                        style={{ gap: GRID_GAP, width: PREVIEW_WINDOW_WIDTH - SIDE_PADDING * 2 }}
                      >
                        {row.map((person) => (
                          <div
                            key={person.name}
                            className={`dw-card ${person.variant} ${preview.compact ? 'compact' : ''}`}
                            style={{ width: preview.cardWidth }}
                          >
                            <div className="dw-card-media">
                              {person.online ? (
                                <span className="dw-card-status">
                                  <i />
                                  Çevrimiçi
                                </span>
                              ) : null}
                              <div className="dw-card-overlay">
                                <div className="dw-card-info">
                                  <span className="dw-card-name">{person.name}</span>
                                  <span className="dw-card-country">{person.country} Türkiye</span>
                                </div>
                                <span className="dw-card-call">
                                  <Icon name="video" size={preview.compact ? 8 : 10} />
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                        {row.length < preview.columns ? (
                          <div
                            className="dw-card-empty"
                            style={{ width: preview.cardWidth, aspectRatio: '3 / 4' }}
                          >
                            ✦
                            <span>Bitti</span>
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <p className="dw-preview-caption">
                Canlı önizleme — {PREVIEW_WINDOW_WIDTH} px ekran genişliği. Canlı Yayın rayı en
                üstte, hemen altında En Sevilenler; kişi pencereleri onların altında başlar.
              </p>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
