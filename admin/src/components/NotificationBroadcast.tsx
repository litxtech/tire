import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  Modal,
  Pager,
  Stat,
  Tabs,
} from './ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatDateTime, formatNumber, relativeTime } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import { supabase } from '../lib/supabase';

/**
 * Sigo Hesabı > Bildirimler > Toplu Bildirim.
 *
 * @sigo hesabının bildirim kutusundan tüm / kadın / erkek kitlesine başlık,
 * açıklama, isteğe bağlı bağlantı ve isteğe bağlı görselle bildirim gönderir.
 * Her alıcıya notifications (kind='system', kaynak 'broadcast') satırı ve
 * cihazı olanlara push_queue satırı yazılır. Okuyanlar read_at üzerinden
 * raporlanır (backend: 20270522000000_notification_broadcast.sql).
 */

type Audience = 'all' | 'female' | 'male';

interface AudienceCounts {
  all: number;
  female: number;
  male: number;
}

interface BroadcastRow {
  id: string;
  title: string;
  body: string;
  link: string | null;
  image_url: string | null;
  audience: Audience;
  recipient_count: number;
  push_count: number;
  created_at: string;
  created_by: string | null;
  created_by_username: string | null;
  total_recipients: number;
  read_count: number;
}

interface BroadcastList {
  total: number;
  limit: number;
  offset: number;
  rows: BroadcastRow[];
}

interface SendResult {
  id: string;
  audience: Audience;
  sent: number;
  pushed: number;
  targets: number;
}

interface ReaderRow {
  user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  gender: string | null;
  read_at: string | null;
  created_at: string;
}

interface ReadersResponse {
  total: number;
  read_count: number;
  unread_count: number;
  limit: number;
  offset: number;
  rows: ReaderRow[];
}

const AUDIENCE_LABEL: Record<Audience, string> = {
  all: 'Tümü',
  female: 'Kadın',
  male: 'Erkek',
};

const AUDIENCE_TONE: Record<Audience, 'blue' | 'violet' | 'slate'> = {
  all: 'blue',
  female: 'violet',
  male: 'slate',
};

