import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import { UserSearch } from '../components/UserSearch';
import {
  Alert,
  Avatar,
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
  TextArea,
} from '../components/ui';
import {
  fetchAgencyCreatorPlans,
  fetchAgencyCreators,
  inviteCreator,
  updateCreatorMembership,
} from '../lib/api';
import { dateLabel, dateTimeLabel, money, numberLabel, percentFromBps } from '../lib/format';
import { useAsync } from '../lib/hooks';
import {
  CONTRACT_STATUS,
  CREATOR_STATUS,
  CALC_METHOD_LABELS,
  lookup,
  type BadgeTone,
} from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyCreatorMembershipRow, CommissionPlan } from '../lib/types';

function contractTone(status: string): BadgeTone {
  if (status === 'active') return 'success';
  if (status === 'terminated') return 'danger';
  if (status === 'pending') return 'warning';
  return 'neutral';
}

function planSummary(plan: CommissionPlan): string {
  const method = CALC_METHOD_LABELS[plan.calculation_method] ?? plan.calculation_method;
  if (plan.calculation_method === 'percentage' && plan.commission_rate_bps != null) {
    return `${method} · ${percentFromBps(plan.commission_rate_bps)}`;
  }
  if (plan.calculation_method === 'fixed_amount' && plan.fixed_amount_minor != null) {
    return `${method} · ${money(plan.fixed_amount_minor, plan.currency_code)}`;
  }
  return method;
}

