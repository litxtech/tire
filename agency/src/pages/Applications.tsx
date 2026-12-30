import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  Chips,
  Empty,
  ErrorBlock,
  Field,
  Loading,
  Modal,
  PageHeader,
  Pagination,
  Stat,
  TextArea,
} from '../components/ui';
import { decideAgencyJoinRequest, fetchAgencyJoinRequests } from '../lib/api';
import { COUNTRIES } from '../lib/countries';
import { dateTimeLabel, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { JOIN_REQUEST_STATUS, POTENTIAL_GRADE, lookup, type BadgeTone } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyJoinRequestRow, JoinRequestStatus } from '../lib/types';

const PAGE_SIZE = 20;
const TABS: JoinRequestStatus[] = ['pending', 'approved', 'rejected', 'cancelled'];
const TAB_LABELS: Record<JoinRequestStatus, string> = {
  pending: 'Bekleyen',
  approved: 'Onaylanan',
  rejected: 'Reddedilen',
  cancelled: 'Geri çekilen',
};

const UNKNOWN_STATUS: { label: string; tone: BadgeTone } = { label: 'Bilinmiyor', tone: 'neutral' };

function countryName(code: string | null): string {
  if (!code) return '—';
  return COUNTRIES.find((c) => c.code === code)?.nameTr ?? code;
}

function coinLabel(value: number): string {
  return `${numberLabel(value)} coin`;
}

/**
 * Ajansa katılma başvuruları (mobil `app/src/app/agency/applications.tsx` ile
 * aynı sunucu sözleşmesi). Üreticiler ajans profilinden başvurur; sahip,
 * yönetici ve müdürler burada karar verir. Veriler `agency_join_requests_v2`
 * üzerinden gelir; onay üreticiye ortaklık daveti açar, üretici kabul edince
 * kadronuza eklenir. Karar yetkisi her çağrıda sunucuda yeniden doğrulanır.
 *
 * Durum sekmesi değişince liste baştan yüklenir; sayfa yenilenince bekleyen
 * sekmesi sayacı ve kenar çubuğundaki rozet tazelenir.
 */
