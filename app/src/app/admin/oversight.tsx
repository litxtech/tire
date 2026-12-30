import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged, type UserRow } from '@/features/admin/api';
import { fmtNumber, fmtRelative, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  ReasonSheet,
  SearchField,
  SectionCard,
  StatusBadge,
} from '@/features/admin/ui';
import {
  OversightBannerCard,
  oversightOwnerName,
  type OversightOwner,
} from '@/features/platformOversight';

/**
 * "Platform sahibi denetimde" yönetimi.
 *
 * Sunucu sözleşmesi `20270230770000_platform_owner_oversight.sql`:
 *   admin_get_platform_owner_oversight → durum + sahip + odanın canlı özeti
 *   admin_set_platform_owner_oversight → sahip seç / değiştir / modu durdur
 * Mod açıkken uygulamanın Keşfet başlığında sahibin adı ve avatarıyla bir
 * banner çıkar; dokunan kullanıcı soru odasına katılır.
 */

interface OwnerPayload {
  id: string;
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
  identity_verified?: boolean | null;
  identity_gender?: string | null;
}

interface OversightAdminPayload {
  enabled: boolean;
  stored_enabled?: boolean;
  owner_user_id?: string | null;
  owner?: OwnerPayload | null;
  conversation_id?: string | null;
  room?: {
    conversation_id: string;
    title: string | null;
    avatar_url: string | null;
    kind: string | null;
    member_count: number;
    member_limit: number | null;
    created_at: string | null;
    last_message_at: string | null;
    last_message_preview: string | null;
    archived: boolean;
  } | null;
  started_at?: string | null;
  updated_at?: string | null;
  updated_by?: string | null;
}

interface PendingChange {
  enabled: boolean;
  userId: string | null;
  label: string;
  description: string;
  confirmLabel: string;
}

function toOwner(raw: OwnerPayload | null | undefined): OversightOwner | null {
  if (!raw || !raw.id) return null;
  return {
    id: raw.id,
    username: raw.username ?? '',
    firstName: raw.first_name ?? null,
    lastName: raw.last_name ?? null,
    avatarUrl: raw.avatar_url ?? null,
    identityVerified: raw.identity_verified === true,
    identityGender: raw.identity_gender ?? null,
  };
}

function ownerFromUser(row: UserRow): OversightOwner {
  return {
    id: row.id,
    username: row.username,
    firstName: null,
    lastName: null,
    avatarUrl: row.avatar_url,
    identityVerified: false,
    identityGender: null,
  };
}

