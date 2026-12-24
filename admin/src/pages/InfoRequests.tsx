/**
 * Kimlik / banka bilgi taleplerinin genel kuyruğu.
 *
 * Kaynak: supabase/migrations/20270228561000_admin_info_requests.sql
 * users.info_requests.view ile maskeli liste açılır; kabul/red/iptal ve ham
 * değer gösterimi users.info_requests.manage gerektirir (sunucu tarafı kontrol).
 */
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  Chip,
  Empty,
  ErrorBox,
  Field,
  Loading,
  Modal,
  Note,
  PageHeader,
  Pager,
  Segmented,
  Stat,
} from '../components/ui';
import {
  CreateInfoRequestModal,
  InfoRequestDetailModal,
  InfoRequestMaskedModal,
  InfoRequestTable,
} from '../components/InfoRequests';
import { InfoFieldCatalogModal } from '../components/InfoFieldCatalog';
import { useAuth } from '../auth/AuthProvider';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { friendlyError, rpc } from '../lib/rpc';
import { initials, shortId } from '../lib/format';
import type { Paged } from '../lib/types';
import {
  KIND_LABELS,
  STATUS_LABELS,
  infoRequestListPdfDoc,
  listInfoRequests,
  type InfoKind,
  type InfoListResult,
  type InfoRequestRow,
  type InfoStatus,
} from '../lib/infoRequests';
import { buildFinancePdfBlob, reportFilename } from './finance-center/financeCenterPdf';
import { downloadBlob, logFinanceAction } from './finance-center/shared';

const LIMIT_OPTIONS = [25, 50, 100];
const STATUS_ORDER: InfoStatus[] = ['pending', 'submitted', 'accepted', 'rejected', 'cancelled'];
type StatusFilter = '' | InfoStatus;

interface PickRow {
  id: string;
  username: string;
  email: string | null;
  country_code: string | null;
  avatar_url: string | null;
  status: string;
  kyc_status: string | null;
}

