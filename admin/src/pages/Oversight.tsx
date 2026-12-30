/**
 * "Platform sahibi denetimde" yönetimi.
 *
 * Sunucu sözleşmesi `supabase/migrations/20270230770000_platform_owner_oversight.sql`:
 *   admin_get_platform_owner_oversight  → durum + sahip + odanın canlı özeti
 *   admin_set_platform_owner_oversight  → sahip seç / değiştir / modu durdur
 *   admin_list_users                    → sahip adayı arama
 *
 * Mod açıkken uygulamanın Keşfet başlığında, kampanya bannerı ile bildirim
 * zili satırının altında sahibin adı ve avatarıyla bir banner çıkar; dokunan
 * kullanıcı "Platform Sahibi Denetimde" soru odasına katılır. Bu sayfa modu
 * açar/kapatır, sahibi değiştirir ve bannerın uygulamadaki hâlini önizler.
 */
import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Icon } from '../components/icons';
import {
  Badge,
  Card,
  CopyText,
  Empty,
  ErrorBox,
  Field,
  InfoBanner,
  KeyValue,
  Loading,
  Note,
  PageHeader,
  ReasonModal,
} from '../components/ui';
import { useAsync, useDebouncedValue } from '../lib/hooks';
import { formatNumber, initials, relativeTime, shortId } from '../lib/format';
import { friendlyError, rpc } from '../lib/rpc';
import type { Paged } from '../lib/types';

interface OwnerPayload {
  id: string;
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  identity_verified?: boolean | null;
  identity_gender?: string | null;
}

interface OversightRoom {
  conversation_id: string;
  title: string | null;
  avatar_url: string | null;
  kind: string | null;
  member_count: number;
  member_limit: number | null;
  created_at: string | null;
  last_message_at: string | null;
  message_preview?: string | null;
  last_message_preview?: string | null;
  archived: boolean;
}

interface OversightAdminPayload {
  enabled: boolean;
  stored_enabled?: boolean;
  owner_user_id?: string | null;
  owner?: OwnerPayload | null;
  conversation_id?: string | null;
  room?: OversightRoom | null;
  started_at?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
}

interface PickUser {
  id: string;
  username: string;
  email?: string | null;
  avatar_url?: string | null;
}

interface PreviewOwner {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  verified: boolean;
}

interface PendingChange {
  enabled: boolean;
  userId: string | null;
  title: string;
  description: string;
  confirmLabel: string;
}

function toPreviewOwner(raw: OwnerPayload | null | undefined): PreviewOwner | null {
  if (!raw || !raw.id) return null;
  return {
    id: raw.id,
    username: raw.username ?? '',
    firstName: raw.first_name ?? null,
    lastName: raw.last_name ?? null,
    avatarUrl: raw.avatar_url ?? null,
    verified: raw.identity_verified === true,
  };
}

function fromPickUser(row: PickUser): PreviewOwner {
  return {
    id: row.id,
    username: row.username,
    firstName: null,
    lastName: null,
    avatarUrl: row.avatar_url ?? null,
    verified: false,
  };
}

function fullNameOf(owner: PreviewOwner): string {
  return [owner.firstName, owner.lastName].filter(Boolean).join(' ').trim();
}

function ownerNameOf(owner: PreviewOwner): string {
  return fullNameOf(owner) || `@${owner.username}`;
}

/**
 * Uygulamadaki `OversightBannerCard` bileşeninin web karşılığı: indigo→mor
 * degrade, altın "Denetimde" rozeti, sahip avatarı, adı ve "Hemen sor" düğmesi.
 */
