import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc, type Paged, type UserRow } from '@/features/admin/api';
import {
  CharacterNoticeComposer,
  CharacterNoticeUserPicker,
} from '@/features/admin/CharacterNoticeSheets';
import {
  CHARACTER_NOTICE_KIND_META,
  CHARACTER_NOTICE_STATUS_META,
  type CharacterNoticeRow,
  type CharacterNoticeStatus,
} from '@/features/admin/characterNotices';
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
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

type StatusFilter = '' | CharacterNoticeStatus;

const LIMIT = 25;

const STATUS_FILTERS = [
  { value: '', label: 'Tümü' },
  { value: 'active', label: 'Aktif' },
  { value: 'dismissed', label: 'Kullanıcı açtı' },
  { value: 'expired', label: 'Süresi doldu' },
  { value: 'cancelled', label: 'İptal' },
];

/**
 * Karakter Bildirimleri — yöneticinin kullanıcının profil karakterine
 * gönderdiği haber / duyuru / istek kartları (mobil yönetim paneli).
 *
 * Sunucu sözleşmesi: supabase/migrations/20270303000000_character_banner_and_notices.sql
 *   admin_list_character_notices   → users.view
 *   admin_send_character_notice    → users.manage
 *   admin_cancel_character_notice  → users.manage
 */
