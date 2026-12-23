import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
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
  Tabs,
} from '../components/ui';
import { useAsync, useTabParam } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';
import { formatDateTime, formatNumber } from '../lib/format';

interface Localized {
  tr?: string;
  en?: string;
}

interface LevelRow {
  code: string;
  name: Localized;
  min_total_coins: number;
  sort_order: number;
  is_active: boolean;
}

interface FrameRow {
  id: string;
  code: string;
  name: Localized;
  description: Localized;
  rarity: string;
  collection: string | null;
  design: string;
  image_url: string | null;
  price_coins: number | null;
  level_code: string | null;
  is_active: boolean;
  sort_order: number;
  owned_count: number;
}

interface CollectionRow {
  frame_id: string;
  code: string;
  name: Localized;
  rarity: string;
  source: string;
  price_paid_coins: number | null;
  granted_at: string;
}

const RARITIES = ['common', 'rare', 'epic', 'legendary', 'mythic'];
const DESIGNS = [
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'diamond_elite',
  'royal_vip',
  'legend',
  'sigo_black',
  'classic',
  'neon',
  'sakura',
  'ocean',
  'midnight',
  'vip_inferno',
  'vip_eclipse',
  'vip_emerald',
  'vip_empire',
];

const DESIGN_GRADIENTS: Record<string, string> = {
  classic: 'linear-gradient(135deg,#D8DEE6,#F7F9FC,#C3CBD6)',
  bronze: 'linear-gradient(135deg,#A8642A,#F2C795,#7A4318)',
  silver: 'linear-gradient(135deg,#8E99A8,#F5F8FC,#6C7686)',
  gold: 'linear-gradient(135deg,#C8901A,#FFE29A,#9C6E08)',
  platinum: 'linear-gradient(135deg,#9FB0C4,#FFFFFF,#7B8CA3)',
  diamond: 'linear-gradient(135deg,#6FD9FF,#EAFBFF,#3E7BFF)',
  diamond_elite: 'linear-gradient(135deg,#4169E8,#BFD3FF,#1B2C82)',
  royal_vip: 'linear-gradient(135deg,#7B3FF2,#E9D5FF,#3A1673)',
  legend: 'linear-gradient(135deg,#FF7A18,#FFD36E,#B33B00)',
  sigo_black: 'linear-gradient(135deg,#050508,#5A5A66,#000000)',
  neon: 'linear-gradient(135deg,#00E5FF,#8A5BFF,#00FFA3)',
  sakura: 'linear-gradient(135deg,#FF9DC6,#FFE7F1,#F06CA4)',
  ocean: 'linear-gradient(135deg,#067A9C,#7DEBFF,#0B4E66)',
  midnight: 'linear-gradient(135deg,#0B1B3A,#D9B44A,#050A18)',
  vip_inferno: 'linear-gradient(135deg,#FF5A1F,#FFD36E,#B3160A)',
  vip_eclipse: 'linear-gradient(135deg,#1B1622,#FFE6A8,#E3B341)',
  vip_emerald: 'linear-gradient(135deg,#0E8F68,#D7FFF0,#FFD76A)',
  vip_empire: 'linear-gradient(135deg,#D9142B,#FFE6A8,#8E0B17)',
};

interface FrameForm {
  id: string | null;
  code: string;
  nameTr: string;
  nameEn: string;
  descriptionTr: string;
  descriptionEn: string;
  rarity: string;
  collection: string;
  design: string;
  image_url: string;
  price: string;
  level_code: string;
  is_active: boolean;
  sort_order: string;
  reason: string;
}

const EMPTY_FRAME: FrameForm = {
  id: null,
  code: '',
  nameTr: '',
  nameEn: '',
  descriptionTr: '',
  descriptionEn: '',
  rarity: 'common',
  collection: '',
  design: 'classic',
  image_url: '',
  price: '',
  level_code: '',
  is_active: true,
  sort_order: '',
  reason: '',
};

interface LevelForm {
  code: string;
  nameTr: string;
  nameEn: string;
  min: string;
  sort_order: string;
  is_active: boolean;
  reason: string;
}