export default function Creators() {
  const { activeAgencyId, capabilities } = useAuth();
  const agencyId = activeAgencyId as string;
  const canManage = capabilities.manageCreators;

  const query = useAsync(
    async () => {
      const [creators, plans] = await Promise.all([
        fetchAgencyCreators(agencyId),
        fetchAgencyCreatorPlans(agencyId).catch(() => [] as CommissionPlan[]),
      ]);
      return { creators, plans };
    },
    [agencyId]
  );
  const creators = query.data?.creators ?? [];
  const plans = query.data?.plans ?? [];

  const [inviteOpen, setInviteOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [planId, setPlanId] = useState('');
  const [exclusive, setExclusive] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [actionRow, setActionRow] = useState<AgencyCreatorMembershipRow | null>(null);
  const [action, setAction] = useState<'pause' | 'resume' | 'terminate'>('pause');
  const [reason, setReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c = { total: creators.length, active: 0, paused: 0, pending: 0, unplanned: 0 };
    for (const row of creators) {
      if (row.creator_status === 'active') c.active += 1;
      if (row.creator_status === 'paused') c.paused += 1;
      if (row.creator_status === 'invited' || row.creator_status === 'pending_acceptance') c.pending += 1;
      if (['active', 'paused'].includes(row.creator_status) && !row.effective_plan && !row.commission_plan) c.unplanned += 1;
    }
    return c;
  }, [creators]);

  const openInvite = () => {
    setUsername('');
    setExclusive(false);
    setInviteError(null);
    setPlanId(plans[0]?.id ?? '');
    setInviteOpen(true);
  };

  const sendInvite = async () => {
    const clean = username.trim().replace(/^@/, '').toLowerCase();
    if (!clean) {
      setInviteError('Kullanıcı adı girin.');
      return;
    }
    setInviteBusy(true);
    setInviteError(null);
    try {
      await inviteCreator(agencyId, { username: clean, commission_plan_id: planId || null, exclusive });
      setInviteOpen(false);
      setNotice(`@${clean} kullanıcısına içerik üreticisi daveti gönderildi.`);
      query.reload();
    } catch (err) {
      setInviteError(friendlyError(err));
    } finally {
      setInviteBusy(false);
    }
  };

  const openAction = (row: AgencyCreatorMembershipRow, next: 'pause' | 'resume' | 'terminate') => {
    if (next === 'pause' || next === 'resume') {
      void runAction(row, next, '');
      return;
    }
    setActionRow(row);
    setAction(next);
    setReason('');
    setActionError(null);
  };

  const runAction = async (row: AgencyCreatorMembershipRow, next: 'pause' | 'resume' | 'terminate', why: string) => {
    const wasPendingInvite = row.creator_status === 'invited' || row.creator_status === 'pending_acceptance';
    setActionBusy(true);
    setActionError(null);
    setNotice(null);
    setError(null);
    try {
      await updateCreatorMembership(row.membership_id, next, why.trim() || undefined);
      setActionRow(null);
      setNotice(
        next === 'pause'
          ? `@${row.username ?? 'üretici'} duraklatıldı.`
          : next === 'resume'
            ? `@${row.username ?? 'üretici'} yeniden aktif edildi.`
            : wasPendingInvite
              ? `@${row.username ?? 'üretici'} daveti iptal edildi.`
              : `@${row.username ?? 'üretici'} ile sözleşme sonlandırıldı.`
      );
      query.reload();
    } catch (err) {
      if (next === 'terminate') setActionError(friendlyError(err));
      else setError(friendlyError(err));
    } finally {
      setActionBusy(false);
    }
  };

  /** Bekleyen üretici davetini geri al (sunucuda sözleşme sonlanır; kullanıcı artık kabul edemez). */
  const cancelInvite = async (row: AgencyCreatorMembershipRow) => {
    if (!window.confirm(`@${row.username ?? 'üretici'} daveti iptal edilsin mi? Kullanıcı artık daveti kabul edemeyecek.`)) return;
    await runAction(row, 'terminate', 'Davet ajans tarafından iptal edildi');
  };

  return (
    <div className="stack">
      <PageHeader
        title="İçerik Üreticileri"
        subtitle="Ajansınıza bağlı içerik üreticileri, sözleşmeleri ve son 30 günlük kazançları."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            {canManage && (
              <Button icon="plus" onClick={openInvite}>
                Üretici davet et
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
            <Stat label="Toplam üretici" value={numberLabel(counts.total)} icon="users" />
            <Stat label="Aktif" value={numberLabel(counts.active)} icon="check" tone="success" />
            <Stat label="Duraklatılan" value={numberLabel(counts.paused)} icon="clock" tone="warning" />
            <Stat label="Bekleyen davet" value={numberLabel(counts.pending)} icon="send" tone="accent" />
            <Stat label="Plansız üretici" value={numberLabel(counts.unplanned)} icon="alert" tone={counts.unplanned > 0 ? 'warning' : 'primary'} />
          </div>

          {counts.unplanned > 0 && (
            <Alert kind="warning">
              Bazı aktif üreticilerin etkin bir komisyon planı yok. Komisyon tahakkuk etmesi için plan atanması gerekir; sunucu
              kuralları gereği plan ataması Sigo ekibi tarafından yapılır.
            </Alert>
          )}

          <Card noPadding>
            {creators.length === 0 ? (
              <Empty
                icon="users"
                title="Henüz üretici yok."
                body={canManage ? 'Bir üretici davet edip plan atayın.' : 'Ajans yöneticisi üretici davet ettiğinde burada görünür.'}
                action={canManage ? <Button icon="plus" onClick={openInvite}>Üretici davet et</Button> : undefined}
              />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Üretici</th>
                      <th>Durum</th>
                      <th>Plan</th>
                      <th className="num">Gelir (30 gün)</th>
                      <th className="num">Ajans payı (30 gün)</th>
                      <th>Etkinlik (30 gün)</th>
                      <th>Son aktif</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {creators.map((row) => {
                      const statusInfo = lookup(CREATOR_STATUS, row.creator_status, CREATOR_STATUS.invited);
                      const plan = row.effective_plan ?? row.commission_plan;
                      const cur = row.commission_currency ?? 'USD';
                      const canPause = row.creator_status === 'active';
                      const canResume = row.creator_status === 'paused';
                      const isPendingInvite = row.creator_status === 'invited' || row.creator_status === 'pending_acceptance';
                      const canTerminate = ['active', 'paused'].includes(row.creator_status);
                      return (
                        <tr key={row.membership_id}>
                          <td>
                            <div className="cell-user">
                              <Avatar src={row.avatar_url} name={row.username} size={34} />
                              <div>
                                <strong>@{row.username ?? '—'}</strong>
                                <div className="muted-sm">{row.country_code ?? '—'}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="cell-badges">
                              <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                              <Badge tone={contractTone(row.contract_status)}>
                                {CONTRACT_STATUS[row.contract_status] ?? row.contract_status}
                              </Badge>
                              {row.exclusive && <Badge tone="accent">Münhasır</Badge>}
                            </div>
                          </td>
                          <td>
                            {plan ? (
                              <div>
                                <div>{plan.name}</div>
                                <div className="muted-sm">{planSummary(plan)}</div>
                              </div>
                            ) : (
                              <Badge tone="warning">Plan yok</Badge>
                            )}
                          </td>
                          <td className="num">
                            {money(row.revenue_30d_usd_minor, 'USD')}
                            <div className="muted-sm">{dateLabel(row.start_date)} →</div>
                          </td>
                          <td className="num">{money(row.agency_commission_30d_minor, cur)}</td>
                          <td>
                            <div className="muted-sm">
                              {numberLabel(row.gifts_30d_count)} hediye · {numberLabel(row.gifts_30d_coins)} coin
                            </div>
                            <div className="muted-sm">
                              {numberLabel(row.calls_30d)} arama · {numberLabel(row.minutes_30d)} dk
                            </div>
                          </td>
                          <td className="nowrap">{dateTimeLabel(row.last_active_at)}</td>
                          {canManage && (
                            <td>
                              <div className="cell-actions">
                                {canPause && (
                                  <Button size="sm" variant="soft" icon="clock" disabled={actionBusy} onClick={() => openAction(row, 'pause')}>
                                    Duraklat
                                  </Button>
                                )}
                                {canResume && (
                                  <Button size="sm" variant="soft" icon="check" disabled={actionBusy} onClick={() => openAction(row, 'resume')}>
                                    Aktifleştir
                                  </Button>
                                )}
                                {canTerminate && (
                                  <Button size="sm" variant="danger" icon="x" disabled={actionBusy} onClick={() => openAction(row, 'terminate')}>
                                    Sonlandır
                                  </Button>
                                )}
                                {isPendingInvite && (
                                  <Button size="sm" variant="danger" icon="x" disabled={actionBusy} onClick={() => void cancelInvite(row)}>
                                    Daveti iptal et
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
            Coin hareketleri nakit kazanç değildir; kazanç ve komisyon tutarları yalnızca sunucudaki doğrulanmış defter
            kayıtlarından gelir. Ayrıntılı kırılım için <Link to="/live">Canlı Yayın İzleme</Link> sayfasını kullanın.
          </Alert>
        </>
      )}

      <Modal
        open={inviteOpen}
        title="İçerik üreticisi davet et"
        onClose={() => setInviteOpen(false)}
        footer={
          <>
            <Button variant="soft" onClick={() => setInviteOpen(false)} disabled={inviteBusy}>
              Vazgeç
            </Button>
            <Button icon="send" loading={inviteBusy} onClick={sendInvite}>
              Davet gönder
            </Button>
          </>
        }
      >
        <div className="form">
          {inviteError && (
            <Alert kind="error" onClose={() => setInviteError(null)}>
              {inviteError}
            </Alert>
          )}
          <Field label="Kullanıcı adı" required hint="En az 2 harf yazınca öneriler listelenir.">
            <UserSearch
              agencyId={agencyId}
              value={username}
              onChange={(v) => {
                setUsername(v);
                setInviteError(null);
              }}
              placeholder="kullanici_adi"
            />
          </Field>
          <Field label="Komisyon planı" hint={plans.length === 0 ? 'Ajansınıza atanmış üretici planı yok; plan Sigo ekibi tarafından atanır.' : undefined}>
            <SelectInput value={planId} onChange={(e) => setPlanId(e.target.value)} disabled={plans.length === 0}>
              {plans.length === 0 && <option value="">Plan yok</option>}
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {planSummary(p)}
                </option>
              ))}
            </SelectInput>
          </Field>
          <label className="check-row">
            <input type="checkbox" checked={exclusive} onChange={(e) => setExclusive(e.target.checked)} />
            <span>
              Münhasır çalışma <span className="muted-sm">— Üretici başka bir ajansla münhasır çalışıyorsa davet reddedilir.</span>
            </span>
          </label>
          <Alert kind="info">
            Üretici daveti uygulamadaki bildirimlerine düşer; kabul ettiğinde sözleşme aktifleşir ve kazanç paylaşımı sunucu
            tarafından hesaplanır.
          </Alert>
        </div>
      </Modal>

      <Modal
        open={Boolean(actionRow)}
        title={`Sözleşmeyi sonlandır — @${actionRow?.username ?? ''}`}
        onClose={() => setActionRow(null)}
        footer={
          <>
            <Button variant="soft" onClick={() => setActionRow(null)} disabled={actionBusy}>
              Vazgeç
            </Button>
            <Button
              variant="danger"
              icon="x"
              loading={actionBusy}
              onClick={() => actionRow && runAction(actionRow, action, reason)}
            >
              Sonlandır
            </Button>
          </>
        }
      >
        <div className="form">
          {actionError && (
            <Alert kind="error" onClose={() => setActionError(null)}>
              {actionError}
            </Alert>
          )}
          <Alert kind="warning">
            Sonlandırma geri alınamaz: üretici ajans ağından çıkarılır ve yeni komisyon tahakkuk etmez. Geçmiş defter
            kayıtları korunur.
          </Alert>
          <Field label="Gerekçe" hint="İsteğe bağlı; denetim kaydına yazılır.">
            <TextArea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="Örn. sözleşme süresi doldu" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