export default function Applications() {
  const { activeAgencyId } = useAuth();
  const agencyId = activeAgencyId as string;

  const [tab, setTab] = useState<JoinRequestStatus>('pending');
  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setOffset(0);
  }, [agencyId, tab]);

  const query = useAsync(
    () => fetchAgencyJoinRequests(agencyId, tab, PAGE_SIZE, offset),
    [agencyId, tab, offset]
  );
  // Sekme/sayfa değişince önceki sekmenin satırları yeni sekmenin altında
  // görünmesin; tazeleme (reload) sırasında mevcut liste korunur.
  const { setData } = query;
  useEffect(() => {
    setData(null);
  }, [agencyId, tab, offset, setData]);
  const page = query.data;
  const rows = page?.rows ?? [];
  const pendingCount = page?.pendingCount ?? 0;
  const total = page?.total ?? 0;
  const canReview = page?.canReview ?? false;

  // Karar modalı: seçili satır + onay/red yönü.
  const [decision, setDecision] = useState<{ row: AgencyJoinRequestRow; approve: boolean } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const openDecision = (row: AgencyJoinRequestRow, approve: boolean) => {
    setDecision({ row, approve });
    setNote('');
    setDecisionError(null);
    setNotice(null);
  };

  const closeDecision = () => {
    if (busy) return;
    setDecision(null);
    setDecisionError(null);
  };

  const submitDecision = async () => {
    if (!decision || busy) return;
    setBusy(true);
    setDecisionError(null);
    try {
      await decideAgencyJoinRequest(decision.row.requestId, decision.approve, note.trim() || null);
      const name = decision.row.displayName?.trim() || `@${decision.row.username}`;
      setNotice(
        decision.approve
          ? `${name} başvurusu onaylandı. Üreticiye ortaklık daveti gönderildi; kabul ettiğinde kadronuza eklenir.`
          : `${name} başvurusu reddedildi.`
      );
      setDecision(null);
      setNote('');
      query.reload();
    } catch (err) {
      setDecisionError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Ajans başvuruları"
        subtitle="Ajansınıza katılmak isteyen üreticiler, üretim geçmişleri ve kararlarınız."
        actions={
          <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
            Yenile
          </Button>
        }
      />

      {notice && (
        <Alert kind="success" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <Chips<JoinRequestStatus>
        value={tab}
        onChange={setTab}
        options={TABS.map((key) => ({
          value: key,
          label: TAB_LABELS[key],
          count: key === 'pending' ? pendingCount : undefined,
        }))}
      />

      {query.error && <ErrorBlock message={query.error} onRetry={query.reload} />}
      {!page && query.loading && <Loading />}

      {page && (
        <>
          <div className="stats-grid">
            <Stat
              label="Bekleyen başvuru"
              value={numberLabel(pendingCount)}
              icon="inbox"
              tone={pendingCount > 0 ? 'accent' : undefined}
              hint="Karar bekliyor"
            />
            <Stat
              label={TAB_LABELS[tab]}
              value={numberLabel(total)}
              icon="users"
              hint={`${TAB_LABELS[tab]} sekmesindeki toplam`}
            />
          </div>

          <Card noPadding>
            {rows.length === 0 ? (
              <Empty
                icon="inbox"
                title={tab === 'pending' ? 'Bekleyen başvuru yok.' : 'Bu sekmede başvuru yok.'}
                body={
                  tab === 'pending'
                    ? 'Üreticiler ajans profilinizden başvuru yaptığında burada görünür ve bildirim alırsınız.'
                    : 'Farklı bir sekmeyi seçerek geçmiş başvuruları inceleyebilirsiniz.'
                }
              />
            ) : (
              <div className="list">
                {rows.map((row) => {
                  const statusInfo = lookup(JOIN_REQUEST_STATUS, row.status, UNKNOWN_STATUS);
                  const grade = lookup(POTENTIAL_GRADE, row.potentialGrade, POTENTIAL_GRADE.bad);
                  const name = row.displayName?.trim() || `@${row.username}`;
                  return (
                    <div key={row.requestId} className="list-row">
                      <div className="list-main">
                        <div className="cell-user">
                          <Avatar src={row.avatarUrl} name={name} size={40} />
                        </div>
                        <div>
                          <div className="cell-badges">
                            <strong>{name}</strong>
                            <span className="muted-sm">@{row.username}</span>
                            <Badge tone={statusInfo.tone}>{statusInfo.label}</Badge>
                            {row.isOnline && <Badge tone="success">Çevrimiçi</Badge>}
                            <Badge tone={grade.tone}>{grade.label}</Badge>
                          </div>
                          <div className="muted-sm">
                            {countryName(row.countryCode)} · Başvuru: {dateTimeLabel(row.createdAt)}
                            {row.decidedAt ? ` · Karar: ${dateTimeLabel(row.decidedAt)}` : ''}
                          </div>
                          <div className="kv-grid" style={{ marginTop: 10 }}>
                            <div className="kv">
                              <span className="kv-label">Kıdem</span>
                              <span className="kv-value">{numberLabel(row.tenureDays)} gün</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Son 30 gün kazanç</span>
                              <span className="kv-value">{coinLabel(row.earningsCoins30d)}</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Son 30 gün harcama</span>
                              <span className="kv-value">{coinLabel(row.coinsSpent30d)}</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Aktif gün (30g)</span>
                              <span className="kv-value">{numberLabel(row.activeDays30d)}</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Canlı yayın (30g)</span>
                              <span className="kv-value">{numberLabel(row.liveMinutes30d)} dk</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Mesaj (30g)</span>
                              <span className="kv-value">{numberLabel(row.messages30d)}</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Potansiyel puanı</span>
                              <span className="kv-value">{numberLabel(row.potentialScore)} / 100</span>
                            </div>
                            <div className="kv">
                              <span className="kv-label">Tahmini katkı (30g)</span>
                              <span className="kv-value">{coinLabel(row.contributionCoins30d)}</span>
                            </div>
                          </div>
                          {row.message && <div className="contact-message">{row.message}</div>}
                        </div>
                      </div>
                      {row.status === 'pending' && canReview ? (
                        <div className="list-actions">
                          <Button size="sm" icon="check" onClick={() => openDecision(row, true)}>
                            Onayla
                          </Button>
                          <Button size="sm" variant="danger" onClick={() => openDecision(row, false)}>
                            Reddet
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {total > PAGE_SIZE && (
            <Pagination total={total} limit={PAGE_SIZE} offset={offset} onChange={setOffset} />
          )}

          <Alert kind="info">
            Her yeni başvuru ajans sahibi, yönetici ve müdürlere bildirim olarak düşer. Onayladığınız başvuru
            üreticiye ortaklık daveti gönderir; üretici daveti kabul ettiğinde kadronuza eklenir.
          </Alert>
        </>
      )}

      <Modal
        open={decision !== null}
        title={decision?.approve ? 'Başvuruyu onayla' : 'Başvuruyu reddet'}
        onClose={closeDecision}
        footer={
          <>
            <Button variant="soft" onClick={closeDecision} disabled={busy}>
              Vazgeç
            </Button>
            <Button
              variant={decision?.approve ? 'primary' : 'danger'}
              icon={decision?.approve ? 'check' : 'x'}
              loading={busy}
              onClick={submitDecision}
            >
              {decision?.approve ? 'Onayla' : 'Reddet'}
            </Button>
          </>
        }
      >
        {decision && (
          <div className="form">
            {decisionError && (
              <Alert kind="error" onClose={() => setDecisionError(null)}>
                {decisionError}
              </Alert>
            )}
            <div className="cell-user">
              <Avatar
                src={decision.row.avatarUrl}
                name={decision.row.displayName?.trim() || `@${decision.row.username}`}
                size={38}
              />
              <div>
                <strong>{decision.row.displayName?.trim() || `@${decision.row.username}`}</strong>
                <div className="muted-sm">
                  @{decision.row.username} · {countryName(decision.row.countryCode)}
                </div>
              </div>
            </div>
            {decision.row.message && <div className="contact-message">{decision.row.message}</div>}
            <Alert kind={decision.approve ? 'info' : 'warning'}>
              {decision.approve
                ? 'Onayladığınızda üreticiye ortaklık daveti gönderilir. Üretici daveti kabul ettiğinde kadronuza eklenir.'
                : 'Başvuru reddedilir ve üreticiye bilgi verilir. Üretici daha sonra yeniden başvurabilir.'}
            </Alert>
            <Field label="Karar notu" hint="İsteğe bağlı; en fazla 300 karakter. Üreticiye iletilir.">
              <TextArea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={300}
                rows={3}
                placeholder="Kısa bir not yazabilirsiniz…"
                disabled={busy}
              />
            </Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
