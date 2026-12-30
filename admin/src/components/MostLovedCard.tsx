import { useEffect, useState } from 'react';
import { formatDateTime } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { Badge, Card, ErrorBox, Field, Loading } from './ui';

type MostLovedMode = 'most_searched' | 'top_earners' | 'most_minutes';
type MostLovedGender = 'all' | 'female' | 'male';

interface MostLovedSettings {
  mode: string;
  gender: string;
  enabled: boolean;
  updated_at: string | null;
}

function normalizeMode(value: string | null | undefined): MostLovedMode {
  return value === 'top_earners' || value === 'most_minutes' ? value : 'most_searched';
}

function normalizeGender(value: string | null | undefined): MostLovedGender {
  return value === 'all' || value === 'male' ? value : 'female';
}

/**
 * "En Sevilenler" rayı ayarları: görünürlük, cinsiyet filtresi ve sıralama
 * kaynağı (aranma / coin kazancı / dakika). Görünürlük, Özellik Kontrolü
 * ekranındaki `discover.most_searched` anahtarıyla aynı kaydı yönetir.
 */
export function MostLovedCard({ canManage }: { canManage: boolean }) {
  const { data, loading, error, reload } = useAsync<MostLovedSettings>(
    () => rpc<MostLovedSettings>('admin_get_most_loved_settings'),
    []
  );
  const [enabled, setEnabled] = useState(true);
  const [mode, setMode] = useState<MostLovedMode>('most_searched');
  const [gender, setGender] = useState<MostLovedGender>('female');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setEnabled(Boolean(data.enabled));
    setMode(normalizeMode(data.mode));
    setGender(normalizeGender(data.gender));
  }, [data]);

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
      await rpc('admin_set_most_loved_settings', {
        p_mode: mode,
        p_gender: gender,
        p_enabled: enabled,
        p_reason: reason.trim(),
      });
      setReason('');
      setNotice('En Sevilenler ayarları güncellendi. Değişiklik açık uygulamalara anında yansır.');
      reload();
    } catch (caught) {
      setActionError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="En Sevilenler rayı"
      subtitle="Kişiler sayfasının üstündeki yatay profil rayı. Fotoğraflı hesaplar başta, fotoğrafsızlar ardından gelir; kimlerin görüneceğini ve hangi ölçüte göre sıralanacağını belirler."
      actions={
        data ? (
          <Badge tone={data.enabled ? 'green' : 'gray'}>{data.enabled ? 'Açık' : 'Gizli'}</Badge>
        ) : undefined
      }
    >
      {loading && !data && <Loading />}
      {error && !data && <ErrorBox error={friendlyError(error)} onRetry={reload} />}
      {data && (
        <>
          <div className="form-grid">
            <Field
              label="Görünürlük"
              hint="Gizliyken ray uygulamada hiç çizilmez. Özellik Kontrolü ekranındaki discover.most_searched anahtarıyla aynıdır."
            >
              <select
                value={enabled ? 'on' : 'off'}
                disabled={!canManage || busy}
                onChange={(event) => setEnabled(event.target.value === 'on')}
              >
                <option value="on">Açık</option>
                <option value="off">Gizli</option>
              </select>
            </Field>
            <Field
              label="Sıralama kaynağı"
              hint="Tüm zamanların toplamından hesaplanır; sıfırlanmaz."
            >
              <select
                value={mode}
                disabled={!canManage || busy}
                onChange={(event) => setMode(normalizeMode(event.target.value))}
              >
                <option value="most_searched">En çok arananlar</option>
                <option value="top_earners">En çok coin kazananlar</option>
                <option value="most_minutes">En çok dakika konuşanlar</option>
              </select>
            </Field>
            <Field
              label="Cinsiyet filtresi"
              hint="Varsayılan kadınlardır. Trans kadın/erkek kimlik cinsiyetiyle sayılır; yönetici hesapları ve engellenenler listede yer almaz."
            >
              <select
                value={gender}
                disabled={!canManage || busy}
                onChange={(event) => setGender(normalizeGender(event.target.value))}
              >
                <option value="all">Tümü (kadın + erkek)</option>
                <option value="female">Yalnız kadınlar</option>
                <option value="male">Yalnız erkekler</option>
              </select>
            </Field>
          </div>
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
              <button type="button" className="btn primary" onClick={save} disabled={busy}>
                {busy ? 'Kaydediliyor…' : 'En Sevilenler ayarını kaydet'}
              </button>
            </>
          ) : (
            <p className="muted small">Değiştirmek için ayarları yönetme yetkisi gerekir.</p>
          )}
        </>
      )}
    </Card>
  );
}
