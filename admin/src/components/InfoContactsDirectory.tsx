/**
 * Yönetici iletişim rehberi.
 *
 * Kullanıcıların gönderdiği en güncel WhatsApp numarası ve kripto ödeme adresi
 * tek yerde, rehber kartları halinde toplanır. Kaynak RPC:
 * `admin_info_contact_directory` (`users.info_requests.manage` gerekir; her
 * çağrı denetim kaydına yazılır). WhatsApp kartında değere tıklamak WhatsApp'ı
 * açar; her iki değer de tek dokunuşla kopyalanabilir.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Loading,
  Note,
  Pager,
  Segmented,
  copyToClipboard,
} from './ui';
import { Icon } from './icons';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatDateTime, initials, relativeTime } from '../lib/format';
import { countryLabel } from '../lib/labels';
import {
  STATUS_LABELS,
  contactFullName,
  cryptoPairLabel,
  fetchInfoContactDirectory,
  whatsappWaLink,
  type InfoContactDirectoryResult,
  type InfoContactKind,
  type InfoContactRow,
} from '../lib/infoRequests';

const LIMIT_OPTIONS = [24, 48, 96];

function CopyPill({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'done' | 'fail'>('idle');
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  return (
    <button
      type="button"
      className={`btn tiny info-dir-copy-btn ${state === 'done' ? 'copied' : ''}`}
      title={state === 'done' ? 'Kopyalandı' : state === 'fail' ? 'Kopyalanamadı' : `${label} kopyala`}
      aria-label={`${label} kopyala`}
      onClick={() => {
        void copyToClipboard(value).then((ok) => {
          setState(ok ? 'done' : 'fail');
          if (timer.current) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setState('idle'), 1500);
        });
      }}
    >
      <Icon name={state === 'done' ? 'check' : 'copy'} size={14} />
      {state === 'done' ? 'Kopyalandı' : state === 'fail' ? 'Kopyalanamadı' : 'Kopyala'}
    </button>
  );
}

function ContactCard({
  row,
  focused,
  onOpenRequest,
}: {
  row: InfoContactRow;
  focused: boolean;
  onOpenRequest: (requestId: string) => void;
}) {
  const isWhatsapp = row.kind === 'whatsapp';
  const waLink = isWhatsapp ? whatsappWaLink(row.whatsapp_digits ?? row.value) : null;
  const name = contactFullName(row);
  const meta = [
    row.username ? `@${row.username}` : null,
    row.country_code ? countryLabel(row.country_code) : null,
    row.gender_group === 'female' ? 'Kadın' : row.gender_group === 'male' ? 'Erkek' : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const valueContent = (
    <>
      <span className="info-dir-value-icon">
        <Icon name={isWhatsapp ? 'whatsapp' : 'bitcoin'} size={19} />
      </span>
      <span className="info-dir-value-text mono">{row.value}</span>
      {waLink ? (
        <span className="info-dir-open">
          <Icon name="external" size={14} /> WhatsApp'ta aç
        </span>
      ) : (
        <span className="info-dir-network">{cryptoPairLabel(row.crypto_asset, row.crypto_network)}</span>
      )}
    </>
  );

  return (
    <article
      className={`info-dir-card ${isWhatsapp ? 'whatsapp' : 'crypto'} ${focused ? 'focused' : ''}`}
      data-contact-request={row.request_id}
    >
      <div className="info-dir-head">
        {row.avatar_url ? (
          <img src={row.avatar_url} alt="" className="avatar info-dir-avatar" loading="lazy" />
        ) : (
          <span className="avatar info-dir-avatar placeholder">{initials(name || row.username)}</span>
        )}
        <div className="info-dir-person">
          <strong title={name}>{name}</strong>
          <small>{meta || '—'}</small>
        </div>
        <Badge tone={isWhatsapp ? 'green' : 'violet'}>{isWhatsapp ? 'WhatsApp' : 'Kripto'}</Badge>
      </div>

      {waLink ? (
        <a
          className="info-dir-value whatsapp"
          href={waLink}
          target="_blank"
          rel="noreferrer"
          title="WhatsApp'ta sohbet başlat"
        >
          {valueContent}
        </a>
      ) : (
        <div className="info-dir-value crypto">{valueContent}</div>
      )}

      <div className="info-dir-foot">
        <CopyPill value={row.value} label={isWhatsapp ? 'WhatsApp numarası' : 'Kripto adresi'} />
        <button
          type="button"
          className="btn tiny subtle"
          onClick={() => onOpenRequest(row.request_id)}
          title="Talebin beyan kaydını aç"
        >
          Talep detayı
        </button>
        <Link className="btn tiny subtle" to={`/users/${row.user_id}`}>
          Kullanıcı
        </Link>
        <span className="info-dir-time">
          <Badge tone={row.status === 'accepted' ? 'green' : 'blue'}>
            {STATUS_LABELS[row.status]?.label ?? row.status}
          </Badge>
          <span title={formatDateTime(row.submitted_at)}>{relativeTime(row.submitted_at)}</span>
          <small>· rev. {row.revision}</small>
        </span>
      </div>
    </article>
  );
}

export function InfoContactsDirectory({
  focusRequestId,
  onOpenRequest,
}: {
  focusRequestId?: string | null;
  onOpenRequest: (requestId: string) => void;
}) {
  const [kind, setKind] = useState<'' | InfoContactKind>('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  const [offset, setOffset] = useState(0);
  const debouncedSearch = useDebouncedValue(search);
  const [nonce, setNonce] = useState(0);

  const query = useAsync<InfoContactDirectoryResult>(
    () =>
      fetchInfoContactDirectory({
        kind: kind || null,
        search: debouncedSearch.trim() || null,
        limit,
        offset,
      }),
    [kind, debouncedSearch, limit, offset, nonce],
  );

  const rows = query.data?.rows ?? [];
  const counts = query.data?.counts;
  const total = query.data?.total_count ?? 0;

  const focusedRow = useMemo(
    () => (focusRequestId ? rows.find((row) => row.request_id === focusRequestId) : undefined),
    [rows, focusRequestId],
  );

  useEffect(() => {
    if (!focusRequestId) return;
    const timer = window.setTimeout(() => {
      const el = document.querySelector(`[data-contact-request="${focusRequestId}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusRequestId, query.data]);

  function changeKind(next: '' | InfoContactKind) {
    setKind(next);
    setOffset(0);
  }

  return (
    <>
      <div className="stats-grid">
        <div className="card info-dir-stat">
          <div className="card-body">
            <span className="info-dir-stat-label">Rehberdeki kişi</span>
            <strong>{counts ? counts.all : '…'}</strong>
            <small className="muted">Filtreye uyan en güncel iletişim kaydı</small>
          </div>
        </div>
        <div className="card info-dir-stat whatsapp">
          <div className="card-body">
            <span className="info-dir-stat-label">
              <Icon name="whatsapp" size={15} /> WhatsApp numarası
            </span>
            <strong>{counts ? counts.whatsapp : '…'}</strong>
            <small className="muted">Karta tıkla, WhatsApp açılır</small>
          </div>
        </div>
        <div className="card info-dir-stat crypto">
          <div className="card-body">
            <span className="info-dir-stat-label">
              <Icon name="bitcoin" size={15} /> Kripto ödeme adresi
            </span>
            <strong>{counts ? counts.crypto : '…'}</strong>
            <small className="muted">Adres tek dokunuşla kopyalanır</small>
          </div>
        </div>
      </div>

      <Card
        title="İletişim rehberi"
        subtitle="Kullanıcıların gönderdiği WhatsApp numaraları ve kripto ödeme adresleri. Tıklayınca WhatsApp açılır; değerleri kopyalayabilirsin."
        actions={
          <div className="row gap wrap">
            <Segmented<'' | InfoContactKind>
              ariaLabel="İletişim türü"
              value={kind}
              onChange={changeKind}
              options={[
                { id: '', label: 'Tümü', count: counts?.all },
                { id: 'whatsapp', label: 'WhatsApp', count: counts?.whatsapp },
                { id: 'crypto', label: 'Kripto', count: counts?.crypto },
              ]}
            />
            <select
              className="input narrow"
              value={limit}
              onChange={(event) => {
                setLimit(Number(event.target.value));
                setOffset(0);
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
          <label className="search-box info-dir-search">
            <Icon name="search" size={16} />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setOffset(0);
              }}
              placeholder="Kullanıcı adı, ad, WhatsApp numarası veya kripto adresi ara"
            />
            {search && (
              <button
                type="button"
                className="icon-btn sm"
                aria-label="Aramayı temizle"
                onClick={() => {
                  setSearch('');
                  setOffset(0);
                }}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </label>
          <button
            type="button"
            className="btn subtle"
            onClick={() => setNonce((value) => value + 1)}
            disabled={query.loading}
          >
            <Icon name="refresh" size={15} /> Yenile
          </button>
          {(search || kind || offset > 0) && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setSearch('');
                setKind('');
                setOffset(0);
              }}
            >
              Filtreleri temizle
            </button>
          )}
          <span className="muted" style={{ marginLeft: 'auto' }}>
            {query.data ? `${total} kayıt · ${rows.length} gösteriliyor` : ''}
          </span>
        </div>

        {focusedRow && (
          <Note tone="info">
            Bildirimdeki talep: <strong>{contactFullName(focusedRow)}</strong> ·{' '}
            {focusedRow.kind === 'whatsapp' ? 'WhatsApp numarası' : 'Kripto adresi'} vurgulandı.
          </Note>
        )}

        {query.error && <ErrorBox error={query.error} onRetry={query.reload} />}
        {query.loading && !query.data && <Loading label="Rehber yükleniyor…" />}

        {query.data && rows.length === 0 && (
          <Empty
            title="Rehberde kayıt yok"
            hint={
              search
                ? 'Aramayla eşleşen gönderilmiş numara veya adres yok.'
                : 'Kullanıcılar WhatsApp numarası ya da kripto adresi gönderdiğinde burada listelenir.'
            }
          />
        )}

        {rows.length > 0 && (
          <div className="info-dir-grid">
            {rows.map((row) => (
              <ContactCard
                key={`${row.user_id}:${row.kind}:${row.request_id}`}
                row={row}
                focused={row.request_id === focusRequestId}
                onOpenRequest={onOpenRequest}
              />
            ))}
          </div>
        )}

        {query.data && total > limit && (
          <Pager
            total={total}
            limit={limit}
            offset={offset}
            onChange={(next) => setOffset(next)}
          />
        )}
      </Card>

      <div className="card">
        <div className="card-body">
          <p className="muted">
            Rehberde her kullanıcının yalnızca en güncel <strong>gönderildi</strong> veya{' '}
            <strong>kabul edildi</strong> kaydı görünür; bekleyen, reddedilen ve iptal edilen talepler
            listelenmez. WhatsApp numarası ülke koduyla saklanır; karta tıklamak{' '}
            <code>wa.me</code> üzerinden WhatsApp'ı açar.
          </p>
          <p className="muted">
            Ham değerlere erişim <code>users.info_requests.manage</code> yetkisi ister ve her rehber
            çağrısı denetim kaydına yazılır. Bu ekran kişisel veri içerir: yalnızca yetkili ekiple
            paylaşın.
          </p>
        </div>
      </div>
    </>
  );
}
