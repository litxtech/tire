import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  Loading,
  PageHeader,
  Stat,
  Tabs,
} from '../components/ui';
import { useAsync, useDebouncedValue, useTabParam } from '../lib/hooks';
import { formatDateTime, formatNumber } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import { NotificationBroadcast } from '../components/NotificationBroadcast';
import { OfficialBroadcast } from '../components/OfficialBroadcast';

interface OfficialAccount {
  kind: string;
  user_id: string;
  display_name: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  discoverable: boolean | null;
  language: string | null;
  status: string | null;
  created_at: string | null;
}

interface WelcomeTemplate {
  locale: string;
  title: string;
  body: string;
}

interface RecentMessage {
  log_id: string;
  target_user_id: string;
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  kind: 'welcome' | 'manual';
  template: string | null;
  body_preview: string;
  sent_at: string;
}

interface OfficialPanel {
  account: OfficialAccount;
  stats: {
    welcome_sent: number;
    manual_sent: number;
    sent_today: number;
    template_count: number;
  };
  templates: WelcomeTemplate[];
  recent: RecentMessage[];
}

interface Target {
  user_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  status: string;
  language: string | null;
  last_welcome_at: string | null;
  last_manual_at: string | null;
}

const STATUS: Record<string, { label: string; tone: 'green' | 'amber' | 'red' }> = {
  active: { label: 'Etkin', tone: 'green' },
  restricted: { label: 'Kısıtlı', tone: 'amber' },
  suspended: { label: 'Askıda', tone: 'red' },
};

function fullName(row: { first_name: string | null; last_name: string | null }): string {
  return [row.first_name, row.last_name].filter(Boolean).join(' ').trim();
}

function AvatarCell({
  username,
  avatarUrl,
  firstName,
  lastName,
}: {
  username: string | null;
  avatarUrl: string | null;
  firstName: string | null;
  lastName: string | null;
}) {
  const name = fullName({ first_name: firstName, last_name: lastName });
  return (
    <div className="row gap">
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt=""
          style={{ width: 30, height: 30, borderRadius: 15, objectFit: 'cover' }}
        />
      ) : (
        <span className="avatar" style={{ width: 30, height: 30, fontSize: 12 }}>
          {(name || username || '?').slice(0, 1).toUpperCase()}
        </span>
      )}
      <div>
        {name && <strong>{name}</strong>}
        <div className="muted">@{username ?? '—'}</div>
      </div>
    </div>
  );
}

/**
 * Eski derin bağlantılar (@sigo gelen kutusu) /support adresine düşer; orada
 * "Destek artık uygulamada" sayfası açılır. Bu sayfada yalnızca resmî hesap
 * bilgileri ve toplu mesaj gönderimi kaldı.
 */
export function Official() {
  const [params] = useSearchParams();
  const conversation = params.get('conversation');

  if (conversation) {
    return <Navigate to={`/support?conversation=${encodeURIComponent(conversation)}`} replace />;
  }

  return <OfficialContent />;
}

