import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged } from '@/features/admin/api';
import { fmtDateTime, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  ReasonSheet,
  SearchField,
  SectionCard,
} from '@/features/admin/ui';
import type { Tone } from '@/features/admin/labels';

interface ScreenshotAttemptRow {
  id: string;
  created_at: string;
  user_id: string;
  username: string | null;
  target_user_id: string | null;
  target_username: string | null;
  surface: string;
  entity_type: string | null;
  entity_id: string | null;
  platform: string;
  protection_state: string;
  live_call: boolean;
  app_version: string | null;
}

type ActionKind = 'warn' | 'ban' | 'delete';
type BanMode = 'timed' | 'permanent';

const LIMIT = 25;

const SURFACES: Record<string, string> = {
  call: 'Canlı görüntülü görüşme',
  chat: 'Sohbet ekranı',
  messages_inbox: 'Mesajlar',
  messages_compose: 'Mesaj yazma',
  notifications: 'Bildirimler',
  private_photo_collection: 'Özel fotoğraf koleksiyonu',
  private_photo_detail: 'Özel fotoğraf detayı',
  private_photo_viewer: 'Özel fotoğraf görüntüleyici',
  app: 'Uygulama (diğer)',
};

const SURFACE_FILTERS = [
  { value: '', label: 'Tüm ekranlar' },
  { value: 'call', label: 'Canlı görüşme' },
  { value: 'chat', label: 'Sohbet' },
  { value: 'messages_inbox', label: 'Mesajlar' },
  { value: 'notifications', label: 'Bildirimler' },
  { value: 'private_photo_detail', label: 'Özel fotoğraflar' },
];

const ENTITY_LABELS: Record<string, string> = {
  call: 'Görüşme',
  conversation: 'Sohbet',
  private_photo: 'Özel fotoğraf',
};

const BAN_PRESETS = [
  { label: '1 saat', hours: 1 },
  { label: '6 saat', hours: 6 },
  { label: '24 saat', hours: 24 },
  { label: '7 gün', hours: 168 },
  { label: '30 gün', hours: 720 },
];

function protectionMeta(state: string): { label: string; tone: Tone } {
  if (state === 'protected') return { label: 'Korumalı', tone: 'success' };
  if (state === 'suspended_ios_call')
    return { label: 'iOS görüşmede askıda', tone: 'warning' };
  if (state === 'unprotected') return { label: 'Korumasız', tone: 'danger' };
  return { label: 'Bilinmiyor', tone: 'neutral' };
}

function platformLabel(platform: string): string {
  if (platform === 'ios') return 'iOS';
  if (platform === 'android') return 'Android';
  if (platform === 'web') return 'Web';
  return 'Bilinmiyor';
}