export default function AdminPlatformOversightScreen() {
  const { has } = useAdmin();
  const router = useRouter();
  const canView = has('platform_oversight.view');
  const canManage = has('platform_oversight.manage');

  const state = useAdminQuery(
    useCallback(() => adminRpc<OversightAdminPayload>('admin_get_platform_owner_oversight'), []),
    canView
  );

  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const users = useAdminQuery(
    useCallback(
      () =>
        debounced.trim().length < 2
          ? Promise.resolve({ rows: [] as UserRow[], total: 0, limit: 8, offset: 0 })
          : adminRpc<Paged<UserRow>>('admin_list_users', {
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
      [debounced]
    ),
    canView && canManage
  );

  const payload = state.data;
  const room = payload?.room ?? null;
  const currentOwner = toOwner(payload?.owner);
  const ownerLabel = currentOwner
    ? oversightOwnerName(currentOwner) || `@${currentOwner.username}`
    : '—';
  const selectedIsActiveOwner = Boolean(selected && payload?.enabled && payload.owner_user_id === selected.id);
  const previewOwner: OversightOwner | null = selected ? ownerFromUser(selected) : currentOwner;

  const openEnable = (row: UserRow) => {
    setError(null);
    setReason('');
    setNotice(null);
    const enabled = Boolean(payload?.enabled);
    setPending({
      enabled: true,
      userId: row.id,
      label: enabled ? 'Platform sahibini değiştir' : 'Denetim modunu başlat',
      description: enabled
        ? `@${row.username} yeni platform sahibi olacak; eski sahip odada normal üye olarak kalır.`
        : `@${row.username} platform sahibi seçilecek ve soru odası açılacak.`,
      confirmLabel: enabled ? 'Sahibi değiştir' : 'Başlat',
    });
  };

  const openDisable = () => {
    setError(null);
    setReason('');
    setNotice(null);
    setPending({
      enabled: false,
      userId: payload?.owner_user_id ?? null,
      label: 'Denetim modunu durdur',
      description: 'Banner Keşfet başlığından kalkar; oda, üyeler ve geçmiş korunur.',
      confirmLabel: 'Durdur',
    });
  };

  const apply = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc<OversightAdminPayload>('admin_set_platform_owner_oversight', {
        p_user_id: pending.userId,
        p_enabled: pending.enabled,
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      setPending(null);
      setReason('');
      setSelected(null);
      setSearch('');
      setNotice(
        pending.enabled
          ? 'Denetim modu açıldı; banner artık Keşfet başlığında görünür.'
          : 'Denetim modu durduruldu; banner kaldırıldı, oda korunuyor.'
      );
      state.reload();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
      state.reload();
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Platform Sahibi Denetimi" subtitle="Keşfet bannerı ve canlı soru odası" />
        <InfoBanner>Platform sahibi denetimi için yetki gerekir.</InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminHeader title="Platform Sahibi Denetimi" subtitle="Keşfet bannerı ve canlı soru odası" />
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}
        {state.loading && !payload ? <LoadingBlock /> : null}
        {state.error && !payload ? <ErrorBlock message={state.error} onRetry={state.reload} /> : null}

        {payload ? (
          <>
            <SectionCard
              title="Denetim durumu"
              subtitle={
                payload.enabled
                  ? 'Banner şu an Keşfet başlığında yayında.'
                  : payload.stored_enabled
                    ? 'Mod açık görünüyor ama oda veya sahip hazır değil.'
                    : 'Mod kapalı; Keşfet başlığında banner görünmez.'
              }
              right={
                <StatusBadge
                  label={payload.enabled ? 'Yayında' : 'Kapalı'}
                  tone={payload.enabled ? 'success' : 'danger'}
                />
              }
            >
              <KeyValueList
                rows={[
                  {
                    label: 'Platform sahibi',
                    value: currentOwner ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <Avatar
                          uri={currentOwner.avatarUrl}
                          name={ownerLabel}
                          size={24}
                          userId={currentOwner.id}
                        />
                        <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
                          {ownerLabel}
                        </AppText>
                      </View>
                    ) : (
                      'Henüz seçilmedi'
                    ),
                  },
                  {
                    label: 'Soru odası',
                    value: room ? room.title || 'Platform Sahibi Denetimde' : 'Henüz oluşturulmadı',
                  },
                  {
                    label: 'Üye',
                    value: room
                      ? `${fmtNumber(room.member_count)} / ${fmtNumber(room.member_limit ?? 0)}`
                      : '—',
                  },
                  { label: 'Başlangıç', value: payload.started_at ? fmtRelative(payload.started_at) : '—' },
                  { label: 'Son güncelleme', value: payload.updated_at ? fmtRelative(payload.updated_at) : '—' },
                ]}
              />
              {room ? (
                <ActionPill
                  label="Denetim odasını aç"
                  icon="chatbubbles-outline"
                  tone="neutral"
                  onPress={() => router.push({ pathname: '/rooms/[id]', params: { id: room.conversation_id } })}
                />
              ) : null}
              {canManage && payload.enabled ? (
                <ActionPill
                  label="Denetimi durdur"
                  icon="stop-circle-outline"
                  tone="danger"
                  onPress={openDisable}
                />
              ) : null}
            </SectionCard>

            {previewOwner ? (
              <SectionCard
                title="Banner önizleme"
                subtitle={
                  selected && !selectedIsActiveOwner
                    ? `@${selected.username} seçiliyken Keşfet başlığında böyle görünür.`
                    : 'Uygulamanın Keşfet başlığında böyle görünür.'
                }
              >
                <OversightBannerCard
                  owner={previewOwner}
                  memberCount={room?.member_count ?? 0}
                />
              </SectionCard>
            ) : null}

            {canManage ? (
              <SectionCard
                title="Platform sahibi seç"
                subtitle="Bannerda sahibin adı ve avatarı görünür; dokunan kullanıcı soru odasına katılır."
              >
                <InfoBanner>
                  Oda ilk açılışta “Platform Sahibi Denetimde” adıyla kurulur. Sahip değiştirilince oda
                  aynen kalır; eski sahip normal üye olur ve odada sistem notu düşülür.
                </InfoBanner>
                <SearchField
                  value={search}
                  onChangeText={(value) => {
                    setSearch(value);
                    setSelected(null);
                  }}
                  placeholder="Kullanıcı adı veya e-posta ara (en az 2 harf)"
                />
                {users.loading && !users.data ? <LoadingBlock label="Aranıyor…" /> : null}
                {users.data?.rows.map((row) => {
                  const active = selected?.id === row.id;
                  return (
                    <View
                      key={row.id}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
                    >
                      <Avatar uri={row.avatar_url} name={row.username} size={36} userId={row.id} />
                      <View style={{ flex: 1 }}>
                        <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={1}>
                          @{row.username}
                        </AppText>
                        <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                          {row.email ?? shortId(row.id)}
                        </AppText>
                      </View>
                      <ActionPill
                        label={active ? 'Seçildi' : 'Seç'}
                        icon={active ? 'checkmark-circle' : 'person-add-outline'}
                        tone={active ? 'accent' : 'neutral'}
                        onPress={() => {
                          setSelected(row);
                          setNotice(null);
                        }}
                      />
                    </View>
                  );
                })}
                {debounced.trim().length >= 2 && users.data && users.data.rows.length === 0 ? (
                  <EmptyBlock title="Kullanıcı bulunamadı" hint="Kullanıcı adı veya e-posta ile aramayı dene." />
                ) : null}
                {selected ? (
                  <AppText variant="caption" color={colors.success}>
                    Seçili: @{selected.username}
                  </AppText>
                ) : null}
                {selected ? (
                  selectedIsActiveOwner ? (
                    <AppText variant="small" color={colors.textSecondary}>
                      Bu kişi zaten platform sahibi olarak denetimde.
                    </AppText>
                  ) : (
                    <ActionPill
                      label={payload.enabled ? 'Sahibi değiştir' : 'Denetimi başlat'}
                      icon={payload.enabled ? 'swap-horizontal' : 'shield-checkmark-outline'}
                      onPress={() => openEnable(selected)}
                    />
                  )
                ) : (
                  <AppText variant="small" color={colors.muted}>
                    Başlamak için yukarıdan bir kullanıcı seç.
                  </AppText>
                )}
              </SectionCard>
            ) : (
              <InfoBanner tone="warning">
                Sahip seçme ve modu açma/kapatma için platform_oversight.manage yetkisi gerekir.
              </InfoBanner>
            )}
          </>
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={pending !== null}
        title={pending?.label ?? ''}
        description={pending?.description}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={pending?.confirmLabel}
        danger={pending ? !pending.enabled : false}
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setPending(null);
            setReason('');
            setError(null);
          }
        }}
        onConfirm={() => void apply()}
      />
    </AdminPage>
  );
}