function OfficialContent() {
  const { hasPermission } = useAuth();
  const canSend = hasPermission('official_messages.send');
  const [tab, setTab] = useTabParam<'broadcast' | 'message' | 'account'>(
    ['broadcast', 'message', 'account'],
    'broadcast',
  );

  const panel = useAsync<OfficialPanel>(() => rpc('admin_official_account'), []);
  const [search, setSearch] = useState('');
  const searchDebounced = useDebouncedValue(search.trim());
  const [selected, setSelected] = useState<Target | null>(null);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [templateLocale, setTemplateLocale] = useState('tr');

  const targets = useAsync<Target[]>(
    () =>
      searchDebounced.length >= 2
        ? rpc('admin_official_targets', { p_search: searchDebounced, p_limit: 10 })
        : Promise.resolve([]),
    [searchDebounced],
  );

  const template =
    panel.data?.templates.find((item) => item.locale === templateLocale) ??
    panel.data?.templates.find((item) => item.locale === 'en') ??
    null;

  const send = async () => {
    if (!selected || !body.trim() || sending) return;
    setSending(true);
    setSendError(null);
    setNotice(null);
    try {
      const result = await rpc<{ target_username: string }>('admin_send_official_message', {
        p_target_user_id: selected.user_id,
        p_body: body.trim(),
      });
      setNotice(`Mesaj @${result.target_username} kullanıcısına gönderildi.`);
      setBody('');
      panel.reload();
    } catch (err) {
      setSendError(friendlyError(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Sigo Hesabı"
        subtitle={
          <>
            Yeni kayıtlara karşılama mesajı gönderen resmî hesap. Kullanıcıların @sigo yazdığı
            sohbetler uygulamadaki Mesajlar &gt; Destek kutusunda açılır ve yanıtlanır.
          </>
        }
      />

      <Tabs<'broadcast' | 'message' | 'account'>
        tabs={[
          { id: 'broadcast', label: 'Toplu Bildirim' },
          { id: 'message', label: 'Toplu Mesaj' },
          { id: 'account', label: 'Hesap' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'broadcast' && <NotificationBroadcast />}
      {tab === 'message' && <OfficialBroadcast />}

      {tab === 'account' && panel.error && <ErrorBox error={panel.error} onRetry={panel.reload} />}
      {tab === 'account' && panel.loading && !panel.data && <Loading />}

      {tab === 'account' && panel.data && (
        <>
          <div className="stats-grid">
            <Stat
              label="Karşılama gönderimi"
              value={formatNumber(panel.data.stats.welcome_sent)}
              hint="Otomatik, hesap dilinde"
              tone="accent"
            />
            <Stat
              label="Manuel mesaj"
              value={formatNumber(panel.data.stats.manual_sent)}
              hint="Yöneticiler tarafından"
            />
            <Stat
              label="Bugün gönderilen"
              value={formatNumber(panel.data.stats.sent_today)}
              hint="Karşılama + manuel"
            />
            <Stat
              label="Dil şablonu"
              value={formatNumber(panel.data.stats.template_count)}
              hint="17 dilde hazır metin"
            />
          </div>

          <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))' }}>
            <Card title="Resmî profil" subtitle="Uygulamada kullanıcıların gördüğü hesap.">
              <div className="row gap" style={{ alignItems: 'flex-start', gap: 16 }}>
                {panel.data.account.avatar_url ? (
                  <img
                    src={panel.data.account.avatar_url}
                    alt=""
                    style={{ width: 72, height: 72, borderRadius: 20, objectFit: 'cover' }}
                  />
                ) : (
                  <span className="avatar large">S</span>
                )}
                <div style={{ display: 'grid', gap: 6 }}>
                  <div className="row gap" style={{ alignItems: 'center' }}>
                    <strong style={{ fontSize: 18 }}>
                      {fullName(panel.data.account) || panel.data.account.display_name}
                    </strong>
                    <Badge tone={STATUS[panel.data.account.status ?? '']?.tone ?? 'gray'}>
                      {STATUS[panel.data.account.status ?? '']?.label ??
                        panel.data.account.status ??
                        '—'}
                    </Badge>
                    <Badge tone="violet">Resmî hesap</Badge>
                  </div>
                  <div className="muted">@{panel.data.account.username ?? '—'}</div>
                  {panel.data.account.bio && <div>{panel.data.account.bio}</div>}
                  <div className="muted">
                    Dil: {(panel.data.account.language ?? '—').toUpperCase()} · Ülke:{' '}
                    {panel.data.account.country_code ?? '—'} · Görünürlük:{' '}
                    {panel.data.account.discoverable ? 'Keşfette açık' : 'Keşfette gizli'}
                  </div>
                  <div className="muted">
                    Kullanıcı ID: <code>{panel.data.account.user_id}</code>
                  </div>
                </div>
              </div>
            </Card>

            <Card
              title="Karşılama şablonu"
              subtitle="Yeni kullanıcıya kendi hesap dilinde gönderilir."
              actions={
                <select
                  value={template?.locale ?? templateLocale}
                  onChange={(event) => setTemplateLocale(event.target.value)}
                >
                  {panel.data.templates.map((item) => (
                    <option key={item.locale} value={item.locale}>
                      {item.locale.toUpperCase()}
                    </option>
                  ))}
                </select>
              }
            >
              {template ? (
                <div style={{ display: 'grid', gap: 10 }}>
                  <strong>{template.title}</strong>
                  <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
                    {template.body}
                  </div>
                  <div className="muted">
                    Kullanıcı dilini sonradan değiştirirse sohbet ekranındaki otomatik çeviri
                    mesajı yeni dile çevirir.
                  </div>
                </div>
              ) : (
                <Empty title="Şablon bulunamadı" hint="official_welcome_templates tablosu boş." />
              )}
            </Card>
          </div>

          <Card
            title="Manuel mesaj gönder"
            subtitle="Mesaj, resmî Sigo hesabından normal bir sohbet mesajı olarak gider."
          >
            {!canSend ? (
              <InfoBanner title="Salt okunur" tone="info">
                Mesaj göndermek için <code>official_messages.send</code> yetkisi gerekir.
              </InfoBanner>
            ) : (
              <>
                <div style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
                  <Field
                    label="Alıcı ara"
                    required
                    hint="En az 2 karakter; kullanıcı adı, ad veya soyad."
                  >
                    <input
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setSelected(null);
                      }}
                      placeholder="@kullanıcıadı, ad veya soyad"
                    />
                  </Field>
                  <Field label="Seçilen alıcı" hint="Listeden bir kullanıcı seçin.">
                    <div className="row gap" style={{ minHeight: 40 }}>
                      {selected ? (
                        <>
                          <AvatarCell
                            username={selected.username}
                            avatarUrl={selected.avatar_url}
                            firstName={selected.first_name}
                            lastName={selected.last_name}
                          />
                          <button
                            className="btn small"
                            type="button"
                            onClick={() => setSelected(null)}
                          >
                            Kaldır
                          </button>
                        </>
                      ) : (
                        <span className="muted">Henüz alıcı seçilmedi.</span>
                      )}
                    </div>
                  </Field>
                </div>

                {searchDebounced.length >= 2 && (
                  <div className="table-wrap" style={{ marginTop: 6 }}>
                    {targets.loading ? (
                      <Loading label="Aranıyor…" />
                    ) : targets.error ? (
                      <ErrorBox error={targets.error} onRetry={targets.reload} />
                    ) : (targets.data?.length ?? 0) === 0 ? (
                      <Empty title="Kullanıcı bulunamadı" hint="Farklı bir ad veya kullanıcı adı deneyin." />
                    ) : (
                      <table>
                        <thead>
                          <tr>
                            <th>Kullanıcı</th>
                            <th>Durum</th>
                            <th>Dil</th>
                            <th>Son karşılama</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {targets.data!.map((target) => (
                            <tr key={target.user_id}>
                              <td>
                                <AvatarCell
                                  username={target.username}
                                  avatarUrl={target.avatar_url}
                                  firstName={target.first_name}
                                  lastName={target.last_name}
                                />
                              </td>
                              <td>
                                <Badge tone={STATUS[target.status]?.tone ?? 'gray'}>
                                  {STATUS[target.status]?.label ?? target.status}
                                </Badge>
                              </td>
                              <td>{(target.language ?? '—').toUpperCase()}</td>
                              <td className="muted">
                                {target.last_welcome_at
                                  ? formatDateTime(target.last_welcome_at)
                                  : '—'}
                              </td>
                              <td>
                                <button
                                  className="btn small"
                                  type="button"
                                  disabled={target.status !== 'active'}
                                  onClick={() => {
                                    setSelected(target);
                                    setSearch('');
                                    setNotice(null);
                                    setSendError(null);
                                  }}
                                >
                                  Seç
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}

                <Field
                  label="Mesaj"
                  required
                  hint="1–4000 karakter. Mesaj gönderildiğinde diğer yetkili yöneticiler bilgilendirilir."
                >
                  <textarea
                    rows={6}
                    maxLength={4000}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    placeholder="Kullanıcıya gönderilecek mesajı yazın…"
                  />
                </Field>

                <div className="row gap" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="muted">{body.length} / 4000</span>
                  <button
                    className="btn primary"
                    type="button"
                    disabled={!selected || !body.trim() || sending}
                    onClick={send}
                  >
                    {sending ? 'Gönderiliyor…' : 'Mesajı gönder'}
                  </button>
                </div>

                {sendError && <div className="alert error">{sendError}</div>}
                {notice && <div className="alert success">{notice}</div>}
              </>
            )}
          </Card>

          <Card title="Son gönderimler" subtitle="En yeni 25 kayıt." padded={false}>
            {panel.data.recent.length === 0 ? (
              <Empty title="Henüz gönderim yok" />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Alıcı</th>
                      <th>Tür</th>
                      <th>Önizleme</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {panel.data.recent.map((row) => (
                      <tr key={row.log_id}>
                        <td>
                          <AvatarCell
                            username={row.username}
                            avatarUrl={row.avatar_url}
                            firstName={row.first_name}
                            lastName={row.last_name}
                          />
                        </td>
                        <td>
                          <Badge tone={row.kind === 'welcome' ? 'blue' : 'violet'}>
                            {row.kind === 'welcome' ? 'Karşılama' : 'Manuel'}
                          </Badge>
                        </td>
                        <td className="muted">{row.body_preview || '—'}</td>
                        <td className="muted">{formatDateTime(row.sent_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