export default function AdminScreenshotAttemptsScreen() {
  const router = useRouter();
  const { me, has, isSuper } = useAdmin();
  const canManage = has('users.manage');
  const canWarn = has('users.warn');
  const canView = has('users.view');

  const [search, setSearch] = useState('');
  const [surface, setSurface] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<Paged<ScreenshotAttemptRow>>('admin_list_screenshot_attempts', {
        p_search: debounced.trim() || null,
        p_surface: surface || null,
        p_user_id: null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [debounced, offset, surface]
  );
  const query = useAdminQuery(load, canView);

  const [action, setAction] = useState<{ kind: ActionKind; row: ScreenshotAttemptRow } | null>(
    null
  );
  const [reason, setReason] = useState('');
  const [banMode, setBanMode] = useState<BanMode>('timed');
  const [banHours, setBanHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openAction = (kind: ActionKind, row: ScreenshotAttemptRow) => {
    setActionError(null);
    setNotice(null);
    setReason('');
    setBanMode('timed');
    setBanHours(24);
    setAction({ kind, row });
  };

  const closeAction = () => {
    if (busy) return;
    setAction(null);
    setReason('');
    setActionError(null);
  };

  const submit = async () => {
    if (!action || busy) return;
    const message = reason.trim();
    const minLength = action.kind === 'delete' ? 10 : 3;
    if (message.length < minLength) {
      setActionError(`En az ${minLength} karakter girin.`);
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      if (action.kind === 'warn') {
        const result = await adminRpc<{ pushed?: boolean }>('admin_warn_user', {
          p_user_id: action.row.user_id,
          p_message: message,
        });
        setNotice(
          `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısına yönetici uyarısı gönderildi${
            result?.pushed ? ' ve push kuyruğuna eklendi' : ''
          }.`
        );
        setBusy(false);
        setAction(null);
        setReason('');
        query.reload();
      } else if (action.kind === 'ban') {
        await adminRpc('admin_ban_user', {
          p_user_id: action.row.user_id,
          p_duration_hours: banMode === 'timed' ? banHours : null,
          p_reason: message,
        });
        setNotice(
          banMode === 'timed'
            ? `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısı ${banHours} saat süreyle banlandı.`
            : `@${action.row.username ?? shortId(action.row.user_id)} kullanıcısı kalıcı olarak banlandı.`
        );
        setBusy(false);
        setAction(null);
        setReason('');
        query.reload();
      } else {
        await adminRpc('admin_hard_delete_user', {
          p_user_id: action.row.user_id,
          p_reason: message,
        });
        setBusy(false);
        setAction(null);
        setReason('');
        router.replace('/admin/users');
      }
    } catch (caught) {
      setBusy(false);
      setActionError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Ekran Görüntüsü Denemeleri" />
        <InfoBanner tone="danger">
          Ekran görüntüsü deneme kayıtlarını görmek için kullanıcı görüntüleme yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const minLength = action?.kind === 'delete' ? 10 : 3;
  const modalTitle =
    action?.kind === 'warn'
      ? 'Kullanıcıyı uyar'
      : action?.kind === 'ban'
        ? 'Kullanıcıyı banla'
        : 'Hesabı kalıcı olarak sil';
  const modalDescription = action
    ? action.kind === 'warn'
      ? `@${action.row.username ?? shortId(action.row.user_id)} hesabına uygulama içi bildirim ve mümkünse push ile yönetici uyarısı gönderilir.`
      : action.kind === 'ban'
        ? `@${action.row.username ?? shortId(action.row.user_id)} hesabı askıya alınır ve tüm oturumları kapatılır.`
        : `@${action.row.username ?? shortId(action.row.user_id)} canlı sistemden kalıcı olarak silinir. Yalnızca süper yönetici yapabilir; kurtarma arşivi tutulur.`
    : '';
  const confirmLabel =
    action?.kind === 'warn'
      ? 'Uyarı gönder'
      : action?.kind === 'ban'
        ? banMode === 'timed'
          ? `${banHours} saat banla`
          : 'Kalıcı banla'
        : 'Kalıcı olarak sil';
  const reasonLabel =
    action?.kind === 'warn'
      ? 'Uyarı mesajı'
      : action?.kind === 'ban'
        ? 'Ban gerekçesi'
        : 'Silme gerekçesi (en az 10 karakter)';
  const reasonPlaceholder =
    action?.kind === 'warn'
      ? 'Kullanıcıya gösterilecek uyarı metnini yazın…'
      : action?.kind === 'ban'
        ? 'Ban nedenini yazın…'
        : 'En az 10 karakterlik silme gerekçesini yazın…';

  return (
    <AdminPage>
      <AdminHeader
        title="Ekran Görüntüsü Denemeleri"
        subtitle="Kim, ne zaman, kimin hangi ekranını görüntülemeye çalıştı?"
        fallbackHref="/admin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => query.reload()}
            disabled={query.loading}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            {query.loading ? (
              <ActivityIndicator size="small" color={colors.accent} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.accent} />
            )}
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        keyboardShouldPersistTaps="handled"
      >
        <InfoBanner tone="warning">
          Kayıt en iyi çaba (best-effort) ile çalışır. Android 14+ cihazlarda FLAG_SECURE açık
          ekranlarda işletim sistemi görüntüyü engellerken olay bildirilmez; engellenen bazı denemeler
          listede görünmeyebilir. iOS&#39;ta korumalı ekranlarda görüntü boş çıkar ama deneme kaydedilir.
          Canlı görüntülü görüşmede iOS koruma kilidi native videoyu karartmamak için askıya alınır;
          bu sırada alınan görüntüler başarılı olur ve hedefiyle kaydedilir.
        </InfoBanner>
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}

        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adı, hedef, görüşme/sohbet ID ara…"
        />
        <ChipBar
          options={SURFACE_FILTERS}
          value={surface}
          onChange={(value) => {
            setSurface(value);
            setOffset(0);
          }}
        />

        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && query.error ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Ekran görüntüsü denemesi yok"
            hint={
              search.trim() || surface
                ? 'Arama veya filtreyle eşleşen kayıt bulunamadı.'
                : 'Kullanıcılar korumalı ekranlarda ekran görüntüsü almaya çalıştığında burada listelenir.'
            }
          />
        ) : null}

        {rows.map((row) => {
          const protection = protectionMeta(row.protection_state);
          const own = row.user_id === me?.user_id;
          const actor = `@${row.username ?? shortId(row.user_id)}`;
          const target = row.target_user_id
            ? `@${row.target_username ?? shortId(row.target_user_id)}`
            : row.target_username
              ? `@${row.target_username}`
              : '—';
          return (
            <SectionCard
              key={row.id}
              title={`${actor} → ${target}`}
              subtitle={`${fmtDateTime(row.created_at)} · ${shortId(row.id)}`}
              right={<Badge label={protection.label} tone={protection.tone} />}
            >
              <View style={{ gap: 4 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${actor} kullanıcısını aç`}
                  onPress={() => router.push(`/admin/users/${row.user_id}`)}
                >
                  <AppText variant="caption" color={colors.accent}>
                    Denemeyi yapan: {actor}
                  </AppText>
                </Pressable>
                {row.target_user_id ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${target} kullanıcısını aç`}
                    onPress={() => router.push(`/admin/users/${row.target_user_id}`)}
                  >
                    <AppText variant="caption" color={colors.accent}>
                      Hedef: {target}
                    </AppText>
                  </Pressable>
                ) : (
                  <AppText variant="caption" color={colors.textSecondary}>
                    Hedef: {target}
                  </AppText>
                )}
                <AppText variant="small" color={colors.textSecondary}>
                  Ekran: {SURFACES[row.surface] ?? row.surface}
                  {row.entity_type || row.entity_id
                    ? ` · ${
                        row.entity_type
                          ? ENTITY_LABELS[row.entity_type] ?? row.entity_type
                          : 'Bağlam'
                      }${row.entity_id ? ` ${shortId(row.entity_id)}` : ''}`
                    : ''}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {platformLabel(row.platform)}
                  {row.app_version ? ` · v${row.app_version}` : ''}
                  {row.live_call ? ' · Canlı görüşme' : ''}
                </AppText>
              </View>

              {row.live_call ? (
                <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                  <Badge label="Canlı görüşme" tone="danger" />
                </View>
              ) : null}

              {canManage || canWarn ? (
                own ? (
                  <AppText variant="small" color={colors.muted}>
                    Kendi hesabınız için işlem yapılamaz.
                  </AppText>
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {canWarn ? (
                      <ActionPill
                        label="Uyar"
                        icon="warning-outline"
                        tone="accent"
                        onPress={() => openAction('warn', row)}
                      />
                    ) : null}
                    {canManage ? (
                      <ActionPill
                        label="Banla"
                        icon="ban-outline"
                        tone="danger"
                        onPress={() => openAction('ban', row)}
                      />
                    ) : null}
                    {isSuper ? (
                      <ActionPill
                        label="Hesabı sil"
                        icon="trash-outline"
                        tone="danger"
                        onPress={() => openAction('delete', row)}
                      />
                    ) : null}
                  </View>
                )
              ) : null}
            </SectionCard>
          );
        })}

        {query.data && rows.length > 0 ? (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </ScrollView>

      <ReasonSheet
        visible={action !== null}
        title={modalTitle}
        description={modalDescription}
        reason={reason}
        onChangeReason={setReason}
        confirmLabel={confirmLabel}
        reasonLabel={reasonLabel}
        reasonPlaceholder={reasonPlaceholder}
        danger={action?.kind !== 'warn'}
        busy={busy}
        error={actionError}
        confirmDisabled={reason.trim().length < minLength}
        onCancel={closeAction}
        onConfirm={() => void submit()}
      >
        {action?.kind === 'ban' ? (
          <View style={{ gap: spacing.sm }}>
            <ChipBar
              options={[
                { value: 'timed', label: 'Süreli' },
                { value: 'permanent', label: 'Kalıcı' },
              ]}
              value={banMode}
              onChange={(value) => setBanMode(value === 'permanent' ? 'permanent' : 'timed')}
              scroll={false}
            />
            {banMode === 'timed' ? (
              <ChipBar
                options={BAN_PRESETS.map((preset) => ({
                  value: String(preset.hours),
                  label: preset.label,
                }))}
                value={String(banHours)}
                onChange={(value) => setBanHours(Number(value))}
                scroll={false}
              />
            ) : (
              <AppText variant="caption" color={colors.warning}>
                Kalıcı ban bir yönetici kaldırana kadar sürer; kullanıcının tüm oturumları kapatılır.
              </AppText>
            )}
          </View>
        ) : null}
        {action?.kind === 'delete' ? (
          <AppText variant="caption" color={colors.textSecondary}>
            Kullanıcının profili, içeriği, cihazları ve ekran görüntüsü deneme kayıtları silinir.
            Karşı tarafın sohbet ve çağrı geçmişi anonim kabukla korunur. Bu işlem geri alınamaz.
          </AppText>
        ) : null}
      </ReasonSheet>
    </AdminPage>
  );
}
