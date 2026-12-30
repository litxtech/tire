import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Field,
  Loading,
  Modal,
  PageHeader,
  SelectInput,
  Stat,
  TextInput,
} from '../components/ui';
import {
  createAgencyCampaign,
  fetchAgencyCampaigns,
  updateAgencyCampaign,
} from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { dateLabel, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { CAMPAIGN_STATUS, lookup } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyCampaign } from '../lib/types';

export default function Campaigns() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;
  const canManage = capabilities.manageCodes || capabilities.manageCreators;

  const query = useAsync(() => fetchAgencyCampaigns(agencyId), [agencyId]);
  const campaigns = query.data ?? [];

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [activate, setActivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);

  const countryOptions = useMemo(
    () => COUNTRIES.filter((c) => c.active).slice().sort((a, b) => a.nameTr.localeCompare(b.nameTr, 'tr')),
    []
  );

  const openCreate = () => {
    setName('');
    setCode('');
    setCountryCode('');
    setEndsAt('');
    setActivate(true);
    setFormError(null);
    setOpen(true);
  };

  const create = async () => {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setFormError('Kampanya adı en az 2 karakter olmalıdır.');
      return;
    }
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode && !/^[A-Z0-9]{4,16}$/.test(cleanCode)) {
      setFormError('Kampanya kodu 4-16 karakter olmalı; büyük harf ve rakam kullanın.');
      return;
    }
    let endsIso: string | undefined;
    if (endsAt) {
      const d = new Date(`${endsAt}T23:59:59`);
      if (Number.isNaN(d.getTime())) {
        setFormError('Bitiş tarihi geçerli değil.');
        return;
      }
      endsIso = d.toISOString();
    }
    setBusy(true);
    setFormError(null);
    try {
      const created = await createAgencyCampaign(agencyId, {
        name: cleanName,
        code: cleanCode || undefined,
        country_code: countryCode || undefined,
        ends_at: endsIso,
        activate,
      });
      setOpen(false);
      setNotice(`${created.name} kampanyası ${activate ? 'aktif' : 'taslak'} olarak oluşturuldu.`);
      query.reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (row: AgencyCampaign, status: 'draft' | 'active' | 'paused' | 'ended') => {
    if (status === 'ended' && !window.confirm(`${row.name} kampanyası sonlandırılsın mı?`)) return;
    setRowBusy(row.id);
    setNotice(null);
    setError(null);
    try {
      await updateAgencyCampaign(row.id, status);
      setNotice(`${row.name} kampanyası ${lookup(CAMPAIGN_STATUS, status, CAMPAIGN_STATUS.draft).label.toLowerCase()} durumuna alındı.`);
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setRowBusy(null);
    }
  };

  const activeCount = campaigns.filter((c) => c.status === 'active').length;
  const totalAttr = campaigns.reduce((sum, c) => sum + Number(c.attributions ?? 0), 0);

  return (
    <div className="stack">
      <PageHeader
        title="Kampanyalar"
        subtitle="Ülke, dil ve tarih bazlı kullanıcı kazanım kampanyaları."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            {canManage && (
              <Button icon="plus" onClick={openCreate}>
                Yeni kampanya
              </Button>
            )}
          </>
        }
      />

      {notice && (
        <Alert kind="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert kind="error" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!query.data && query.loading && <Loading />}

      {query.data && (
        <>
          <div className="stats-grid">
            <Stat label="Toplam kampanya" value={numberLabel(campaigns.length)} icon="megaphone" />
            <Stat label="Aktif kampanya" value={numberLabel(activeCount)} icon="check" tone="success" />
            <Stat label="Kampanya davetleri" value={numberLabel(totalAttr)} icon="userPlus" tone="accent" />
          </div>

          <Card noPadding>
            {campaigns.length === 0 ? (
              <Empty
                icon="megaphone"
                title="Henüz kampanya yok."
                body={canManage ? 'Ülke veya tarih bazlı bir kampanya oluşturup davet kodlarını bu kampanyaya bağlayın.' : 'Yetkili ekip üyeleri kampanya oluşturduğunda burada görünür.'}
                action={canManage ? <Button icon="plus" onClick={openCreate}>Yeni kampanya</Button> : undefined}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kampanya</th>
                      <th>Durum</th>
                      <th>Hedef</th>
                      <th>Başlangıç</th>
                      <th>Bitiş</th>
                      <th className="num">Kod</th>
                      <th className="num">Davet</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {campaigns.map((c) => {
                      const st = lookup(CAMPAIGN_STATUS, c.status, CAMPAIGN_STATUS.draft);
                      return (
                        <tr key={c.id}>
                          <td>
                            <div>
                              <strong>{c.name}</strong>
                            </div>
                            <div className="muted-sm mono">{c.code}</div>
                          </td>
                          <td>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                          <td>
                            {c.country_code ?? 'Tüm ülkeler'}
                            {c.language_code ? ` · ${c.language_code}` : ''}
                          </td>
                          <td className="nowrap">{c.starts_at ? dateLabel(c.starts_at) : '—'}</td>
                          <td className="nowrap">{c.ends_at ? dateLabel(c.ends_at) : 'Süresiz'}</td>
                          <td className="num">{numberLabel(c.codes)}</td>
                          <td className="num">{numberLabel(c.attributions)}</td>
                          {canManage && (
                            <td>
                              <div className="cell-actions">
                                {c.status === 'draft' && (
                                  <Button size="sm" variant="soft" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'active')}>
                                    Aktifleştir
                                  </Button>
                                )}
                                {c.status === 'active' && (
                                  <Button size="sm" variant="soft" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'paused')}>
                                    Duraklat
                                  </Button>
                                )}
                                {c.status === 'paused' && (
                                  <>
                                    <Button size="sm" variant="soft" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'active')}>
                                      Aktifleştir
                                    </Button>
                                    <Button size="sm" variant="ghost" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'ended')}>
                                      Sonlandır
                                    </Button>
                                  </>
                                )}
                                {c.status === 'active' && (
                                  <Button size="sm" variant="ghost" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'ended')}>
                                    Sonlandır
                                  </Button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Alert kind="info">
            Kampanya durumu yalnızca bağlı davet kodlarının kullanılabilirliğini etkiler; geçmiş kullanıcı kayıtları ve
            komisyon hesapları değişmez. Komisyon oranları kampanya oluşturularak değiştirilemez.
          </Alert>
        </>
      )}

      <Modal
        open={open}
        title="Yeni kampanya"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="soft" onClick={() => setOpen(false)} disabled={busy}>
              Vazgeç
            </Button>
            <Button icon="plus" loading={busy} onClick={create}>
              Kampanyayı oluştur
            </Button>
          </>
        }
      >
        <div className="form">
          {formError && (
            <Alert kind="error" onClose={() => setFormError(null)}>
              {formError}
            </Alert>
          )}
          <Field label="Kampanya adı" required hint="Örn. Almanya Yaz 2026">
            <TextInput value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Kampanya adı" />
          </Field>
          <Field label="Kampanya kodu" hint="İsteğe bağlı. Boş bırakırsanız sunucu üretir. 4-16 karakter; büyük harf ve rakam.">
            <TextInput
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              maxLength={16}
              className="mono"
              placeholder="DEYAZ26"
            />
          </Field>
          <div className="form-grid-2">
            <Field label="Ülke (isteğe bağlı)">
              <SelectInput value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
                <option value="">Tüm ülkeler</option>
                {countryOptions.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.nameTr} ({c.code})
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Bitiş tarihi (isteğe bağlı)" hint="Boş bırakırsanız kampanya süresizdir.">
              <TextInput type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </Field>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={activate} onChange={(e) => setActivate(e.target.checked)} />
            <span>Oluşturunca hemen aktifleştir</span>
          </label>
          <p className="form-note">
            Kampanya yalnızca yeni kullanıcılar için geçerli davet kodlarını gruplar; kullanıcı kodu girdiğinde kayıt
            kampanyasıyla ilişkilendirilir.
          </p>
        </div>
      </Modal>
    </div>
  );
}