const EMPTY_LEVEL: LevelForm = {
  code: '',
  nameTr: '',
  nameEn: '',
  min: '',
  sort_order: '',
  is_active: true,
  reason: '',
};

function displayName(text: Localized): string {
  return text.tr || text.en || '—';
}

export function AvatarFrames() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('frames.manage');
  const { data, loading, error, reload } = useAsync<{ levels: LevelRow[]; frames: FrameRow[] }>(
    () => rpc('admin_list_avatar_frames'),
    [],
  );
  const [tab, setTab] = useTabParam<'frames' | 'levels'>(['frames', 'levels'], 'frames');
  const [frameForm, setFrameForm] = useState<FrameForm | null>(null);
  const [levelForm, setLevelForm] = useState<LevelForm | null>(null);
  const [levelEditing, setLevelEditing] = useState(false);
  const [toggleFrame, setToggleFrame] = useState<FrameRow | null>(null);
  const [toggleLevel, setToggleLevel] = useState<LevelRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionUserId, setCollectionUserId] = useState('');
  const [collectionLoading, setCollectionLoading] = useState(false);
  const [collectionRows, setCollectionRows] = useState<CollectionRow[] | null>(null);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [grantFrameId, setGrantFrameId] = useState('');
  const [grantReason, setGrantReason] = useState('');
  const [grantBusy, setGrantBusy] = useState(false);

  function startCreateFrame() {
    setActionError(null);
    setFrameForm({ ...EMPTY_FRAME });
  }

  function startEditFrame(frame: FrameRow) {
    setActionError(null);
    setFrameForm({
      id: frame.id,
      code: frame.code,
      nameTr: frame.name.tr ?? '',
      nameEn: frame.name.en ?? '',
      descriptionTr: frame.description.tr ?? '',
      descriptionEn: frame.description.en ?? '',
      rarity: frame.rarity,
      collection: frame.collection ?? '',
      design: frame.design,
      image_url: frame.image_url ?? '',
      price: frame.price_coins === null ? '' : String(frame.price_coins),
      level_code: frame.level_code ?? '',
      is_active: frame.is_active,
      sort_order: String(frame.sort_order),
      reason: '',
    });
  }

  function startEditLevel(level: LevelRow) {
    setActionError(null);
    setLevelEditing(true);
    setLevelForm({
      code: level.code,
      nameTr: level.name.tr ?? '',
      nameEn: level.name.en ?? '',
      min: String(level.min_total_coins),
      sort_order: String(level.sort_order),
      is_active: level.is_active,
      reason: '',
    });
  }

  function startCreateLevel() {
    setActionError(null);
    setLevelEditing(false);
    setLevelForm({ ...EMPTY_LEVEL });
  }

  async function uploadImage(file: File) {
    if (!frameForm) return;
    setUploading(true);
    setActionError(null);
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `${frameForm.code || 'frame'}-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('avatar-frames')
        .upload(path, file, { contentType: file.type || 'image/png', upsert: false });
      if (uploadError) throw uploadError;
      const { data: publicUrl } = supabase.storage.from('avatar-frames').getPublicUrl(path);
      setFrameForm((current) => (current ? { ...current, image_url: publicUrl.publicUrl } : current));
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setUploading(false);
    }
  }

  async function saveFrame() {
    if (!frameForm) return;
    if (!frameForm.code.trim() || !frameForm.nameEn.trim()) {
      setActionError('Kod ve İngilizce ad zorunludur.');
      return;
    }
    if (frameForm.level_code && frameForm.price.trim() !== '') {
      setActionError('Seviye ödülü çerçevesinin coin fiyatı olamaz. Fiyat alanını boş bırakın.');
      return;
    }
    if (frameForm.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    const price = frameForm.price.trim() === '' ? null : Number(frameForm.price);
    if (price !== null && (!Number.isInteger(price) || price < 0)) {
      setActionError('Fiyat sıfır veya pozitif tam sayı olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_avatar_frame', {
        p_id: frameForm.id,
        p_code: frameForm.code.trim(),
        p_name: { tr: frameForm.nameTr.trim(), en: frameForm.nameEn.trim() },
        p_description: {
          tr: frameForm.descriptionTr.trim(),
          en: frameForm.descriptionEn.trim(),
        },
        p_rarity: frameForm.rarity,
        p_collection: frameForm.collection.trim() || null,
        p_design: frameForm.design,
        p_image_url: frameForm.image_url.trim() || null,
        p_price_coins: price,
        p_level_code: frameForm.level_code || null,
        p_is_active: frameForm.is_active,
        p_sort_order: frameForm.sort_order.trim() === '' ? null : Number(frameForm.sort_order),
        p_reason: frameForm.reason.trim(),
      });
      setFrameForm(null);
      setNotice('Çerçeve kaydedildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function saveLevel() {
    if (!levelForm) return;
    if (!levelForm.code.trim() || !levelForm.nameEn.trim()) {
      setActionError('Kod ve İngilizce ad zorunludur.');
      return;
    }
    const min = Number(levelForm.min);
    if (!Number.isInteger(min) || min <= 0) {
      setActionError('Eşik pozitif tam sayı olmalıdır.');
      return;
    }
    if (levelForm.reason.trim().length < 3) {
      setActionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_avatar_level', {
        p_code: levelForm.code.trim(),
        p_name: { tr: levelForm.nameTr.trim(), en: levelForm.nameEn.trim() },
        p_min_total_coins: min,
        p_sort_order: Number(levelForm.sort_order || 0),
        p_is_active: levelForm.is_active,
        p_reason: levelForm.reason.trim(),
      });
      setLevelForm(null);
      setNotice('Seviye kaydedildi. Eşik değişiklikleri tüm kullanıcılara yeniden senkronize edildi.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleFrameActive(reason: string) {
    if (!toggleFrame) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_avatar_frame', {
        p_id: toggleFrame.id,
        p_code: toggleFrame.code,
        p_name: toggleFrame.name,
        p_description: toggleFrame.description,
        p_rarity: toggleFrame.rarity,
        p_collection: toggleFrame.collection,
        p_design: toggleFrame.design,
        p_image_url: toggleFrame.image_url,
        p_price_coins: toggleFrame.price_coins,
        p_level_code: toggleFrame.level_code,
        p_is_active: !toggleFrame.is_active,
        p_sort_order: toggleFrame.sort_order,
        p_reason: reason,
      });
      setNotice(toggleFrame.is_active ? 'Çerçeve pasife alındı.' : 'Çerçeve aktifleştirildi.');
      setToggleFrame(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function toggleLevelActive(reason: string) {
    if (!toggleLevel) return;
    setBusy(true);
    setActionError(null);
    try {
      await rpc('admin_upsert_avatar_level', {
        p_code: toggleLevel.code,
        p_name: toggleLevel.name,
        p_min_total_coins: toggleLevel.min_total_coins,
        p_sort_order: toggleLevel.sort_order,
        p_is_active: !toggleLevel.is_active,
        p_reason: reason,
      });
      setNotice(toggleLevel.is_active ? 'Seviye pasife alındı.' : 'Seviye aktifleştirildi.');
      setToggleLevel(null);
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  async function loadCollection() {
    if (!collectionUserId.trim()) {
      setCollectionError('Kullanıcı ID girin.');
      return;
    }
    setCollectionLoading(true);
    setCollectionError(null);
    setCollectionRows(null);
    try {
      const result = await rpc<{ rows: CollectionRow[] }>('admin_list_user_avatar_frames', {
        p_user_id: collectionUserId.trim(),
      });
      setCollectionRows(result.rows);
    } catch (caught) {
      setCollectionError(friendlyError(caught));
    } finally {
      setCollectionLoading(false);
    }
  }

  async function grantFrame() {
    if (!grantFrameId) {
      setCollectionError('Çerçeve seçin.');
      return;
    }
    if (grantReason.trim().length < 3) {
      setCollectionError('Gerekçe en az 3 karakter olmalıdır.');
      return;
    }
    setGrantBusy(true);
    setCollectionError(null);
    try {
      await rpc('admin_grant_avatar_frame', {
        p_user_id: collectionUserId.trim(),
        p_frame_id: grantFrameId,
        p_reason: grantReason.trim(),
      });
      setGrantReason('');
      setGrantFrameId('');
      await loadCollection();
      reload();
    } catch (caught) {
      setCollectionError(friendlyError(caught));
    } finally {
      setGrantBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Avatar Çerçeveleri"
        subtitle="Seviye eşikleri, çerçeve kataloğu, coin fiyatları ve kullanıcı koleksiyonları."
        actions={
          <>
            <button className="btn" onClick={() => setCollectionOpen(true)}>
              Kullanıcı koleksiyonu
            </button>
            {canManage && tab === 'frames' && (
              <button className="btn primary" onClick={startCreateFrame}>
                Yeni çerçeve
              </button>
            )}
            {canManage && tab === 'levels' && (
              <button className="btn primary" onClick={startCreateLevel}>
                Yeni seviye
              </button>
            )}
          </>
        }
      />

      {notice && <div className="alert success">{notice}</div>}

      <InfoBanner title="Seviye ödülleri otomatik dağıtılır" tone="info">
        Kullanıcının ömür boyu satın aldığı coin miktarı eşiği geçtiğinde seviye çerçevesi sunucuda
        otomatik verilir ve bildirim gönderilir. Ödül çerçeveleri satın alınamaz; yalnızca ücretli
        çerçeveler coin ile satılır.
      </InfoBanner>

      <Tabs
        tabs={[
          { id: 'frames', label: 'Çerçeveler', count: data?.frames.length },
          { id: 'levels', label: 'Seviyeler', count: data?.levels.length },
        ]}
        active={tab}
        onChange={setTab}
      />

      {error && <ErrorBox error={error} onRetry={reload} />}
      {loading && !data && <Loading />}

      {data && tab === 'frames' && (
        <div className="package-grid">
          {data.frames.map((frame) => (
            <Card key={frame.id} className={frame.is_active ? 'package-card' : 'package-card inactive'}>
              <div className="row gap" style={{ alignItems: 'center' }}>
                <span
                  style={{
                    width: 54,
                    height: 54,
                    borderRadius: '50%',
                    background: DESIGN_GRADIENTS[frame.design] ?? DESIGN_GRADIENTS.classic,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: '50%',
                      background: '#fff',
                      overflow: 'hidden',
                    }}
                  >
                    {frame.image_url && (
                      <img
                        src={frame.image_url}
                        alt=""
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    )}
                  </span>
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="row gap">
                    <h3>{displayName(frame.name)}</h3>
                    <Badge tone={frame.is_active ? 'green' : 'gray'}>
                      {frame.is_active ? 'Aktif' : 'Pasif'}
                    </Badge>
                  </div>
                  <code>{frame.code}</code>
                </div>
              </div>

              <dl className="kv compact">
                <div>
                  <dt>Tür</dt>
                  <dd>{frame.rarity}</dd>
                </div>
                <div>
                  <dt>Tasarım</dt>
                  <dd>{frame.design}</dd>
                </div>
                <div>
                  <dt>Elde etme</dt>
                  <dd>
                    {frame.level_code ? (
                      <span>Seviye: {frame.level_code}</span>
                    ) : frame.price_coins === null ? (
                      <span className="muted">tanımsız</span>
                    ) : frame.price_coins === 0 ? (
                      'Ücretsiz'
                    ) : (
                      `${formatNumber(frame.price_coins)} coin`
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Sahip</dt>
                  <dd>{formatNumber(frame.owned_count)} kullanıcı</dd>
                </div>
              </dl>

              {canManage && (
                <div className="row gap">
                  <button className="btn small" onClick={() => startEditFrame(frame)}>
                    Düzenle
                  </button>
                  <button
                    className={`btn small ${frame.is_active ? 'danger' : ''}`}
                    onClick={() => {
                      setActionError(null);
                      setToggleFrame(frame);
                    }}
                  >
                    {frame.is_active ? 'Pasife al' : 'Aktifleştir'}
                  </button>
                </div>
              )}
            </Card>
          ))}
          {data.frames.length === 0 && <Empty title="Çerçeve yok" hint="Yeni çerçeve ekleyin." />}
        </div>
      )}

      {data && tab === 'levels' && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Kod</th>
                <th>Ad</th>
                <th>Eşik (coin)</th>
                <th>Sıra</th>
                <th>Durum</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.levels.map((level) => (
                <tr key={level.code}>
                  <td>
                    <code>{level.code}</code>
                  </td>
                  <td>{displayName(level.name)}</td>
                  <td>{formatNumber(level.min_total_coins)}</td>
                  <td>{level.sort_order}</td>
                  <td>
                    <Badge tone={level.is_active ? 'green' : 'gray'}>
                      {level.is_active ? 'Aktif' : 'Pasif'}
                    </Badge>
                  </td>
                  <td>
                    {canManage && (
                      <div className="row gap">
                        <button className="btn tiny" onClick={() => startEditLevel(level)}>
                          Düzenle
                        </button>
                        <button
                          className="btn tiny"
                          onClick={() => {
                            setActionError(null);
                            setToggleLevel(level);
                          }}
                        >
                          {level.is_active ? 'Pasife al' : 'Aktifleştir'}
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.levels.length === 0 && <Empty title="Seviye yok" hint="Yeni seviye ekleyin." />}
        </div>
      )}

      <Modal
        open={Boolean(frameForm)}
        wide
        title={frameForm?.id ? 'Çerçeveyi düzenle' : 'Yeni çerçeve'}
        subtitle="Görsel, seviye bağlantısı ve coin fiyatı. Seviye ödülü çerçevesine fiyat girilemez."
        onClose={() => {
          if (!busy) setFrameForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setFrameForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void saveFrame()} disabled={busy || uploading}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {frameForm && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required hint="3-40 karakter; küçük harf, rakam, alt çizgi.">
                <input
                  value={frameForm.code}
                  onChange={(event) => setFrameForm({ ...frameForm, code: event.target.value })}
                  placeholder="neon_pulse"
                />
              </Field>
              <Field label="Sıra" hint="Boş bırakılırsa sona eklenir.">
                <input
                  type="number"
                  value={frameForm.sort_order}
                  onChange={(event) => setFrameForm({ ...frameForm, sort_order: event.target.value })}
                />
              </Field>
              <Field label="Ad (TR)" required>
                <input
                  value={frameForm.nameTr}
                  onChange={(event) => setFrameForm({ ...frameForm, nameTr: event.target.value })}
                />
              </Field>
              <Field label="Ad (EN)" required>
                <input
                  value={frameForm.nameEn}
                  onChange={(event) => setFrameForm({ ...frameForm, nameEn: event.target.value })}
                />
              </Field>
              <Field label="Açıklama (TR)">
                <input
                  value={frameForm.descriptionTr}
                  onChange={(event) =>
                    setFrameForm({ ...frameForm, descriptionTr: event.target.value })
                  }
                />
              </Field>
              <Field label="Açıklama (EN)">
                <input
                  value={frameForm.descriptionEn}
                  onChange={(event) =>
                    setFrameForm({ ...frameForm, descriptionEn: event.target.value })
                  }
                />
              </Field>
              <Field label="Nadirlik">
                <select
                  value={frameForm.rarity}
                  onChange={(event) => setFrameForm({ ...frameForm, rarity: event.target.value })}
                >
                  {RARITIES.map((rarity) => (
                    <option key={rarity} value={rarity}>
                      {rarity}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Tasarım" hint="Uygulamadaki halka paleti.">
                <select
                  value={frameForm.design}
                  onChange={(event) => setFrameForm({ ...frameForm, design: event.target.value })}
                >
                  {DESIGNS.map((design) => (
                    <option key={design} value={design}>
                      {design}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Koleksiyon" hint="İsteğe bağlı; örn. neon, sakura.">
                <input
                  value={frameForm.collection}
                  onChange={(event) => setFrameForm({ ...frameForm, collection: event.target.value })}
                />
              </Field>
              <Field label="Seviye bağlantısı" hint="Seçilirse yalnızca seviye ödülü olur.">
                <select
                  value={frameForm.level_code}
                  onChange={(event) => setFrameForm({ ...frameForm, level_code: event.target.value })}
                >
                  <option value="">Yok (özgür çerçeve)</option>
                  {(data?.levels ?? []).map((level) => (
                    <option key={level.code} value={level.code}>
                      {displayName(level.name)} ({level.code})
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Coin fiyatı"
                hint="Boş = satışta değil. 0 = ücretsiz alınabilir. Seviye ödülünde boş olmalı."
              >
                <input
                  type="number"
                  min="0"
                  value={frameForm.price}
                  onChange={(event) => setFrameForm({ ...frameForm, price: event.target.value })}
                />
              </Field>
              <Field label="Görsel" hint="PNG/WebP/JPEG, en fazla 2 MB. Saydam merkez önerilir.">
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  disabled={uploading}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void uploadImage(file);
                  }}
                />
              </Field>
            </div>

            <Field label="Görsel URL" hint="Yükleme sonrası otomatik dolar; elle de girebilirsiniz.">
              <input
                value={frameForm.image_url}
                onChange={(event) => setFrameForm({ ...frameForm, image_url: event.target.value })}
              />
            </Field>

            {frameForm.image_url && (
              <div className="row gap" style={{ alignItems: 'center' }}>
                <img
                  src={frameForm.image_url}
                  alt="Çerçeve önizleme"
                  style={{ width: 64, height: 64, objectFit: 'contain' }}
                />
                <span className="muted small">Önizleme</span>
              </div>
            )}
            {uploading && <div className="muted small">Görsel yükleniyor…</div>}

            <label className="check-row">
              <input
                type="checkbox"
                checked={frameForm.is_active}
                onChange={(event) => setFrameForm({ ...frameForm, is_active: event.target.checked })}
              />
              <span>Aktif (mağazada görünür)</span>
            </label>

            <Field label="Gerekçe" required hint="Denetim kaydına yazılır.">
              <textarea
                rows={3}
                value={frameForm.reason}
                onChange={(event) => setFrameForm({ ...frameForm, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <Modal
        open={Boolean(levelForm)}
        title={levelEditing ? 'Seviyeyi düzenle' : 'Yeni seviye'}
        subtitle="Eşik, kullanıcının ömür boyu satın aldığı coin toplamıdır."
        onClose={() => {
          if (!busy) setLevelForm(null);
        }}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setLevelForm(null)} disabled={busy}>
              Vazgeç
            </button>
            <button className="btn primary" onClick={() => void saveLevel()} disabled={busy}>
              {busy ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
          </div>
        }
      >
        {levelForm && (
          <>
            <div className="form-grid two">
              <Field label="Kod" required hint="Küçük harf, rakam, alt çizgi.">
                <input
                  value={levelForm.code}
                  disabled={levelEditing}
                  onChange={(event) => setLevelForm({ ...levelForm, code: event.target.value })}
                />
              </Field>
              <Field label="Sıra">
                <input
                  type="number"
                  value={levelForm.sort_order}
                  onChange={(event) => setLevelForm({ ...levelForm, sort_order: event.target.value })}
                />
              </Field>
              <Field label="Ad (TR)" required>
                <input
                  value={levelForm.nameTr}
                  onChange={(event) => setLevelForm({ ...levelForm, nameTr: event.target.value })}
                />
              </Field>
              <Field label="Ad (EN)" required>
                <input
                  value={levelForm.nameEn}
                  onChange={(event) => setLevelForm({ ...levelForm, nameEn: event.target.value })}
                />
              </Field>
              <Field label="Eşik (coin)" required>
                <input
                  type="number"
                  min="1"
                  value={levelForm.min}
                  onChange={(event) => setLevelForm({ ...levelForm, min: event.target.value })}
                />
              </Field>
            </div>
            <label className="check-row">
              <input
                type="checkbox"
                checked={levelForm.is_active}
                onChange={(event) => setLevelForm({ ...levelForm, is_active: event.target.checked })}
              />
              <span>Aktif</span>
            </label>
            <Field label="Gerekçe" required hint="Eşik değişikliği tüm kullanıcı ödüllerini yeniden senkronize eder.">
              <textarea
                rows={3}
                value={levelForm.reason}
                onChange={(event) => setLevelForm({ ...levelForm, reason: event.target.value })}
              />
            </Field>
            {actionError && <div className="alert error">{actionError}</div>}
          </>
        )}
      </Modal>

      <ReasonModal
        open={Boolean(toggleFrame)}
        title={toggleFrame?.is_active ? 'Çerçeveyi pasife al' : 'Çerçeveyi aktifleştir'}
        description={toggleFrame ? `${displayName(toggleFrame.name)} (${toggleFrame.code})` : undefined}
        danger={Boolean(toggleFrame?.is_active)}
        confirmLabel={toggleFrame?.is_active ? 'Pasife al' : 'Aktifleştir'}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleFrame(null)}
        onConfirm={toggleFrameActive}
      />

      <ReasonModal
        open={Boolean(toggleLevel)}
        title={toggleLevel?.is_active ? 'Seviyeyi pasife al' : 'Seviyeyi aktifleştir'}
        description={toggleLevel ? `${displayName(toggleLevel.name)} (${toggleLevel.code})` : undefined}
        danger={Boolean(toggleLevel?.is_active)}
        confirmLabel={toggleLevel?.is_active ? 'Pasife al' : 'Aktifleştir'}
        busy={busy}
        error={actionError}
        onCancel={() => setToggleLevel(null)}
        onConfirm={toggleLevelActive}
      />

      <Modal
        open={collectionOpen}
        wide
        title="Kullanıcı koleksiyonu"
        subtitle="Kullanıcı ID'si ile koleksiyonu görüntüleyin ve çerçeve hediye edin."
        onClose={() => setCollectionOpen(false)}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setCollectionOpen(false)}>
              Kapat
            </button>
          </div>
        }
      >
        <div className="row gap">
          <input
            placeholder="Kullanıcı UUID"
            value={collectionUserId}
            onChange={(event) => setCollectionUserId(event.target.value)}
            style={{ flex: 1 }}
          />
          <button className="btn" onClick={() => void loadCollection()} disabled={collectionLoading}>
            {collectionLoading ? 'Yükleniyor…' : 'Getir'}
          </button>
        </div>
        {collectionError && <div className="alert error">{collectionError}</div>}

        {collectionRows && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Çerçeve</th>
                    <th>Kaynak</th>
                    <th>Ödenen</th>
                    <th>Verilme</th>
                  </tr>
                </thead>
                <tbody>
                  {collectionRows.map((row) => (
                    <tr key={row.frame_id}>
                      <td>
                        {displayName(row.name)} <code>{row.code}</code>
                      </td>
                      <td>{row.source}</td>
                      <td>{row.price_paid_coins === null ? '—' : formatNumber(row.price_paid_coins)}</td>
                      <td>{formatDateTime(row.granted_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {collectionRows.length === 0 && <Empty title="Koleksiyon boş" hint="Bu kullanıcı henüz çerçeve kazanmadı." />}
            </div>

            {canManage && (
              <Card title="Çerçeve hediye et" subtitle="Hediye koleksiyona eklenir; otomatik takılmaz.">
                <div className="form-grid two">
                  <Field label="Çerçeve" required>
                    <select value={grantFrameId} onChange={(event) => setGrantFrameId(event.target.value)}>
                      <option value="">Seçin…</option>
                      {(data?.frames ?? []).map((frame) => (
                        <option key={frame.id} value={frame.id}>
                          {displayName(frame.name)} ({frame.code})
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Gerekçe" required>
                    <input value={grantReason} onChange={(event) => setGrantReason(event.target.value)} />
                  </Field>
                </div>
                <button className="btn primary" onClick={() => void grantFrame()} disabled={grantBusy}>
                  {grantBusy ? 'İşleniyor…' : 'Hediye et'}
                </button>
              </Card>
            )}
          </>
        )}
      </Modal>
    </>
  );
}
