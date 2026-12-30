import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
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
} from '../components/ui';
import {
  fetchAgencyTeam,
  inviteAgencyMember,
  updateAgencyMember,
} from '../lib/api';
import { dateLabel, dateTimeLabel, money, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { ASSIGNABLE_ROLES, MEMBER_STATUS, ROLE_LABELS, lookup } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyRole, AgencyTeamMember } from '../lib/types';

export default function Team() {
  const { activeAgencyId, capabilities, me } = useAuth();
  const agencyId = activeAgencyId as string;
  const canManage = capabilities.manageTeam;

  const query = useAsync(() => fetchAgencyTeam(agencyId), [agencyId]);
  const members = query.data ?? [];

  const [inviteOpen, setInviteOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<AgencyRole>('manager');
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const openInvite = () => {
    setUsername('');
    setRole('manager');
    setInviteError(null);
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
      await inviteAgencyMember(agencyId, clean, role);
      setInviteOpen(false);
      setNotice(`@${clean} kullanıcısına ${ROLE_LABELS[role]} rolüyle ekip daveti gönderildi.`);
      query.reload();
    } catch (err) {
      setInviteError(friendlyError(err));
    } finally {
      setInviteBusy(false);
    }
  };

  const run = async (member: AgencyTeamMember, action: 'suspend' | 'reactivate' | 'remove' | 'change_role', nextRole?: AgencyRole) => {
    const isInvite = member.status === 'invited';
    if (action === 'remove' && isInvite) {
      if (!window.confirm(`@${member.username ?? 'üye'} daveti iptal edilsin mi? Kullanıcı artık ajans ekibine katılamayacak.`)) return;
    }
    if (action === 'remove' && !isInvite && !window.confirm(`@${member.username ?? 'üye'} ekipten kaldırılsın mı?`)) return;
    if (action === 'suspend' && !window.confirm(`@${member.username ?? 'üye'} askıya alınsın mı?`)) return;
    setBusyId(member.member_id);
    setNotice(null);
    setError(null);
    try {
      await updateAgencyMember(member.member_id, action, nextRole);
      setNotice(
        action === 'change_role'
          ? `@${member.username ?? 'üye'} rolü ${nextRole ? ROLE_LABELS[nextRole] : ''} olarak güncellendi.`
          : action === 'suspend'
            ? `@${member.username ?? 'üye'} askıya alındı.`
            : action === 'reactivate'
              ? `@${member.username ?? 'üye'} yeniden aktifleştirildi.`
              : isInvite
                ? `@${member.username ?? 'üye'} daveti iptal edildi.`
                : `@${member.username ?? 'üye'} ekipten kaldırıldı.`
      );
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = members.filter((m) => m.status === 'active').length;
  const invitedCount = members.filter((m) => m.status === 'invited').length;
  const repCount = members.filter((m) => m.role === 'representative' && m.status === 'active').length;

  return (
    <div className="stack">
      <PageHeader
        title="Ekip"
        subtitle="Ajans ekibiniz, rolleri, temsilci kodları ve performansları."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            {canManage && (
              <Button icon="userPlus" onClick={openInvite}>
                Ekip üyesi davet et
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
            <Stat label="Toplam üye" value={numberLabel(members.length)} icon="users" />
            <Stat label="Aktif" value={numberLabel(activeCount)} icon="check" tone="success" />
            <Stat label="Bekleyen davet" value={numberLabel(invitedCount)} icon="send" tone="accent" />
            <Stat label="Aktif temsilci" value={numberLabel(repCount)} icon="user" tone="primary" />
          </div>

          <Card noPadding>
            {members.length === 0 ? (
              <Empty icon="users" title="Henüz ekip üyesi yok." body="Rollere göre ekip arkadaşı davet edin." />
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Üye</th>
                      <th>Rol</th>
                      <th>Durum</th>
                      <th>Temsilci kodu</th>
                      <th className="num">Davet</th>
                      <th className="num">Nitelikli</th>
                      <th className="num">Komisyon</th>
                      <th>Katılım</th>
                      {canManage && <th>İşlem</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((m) => {
                      const statusInfo = lookup(MEMBER_STATUS, m.status, MEMBER_STATUS.invited);
                      const isSelf = me?.user_id === m.user_id;
                      const isOwner = m.role === 'owner';
                      const locked = isOwner || isSelf || m.status === 'removed';
                      return (
                        <tr key={m.member_id}>
                          <td>
                            <div className="cell-user">
                              <Avatar src={m.avatar_url} name={m.username} size={34} />
                              <div>
                                <strong>@{m.username ?? '—'}</strong>
                                <div className="muted-sm">{m.country_code ?? '—'}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            {canManage && !locked ? (
                              <SelectInput
                                className="select-sm"
                                value={m.role}
                                disabled={busyId === m.member_id}
                                onChange={(e) => run(m, 'change_role', e.target.value as AgencyRole)}
                                aria-label="Rol değiştir"
                              >
                                {ASSIGNABLE_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {ROLE_LABELS[r]}
                                  </option>
                                ))}
                              </SelectInput>
                            ) : (
                              <Badge tone={isOwner ? 'accent' : 'neutral'}>{ROLE_LABELS[m.role] ?? m.role}</Badge>
                            )}
                          </td>
                          <td>
                            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                            {isSelf && <span className="muted-sm"> (siz)</span>}
                          </td>
                          <td className="mono">{m.representative_code ?? '—'}</td>
                          <td className="num">{numberLabel(m.attributions)}</td>
                          <td className="num">{numberLabel(m.qualified)}</td>
                          <td className="num">
                            {m.commission_total > 0 || m.commission_currency
                              ? money(m.commission_total, m.commission_currency ?? 'USD')
                              : '—'}
                          </td>
                          <td className="nowrap">
                            <div>{dateLabel(m.joined_at ?? m.created_at)}</div>
                            <div className="muted-sm">Son: {dateTimeLabel(m.last_active_at)}</div>
                          </td>
                          {canManage && (
                            <td>
                              {!locked && (
                                <div className="cell-actions">
                                  {m.status === 'active' && (
                                    <Button size="sm" variant="soft" disabled={busyId === m.member_id} onClick={() => run(m, 'suspend')}>
                                      Askıya al
                                    </Button>
                                  )}
                                  {m.status === 'suspended' && (
                                    <Button size="sm" variant="soft" disabled={busyId === m.member_id} onClick={() => run(m, 'reactivate')}>
                                      Aktifleştir
                                    </Button>
                                  )}
                                  {m.status === 'invited' ? (
                                    <Button size="sm" variant="danger" disabled={busyId === m.member_id} onClick={() => run(m, 'remove')}>
                                      Daveti iptal et
                                    </Button>
                                  ) : (
                                    <Button size="sm" variant="danger" disabled={busyId === m.member_id} onClick={() => run(m, 'remove')}>
                                      Kaldır
                                    </Button>
                                  )}
                                </div>
                              )}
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
            Rol yetkileri sunucuda her işlemde doğrulanır. Kurucu rolü devredilemez; kendi üyeliğinizi değiştiremezsiniz.
          </Alert>
        </>
      )}

      <Modal
        open={inviteOpen}
        title="Ekip üyesi davet et"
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
          <Field label="Rol" required>
            <SelectInput value={role} onChange={(e) => setRole(e.target.value as AgencyRole)}>
              {ASSIGNABLE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </SelectInput>
          </Field>
          <div className="role-help">
            <div><strong>Yönetici:</strong> ekip, üretici, kod, kampanya, ödeme ve ayarlar.</div>
            <div><strong>Müdür:</strong> üretici, kod ve kampanya yönetimi; finans yok.</div>
            <div><strong>Temsilci:</strong> yalnızca kendi kodları ve kampanyalar.</div>
            <div><strong>Finans:</strong> kazanç, cüzdan, ödeme ve banka hesabı yönetimi.</div>
            <div><strong>İzleyici:</strong> tüm ekranları görüntüler, işlem yapamaz.</div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