function UserPickerModal({
  onClose,
  onPick,
}: {
  onClose: () => void;
  onPick: (user: PickRow) => void;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const query = useAsync<Paged<PickRow>>(
    () =>
      rpc<Paged<PickRow>>('admin_list_users', {
        p_search: debounced.trim() || null,
        p_country: null,
        p_status: null,
        p_age_status: null,
        p_email_verified: null,
        p_from: null,
        p_to: null,
        p_limit: 20,
        p_offset: 0,
      }),
    [debounced],
  );

  return (
    <Modal open title="Kullanıcı seç" subtitle="Kime kimlik veya banka bilgisi talebi göndereceksin?" onClose={onClose}>
      <Field label="Arama" hint="Kullanıcı adı, ad soyad veya e-posta.">
        <input
          className="input"
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="örn. caren"
        />
      </Field>

      {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
      {query.loading && !query.data && <Loading label="Kullanıcılar aranıyor…" />}
      {query.data && !query.data.rows.length && <Empty title="Eşleşen kullanıcı yok" />}

      <div className="picker-list">
        {query.data?.rows.map((row) => (
          <button key={row.id} className="picker-row" onClick={() => onPick(row)}>
            {row.avatar_url ? (
              <img src={row.avatar_url} alt="" className="avatar small" loading="lazy" />
            ) : (
              <span className="avatar small placeholder">{initials(row.username)}</span>
            )}
            <span>
              <strong>@{row.username}</strong>
              <small className="muted">
                {row.country_code ?? '—'} · {row.kyc_status ?? 'kyc yok'} · <span className="mono">{shortId(row.id)}</span>
              </small>
            </span>
            <Icon name="chevronRight" size={16} />
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function InfoRequests() {
  const { me, hasPermission } = useAuth();
  const canManage = hasPermission('users.info_requests.manage');
  const canPick = hasPermission('users.view');
  /** Canlı alan/bölüm kataloğu: sürüm yayınlamadan yeni alan ve sekme açılır. */
  const canFields = hasPermission('users.info_requests.fields');
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const [kind, setKind] = useState<'' | InfoKind>((params.get('kind') as InfoKind) || '');
  const [status, setStatus] = useState<StatusFilter>('');
  const [limit, setLimit] = useState(Number(params.get('limit')) || 25);
  const [offset, setOffset] = useState(0);
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [openId, setOpenId] = useState<string | null>(canManage ? params.get('request') : null);
  const [maskedRow, setMaskedRow] = useState<InfoRequestRow | null>(null);
  const [picking, setPicking] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [creatingFor, setCreatingFor] = useState<PickRow | null>(null);
  const debouncedSearch = useDebouncedValue(search);

  const query = useAsync<InfoListResult>(
    () =>
      listInfoRequests({
        kind: kind || null,
        status: status || null,
        search: debouncedSearch || null,
        limit,
        offset,
      }),
    [kind, status, debouncedSearch, limit, offset],
  );

  function updateParam(key: string, value: string | null) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  function setFilters(next: { kind?: '' | InfoKind; status?: StatusFilter; search?: string }) {
    if (next.kind !== undefined) setKind(next.kind);
    if (next.status !== undefined) setStatus(next.status);
    if (next.search !== undefined) setSearch(next.search);
    setOffset(0);
  }

  function reset() {
    setFilters({ kind: '', status: '', search: '' });
    setOnlyOverdue(false);
    setLimit(25);
    updateParam('limit', null);
    updateParam('request', null);
  }

  function exportListPdf() {
    if (!query.data) return;
    const doc = infoRequestListPdfDoc(query.data, me?.username ?? '—', {
      kind: kind || null,
      status: status || null,
      search: debouncedSearch.trim() || null,
    });
    void buildFinancePdfBlob(doc)
      .then((blob) => {
        downloadBlob(blob, reportFilename(doc, 'pdf'));
        logFinanceAction('download_report', 'admin_info_requests', null, {
          scope: 'list',
          rows: query.data?.rows.length ?? 0,
        });
      })
      .catch((err) => window.alert(friendlyError(err)));
  }

  const rows = query.data?.rows.filter((row) => (onlyOverdue ? row.overdue : true)) ?? [];
  const pendingCount = query.data?.pending_count ?? 0;

  return (
    <>
      <PageHeader
        title="Kimlik / Banka Talepleri"
        subtitle="Yöneticinin kullanıcıdan talep ettiği kimlik ve banka bilgilerinin kuyruğu. Liste maskelidir; ham değer tekil pencerede açılır."
        actions={
          <div className="row gap wrap">
            {canFields && (
              <button className="btn subtle" onClick={() => setCatalogOpen(true)}>
                <Icon name="list" size={15} /> Alan kataloğu
              </button>
            )}
            <button className="btn subtle" onClick={exportListPdf} disabled={!query.data?.rows.length}>
              <Icon name="print" size={15} /> Liste PDF
            </button>
            <button className="btn subtle" onClick={query.reload} disabled={query.loading}>
              Yenile
            </button>
            {canManage && canPick && (
              <button className="btn primary" onClick={() => setPicking(true)}>
                <Icon name="plus" size={15} /> Yeni talep
              </button>
            )}
          </div>
        }
      />

      <div className="stats-grid">
        <Stat label="Bekleyen talep" value={pendingCount} tone={pendingCount ? 'warning' : 'default'} hint="Kullanıcıdan yanıt beklenen" />
        <Stat label="Toplam (filtre)" value={query.data?.total_count ?? 0} hint="Sayfalanan kayıt" />
        <Stat
          label="Süresi dolan"
          value={rows.filter((row) => row.overdue).length}
          tone={rows.some((row) => row.overdue) ? 'danger' : 'default'}
          hint="Bu sayfadaki kayıtlar"
        />
        <Stat
          label="Bu sayfada gönderilen"
          value={rows.filter((row) => row.submission).length}
          hint="İnceleme bekleyen beyanlar"
          tone="accent"
        />
      </div>

      <Card
        title="Talepler"
        subtitle="Son tarih geçen talepler kırmızı rozetle işaretlenir."
        actions={
          <div className="row gap wrap">
            <Segmented<'' | InfoKind>
              ariaLabel="Tür"
              value={kind}
              onChange={(next) => {
                setFilters({ kind: next });
                updateParam('kind', next || null);
              }}
              options={[
                { id: '', label: 'Tümü' },
                { id: 'identity', label: KIND_LABELS.identity },
                { id: 'bank', label: KIND_LABELS.bank },
              ]}
            />
            <select
              className="input narrow"
              value={status}
              onChange={(event) => {
                const next = event.target.value as StatusFilter;
                setFilters({ status: next });
                updateParam('status', next || null);
              }}
            >
              <option value="">Tüm durumlar</option>
              {STATUS_ORDER.map((option) => (
                <option key={option} value={option}>
                  {STATUS_LABELS[option].label}
                </option>
              ))}
            </select>
            <select
              className="input narrow"
              value={limit}
              onChange={(event) => {
                const next = Number(event.target.value);
                setLimit(next);
                setOffset(0);
                updateParam('limit', String(next));
              }}
            >
              {LIMIT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option} / sayfa
                </option>
              ))}
            </select>
          </div>
        }
      >
        <div className="toolbar">
          <label className="search-box">
            <Icon name="search" size={16} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
                updateParam('search', event.target.value.trim() || null);
              }}
              placeholder="Kullanıcı adı veya ad soyada göre ara"
            />
            {search && (
              <button className="icon-btn sm" aria-label="Aramayı temizle" onClick={() => setFilters({ search: '' })}>
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <Chip active={onlyOverdue} onClick={() => setOnlyOverdue((value) => !value)}>
            Süresi dolanlar
          </Chip>
          {(search || kind || status || onlyOverdue || offset) && (
            <button className="link-button" onClick={reset}>
              Filtreleri temizle
            </button>
          )}
        </div>

        {!canManage && (
          <Note tone="info">
            Görüntüleme yetkisiyle çalışıyorsun: beyan değerleri maskeli gelir, kabul/red/iptal
            düğmeleri açılmaz.
          </Note>
        )}

        {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
        {query.loading && !query.data && <Loading label="Talepler yükleniyor…" />}

        {query.data && (
          <InfoRequestTable
            rows={rows}
            showUser
            onOpen={(row: InfoRequestRow) => {
              if (!canManage) {
                setMaskedRow(row);
                return;
              }
              setOpenId(row.id);
              updateParam('request', row.id);
            }}
            emptyHint={
              canManage
                ? 'Yeni bir talep açmak için “Yeni talep” düğmesini kullan.'
                : 'Bu filtrelerle eşleşen talep yok.'
            }
          />
        )}

        {query.data && query.data.total_count > limit && (
          <Pager
            total={query.data.total_count}
            limit={limit}
            offset={offset}
            onChange={(next) => {
              setOffset(next);
              setOpenId(null);
              updateParam('request', null);
            }}
          />
        )}
      </Card>

      <div className="card">
        <div className="card-body">
          <p className="muted">
            Talep açmanın en kısa yolu kullanıcı detayı:{' '}
            <Link to="/users">Kullanıcılar</Link> → kullanıcı → “Kimlik / Banka Talepleri” kartı.
            Kullanıcıya bildirim ve uygulama içi form oradan düşer.
          </p>
          <p className="muted">
            Banka bilgisi talep edilen kullanıcılardan belge istenmez; kimlik talebinde KYC
            belgesi de zorunlu tutulabilir. Beyan kaydı değiştirilemez.
          </p>
          <Badge tone="gray">users.info_requests.view</Badge>{' '}
          <Badge tone="gray">users.info_requests.manage</Badge>{' '}
          <Badge tone="gray">users.info_requests.fields</Badge>
          <p className="muted">
            Talebi iptal etmek yerine <strong>“Eksik bilgi iste”</strong> ile yeniden aç:
            kullanıcının gönderdiği değerler korunur, form dolu açılır ve yalnız eksik ya da yeni
            istenen alanlar yeniden yollanır. İstenen alanlar ve sekmeler{' '}
            <strong>Alan kataloğu</strong> penceresinden canlı düzenlenir.
          </p>
        </div>
      </div>

      {picking && (
        <UserPickerModal
          onClose={() => setPicking(false)}
          onPick={(user) => {
            setPicking(false);
            setCreatingFor(user);
          }}
        />
      )}
      {creatingFor && (
        <CreateInfoRequestModal
          userId={creatingFor.id}
          username={creatingFor.username}
          onClose={() => setCreatingFor(null)}
          onCreated={(row) => {
            query.reload();
            setOpenId(row.id);
          }}
        />
      )}
      {openId && (
        <InfoRequestDetailModal
          requestId={openId}
          onClose={() => {
            setOpenId(null);
            updateParam('request', null);
          }}
          onChanged={() => query.reload()}
        />
      )}
      {maskedRow && <InfoRequestMaskedModal row={maskedRow} onClose={() => setMaskedRow(null)} />}
      {catalogOpen && <InfoFieldCatalogModal onClose={() => setCatalogOpen(false)} />}
    </>
  );
}