export default function AdminCharacterNoticesScreen() {
  const router = useRouter();
  const { has } = useAdmin();
  const canView = has('users.view');
  const canManage = has('users.manage');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [offset, setOffset] = useState(0);
  const [picking, setPicking] = useState(false);
  const [sendingFor, setSendingFor] = useState<UserRow | null>(null);
  const [cancelling, setCancelling] = useState<CharacterNoticeRow | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const query = useAdminQuery(
    useCallback(
      () =>
        adminRpc<Paged<CharacterNoticeRow>>('admin_list_character_notices', {
          p_user_id: null,
          p_status: status || null,
          p_search: debounced.trim() || null,
          p_limit: LIMIT,
          p_offset: offset,
        }),
      [status, debounced, offset]
    ),
    canView
  );

  const confirmCancel = async () => {
    if (!cancelling || cancelBusy) return;
    setCancelBusy(true);
    setCancelError(null);
    const target = cancelling;
    try {
      await adminRpc<{ id: string }>('admin_cancel_character_notice', { p_id: target.id });
      setFeedback(
        `@${target.username ?? shortId(target.user_id)} kullanıcısının “${target.title}” bildirimi iptal edildi; karakter artık göstermez.`
      );
      setCancelling(null);
      query.reload();
    } catch (caught) {
      setCancelError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    } finally {
      setCancelBusy(false);
    }
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Karakter Bildirimleri" />
        <InfoBanner tone="danger">
          Karakter bildirimlerini görmek için kullanıcı görüntüleme yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;

  return (
    <AdminPage>
      <AdminHeader
        title="Karakter Bildirimleri"
        subtitle="Kullanıcının profil karakterine haber, duyuru veya istek gönder"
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
        <InfoBanner>
          Kullanıcı kendi profilini açtığında karakter elini cebine atar ve bir kart çıkarır. Kartta
          türü (Haber / Duyuru / İstek), başlığı ve varsa açıklaması yazar. Kullanıcı karta dokununca
          seçtiğiniz sayfa açılır ve kart bir daha gösterilmez. Kart 1-90 gün geçerlidir; süre dolunca
          kendiliğinden kaybolur. Kullanıcının aynı anda en fazla 5 açık bildirimi olabilir, en eskisi
          önce gösterilir.
        </InfoBanner>

        {feedback ? <InfoBanner>{feedback}</InfoBanner> : null}

        {!canManage ? (
          <InfoBanner tone="warning">
            Görüntüleme yetkisiyle çalışıyorsun: bildirim listesini görebilirsin, yeni bildirim
            gönderemez veya iptal edemezsin (users.manage gerekir).
          </InfoBanner>
        ) : null}

        {canManage ? (
          <Button
            label="Yeni bildirim gönder"
            onPress={() => {
              setFeedback(null);
              setPicking(true);
            }}
          />
        ) : null}

        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adına göre ara…"
        />
        <ChipBar
          options={STATUS_FILTERS}
          value={status}
          onChange={(value) => {
            const next = STATUS_FILTERS.some((option) => option.value === value)
              ? (value as StatusFilter)
              : '';
            setStatus(next);
            setOffset(0);
          }}
        />
        {query.data ? (
          <AppText variant="small" color={colors.muted}>
            {total} bildirim
          </AppText>
        ) : null}

        {query.loading && !query.data ? <LoadingBlock label="Bildirimler yükleniyor…" /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Bildirim bulunamadı"
            hint={
              status || debounced.trim()
                ? 'Bu filtrelerle eşleşen bildirim yok.'
                : 'Henüz karaktere bildirim gönderilmemiş. “Yeni bildirim gönder” ile başlayın.'
            }
          />
        ) : null}

        {rows.map((row) => {
          const kindMeta = CHARACTER_NOTICE_KIND_META[row.kind] ?? {
            label: row.kind,
            tone: 'neutral' as const,
          };
          const statusMeta = CHARACTER_NOTICE_STATUS_META[row.status] ?? {
            label: row.status,
            tone: 'neutral' as const,
          };
          const actor = `@${row.username ?? shortId(row.user_id)}`;
          return (
            <SectionCard
              key={row.id}
              title={row.title}
              subtitle={`${actor} · ${fmtDateTime(row.created_at)}`}
              right={
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    justifyContent: 'flex-end',
                    gap: spacing.xs,
                  }}
                >
                  <Badge label={kindMeta.label} tone={kindMeta.tone} />
                  <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
                </View>
              }
            >
              {row.body ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {row.body}
                </AppText>
              ) : null}

              <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs }}>
                <AppText variant="small" color={colors.muted}>
                  Hedef sayfa:
                </AppText>
                {row.target_route ? (
                  <Badge label={row.target_route} tone="neutral" />
                ) : (
                  <AppText variant="small" color={colors.muted}>
                    —
                  </AppText>
                )}
              </View>

              <AppText variant="small" color={colors.muted}>
                Bitiş: {fmtDateTime(row.expires_at)} · Kayıt: {shortId(row.id)}
              </AppText>
              {row.status === 'dismissed' && row.dismissed_at ? (
                <AppText variant="small" color={colors.muted}>
                  Açıldı: {fmtDateTime(row.dismissed_at)}
                </AppText>
              ) : null}
              {row.status === 'cancelled' && row.cancelled_at ? (
                <AppText variant="small" color={colors.muted}>
                  İptal: {fmtDateTime(row.cancelled_at)}
                </AppText>
              ) : null}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ActionPill
                  label={`${actor} kullanıcısını aç`}
                  icon="person-outline"
                  tone="neutral"
                  onPress={() => router.push(`/admin/users/${row.user_id}`)}
                />
                {canManage && row.status === 'active' ? (
                  <ActionPill
                    label="İptal et"
                    icon="close-circle-outline"
                    tone="danger"
                    onPress={() => {
                      setCancelError(null);
                      setCancelling(row);
                    }}
                  />
                ) : null}
              </View>
            </SectionCard>
          );
        })}

        {query.data && rows.length > 0 ? (
          <Pager total={total} limit={query.data.limit || LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </ScrollView>

      {picking ? (
        <CharacterNoticeUserPicker
          onClose={() => setPicking(false)}
          onPick={(user) => {
            setPicking(false);
            setSendingFor(user);
          }}
        />
      ) : null}

      {sendingFor ? (
        <CharacterNoticeComposer
          user={sendingFor}
          onClose={() => setSendingFor(null)}
          onSent={(summary) => {
            setSendingFor(null);
            setFeedback(summary);
            setOffset(0);
            query.reload();
          }}
        />
      ) : null}

      <Sheet
        visible={cancelling !== null}
        title="Bildirimi iptal et"
        subtitle={
          cancelling
            ? `@${cancelling.username ?? shortId(cancelling.user_id)} · “${cancelling.title}”`
            : undefined
        }
        onClose={() => {
          if (!cancelBusy) setCancelling(null);
        }}
        footer={
          <View style={{ gap: spacing.sm }}>
            {cancelError ? (
              <AppText variant="caption" color={colors.danger}>
                {cancelError}
              </AppText>
            ) : null}
            <Button
              label={cancelBusy ? 'İptal ediliyor…' : 'İptal et'}
              variant="danger"
              loading={cancelBusy}
              onPress={() => void confirmCancel()}
            />
            <Button
              label="Vazgeç"
              variant="secondary"
              disabled={cancelBusy}
              onPress={() => setCancelling(null)}
            />
          </View>
        }
      >
        <AppText variant="small" color={colors.textSecondary}>
          İptal edilen bildirim karakterde bir daha gösterilmez. Kullanıcı kartı henüz açmadıysa
          görmeyecektir. Bu işlem geri alınamaz; gerekirse yeni bir bildirim gönderin.
        </AppText>
      </Sheet>
    </AdminPage>
  );
}