const GENDER_LABEL: Record<string, string> = {
  female: 'Kadın',
  male: 'Erkek',
  other: 'Diğer',
  prefer_not_to_say: 'Belirtmek istemiyor',
  bisexual: 'Biseksüel',
  lesbian: 'Lezbiyen',
  gay: 'Gay',
  trans_woman: 'Trans kadın',
  trans_man: 'Trans erkek',
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PAGE_SIZE = 20;
const READER_PAGE = 25;

function personName(row: {
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}): string {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim() || row.username || '—';
}

function validLink(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  return /^https?:\/\/\S+$/i.test(value);
}

function ReadersModal({
  broadcast,
  onClose,
}: {
  broadcast: BroadcastRow;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'read' | 'unread'>('all');
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search.trim());
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    setOffset(0);
  }, [filter, searchDebounced]);

  const readers = useAsync<ReadersResponse>(
    () =>
      rpc<ReadersResponse>('admin_notification_broadcast_readers', {
        p_broadcast_id: broadcast.id,
        p_filter: filter,
        p_search: searchDebounced || null,
        p_limit: READER_PAGE,
        p_offset: offset,
      }),
    [broadcast.id, filter, searchDebounced, offset],
  );

  const data = readers.data;
  const rows = data?.rows ?? [];

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={broadcast.title}
      subtitle={
        data
          ? `${formatNumber(data.read_count)} okudu · ${formatNumber(data.unread_count)} okunmadı · ${formatNumber(broadcast.push_count)} cihaza push`
          : 'Okuyanlar yükleniyor…'
      }
    >
      <div
        style={{
          display: 'flex',
          gap: 14,
          alignItems: 'flex-start',
          padding: 12,
          borderRadius: 12,
          background: 'var(--surface-2, #f6f7f9)',
          marginBottom: 12,
        }}
      >
        {broadcast.image_url ? (
          <img
            src={broadcast.image_url}
            alt=""
            style={{
              width: 56,
              height: 72,
              objectFit: 'cover',
              borderRadius: 10,
              flexShrink: 0,
              border: '1px solid var(--border, #e5e7eb)',
              background: '#fff',
            }}
          />
        ) : null}
        <div style={{ minWidth: 0 }}>
          <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{broadcast.body}</div>
          {broadcast.link ? (
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
              Bağlantı: <code>{broadcast.link}</code>
            </div>
          ) : null}
        </div>
      </div>

      <div className="row gap" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
        {(
          [
            { value: 'all' as const, label: `Tümü (${formatNumber(broadcast.total_recipients)})` },
            { value: 'read' as const, label: `Okuyanlar (${formatNumber(data?.read_count ?? 0)})` },
            { value: 'unread' as const, label: `Okumayanlar (${formatNumber(data?.unread_count ?? 0)})` },
          ]
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            className={`btn small ${filter === option.value ? 'primary' : ''}`}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      <div className="toolbar" style={{ marginBottom: 10 }}>
        <input
          className="input"
          style={{ maxWidth: 340 }}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Kullanıcı adı, ad veya soyad ara…"
          aria-label="Alıcılarda ara"
        />
        {search ? (
          <button
            className="btn tiny subtle"
            type="button"
            onClick={() => setSearch('')}
          >
            Temizle
          </button>
        ) : null}
      </div>

      {readers.loading && rows.length === 0 && <Loading label="Alıcılar yükleniyor…" />}
      {readers.error && <ErrorBox error={readers.error} onRetry={readers.reload} />}
      {!readers.loading && !readers.error && rows.length === 0 && (
        <Empty
          title={
            filter === 'read'
              ? 'Bu bildirimi henüz okuyan yok'
              : filter === 'unread'
                ? 'Okumayan kalmadı'
                : 'Kayıt bulunamadı'
          }
          hint={searchDebounced ? 'Aramayla eşleşen hesap yok.' : undefined}
        />
      )}

      {rows.length > 0 && data && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Hesap</th>
                <th>Cinsiyet</th>
                <th>Gönderim</th>
                <th>Okuma</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.user_id}>
                  <td>
                    <div className="row gap">
                      {row.avatar_url ? (
                        <img
                          src={row.avatar_url}
                          alt=""
                          style={{ width: 28, height: 28, borderRadius: 14, objectFit: 'cover' }}
                        />
                      ) : (
                        <span className="avatar" style={{ width: 28, height: 28, fontSize: 12 }}>
                          {personName(row).slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <div>
                        <Link className="strong-link" to={`/users/${row.user_id}`}>
                          {personName(row)}
                        </Link>
                        <div className="muted">@{row.username ?? '—'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="muted">
                    {row.gender ? GENDER_LABEL[row.gender] ?? row.gender : '—'}
                  </td>
                  <td className="muted">{formatDateTime(row.created_at)}</td>
                  <td>
                    {row.read_at ? (
                      <>
                        {formatDateTime(row.read_at)}
                        <div className="muted small">{relativeTime(row.read_at)}</div>
                      </>
                    ) : (
                      <Badge tone="amber">Okunmadı</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <Pager
            total={data.total}
            limit={READER_PAGE}
            offset={offset}
            onChange={setOffset}
          />
        </div>
      )}
    </Modal>
  );
}

export function NotificationBroadcast() {
  const { hasPermission } = useAuth();
  const canSend =
    hasPermission('official_messages.send') || hasPermission('notifications.manage');

  const audiences = useAsync<AudienceCounts>(
    () => rpc<AudienceCounts>('admin_notification_broadcast_audiences'),
    [],
  );

  const [audience, setAudience] = useState<Audience>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [offset, setOffset] = useState(0);
  const history = useAsync<BroadcastList>(
    () => rpc<BroadcastList>('admin_notification_broadcasts', { p_limit: PAGE_SIZE, p_offset: offset }),
    [offset],
  );
  const [detail, setDetail] = useState<BroadcastRow | null>(null);

  const counts = audiences.data;
  const linkTrimmed = link.trim();
  const linkValid = !linkTrimmed || validLink(linkTrimmed);
  const titleTrimmed = title.trim();
  const bodyTrimmed = body.trim();
  const targetCount = counts ? counts[audience] : 0;
  const valid = titleTrimmed.length >= 1 && bodyTrimmed.length >= 1 && linkValid;

  async function onPickImage(file: File | null) {
    if (!file) return;
    setError(null);
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Yalnızca JPEG, PNG veya WebP görseli yüklenebilir.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Görsel çok büyük. Sınır 5 MB.');
      return;
    }
    setUploading(true);
    try {
      const extension = file.name.split('.').pop()?.toLowerCase() || 'png';
      const path = `broadcast-${Date.now()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from('notification-media')
        .upload(path, file, { contentType: file.type || 'image/png', upsert: false });
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('notification-media').getPublicUrl(path);
      setImageUrl(data.publicUrl);
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function send() {
    if (!valid || sending) return;
    const ok = window.confirm(
      `“${titleTrimmed}” bildirimi ${AUDIENCE_LABEL[audience]} kitlesine (${formatNumber(
        targetCount,
      )} kişi) gönderilecek. Gönderim geri alınamaz. Devam edilsin mi?`,
    );
    if (!ok) return;
    setSending(true);
    setError(null);
    setNotice(null);
    try {
      const result = await rpc<SendResult>('admin_notification_broadcast_send', {
        p_title: titleTrimmed,
        p_body: bodyTrimmed,
        p_audience: audience,
        p_link: linkTrimmed || null,
        p_image_url: imageUrl,
      });
      setNotice(
        `Bildirim gönderildi: ${formatNumber(result.sent)} kişiye bildirim düştü, ${formatNumber(
          result.pushed,
        )} cihaza push kuyruğa eklendi.`,
      );
      setTitle('');
      setBody('');
      setLink('');
      setImageUrl(null);
      setOffset(0);
      history.reload();
      audiences.reload();
    } catch (caught) {
      setError(friendlyError(caught));
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <Card
        title="Toplu bildirim"
        subtitle="@sigo hesabının bildirimlerinden tüm / kadın / erkek kullanıcılara duyuru gönder."
      >
        {!canSend ? (
          <InfoBanner title="Salt okunur" tone="info">
            Toplu bildirim göndermek için <code>official_messages.send</code> veya{' '}
            <code>notifications.manage</code> yetkisi gerekir.
          </InfoBanner>
        ) : (
          <>
            <div className="stats-grid">
              <Stat
                label="Tüm kullanıcılar"
                value={counts ? formatNumber(counts.all) : '…'}
                hint="Etkin, yönetici olmayan hesaplar"
                tone={audience === 'all' ? 'accent' : 'default'}
              />
              <Stat
                label="Kadınlar"
                value={counts ? formatNumber(counts.female) : '…'}
                hint="Cinsiyeti kadın olan hesaplar"
                tone={audience === 'female' ? 'accent' : 'default'}
              />
              <Stat
                label="Erkekler"
                value={counts ? formatNumber(counts.male) : '…'}
                hint="Cinsiyeti erkek olan hesaplar"
                tone={audience === 'male' ? 'accent' : 'default'}
              />
            </div>
            {audiences.error && <ErrorBox error={audiences.error} onRetry={audiences.reload} />}

            <div style={{ marginTop: 12 }}>
              <Tabs<Audience>
                tabs={[
                  { id: 'all', label: 'Tümü', count: counts?.all },
                  { id: 'female', label: 'Kadın', count: counts?.female },
                  { id: 'male', label: 'Erkek', count: counts?.male },
                ]}
                active={audience}
                onChange={setAudience}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gap: 12,
                gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
                marginTop: 12,
                alignItems: 'start',
              }}
            >
              <div style={{ display: 'grid', gap: 12 }}>
                <Field
                  label="Başlık"
                  required
                  hint={`${title.length} / 100 karakter`}
                >
                  <input
                    value={title}
                    maxLength={100}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="örn. Yılbaşı etkinliği başladı"
                  />
                </Field>

                <Field
                  label="Açıklama"
                  required
                  hint={`${body.length} / 1000 karakter`}
                >
                  <textarea
                    rows={5}
                    maxLength={1000}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="Kullanıcının bildirim kutusunda ve push bildiriminde görünecek metin…"
                  />
                </Field>

                <Field
                  label="Bağlantı"
                  hint="İsteğe bağlı. Uygulama içi yol (/wallet, /invite gibi) veya https:// ile başlayan adres."
                >
                  <input
                    value={link}
                    maxLength={500}
                    onChange={(event) => setLink(event.target.value)}
                    placeholder="/wallet veya https://sigochat.com/…"
                  />
                </Field>
                {!linkValid && (
                  <div className="alert error">
                    Bağlantı “/” ile uygulama içi yol ya da http(s):// ile tam adres olmalı.
                  </div>
                )}

                <Field
                  label="Görsel"
                  hint="İsteğe bağlı. PNG, JPEG veya WebP, en fazla 5 MB. Bildirimde küçük görünür; tıklayınca tam ekran açılır."
                >
                  <div className="row gap" style={{ flexWrap: 'wrap', alignItems: 'center' }}>
                    <input
                      ref={fileRef}
                      type="file"
                      accept={IMAGE_TYPES.join(',')}
                      disabled={uploading}
                      onChange={(event) => void onPickImage(event.target.files?.[0] ?? null)}
                    />
                    {uploading && <span className="muted">Yükleniyor…</span>}
                    {imageUrl && (
                      <>
                        <img
                          src={imageUrl}
                          alt="Bildirim görseli"
                          style={{
                            width: 44,
                            height: 56,
                            objectFit: 'cover',
                            borderRadius: 8,
                            border: '1px solid var(--border, #e5e7eb)',
                            background: '#fff',
                          }}
                        />
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => setImageUrl(null)}
                        >
                          Görseli kaldır
                        </button>
                      </>
                    )}
                  </div>
                </Field>
              </div>

              {/* Küçük bildirim önizlemesi: uygulamadaki satırın aynısı */}
              <div
                style={{
                  border: '1px solid var(--border, #e5e7eb)',
                  borderRadius: 14,
                  padding: 14,
                  background: '#fff',
                }}
              >
                <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
                  Uygulamadaki görünüm (önizleme)
                </div>
                <div className="row gap" style={{ alignItems: 'flex-start' }}>
                  <span
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 21,
                      background: 'linear-gradient(135deg,#FF4FA0,#C6005C)',
                      color: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: 18,
                      flexShrink: 0,
                    }}
                  >
                    S
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>
                      {titleTrimmed || 'Bildirim başlığı'}
                    </div>
                    <div
                      className="muted"
                      style={{ whiteSpace: 'pre-wrap', lineHeight: 1.45, marginTop: 2 }}
                    >
                      {bodyTrimmed || 'Bildirim açıklaması burada görünür.'}
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                      @sigo · şimdi
                    </div>
                  </div>
                  {imageUrl ? (
                    <img
                      src={imageUrl}
                      alt=""
                      style={{
                        width: 48,
                        height: 60,
                        objectFit: 'cover',
                        borderRadius: 8,
                        flexShrink: 0,
                        border: '1px solid var(--border, #e5e7eb)',
                      }}
                    />
                  ) : null}
                </div>
              </div>
            </div>

            {error && <div className="alert error">{error}</div>}
            {notice && <div className="alert success">{notice}</div>}

            <div
              className="row gap"
              style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}
            >
              <span className="muted">
                {AUDIENCE_LABEL[audience]} kitlesi · {counts ? formatNumber(targetCount) : '…'} kişi
              </span>
              <button
                className="btn primary"
                type="button"
                disabled={!valid || sending || uploading || targetCount === 0}
                onClick={() => void send()}
              >
                {sending ? 'Gönderiliyor…' : 'Bildirimi gönder'}
              </button>
            </div>
          </>
        )}
      </Card>

      <Card
        title="Gönderilen bildirimler"
        subtitle="Son gönderimler; okuyan ve okumayan hesapları görebilirsin."
        padded={false}
        actions={
          <button className="btn small" type="button" onClick={() => history.reload()}>
            Yenile
          </button>
        }
      >
        <div style={{ padding: '0 16px 16px' }}>
          {history.loading && !history.data && <Loading label="Geçmiş yükleniyor…" />}
          {history.error && <ErrorBox error={history.error} onRetry={history.reload} />}
          {history.data && history.data.rows.length === 0 && !history.loading && (
            <Empty
              title="Henüz toplu bildirim gönderilmedi"
              hint="Yukarıdan ilk bildirimini yazıp gönder."
            />
          )}
          {history.data && history.data.rows.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Bildirim</th>
                    <th>Kitle</th>
                    <th>Ulaşan</th>
                    <th>Push</th>
                    <th>Okuma</th>
                    <th>Gönderen</th>
                    <th>Tarih</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {history.data.rows.map((row) => {
                    const total = row.total_recipients || row.recipient_count;
                    const readCount = row.read_count;
                    const pct = total > 0 ? Math.round((readCount / total) * 100) : 0;
                    return (
                      <tr key={row.id}>
                        <td>
                          <div className="row gap" style={{ alignItems: 'flex-start' }}>
                            {row.image_url ? (
                              <img
                                src={row.image_url}
                                alt=""
                                style={{
                                  width: 34,
                                  height: 44,
                                  objectFit: 'cover',
                                  borderRadius: 6,
                                  border: '1px solid var(--border, #e5e7eb)',
                                  flexShrink: 0,
                                }}
                              />
                            ) : null}
                            <div style={{ maxWidth: 300 }}>
                              <strong>{row.title}</strong>
                              <div className="muted">
                                {row.body.length > 70 ? `${row.body.slice(0, 70)}…` : row.body}
                              </div>
                              {row.link ? (
                                <div className="muted" style={{ fontSize: 11 }}>
                                  🔗 {row.link.length > 44 ? `${row.link.slice(0, 44)}…` : row.link}
                                </div>
                              ) : null}
                            </div>
                          </div>
                        </td>
                        <td>
                          <Badge tone={AUDIENCE_TONE[row.audience] ?? 'gray'}>
                            {AUDIENCE_LABEL[row.audience] ?? row.audience}
                          </Badge>
                        </td>
                        <td className="muted">{formatNumber(row.recipient_count)}</td>
                        <td className="muted">{formatNumber(row.push_count)}</td>
                        <td>
                          <button
                            className="btn tiny"
                            type="button"
                            title="Okuyan ve okumayan hesapları listele"
                            onClick={() => setDetail(row)}
                          >
                            <strong>{formatNumber(readCount)}</strong> okudu
                          </button>
                          <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                            {formatNumber(total)} alıcı · %{pct}
                          </div>
                        </td>
                        <td className="muted">@{row.created_by_username ?? '—'}</td>
                        <td className="muted" title={formatDateTime(row.created_at)}>
                          {relativeTime(row.created_at)}
                        </td>
                        <td>
                          <button
                            className="btn small"
                            type="button"
                            onClick={() => setDetail(row)}
                          >
                            Okuyanlar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Pager
                total={history.data.total}
                limit={PAGE_SIZE}
                offset={offset}
                onChange={setOffset}
              />
            </div>
          )}
        </div>
      </Card>

      {detail && <ReadersModal broadcast={detail} onClose={() => setDetail(null)} />}
    </>
  );
}
