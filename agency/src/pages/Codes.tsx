import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  CopyButton,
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
  createAgencyCode,
  fetchAgencyCampaigns,
  fetchAgencyCodes,
  fetchAgencyTeam,
  updateAgencyCode,
} from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { dateLabel, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { CODE_STATUS, lookup } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyCode } from '../lib/types';

function referralLink(code: string, campaign?: string | null): string {
  const query = new URLSearchParams({ ag: code.trim().toUpperCase(), utm_source: 'agency' });
  if (campaign) query.set('utm_campaign', campaign);
  return `https://sigochat.com/sigo/agency?${query.toString()}`;
}

export default function Codes() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;
  const canManage = capabilities.manageCodes;

  const query = useAsync(async () => {
    const [codes, campaigns, team] = await Promise.all([
      fetchAgencyCodes(agencyId),
      fetchAgencyCampaigns(agencyId).catch(() => []),
      canManage ? fetchAgencyTeam(agencyId).catch(() => []) : Promise.resolve([]),
    ]);
    return { codes, campaigns, team };
  }, [agencyId, canManage]);
  const codes = query.data?.codes ?? [];
  const campaigns = query.data?.campaigns ?? [];
  const reps = useMemo(
    () => (query.data?.team ?? []).filter((m) => m.representative_id && m.status === 'active'),
    [query.data]
  );

  const [open, setOpen] = useState(false);
  const [codeValue, setCodeValue] = useState('');
  const [repId, setRepId] = useState('');
  const [campaignId, setCampaignId] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [validDays, setValidDays] = useState('30');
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
    setCodeValue('');
    setRepId('');
    setCampaignId('');
    setCountryCode('');
    setValidDays('30');
    setFormError(null);
    setOpen(true);
  };

  const create = async () => {
    const custom = codeValue.trim().toUpperCase();
    if (custom && !/^[A-Z0-9]{6,16}$/.test(custom)) {
      setFormError('Kod 6-16 karakter olmalı; büyük harf ve rakam kullanın.');
      return;
    }
    const days = Number(validDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      setFormError('Geçerlilik günü 0-365 arasında olmalıdır.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const created = await createAgencyCode(agencyId, {
        code: custom || undefined,
        representative_id: repId || null,
        campaign_id: campaignId || null,
        country_code: countryCode || null,
        valid_days: days,
      });
      setOpen(false);
      setNotice(`${created.code} kodu oluşturuldu.`);
      query.reload();
    } catch (err) {
      setFormError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (row: AgencyCode, status: 'active' | 'paused' | 'expired') => {
    setRowBusy(row.id);
    setNotice(null);
    setError(null);
    try {
      await updateAgencyCode(row.id, status);
      setNotice(`${row.code} kodu ${lookup(CODE_STATUS, status, CODE_STATUS.active).label.toLowerCase()} durumuna alındı.`);
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setRowBusy(null);
    }
  };

  const activeCount = codes.filter((c) => c.status === 'active').length;
  const totalAttr = codes.reduce((sum, c) => sum + Number(c.attributions ?? 0), 0);

  return (
    <div className="stack">
      <PageHeader
        title="Davet Kodları"
        subtitle="Kullanıcı kazanımı için ajans, kampanya ve temsilci davet kodları."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            {canManage && (
              <Button icon="plus" onClick={openCreate}>
                Yeni kod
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
            <Stat label="Toplam kod" value={numberLabel(codes.length)} icon="key" />
            <Stat label="Aktif kod" value={numberLabel(activeCount)} icon="check" tone="success" />
            <Stat label="Toplam davet" value={numberLabel(totalAttr)} icon="userPlus" tone="accent" />
          </div>

          <Card noPadding>
            {codes.length === 0 ? (
              <Empty
                icon="key"
                title="Henüz davet kodu yok."
                body={canManage ? 'İlk kodunuzu oluşturun; kodu uygulamaya giren yeni kullanıcılar ajansınıza bağlanır.' : 'Yetkili ekip üyeleri kod oluşturduğunda burada görünür.'}
                action={canManage ? <Button icon="plus" onClick={openCreate}>Yeni kod</Button> : undefined}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Kod</th>
                      <th>Durum</th>
                      <th>Kampanya</th>
                      <th>Temsilci</th>
                      <th>Ülke / Dil</th>
                      <th>Geçerlilik</th>
                      <th className="num">Davet</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {codes.map((c) => {
                      const st = lookup(CODE_STATUS, c.status, CODE_STATUS.active);
                      return (
                        <tr key={c.id}>
                          <td>
                            <div className="cell-code">
                              <span className="mono code-pill">{c.code}</span>
                              <CopyButton text={referralLink(c.code, c.campaign_name)} label="Bağlantı" />
                            </div>
                          </td>
                          <td>
                            <Badge tone={st.tone}>{st.label}</Badge>
                          </td>
                          <td>{c.campaign_name ?? '—'}</td>
                          <td>{c.representative_username ? `@${c.representative_username}` : '—'}</td>
                          <td>
                            {c.country_code ?? '—'}
                            {c.language_code ? ` · ${c.language_code}` : ''}
                          </td>
                          <td className="nowrap">
                            <div>{dateLabel(c.valid_from)} →</div>
                            <div className="muted-sm">{c.valid_until ? dateLabel(c.valid_until) : 'Süresiz'}</div>
                          </td>
                          <td className="num">{numberLabel(c.attributions)}</td>
                          {canManage && (
                            <td>
                              <div className="cell-actions">
                                {c.status === 'active' && (
                                  <Button size="sm" variant="soft" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'paused')}>
                                    Duraklat
                                  </Button>
                                )}
                                {c.status === 'paused' && (
                                  <Button size="sm" variant="soft" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'active')}>
                                    Aktifleştir
                                  </Button>
                                )}
                                {c.status !== 'expired' && (
                                  <Button size="sm" variant="ghost" disabled={rowBusy === c.id} onClick={() => changeStatus(c, 'expired')}>
                                    Süresini bitir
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
            Kodlar yeni hesaplar ve henüz bir ajansa bağlanmamış hesaplar için geçerlidir; bir kullanıcı yalnızca bir ajans
            koduna bağlanabilir. Kodu uygulayan kullanıcılar Performans ekranındaki atıf listesinde görünür; ekip üyeliği
            ayrıca davetle verilir. Kendi kodunuzu kullanmak sunucu tarafından engellenir.
          </Alert>
        </>
      )}

      <Modal
        open={open}
        title="Yeni davet kodu"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button variant="soft" onClick={() => setOpen(false)} disabled={busy}>
              Vazgeç
            </Button>
            <Button icon="plus" loading={busy} onClick={create}>
              Kodu oluştur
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
          <Field label="Kod" hint="Boş bırakırsanız sunucu otomatik kod üretir. Özel kod 6-16 karakter; büyük harf ve rakam.">
            <div className="inline-add">
              <TextInput
                value={codeValue}
                onChange={(e) => setCodeValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                maxLength={16}
                placeholder="SIGO2026"
                className="mono"
              />
              <Button
                variant="soft"
                onClick={() => {
                  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
                  let out = 'SG';
                  for (let i = 0; i < 6; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
                  setCodeValue(out);
                }}
              >
                Üret
              </Button>
            </div>
          </Field>
          <div className="form-grid-2">
            <Field label="Temsilci" hint={reps.length === 0 ? 'Aktif temsilci yok.' : undefined}>
              <SelectInput value={repId} onChange={(e) => setRepId(e.target.value)} disabled={reps.length === 0}>
                <option value="">Ajans (genel)</option>
                {reps.map((m) => (
                  <option key={m.member_id} value={m.representative_id as string}>
                    {m.username ? `@${m.username}` : m.member_id} {m.representative_code ? `· ${m.representative_code}` : ''}
                  </option>
                ))}
              </SelectInput>
            </Field>
            <Field label="Kampanya">
              <SelectInput value={campaignId} onChange={(e) => setCampaignId(e.target.value)}>
                <option value="">Kampanyasız</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectInput>
            </Field>
          </div>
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
            <Field label="Geçerlilik (gün)" hint="0-365 gün; 0 süresiz demektir.">
              <TextInput
                type="number"
                min={0}
                max={365}
                value={validDays}
                onChange={(e) => setValidDays(e.target.value)}
              />
            </Field>
          </div>
          <p className="form-note">
            <Icon name="key" size={13} /> Kod yalnızca yeni kullanıcılar tarafından uygulanabilir; kullanıcı uygulamada kayıt
            sırasında veya Ajans Merkezi’nde kodu girer.
          </p>
        </div>
      </Modal>
    </div>
  );
}
