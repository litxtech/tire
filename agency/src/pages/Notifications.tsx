import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  ErrorBlock,
  Loading,
  PageHeader,
  Pagination,
} from '../components/ui';
import { fetchAgencyNotifications, markAgencyNotificationsRead } from '../lib/api';
import { dateTimeLabel, numberLabel } from '../lib/format';
import { useAsync } from '../lib/hooks';
import { NOTIFICATION_KIND_LABELS } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import type { AgencyNotification } from '../lib/types';

const PAGE_SIZE = 30;

function labelFor(n: AgencyNotification): string {
  const kind = n.kind ?? (n.data && typeof n.data.agency_kind === 'string' ? n.data.agency_kind : null);
  if (kind && NOTIFICATION_KIND_LABELS[kind]) return NOTIFICATION_KIND_LABELS[kind];
  return 'Bildirim';
}

function textField(n: AgencyNotification, key: 'title' | 'body'): string {
  const v = n.data && typeof n.data[key] === 'string' ? (n.data[key] as string) : '';
  return v.trim();
}

export default function Notifications() {
  const { activeAgencyId, unread, refreshMe } = useAuth();
  const agencyId = activeAgencyId as string;
  const navigate = useNavigate();

  const [offset, setOffset] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useAsync(() => fetchAgencyNotifications(agencyId, PAGE_SIZE, offset), [agencyId, offset]);
  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;

  useEffect(() => {
    setOffset(0);
  }, [agencyId]);

  const markAll = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const count = await markAgencyNotificationsRead(agencyId);
      setNotice(`${numberLabel(count)} bildirim okundu olarak işaretlendi.`);
      await refreshMe();
      query.reload();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <PageHeader
        title="Bildirimler"
        subtitle="Ajansınızla ilgili davet, komisyon, ödeme ve sistem bildirimleri."
        actions={
          <>
            <Button variant="soft" icon="refresh" onClick={query.reload} loading={query.loading}>
              Yenile
            </Button>
            <Button icon="mail" loading={busy} disabled={unread === 0} onClick={markAll}>
              Tümünü okundu işaretle
            </Button>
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
          <Card noPadding>
            {rows.length === 0 ? (
              <Empty
                icon="bell"
                title="Henüz bildirim yok."
                body="Komisyonlar, ödemeler ve ekip hareketleri için bildirimler burada görünür."
              />
            ) : (
              <div className="list">
                {rows.map((n) => {
                  const title = textField(n, 'title') || labelFor(n);
                  const body = textField(n, 'body');
                  const unreadRow = !n.read_at;
                  return (
                    <div key={n.id} className={unreadRow ? 'list-row list-row-unread' : 'list-row'}>
                      <div className="list-main">
                        <span className={unreadRow ? 'notif-dot' : 'notif-dot notif-dot-read'} aria-hidden="true" />
                        <div>
                          <div className="cell-badges">
                            <strong>{title}</strong>
                            <Badge tone={unreadRow ? 'accent' : 'neutral'}>{labelFor(n)}</Badge>
                          </div>
                          {body && <div className="muted-sm">{body}</div>}
                          <div className="muted-sm">{dateTimeLabel(n.created_at)}</div>
                        </div>
                      </div>
                      <div className="list-actions">
                        {unreadRow && <span className="muted-sm">Yeni</span>}
                      </div>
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
            <Icon name="bell" size={13} /> Bu listede {numberLabel(total)} ajans bildirimi var. Okunmamış bildirim sayısı üst çubuktaki
            zil simgesinde gösterilir.
            {unread > 0 && (
              <>
                {' '}
                <button type="button" className="link-btn" onClick={() => navigate('/contact')}>
                  Yardım için bize ulaşın
                </button>
              </>
            )}
          </Alert>
        </>
      )}
    </div>
  );
}
