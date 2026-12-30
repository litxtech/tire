import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Badge, Card, Empty, ErrorBox, Field, InfoBanner, Loading, Modal, Stat } from '../components/ui';
import type { BadgeTone } from '../components/ui';
import { useAsync } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { formatDateTime, formatNumber } from '../lib/format';

interface SuccessionCaseRow {
  case_id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string | null;
  agency_logo_url: string | null;
  agency_country_code: string | null;
  agency_status: string;
  former_owner_id: string | null;
  former_owner_username: string | null;
  former_owner_name: string | null;
  opened_at: string;
  status: string;
  candidate_count: number;
  offered_count: number;
  declined_count: number;
  offer_count: number;
  members_count: number;
  creators_count: number;
  selected_user_id: string | null;
  selected_username: string | null;
  selected_name: string | null;
  resolved_at: string | null;
  note: string | null;
}

interface SuccessionCaseDetail {
  case_id: string;
  agency_id: string;
  agency_name: string;
  agency_slug: string | null;
  agency_logo_url: string | null;
  agency_country_code: string | null;
  agency_status: string;
  agency_created_at: string | null;
  former_owner_id: string | null;
  former_owner_username: string | null;
  opened_at: string;
  status: string;
  selected_user_id: string | null;
  selected_username: string | null;
  resolved_at: string | null;
  note: string | null;
  members_count: number;
  creators_count: number;
}

interface SuccessionOfferRow {
  offer_id: string;
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  original_role: string | null;
  status: string;
  responded_at: string | null;
  is_online: boolean;
  last_seen_at: string | null;
  tenure_days: number;
  minutes_30d: number;
  minutes_all: number;
  calls_30d: number;
  coins_spent_30d: number;
  coins_spent_all: number;
  earnings_coins_30d: number;
  earnings_coins_all: number;
  messages_30d: number;
  active_days_30d: number;
  live_minutes_30d: number;
  potential_score: number;
  potential_grade: string | null;
  contribution_coins_30d: number;
}

interface SuccessionMemberRow {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  role: string | null;
  status: string | null;
  is_online: boolean;
}

interface SuccessionDetailResponse {
  case: SuccessionCaseDetail;
  offers: SuccessionOfferRow[];
  members: SuccessionMemberRow[];
}

const OFFER_STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  candidate: { label: 'Talip', tone: 'blue' },
  offered: { label: 'Sahibi teklif iletti', tone: 'amber' },
  declined: { label: 'Reddetti', tone: 'gray' },
  selected: { label: 'Lider seçildi', tone: 'green' },
  not_selected: { label: 'Seçilmedi', tone: 'gray' },
};

const ROLE_LABEL: Record<string, string> = {
  owner: 'Sahip',
  admin: 'Yönetici',
  manager: 'Müdür',
  representative: 'Temsilci',
  finance: 'Finans',
  viewer: 'Görüntüleyici',
  creator: 'Üretici',
};

const AGENCY_STATUS_LABEL: Record<string, string> = {
  pending: 'Bekliyor',
  under_review: 'İncelemede',
  active: 'Aktif',
  rejected: 'Reddedildi',
  suspended: 'Askıda',
  terminated: 'Sonlandırıldı',
};

function personName(first: string | null, last: string | null, username: string | null): string {
  const full = `${first ?? ''} ${last ?? ''}`.trim();
  if (full) return full;
  return username ? `@${username}` : 'Silinmiş kullanıcı';
}

function gradeInfo(grade: string | null, score: number): { label: string; tone: BadgeTone } {
  const key = (grade ?? '').toLowerCase();
  if (key === 'good' || key === 'iyi' || key === 'high' || key === 'great') {
    return { label: `İyi · ${formatNumber(score)}`, tone: 'green' };
  }
  if (key === 'bad' || key === 'kötü' || key === 'kotu' || key === 'low' || key === 'poor') {
    return { label: `Kötü · ${formatNumber(score)}`, tone: 'red' };
  }
  return { label: `Normal · ${formatNumber(score)}`, tone: 'amber' };
}

function caseBadge(status: string, selectedUsername?: string | null): { label: string; tone: BadgeTone } {
  if (status === 'open') return { label: 'Açık', tone: 'blue' };
  if (selectedUsername) return { label: 'Sonuçlandı', tone: 'green' };
  return { label: status === 'resolved' ? 'Sonuçlandı' : status, tone: 'gray' };
}