function BannerPreview({ owner, memberCount }: { owner: PreviewOwner; memberCount: number }) {
  const fullName = fullNameOf(owner);
  const name = ownerNameOf(owner);
  const handle = fullName && owner.username ? `@${owner.username}` : '';
  return (
    <div
      style={{
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 18,
        border: '1px solid rgba(253,224,71,0.38)',
        padding: '12px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        background: 'linear-gradient(135deg, #312E81 0%, #5B21B6 55%, #7C3AED 100%)',
        boxShadow: '0 10px 26px rgba(76,29,149,0.45)',
        color: '#FFFFFF',
        maxWidth: 460,
      }}
    >
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: -46,
          right: -28,
          width: 128,
          height: 128,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(253,224,71,0.95) 0%, rgba(253,224,71,0) 70%)',
          opacity: 0.18,
          pointerEvents: 'none',
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 999,
            background: 'rgba(253,224,71,0.18)',
            border: '1px solid rgba(253,224,71,0.45)',
            color: '#FDE047',
            fontSize: 10.5,
            fontWeight: 900,
            letterSpacing: 0.4,
            textTransform: 'uppercase',
          }}
        >
          <Icon name="shield" size={12} />
          Denetimde
        </span>
        {memberCount > 0 ? (
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.12)',
              color: 'rgba(255,255,255,0.86)',
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            <Icon name="users" size={12} />
            {formatNumber(memberCount)} kişi
          </span>
        ) : null}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span
          style={{
            flexShrink: 0,
            padding: 2.5,
            borderRadius: '50%',
            border: '2px solid rgba(253,224,71,0.9)',
            display: 'inline-flex',
          }}
        >
          {owner.avatarUrl ? (
            <img
              src={owner.avatarUrl}
              alt=""
              loading="lazy"
              style={{
                width: 46,
                height: 46,
                borderRadius: '50%',
                objectFit: 'cover',
                display: 'block',
              }}
            />
          ) : (
            <span
              style={{
                width: 46,
                height: 46,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(255,255,255,0.18)',
                color: '#FFFFFF',
                fontSize: 16,
                fontWeight: 800,
              }}
            >
              {initials(name)}
            </span>
          )}
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              color: 'rgba(255,255,255,0.68)',
            }}
          >
            Platform sahibi denetimde
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 16.5, fontWeight: 900, lineHeight: 1.25 }}>{name}</span>
            {owner.verified ? (
              <span style={{ display: 'inline-flex', color: '#7DD3FC' }} title="Kimliği doğrulandı">
                <Icon name="check" size={14} />
              </span>
            ) : null}
            {handle ? (
              <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)' }}>{handle}</span>
            ) : null}
          </div>
          <p
            style={{
              margin: '2px 0 0',
              fontSize: 12.5,
              lineHeight: 1.4,
              color: 'rgba(255,255,255,0.86)',
            }}
          >
            Endişelerin varsa ya da sormak istediğin bir soru varsa hemen sor.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 14px',
            borderRadius: 999,
            background: '#FFFFFF',
            color: '#3B0764',
            fontSize: 13,
            fontWeight: 900,
          }}
        >
          <Icon name="chat" size={14} />
          Hemen sor
          <Icon name="chevronRight" size={13} />
        </span>
      </div>
    </div>
  );
}

