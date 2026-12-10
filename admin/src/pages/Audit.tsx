import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Card,
  DateRange,
  Empty,
  ErrorBox,
  JsonBlock,
  KeyValue,
  Loading,
  Modal,
  PageHeader,
  Pager,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { rpc } from '../lib/rpc';
import { dateInputValue, formatDateTime, shortId, toIsoEnd, toIsoStart } from '../lib/format';
import type { Paged } from '../lib/types';

interface AuditRow {
  id: number;
  actor_id: string | null;
  actor_username: string | null;
  actor_role: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  before_data: unknown;
  after_data: unknown;
  reason: string | null;
  ip: string | null;
  user_agent: string | null;
  created_at: string;
}

interface FinanceAuditRow {
  id: string;
  actor_id: string | null;
  actor_username: string | null;
  action: string;
  target_user_id: string | null;
  target_username: string | null;
  entity: string;
  entity_id: string | null;
  details: unknown;
  created_at: string;
}

const LIMIT = 50;

export function Audit() {
  const [from, setFrom] = useState(dateInputValue(29));
  const [to, setTo] = useState(dateInputValue(0));
  const [tab, setTab] = useState<'admin' | 'finance'>('admin');
  const [params] = useSearchParams();
  const entityId = params.get('entity_id') ?? '';

  return (
    <>
      <PageHeader
        title="Denetim Kayıtları"
        subtitle="Kritik işlemler değiştirilemez ve silinemez. Önce/sonra değerleri, gerekçe, IP ve tarayıcı bilgisi saklanır."
        actions={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
      />

      <Tabs
        tabs={[
          { id: 'admin', label: 'Yönetici İşlemleri' },
          { id: 'finance', label: 'Finans İşlemleri' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'admin' ? (
        <AdminAudit from={from} to={to} initialEntityId={entityId} />
      ) : (
        <FinanceAudit from={from} to={to} />
      )}
    </>
  );
}

function AdminAudit({
  from,
  to,
  initialEntityId,
}: {
  from: string;
  to: string;
  initialEntityId: string;
}) {
  const [action, setAction] = useState('');
  const [entity, setEntity] = useState('');
  const [entityId, setEntityId] = useState(initialEntityId);
  const [offset, setOffset] = useState(0);
  const debouncedAction = useDebouncedValue(action);
  const debouncedEntity = useDebouncedValue(entity);
  const { data, loading, error, reload } = useAsync<Paged<AuditRow>>(
    () =>
      rpc('admin_list_audit', {
        p_action: debouncedAction || null,
        p_entity: debouncedEntity || null,
        p_entity_id: entityId || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debouncedAction, debouncedEntity, entityId, from, to, offset],
  );
  const [selected, setSelected] = useState<AuditRow | null>(null);

  return (
    <>
      <Card padded={false}>
        <div className="toolbar">
          <input
            className="input"
            placeholder="İşlem (örn. user_status_changed)"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setOffset(0);
            }}
          />
          <input
            className="input"
            placeholder="Varlık (örn. profiles)"
            value={entity}
            onChange={(event) => {
              setEntity(event.target.value);
              setOffset(0);
            }}
          />
          <input
            className="input"
            placeholder="Varlık ID (kullanıcı UUID)"
            value={entityId}
            onChange={(event) => {
              setEntityId(event.target.value.trim());
              setOffset(0);
            }}
          />
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Yönetici</th>
                    <th>Rol</th>
                    <th>İşlem</th>
                    <th>Varlık</th>
                    <th>Gerekçe</th>
                    <th>IP</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.actor_username ? `@${row.actor_username}` : shortId(row.actor_id)}</td>
                      <td>{row.actor_role ?? '—'}</td>
                      <td className="mono">{row.action}</td>
                      <td>
                        {row.entity}
                        {row.entity_id && <small className="block muted mono">{shortId(row.entity_id)}</small>}
                      </td>
                      <td className="wrap-cell">{row.reason ?? '—'}</td>
                      <td className="mono small">{row.ip ?? '—'}</td>
                      <td className="right">
                        <button className="btn tiny" onClick={() => setSelected(row)}>
                          Detay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Denetim kaydı yok" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        wide
        title={selected ? selected.action : 'Denetim kaydı'}
        subtitle={selected ? `${selected.entity} · ${formatDateTime(selected.created_at)}` : undefined}
        onClose={() => setSelected(null)}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setSelected(null)}>
              Kapat
            </button>
          </div>
        }
      >
        {selected && (
          <div className="stack">
            <KeyValue
              rows={[
                ['Kayıt ID', String(selected.id)],
                ['Yönetici', selected.actor_username ? `@${selected.actor_username}` : shortId(selected.actor_id)],
                ['Rol', selected.actor_role ?? '—'],
                ['Varlık', `${selected.entity}${selected.entity_id ? ` · ${selected.entity_id}` : ''}`],
                ['Gerekçe', selected.reason ?? '—'],
                ['IP', selected.ip ?? '—'],
                ['Tarayıcı', selected.user_agent ?? '—'],
                ['Tarih', formatDateTime(selected.created_at)],
              ]}
            />
            <div className="two-col">
              <div>
                <h3>Önce</h3>
                <JsonBlock value={selected.before_data} />
              </div>
              <div>
                <h3>Sonra</h3>
                <JsonBlock value={selected.after_data} />
              </div>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}

function FinanceAudit({ from, to }: { from: string; to: string }) {
  const [action, setAction] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(action);
  const { data, loading, error, reload } = useAsync<Paged<FinanceAuditRow>>(
    () =>
      rpc('admin_list_finance_audit', {
        p_action: debounced || null,
        p_from: toIsoStart(from) ?? null,
        p_to: toIsoEnd(to) ?? null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, from, to, offset],
  );
  const [selected, setSelected] = useState<FinanceAuditRow | null>(null);

  return (
    <>
      <Card padded={false}>
        <div className="toolbar">
          <input
            className="input"
            placeholder="Finans işlemi (örn. coin_adjusted)"
            value={action}
            onChange={(event) => {
              setAction(event.target.value);
              setOffset(0);
            }}
          />
        </div>
        {error && (
          <div className="pad">
            <ErrorBox error={error} onRetry={reload} />
          </div>
        )}
        {loading && !data && <Loading />}
        {data && (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tarih</th>
                    <th>Yönetici</th>
                    <th>İşlem</th>
                    <th>Hedef kullanıcı</th>
                    <th>Varlık</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((row) => (
                    <tr key={row.id}>
                      <td>{formatDateTime(row.created_at)}</td>
                      <td>{row.actor_username ? `@${row.actor_username}` : shortId(row.actor_id)}</td>
                      <td className="mono">{row.action}</td>
                      <td>{row.target_username ? `@${row.target_username}` : '—'}</td>
                      <td>
                        {row.entity}
                        {row.entity_id && <small className="block muted mono">{shortId(row.entity_id)}</small>}
                      </td>
                      <td className="right">
                        <button className="btn tiny" onClick={() => setSelected(row)}>
                          Detay
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.rows.length === 0 ? (
              <Empty title="Finans denetim kaydı yok" />
            ) : (
              <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />
            )}
          </>
        )}
      </Card>

      <Modal
        open={Boolean(selected)}
        wide
        title={selected ? selected.action : 'Finans denetim kaydı'}
        subtitle={selected ? `${selected.entity} · ${formatDateTime(selected.created_at)}` : undefined}
        onClose={() => setSelected(null)}
        footer={
          <div className="row gap end">
            <button className="btn subtle" onClick={() => setSelected(null)}>
              Kapat
            </button>
          </div>
        }
      >
        {selected && (
          <div className="stack">
            <KeyValue
              rows={[
                ['Kayıt ID', selected.id],
                ['Yönetici', selected.actor_username ? `@${selected.actor_username}` : shortId(selected.actor_id)],
                ['Hedef kullanıcı', selected.target_username ?? '—'],
                ['Varlık', `${selected.entity}${selected.entity_id ? ` · ${selected.entity_id}` : ''}`],
                ['Tarih', formatDateTime(selected.created_at)],
              ]}
            />
            <h3>Detay</h3>
            <JsonBlock value={selected.details} />
          </div>
        )}
      </Modal>
    </>
  );
}