function SuccessionDetailModal({
  caseId,
  onClose,
  onPicked,
}: {
  caseId: string;
  onClose: () => void;
  onPicked: (message: string) => void;
}) {
  const { hasPermission } = useAuth();
  const canPick = hasPermission('agencies.manage');
  const { data, loading, error, reload } = useAsync<SuccessionDetailResponse>(
    () => rpc('admin_agency_succession_detail', { p_case_id: caseId }),
    [caseId],
  );
  const [pickOffer, setPickOffer] = useState<SuccessionOfferRow | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);

  async function confirmPick() {
    if (!pickOffer || !data) return;
    setBusy(true);
    setPickError(null);
    try {
      await rpc('admin_agency_succession_pick', {
        p_case_id: caseId,
        p_user_id: pickOffer.user_id,
        p_note: note.trim() || null,
      });
      const name = personName(pickOffer.first_name, pickOffer.last_name, pickOffer.username);
      onPicked(`"${data.case.agency_name}" ajansının yeni lideri ${name} olarak atandı; ajans kendisine devredildi.`);
    } catch (caught) {
      setPickError(friendlyError(caught));
    } finally {
      setBusy(false);
    }
  }

  const detail = data ?? null;

  return (
    <Modal
      open
      wide
      title={detail ? detail.case.agency_name : 'Devralma vakası'}
      subtitle={detail ? `Açılış: ${formatDateTime(detail.case.opened_at)}` : undefined}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      {loading && !detail && <Loading />}
      {error && !detail && <ErrorBox error={error} onRetry={reload} />}
      {detail && (
        <div className="stack">
          <div className="inline-actions">
            <Badge tone={detail.case.status === 'open' ? 'blue' : 'green'}>
              {detail.case.status === 'open' ? 'Açık vaka' : 'Sonuçlandı'}
            </Badge>
            <Badge tone={detail.case.agency_status === 'active' ? 'green' : 'amber'}>
              Ajans: {AGENCY_STATUS_LABEL[detail.case.agency_status] ?? detail.case.agency_status}
            </Badge>
            {detail.case.agency_country_code && <Badge tone="gray">{detail.case.agency_country_code}</Badge>}
          </div>

          <div className="stats-grid">
            <Stat label="Talip" value={formatNumber(detail.offers.length)} hint="Liderlik için talip olan / aday" />
            <Stat label="Ekip üyesi" value={formatNumber(detail.case.members_count)} hint="Aktif ajans personeli" />
            <Stat label="Üretici" value={formatNumber(detail.case.creators_count)} hint="Aktif bağlı üretici" />
          </div>

          <InfoBanner tone="warning">
            <strong>Eski sahip:</strong>{' '}
            {detail.case.former_owner_username ? `@${detail.case.former_owner_username}` : '———'}
            {' · '}
            <strong>Ajans kuruluşu:</strong> {formatDateTime(detail.case.agency_created_at)}
            {detail.case.selected_username ? (
              <>
                {' · '}
                <strong>Yeni lider:</strong> @{detail.case.selected_username}
                {detail.case.resolved_at ? ` (${formatDateTime(detail.case.resolved_at)})` : ''}
              </>
            ) : null}
            {detail.case.note ? (
              <>
                {' · '}
                <strong>Not:</strong> {detail.case.note}
              </>
            ) : null}
          </InfoBanner>

          {pickOffer && detail.case.status === 'open' && (
            <Card
              title={`Lider seç: ${personName(pickOffer.first_name, pickOffer.last_name, pickOffer.username)}`}
              subtitle={`${detail.case.agency_name} · @${pickOffer.username ?? '—'}`}
            >
              <div className="stack">
                <InfoBanner tone="warning">
                  Seçilen talip ajansın yeni sahibi (lideri) olur; ajans onun hesabına devredilir ve vaka kapanır. Yeni
                  lidere ve diğer taliplere ajans bildirimi gönderilir; işlem denetim kaydına yazılır.
                </InfoBanner>
                <div className="stats-grid">
                  <Stat
                    compact
                    label="Görüşme dakikası (30g / tüm)"
                    value={`${formatNumber(pickOffer.minutes_30d)} / ${formatNumber(pickOffer.minutes_all)}`}
                    hint={`${formatNumber(pickOffer.calls_30d)} görüşme (30g)`}
                  />
                  <Stat
                    compact
                    label="Harcanan coin (30g / tüm)"
                    value={`${formatNumber(pickOffer.coins_spent_30d)} / ${formatNumber(pickOffer.coins_spent_all)}`}
                    hint={`Kazanılan ödül: ${formatNumber(pickOffer.earnings_coins_30d)} / ${formatNumber(
                      pickOffer.earnings_coins_all,
                    )}`}
                  />
                  <Stat
                    compact
                    label="Ajansa katkı (30g)"
                    value={formatNumber(pickOffer.contribution_coins_30d)}
                    hint={`Potansiyel: ${gradeInfo(pickOffer.potential_grade, pickOffer.potential_score).label}`}
                  />
                </div>
                <Field label="Not (isteğe bağlı)">
                  <textarea
                    rows={2}
                    value={note}
                    maxLength={500}
                    placeholder="Seçim gerekçesi / not…"
                    onChange={(event) => setNote(event.target.value)}
                  />
                </Field>
                {pickError && <div className="alert error">{pickError}</div>}
                <div className="btn-row">
                  <button
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                      setPickOffer(null);
                      setNote('');
                      setPickError(null);
                    }}
                  >
                    Vazgeç
                  </button>
                  <button className="btn primary" disabled={busy} onClick={confirmPick}>
                    {busy ? 'Atanıyor…' : 'Lider olarak ata'}
                  </button>
                </div>
              </div>
            </Card>
          )}

          <Card title={`Talipler (${formatNumber(detail.offers.length)})`} padded={false}>
            {detail.offers.length === 0 ? (
              <Empty
                title="Henüz talip yok"
                hint="Ekip üyelerine devralma teklifi gidiyor; kabul edenler burada listelenecek."
              />
            ) : (
              <div className="stack" style={{ padding: 16 }}>
                {detail.offers.map((offer) => {
                  const status = OFFER_STATUS[offer.status] ?? { label: offer.status, tone: 'gray' as BadgeTone };
                  const grade = gradeInfo(offer.potential_grade, offer.potential_score);
                  const name = personName(offer.first_name, offer.last_name, offer.username);
                  return (
                    <Card key={offer.offer_id}>
                      <div className="stack">
                        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                          <div>
                            <strong>{name}</strong>{' '}
                            <span style={{ opacity: 0.7 }}>
                              {offer.username ? `@${offer.username}` : '—'}
                              {offer.country_code ? ` · ${offer.country_code}` : ''}
                              {` · ${offer.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}`}
                            </span>
                            <div style={{ fontSize: 12, opacity: 0.7 }}>
                              Uygulamada {formatNumber(offer.tenure_days)} gündür
                              {offer.original_role
                                ? ` · Eski rol: ${ROLE_LABEL[offer.original_role] ?? offer.original_role}`
                                : ''}
                              {offer.responded_at ? ` · ${formatDateTime(offer.responded_at)}` : ''}
                            </div>
                          </div>
                          <div className="inline-actions">
                            <Badge tone={grade.tone}>Potansiyel: {grade.label}</Badge>
                            <Badge tone={status.tone}>{status.label}</Badge>
                          </div>
                        </div>
                        <div className="inline-actions">
                          <Badge tone="gray">Aktif gün (30g): {formatNumber(offer.active_days_30d)}</Badge>
                          <Badge tone="gray">Mesaj (30g): {formatNumber(offer.messages_30d)}</Badge>
                          <Badge tone="gray">Canlı dk (30g): {formatNumber(offer.live_minutes_30d)}</Badge>
                        </div>
                        <div className="stats-grid">
                          <Stat
                            compact
                            label="Görüşme dakikası (30g)"
                            value={formatNumber(offer.minutes_30d)}
                            hint={`Tüm zaman: ${formatNumber(offer.minutes_all)} · ${formatNumber(offer.calls_30d)} görüşme`}
                          />
                          <Stat
                            compact
                            label="Harcanan coin (30g)"
                            value={formatNumber(offer.coins_spent_30d)}
                            hint={`Tüm zaman: ${formatNumber(offer.coins_spent_all)}`}
                          />
                          <Stat
                            compact
                            label="Kazanılan ödül (30g)"
                            value={formatNumber(offer.earnings_coins_30d)}
                            hint={`Tüm zaman: ${formatNumber(offer.earnings_coins_all)}`}
                          />
                          <Stat
                            compact
                            label="Ajansa katkı (30g)"
                            value={formatNumber(offer.contribution_coins_30d)}
                            hint="Harcanan coin üzerinden ajans komisyon payı (%20)"
                          />
                        </div>
                        {detail.case.status === 'open' && canPick && offer.status !== 'selected' && (
                          <div className="btn-row">
                            <button
                              className="btn small primary"
                              disabled={busy}
                              onClick={() => {
                                setPickOffer(offer);
                                setNote('');
                                setPickError(null);
                              }}
                            >
                              Lider seç
                            </button>
                          </div>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title={`Ekip (${formatNumber(detail.members.length)})`} padded={false}>
            {detail.members.length === 0 ? (
              <Empty title="Ekip üyesi yok" hint="Ajanda kayıtlı ekip üyesi bulunmuyor." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Ad Soyad</th>
                      <th>Kullanıcı</th>
                      <th>Rol</th>
                      <th>Durum</th>
                      <th>Çevrimiçi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.members.map((member) => (
                      <tr key={member.user_id}>
                        <td>{personName(member.first_name, member.last_name, member.username)}</td>
                        <td>{member.username ? `@${member.username}` : '—'}</td>
                        <td>{member.role ? (ROLE_LABEL[member.role] ?? member.role) : '—'}</td>
                        <td>{member.status ?? '—'}</td>
                        <td>
                          <Badge tone={member.is_online ? 'green' : 'gray'}>
                            {member.is_online ? 'Çevrimiçi' : 'Çevrimdışı'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="btn-row">
            <button className="btn" disabled={busy} onClick={() => reload()}>
              Yenile
            </button>
            <button className="btn" disabled={busy} onClick={onClose}>
              Kapat
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function SuccessionTab() {
  const [status, setStatus] = useState<'all' | 'open' | 'resolved'>('all');
  const [selectedCase, setSelectedCase] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { data, loading, error, reload } = useAsync<{ rows: SuccessionCaseRow[] }>(
    () => rpc('admin_agency_succession_cases', { p_status: status === 'all' ? null : status }),
    [status],
  );

  return (
    <div className="stack">
      {notice && <div className="alert success">{notice}</div>}
      <Card
        title="Ajans devralma"
        subtitle="Ajans sahibi hesabını sildiğinde liderlik boşta kalır: ekip ve üreticilere devralma teklifi giderek aday toplanır. Adayların tüm istatistiklerini inceleyip en uygun kişiyi yeni lider olarak atayın."
        actions={
          <div className="inline-actions">
            <button
              className={`btn small ${status === 'all' ? 'primary' : ''}`}
              onClick={() => setStatus('all')}
            >
              Tümü
            </button>
            <button
              className={`btn small ${status === 'open' ? 'primary' : ''}`}
              onClick={() => setStatus('open')}
            >
              Açık
            </button>
            <button
              className={`btn small ${status === 'resolved' ? 'primary' : ''}`}
              onClick={() => setStatus('resolved')}
            >
              Sonuçlanan
            </button>
          </div>
        }
        padded={false}
      >
        {loading && !data && <Loading />}
        {error && <ErrorBox error={error} onRetry={reload} />}
        {data && data.rows.length === 0 && (
          <Empty
            title="Devralma vakası yok"
            hint={
              status === 'all'
                ? 'Şu anda açık veya sonuçlanmış bir ajans devralma vakası bulunmuyor.'
                : 'Bu filtrede gösterilecek vaka bulunmuyor.'
            }
          />
        )}
        {data && data.rows.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ajans</th>
                  <th>Eski sahip</th>
                  <th>Açılış</th>
                  <th>Talip</th>
                  <th>Teklif</th>
                  <th>Reddeden</th>
                  <th>Ekip</th>
                  <th>Üretici</th>
                  <th>Durum</th>
                  <th>Yeni lider</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => {
                  const badge = caseBadge(row.status, row.selected_username);
                  return (
                    <tr key={row.case_id}>
                      <td>
                        {row.agency_name}
                        {row.agency_country_code ? ` · ${row.agency_country_code}` : ''}
                      </td>
                      <td>
                        {row.former_owner_username
                          ? `@${row.former_owner_username}`
                          : (row.former_owner_name ?? '———')}
                      </td>
                      <td>{formatDateTime(row.opened_at)}</td>
                      <td>{formatNumber(row.candidate_count)}</td>
                      <td>{formatNumber(row.offered_count)}</td>
                      <td>{formatNumber(row.declined_count)}</td>
                      <td>{formatNumber(row.members_count)}</td>
                      <td>{formatNumber(row.creators_count)}</td>
                      <td>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                      <td>
                        {row.selected_username ? (
                          <>
                            @{row.selected_username}
                            {row.resolved_at ? (
                              <div style={{ fontSize: 12, opacity: 0.7 }}>{formatDateTime(row.resolved_at)}</div>
                            ) : null}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <button
                          className={`btn small ${row.status === 'open' ? 'primary' : ''}`}
                          onClick={() => {
                            setNotice(null);
                            setSelectedCase(row.case_id);
                          }}
                        >
                          İncele
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {selectedCase && (
        <SuccessionDetailModal
          caseId={selectedCase}
          onClose={() => setSelectedCase(null)}
          onPicked={(message) => {
            setSelectedCase(null);
            setNotice(message);
            reload();
          }}
        />
      )}
    </div>
  );
}