export function Oversight() {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('platform_oversight.manage');
  const state = useAsync<OversightAdminPayload>(
    () => rpc<OversightAdminPayload>('admin_get_platform_owner_oversight'),
    [],
  );

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<PickUser | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [busy, setBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const users = useAsync<Paged<PickUser>>(
    () =>
      debounced.trim().length < 2
        ? Promise.resolve({ rows: [], total: 0, limit: 8, offset: 0 })
        : rpc<Paged<PickUser>>('admin_list_users', {
            p_search: debounced.trim(),
            p_country: null,
            p_status: null,
            p_age_status: null,
            p_email_verified: null,
            p_from: null,
            p_to: null,
            p_limit: 8,
            p_offset: 0,
          }),
    [debounced],
  );

  const payload = state.data;
  const room = payload?.room ?? null;
  const currentOwner = toPreviewOwner(payload?.owner);
  const currentOwnerName = currentOwner ? ownerNameOf(currentOwner) : '—';
  const selectedIsActiveOwner = Boolean(
    selected && payload?.enabled && payload.owner_user_id === selected.id,
  );
  const previewOwner: PreviewOwner | null = selected ? fromPickUser(selected) : currentOwner;
  const previewName = previewOwner ? ownerNameOf(previewOwner) : '';

  function openEnable(row: PickUser) {
    setModalError(null);
    setNotice(null);
    const enabled = Boolean(payload?.enabled);
    setPending({
      enabled: true,
      userId: row.id,
      title: enabled ? 'Platform sahibini değiştir' : 'Denetim modunu başlat',
      description: enabled
        ? `@${row.username} yeni platform sahibi olacak; eski sahip odada normal üye olarak kalır.`
        : `@${row.username} platform sahibi seçilecek ve soru odası açılacak.`,
      confirmLabel: enabled ? 'Sahibi değiştir' : 'Başlat',
    });
  }

  function openDisable() {
    setModalError(null);
    setNotice(null);
    setPending({
      enabled: false,
      userId: payload?.owner_user_id ?? null,
      title: 'Denetim modunu durdur',
      description: 'Banner Keşfet başlığından kalkar; oda, üyeler ve geçmiş korunur.',
      confirmLabel: 'Durdur',
    });
  }

  async function apply(reason: string) {
    if (!pending) return;
    setBusy(true);
    setModalError(null);
    try {
      await rpc('admin_set_platform_owner_oversight', {
        p_user_id: pending.userId,
        p_enabled: pending.enabled,
        p_reason: reason,
      });
      const wasEnabled = pending.enabled;
      setBusy(false);
      setPending(null);
      setSelected(null);
      setSearch('');
      setNotice(
        wasEnabled
          ? 'Denetim modu açıldı; banner artık Keşfet başlığında görünür.'
          : 'Denetim modu durduruldu; banner kaldırıldı, oda korunuyor.',
      );
      state.reload();
    } catch (caught) {
      setBusy(false);
      setModalError(friendlyError(caught));
      state.reload();
    }
  }

  const statusSubtitle = payload
    ? payload.enabled
      ? 'Banner şu an Keşfet başlığında yayında.'
      : payload.stored_enabled
        ? 'Mod açık görünüyor ama oda veya sahip hazır değil.'
        : 'Mod kapalı; Keşfet başlığında banner görünmez.'
    : undefined;

  const previewSubtitle = selected
    ? `@${selected.username} seçiliyken Keşfet başlığında böyle görünür.`
    : 'Uygulamanın Keşfet başlığında böyle görünür.';

  return (
    <>
      <PageHeader
        title="Platform Sahibi Denetimi"
        subtitle="Keşfet bannerı ve canlı soru odası"
        actions={
          <button className="btn subtle" onClick={state.reload} disabled={state.loading}>
            Yenile
          </button>
        }
      />

      <div className="stack">
        {notice ? <InfoBanner title="Kaydedildi">{notice}</InfoBanner> : null}

        {state.loading && !payload ? (
          <Card>
            <Loading label="Denetim durumu yükleniyor…" />
          </Card>
        ) : null}

        {state.error && !payload ? (
          <Card>
            <ErrorBox error={new Error(friendlyError(state.error))} onRetry={state.reload} />
          </Card>
        ) : null}

        {payload ? (
          <>
            <Card
              title="Denetim durumu"
              subtitle={statusSubtitle}
              actions={
                <Badge tone={payload.enabled ? 'green' : 'red'}>
                  {payload.enabled ? 'Yayında' : 'Kapalı'}
                </Badge>
              }
            >
              <KeyValue
                rows={[
                  [
                    'Platform sahibi',
                    currentOwner ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        {currentOwner.avatarUrl ? (
                          <img
                            src={currentOwner.avatarUrl}
                            alt=""
                            loading="lazy"
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              objectFit: 'cover',
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              width: 24,
                              height: 24,
                              borderRadius: '50%',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: 'var(--accent-soft, #efecff)',
                              color: 'var(--accent, #5b45e0)',
                              fontSize: 10,
                              fontWeight: 800,
                            }}
                          >
                            {initials(currentOwnerName)}
                          </span>
                        )}
                        <strong>{currentOwnerName}</strong>
                        {currentOwner.username && fullNameOf(currentOwner) ? (
                          <span className="muted">@{currentOwner.username}</span>
                        ) : null}
                      </span>
                    ) : (
                      <span className="muted">Henüz seçilmedi</span>
                    ),
                  ],
                  [
                    'Soru odası',
                    room ? (
                      room.title || 'Platform Sahibi Denetimde'
                    ) : (
                      <span className="muted">Henüz oluşturulmadı</span>
                    ),
                  ],
                  [
                    'Üye',
                    room
                      ? `${formatNumber(room.member_count)} / ${formatNumber(room.member_limit ?? 0)}`
                      : '—',
                  ],
                  ['Başlangıç', payload.started_at ? relativeTime(payload.started_at) : '—'],
                  ['Son güncelleme', payload.updated_at ? relativeTime(payload.updated_at) : '—'],
                  [
                    'Oda kimliği',
                    room ? <CopyText value={room.conversation_id} /> : '—',
                  ],
                ]}
              />

              {room ? (
                <Note title="Oda özeti" icon="chat">
                  <div style={{ marginTop: 4 }}>
                    {room.last_message_at
                      ? `Son mesaj: ${relativeTime(room.last_message_at)}`
                      : 'Henüz mesaj yok.'}
                    {room.archived ? ' · Oda arşivlenmiş.' : ''}
                    {room.member_limit ? ` · Kapasite ${formatNumber(room.member_limit)}.` : ''}
                  </div>
                </Note>
              ) : null}

              {canManage && payload.enabled ? (
                <div className="row gap" style={{ marginTop: 14 }}>
                  <button className="btn danger" onClick={openDisable}>
                    <Icon name="close" size={15} />
                    Denetimi durdur
                  </button>
                </div>
              ) : null}
            </Card>

            <Card title="Banner önizleme" subtitle={previewSubtitle}>
              {previewOwner ? (
                <BannerPreview owner={previewOwner} memberCount={room?.member_count ?? 0} />
              ) : (
                <Note icon="info">
                  Bannerın görünmesi için önce bir platform sahibi seçip denetim modunu başlatın.
                </Note>
              )}
            </Card>

            {canManage ? (
              <Card
                title="Platform sahibi seç"
                subtitle="Bannerda sahibin adı ve avatarı görünür; dokunan kullanıcı soru odasına katılır."
              >
                <InfoBanner>
                  Oda ilk açılışta “Platform Sahibi Denetimde” adıyla kurulur. Sahip değiştirilince
                  oda aynen kalır; eski sahip normal üye olur ve odada sistem notu düşülür.
                </InfoBanner>

                <div style={{ marginTop: 14 }}>
                  <Field
                    label="Platform sahibi ara"
                    hint="Kullanıcı adı, ad soyad veya e-posta; en az 2 harf."
                  >
                    <input
                      className="input"
                      value={search}
                      onChange={(event) => {
                        setSearch(event.target.value);
                        setSelected(null);
                      }}
                      placeholder="örn. sigooffical veya ada@ornek.com"
                    />
                  </Field>
                </div>

                {users.error ? (
                  <ErrorBox
                    error={new Error(friendlyError(users.error))}
                    onRetry={users.reload}
                  />
                ) : null}
                {users.loading && debounced.trim().length >= 2 ? (
                  <Loading label="Kullanıcılar aranıyor…" />
                ) : null}

                {users.data && users.data.rows.length > 0 ? (
                  <div className="picker-list">
                    {users.data.rows.map((row) => {
                      const active = selected?.id === row.id;
                      return (
                        <button
                          key={row.id}
                          type="button"
                          className="picker-row"
                          style={
                            active
                              ? {
                                  borderColor: 'var(--accent, #5b45e0)',
                                  background: 'var(--accent-soft, #efecff)',
                                }
                              : undefined
                          }
                          onClick={() => {
                            setSelected(row);
                            setNotice(null);
                          }}
                        >
                          {row.avatar_url ? (
                            <img
                              src={row.avatar_url}
                              alt=""
                              className="avatar small"
                              loading="lazy"
                            />
                          ) : (
                            <span className="avatar small placeholder">
                              {initials(row.username)}
                            </span>
                          )}
                          <span>
                            <strong>@{row.username}</strong>
                            <small className="muted">
                              {row.email || <span className="mono">{shortId(row.id)}</span>}
                            </small>
                          </span>
                          {active ? (
                            <Badge tone="violet">Seçili</Badge>
                          ) : (
                            <Icon name="chevronRight" size={16} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {debounced.trim().length >= 2 &&
                !users.loading &&
                users.data &&
                users.data.rows.length === 0 &&
                !users.error ? (
                  <Empty
                    title="Kullanıcı bulunamadı"
                    hint="Kullanıcı adı veya e-posta ile aramayı deneyin."
                  />
                ) : null}

                <div style={{ marginTop: 16 }}>
                  {selected ? (
                    selectedIsActiveOwner ? (
                      <Note icon="check">
                        Bu kişi zaten platform sahibi olarak denetimde.
                      </Note>
                    ) : (
                      <div className="row gap" style={{ flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 650 }}>Seçili: @{selected.username}</span>
                        <button className="btn primary" onClick={() => openEnable(selected)}>
                          <Icon name="shield" size={15} />
                          {payload.enabled ? 'Sahibi değiştir' : 'Denetimi başlat'}
                        </button>
                      </div>
                    )
                  ) : (
                    <p className="muted" style={{ margin: 0 }}>
                      Başlamak için yukarıdan bir kullanıcı seçin.
                    </p>
                  )}
                </div>
                {previewName && selected && !selectedIsActiveOwner ? (
                  <p className="muted" style={{ margin: '10px 0 0', fontSize: 12 }}>
                    Seçim onaylanmadan önce yukarıdaki önizleme @{selected.username} için güncellenir.
                  </p>
                ) : null}
              </Card>
            ) : (
              <InfoBanner tone="warning">
                Sahip seçme ve modu açma/kapatma için platform_oversight.manage yetkisi gerekir.
              </InfoBanner>
            )}
          </>
        ) : null}
      </div>

      <ReasonModal
        open={pending !== null}
        title={pending?.title ?? ''}
        description={pending?.description}
        confirmLabel={pending?.confirmLabel}
        danger={pending ? !pending.enabled : false}
        busy={busy}
        error={modalError}
        onCancel={() => {
          if (!busy) {
            setPending(null);
            setModalError(null);
          }
        }}
        onConfirm={(reason) => void apply(reason)}
      />
    </>
  );
}
