import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import type { Paged } from '@/features/admin/api';
import { fmtDateTime, fmtNumber, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import type { Tone } from '@/features/admin/labels';
import {
  adminDeletePrivatePhoto,
  adminGetPrivatePhoto,
  adminListPrivatePhotos,
  adminSetPrivatePhotoFeedHidden,
  loadAdminPrivatePhotoUri,
  privatePhotoStatus,
  PRIVATE_PHOTO_STATUS_FILTERS,
  type AdminPrivatePhotoDetail,
  type AdminPrivatePhotoRow,
} from '@/features/admin/privatePhotos';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  ChipBar,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  KeyValueList,
  LoadingBlock,
  Pager,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * Özel Koleksiyon denetimi: ilanları listeler, detayını açar ve orijinal
 * içeriği salt okunur gösterir. Yazma işlemleri: "akış görünürlüğü" kararı
 * (feed.moderate) ilanı diğer kullanıcıların Keşfet akışından ve özel fotoğraf
 * listesinden düşürür veya geri getirir; "ilanı sil" kararı
 * (private_photos.delete) ilanı satıcı, alıcı ve diğer tüm kullanıcılar için
 * erişime kapatır (status='removed') ve açık şikâyetleri kapatır. Satıcıya
 * bildirim gitmez; orijinal dosya arşivde kalır. Kararlar detayın içindeki
 * kartta gerekçeyle birlikte satır içi onaylanır — ikinci bir pencere açılmaz.
 */

const LIMIT = 20;

/** Küçük önizleme kartta zaten bulanık; orijinal yalnızca yetkili açarsa net. */
const PREVIEW_BLUR = 22;

const STATUS_TONES: Record<string, Tone> = {
  active: 'success',
  sold: 'accent',
  withdrawn: 'warning',
  removed: 'danger',
};

function statusTone(status: string): Tone {
  return STATUS_TONES[status] ?? 'neutral';
}

const ATTEMPT_SURFACE_LABELS: Record<string, string> = {
  private_photo_collection: 'Koleksiyon',
  private_photo_detail: 'İlan detayı',
  private_photo_viewer: 'Satın alınan görüntüleyici',
  call: 'Görüşme',
  chat: 'Sohbet',
  messages_inbox: 'Mesajlar',
  messages_compose: 'Mesaj yazma',
  notifications: 'Bildirimler',
  app: 'Uygulama',
};

function attemptSurface(surface: string): string {
  return ATTEMPT_SURFACE_LABELS[surface] ?? surface;
}

export default function AdminPrivatePhotosScreen() {
  const router = useRouter();
  const { has } = useAdmin();
  const canView = has('reports.view');
  // Gizleme bir moderasyon kararıdır: gönderilerdeki gibi feed.moderate ister.
  const canModerate = has('feed.moderate');
  // İlanı silme (kullanıcı erişimini kapatma) ayrı ve açıkça verilebilen bir izindir.
  const canDelete = has('private_photos.delete');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminListPrivatePhotos({
        status: status || null,
        query: debounced.trim() || null,
        limit: LIMIT,
        offset,
      }),
    [debounced, offset, status]
  );
  const list = useAdminQuery<Paged<AdminPrivatePhotoRow>>(load, canView);

  const [openId, setOpenId] = useState<string | null>(null);
  const loadDetail = useCallback(() => adminGetPrivatePhoto(openId ?? ''), [openId]);
  const detail = useAdminQuery<AdminPrivatePhotoDetail>(loadDetail, Boolean(openId));
  const photo = detail.data;

  const [original, setOriginal] = useState<{ id: string; uri: string } | null>(null);
  const [originalLoading, setOriginalLoading] = useState(false);
  const [originalError, setOriginalError] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  /** Orijinal yalnızca ait olduğu ilan açıkken gösterilir; efekt gerekmez. */
  const originalUri = original && original.id === openId ? original.uri : null;

  // Listeden gizleme/açma: gerekçe zorunlu, sonuç satır içi bayrak olarak döner.
  const [hideAction, setHideAction] = useState<'hide' | 'show' | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [hideBusy, setHideBusy] = useState(false);
  const [hideError, setHideError] = useState<string | null>(null);

  // İlanı silme: gerekçe zorunlu; satıcıya bildirim gitmez, orijinal arşivde kalır.
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Denetim ekranı da ekran görüntüsü/kayıt koruması altında tutulur;
  // yöneticinin denemesi aynı şekilde raporlanır.
  useScreenProtection(`admin:private-photo:${openId ?? 'none'}`, Boolean(openId), {
    surface: 'private_photo_viewer',
    entityType: 'private_photo',
    entityId: openId,
    targetUserId: photo?.seller_id ?? null,
    targetUsername: photo?.seller.username ?? null,
  });

  const openSheet = (photoId: string) => {
    setOriginal(null);
    setOriginalError(null);
    setOriginalLoading(false);
    setHideAction(null);
    setHideReason('');
    setHideError(null);
    setDeleteConfirm(false);
    setDeleteReason('');
    setDeleteError(null);
    setOpenId(photoId);
  };

  const closeSheet = () => {
    if (detail.loading && !photo) return;
    if (hideBusy || deleteBusy) return;
    setFullscreen(false);
    setHideAction(null);
    setHideReason('');
    setHideError(null);
    setDeleteConfirm(false);
    setDeleteReason('');
    setDeleteError(null);
    setOpenId(null);
  };

  const cancelHide = () => {
    if (hideBusy) return;
    setHideAction(null);
    setHideReason('');
    setHideError(null);
  };

  const cancelDelete = () => {
    if (deleteBusy) return;
    setDeleteConfirm(false);
    setDeleteReason('');
    setDeleteError(null);
  };

  const applyHide = async () => {
    if (!openId || hideAction === null || hideBusy) return;
    setHideBusy(true);
    setHideError(null);
    try {
      await adminSetPrivatePhotoFeedHidden(openId, hideAction === 'hide', hideReason.trim());
      setHideBusy(false);
      setHideAction(null);
      setHideReason('');
      detail.reload();
      list.reload();
    } catch (caught) {
      setHideBusy(false);
      setHideError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const applyDelete = async () => {
    if (!openId || deleteBusy) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await adminDeletePrivatePhoto(openId, deleteReason.trim());
      setDeleteBusy(false);
      setDeleteConfirm(false);
      setDeleteReason('');
      setDeleteError(null);
      detail.reload();
      list.reload();
    } catch (caught) {
      setDeleteBusy(false);
      setDeleteError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  };

  const openOriginal = async () => {
    if (!openId || originalLoading) return;
    setOriginalError(null);
    setOriginalLoading(true);
    try {
      const uri = await loadAdminPrivatePhotoUri(openId);
      setOriginal({ id: openId, uri });
    } catch {
      setOriginal(null);
      setOriginalError('Orijinal içeriğe ulaşılamadı. Oturumu yenileyip tekrar deneyin.');
    } finally {
      setOriginalLoading(false);
    }
  };

  const rows = list.data?.rows ?? [];

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Özel Fotoğraflar" fallbackHref="/admin" />
        <EmptyBlock
          title="Bu ekran için yetkiniz yok"
          hint="Özel fotoğraf denetimi “Şikâyet görünümü” (reports.view) yetkisine bağlıdır."
        />
      </AdminPage>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <AdminPage>
      <AdminHeader
        title="Özel Fotoğraflar"
        subtitle="İlanları ve içeriklerini denetle — inceleme ilana dokunmaz"
        fallbackHref="/admin"
        right={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Yenile"
            onPress={() => list.reload()}
            disabled={list.loading}
            style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
          >
            {list.loading ? (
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
          Orijinaller özel arşivde durur ve yalnızca bu ekran üzerinden, oturum jetonuyla akıtılır.
          İndirme veya paylaşım seçeneği yoktur; her açılış denetim kaydına işlenir. İlanı diğer
          kullanıcıların Keşfet akışından gizlemek için detay penceresinin başındaki “Akış
          görünürlüğü” kartını kullanın — satıcıya bildirim gitmez, ilan satıcıda görünmeye devam
          eder ve “Akışta göster” ile kilitli kart olarak geri gelir. “Özel fotoğraf ilanı silme”
          yetkisi olan yöneticiler detaydaki “İlanı sil” kartından ilanı satıcı, alıcı ve diğer tüm
          kullanıcılar için erişime kapatabilir; ilan alıcı koleksiyonundan ve satıcı satış
          listesinden düşer, orijinal dosya arşivde kalır, açık şikâyetler kapatılır ve karar
          denetim kaydına yazılır. Şikâyet üzerinden kaldırma kararı Şikâyet ekranındaki karar
          akışında da verilebilir.
        </InfoBanner>

        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Satıcı, alıcı, başlık veya ilan ID ara…"
        />
        <ChipBar
          options={PRIVATE_PHOTO_STATUS_FILTERS}
          value={status}
          onChange={(value) => {
            setStatus(value);
            setOffset(0);
          }}
        />

        {list.loading && !list.data ? <LoadingBlock /> : null}
        {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}
        {list.data && rows.length === 0 ? (
          <EmptyBlock
            title="Özel fotoğraf ilanı yok"
            hint={
              search.trim() || status
                ? 'Arama veya filtreyle eşleşen ilan bulunamadı.'
                : 'Kullanıcılar özel fotoğraf ilanı açtığında burada listelenir.'
            }
          />
        ) : null}

        {rows.map((row) => (
          <Pressable
            key={row.id}
            accessibilityRole="button"
            accessibilityLabel={`@${row.seller_username ?? 'kullanıcı'} ilanını incele`}
            onPress={() => openSheet(row.id)}
            style={{
              flexDirection: 'row',
              gap: spacing.md,
              backgroundColor: colors.surface,
              borderRadius: radius.lg,
              padding: spacing.md,
            }}
          >
            <View style={{ width: 68, height: 90, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.surfaceStrong }}>
              {row.preview_url ? (
                <Image
                  source={{ uri: row.preview_url }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  transition={150}
                  blurRadius={PREVIEW_BLUR}
                />
              ) : null}
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  right: 4,
                  bottom: 4,
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  backgroundColor: 'rgba(0,0,0,0.45)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="lock-closed" size={12} color="#FFFFFF" />
              </View>
            </View>

            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                <AppText variant="caption" numberOfLines={1} style={{ flex: 1 }}>
                  @{row.seller_username ?? shortId(row.seller_id)}
                </AppText>
                {row.seller_verified ? (
                  <Ionicons name="checkmark-circle" size={14} color={colors.accent} />
                ) : null}
                <StatusBadge label={privatePhotoStatus(row.status)} tone={statusTone(row.status)} />
              </View>

              <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                {row.caption?.trim() ? row.caption : 'Başlık yok'}
              </AppText>

              <AppText variant="small" color={colors.muted}>
                {fmtNumber(row.price_coins)} coin · {fmtDateTime(row.created_at)}
                {row.buyer_username ? ` · Alıcı @${row.buyer_username}` : ''}
              </AppText>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingTop: 2 }}>
                {row.open_reports > 0 ? (
                  <StatusBadge label={`${row.open_reports} açık şikâyet`} tone="danger" />
                ) : null}
                {row.report_count > 0 && row.open_reports === 0 ? (
                  <StatusBadge label={`${row.report_count} şikâyet`} tone="warning" />
                ) : null}
                {row.screenshot_attempts > 0 ? (
                  <StatusBadge label={`${row.screenshot_attempts} görüntü denemesi`} tone="neutral" />
                ) : null}
                {row.feed_hidden ? (
                  <StatusBadge label="Akıştan gizli" tone="warning" />
                ) : null}
                {!row.has_original ? (
                  <StatusBadge label="Orijinal arşivde yok" tone="neutral" />
                ) : null}
              </View>
            </View>
          </Pressable>
        ))}

        {list.data ? (
          <Pager
            total={list.data.total}
            limit={list.data.limit}
            offset={offset}
            onChange={setOffset}
          />
        ) : null}
      </ScrollView>
      </AdminPage>

      <Sheet
        inline
        visible={Boolean(openId)}
        title="İlan incelemesi"
        subtitle={openId ? shortId(openId) : undefined}
        onClose={closeSheet}
        footer={
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm }}
          >
            <ActionPill label="Kapat" tone="neutral" onPress={closeSheet} />
            <ActionPill
              label={originalUri ? 'Yeniden yükle' : 'Orijinali incele'}
              icon="eye-outline"
              disabled={originalLoading || detail.loading}
              onPress={() => void openOriginal()}
            />
          </View>
        }
      >
        {detail.loading && !photo ? <LoadingBlock /> : null}
        {detail.error && !photo ? (
          <ErrorBlock message={detail.error} onRetry={detail.reload} />
        ) : null}
        {photo ? (
          <View style={{ gap: spacing.sm }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Satıcı yönetici profilini aç"
              onPress={() => router.push(`/admin/users/${photo.seller_id}`)}
            >
              <AppText variant="caption" color={colors.accent}>
                Satıcı profilini aç →
              </AppText>
            </Pressable>

            {canModerate ? (
              <SectionCard
                title="Akış görünürlüğü"
                subtitle={
                  photo.feed_hidden
                    ? 'Şu anda diğer kullanıcıların Keşfet akışında ve özel fotoğraf listesinde gizli.'
                    : 'Şu anda diğer kullanıcıların Keşfet akışında kilitli kart olarak görünüyor.'
                }
                right={
                  <StatusBadge
                    label={photo.feed_hidden ? 'Gizli' : 'Akışta'}
                    tone={photo.feed_hidden ? 'warning' : 'success'}
                  />
                }
              >
                {hideAction === null ? (
                  <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      {photo.feed_hidden ? (
                        <ActionPill
                          label="Akışta göster"
                          icon="eye"
                          onPress={() => {
                            setHideError(null);
                            setHideReason('');
                            setHideAction('show');
                          }}
                        />
                      ) : (
                        <ActionPill
                          label="Akıştan gizle"
                          icon="eye-off"
                          tone="danger"
                          onPress={() => {
                            setHideError(null);
                            setHideReason('');
                            setHideAction('hide');
                          }}
                        />
                      )}
                    </View>
                    <AppText variant="small" color={colors.muted}>
                      Satıcıya bildirim gitmez; ilan satıcının kendi ekranlarında görünmeye devam eder ve
                      dosyası arşivde kalır. Karar denetim kaydına işlenir.
                    </AppText>
                  </>
                ) : (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary}>
                      {hideAction === 'hide'
                        ? 'İlan diğer kullanıcıların Keşfet akışından ve özel fotoğraf listesinden düşer; o kullanıcılar ilana artık ulaşamaz.'
                        : 'İlan Keşfet akışında kilitli önizleme kartı olarak yeniden görünür; kullanıcı karta dokunup satın alabilir.'}
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      İşlem nedeni (zorunlu, en az 3 karakter)
                    </AppText>
                    <TextInput
                      value={hideReason}
                      onChangeText={setHideReason}
                      placeholder="Nedenini kısaca yazın…"
                      placeholderTextColor={colors.muted}
                      multiline
                      maxLength={500}
                      style={{
                        minHeight: 68,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.background,
                        padding: spacing.md,
                        fontSize: 15,
                        color: colors.text,
                        textAlignVertical: 'top',
                      }}
                    />
                    {hideError ? (
                      <AppText variant="caption" color={colors.danger}>
                        {hideError}
                      </AppText>
                    ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <ActionPill
                        label="Vazgeç"
                        tone="neutral"
                        disabled={hideBusy}
                        onPress={cancelHide}
                      />
                      <ActionPill
                        label={hideBusy ? 'Uygulanıyor…' : 'Uygula'}
                        icon={hideAction === 'hide' ? 'eye-off' : 'eye'}
                        tone={hideAction === 'hide' ? 'danger' : 'accent'}
                        disabled={hideBusy || hideReason.trim().length < 3}
                        onPress={() => void applyHide()}
                      />
                    </View>
                  </View>
                )}
              </SectionCard>
            ) : null}

            {canDelete && photo.status !== 'removed' ? (
              <SectionCard
                title="İlanı sil"
                subtitle="İlan satıcı, alıcı ve diğer tüm kullanıcılar için erişime kapanır."
              >
                {deleteConfirm ? (
                  <View style={{ gap: spacing.sm }}>
                    <AppText variant="small" color={colors.textSecondary}>
                      Bu işlem ilanı kalıcı olarak kullanıcı erişimine kapatır. Orijinal dosya arşivde
                      kalır; satıcıya bildirim gitmez. İlana ait açık şikâyetler kapatılır ve karar
                      denetim kaydına yazılır.
                    </AppText>
                    <AppText variant="caption" color={colors.textSecondary}>
                      Silme nedeni (zorunlu, en az 3 karakter)
                    </AppText>
                    <TextInput
                      value={deleteReason}
                      onChangeText={setDeleteReason}
                      placeholder="Nedenini kısaca yazın…"
                      placeholderTextColor={colors.muted}
                      multiline
                      maxLength={500}
                      style={{
                        minHeight: 68,
                        borderRadius: radius.md,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.background,
                        padding: spacing.md,
                        fontSize: 15,
                        color: colors.text,
                        textAlignVertical: 'top',
                      }}
                    />
                    {deleteError ? (
                      <AppText variant="caption" color={colors.danger}>
                        {deleteError}
                      </AppText>
                    ) : null}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <ActionPill
                        label="Vazgeç"
                        tone="neutral"
                        disabled={deleteBusy}
                        onPress={cancelDelete}
                      />
                      <ActionPill
                        label={deleteBusy ? 'Siliniyor…' : 'İlanı sil'}
                        icon="trash-outline"
                        tone="danger"
                        disabled={deleteBusy || deleteReason.trim().length < 3}
                        onPress={() => void applyDelete()}
                      />
                    </View>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                      <ActionPill
                        label="İlanı sil"
                        icon="trash-outline"
                        tone="danger"
                        onPress={() => {
                          setDeleteError(null);
                          setDeleteReason('');
                          setDeleteConfirm(true);
                        }}
                      />
                    </View>
                    <AppText variant="small" color={colors.muted}>
                      İlan tüm kullanıcılar için erişime kapanır; orijinal dosya arşivde kalır ve
                      karar gerekçesiyle birlikte denetim kaydına işlenir. Satıcıya bildirim gitmez.
                    </AppText>
                  </>
                )}
              </SectionCard>
            ) : null}

            <KeyValueList
              rows={[
                { label: 'Satıcı', value: `@${photo.seller.username ?? shortId(photo.seller_id)}` },
                {
                  label: 'Satıcı durumu',
                  value: photo.seller.account_status ?? '—',
                },
                { label: 'Alıcı', value: photo.buyer_username ? `@${photo.buyer_username}` : '—' },
                { label: 'İlan durumu', value: privatePhotoStatus(photo.status) },
                { label: 'Fiyat', value: `${fmtNumber(photo.price_coins)} coin` },
                {
                  label: 'Satış payı',
                  value: photo.purchase
                    ? `${fmtNumber(photo.purchase.seller_coins)} satıcı / ${fmtNumber(
                        photo.purchase.commission_coins
                      )} komisyon`
                    : 'Satış kaydı yok',
                },
                { label: 'Oluşturulma', value: fmtDateTime(photo.created_at) },
                { label: 'Satıldığı tarih', value: fmtDateTime(photo.sold_at) },
                { label: 'Kaldırılma', value: fmtDateTime(photo.removed_at) },
                { label: 'Kaldırma gerekçesi', value: photo.removal_reason ?? '—' },
                {
                  label: 'Akış görünürlüğü',
                  value: photo.feed_hidden
                    ? `${photo.feed_hidden_at ? fmtDateTime(photo.feed_hidden_at) : '—'} · ${
                        photo.feed_hidden_reason ?? '—'
                      }`
                    : 'Hayır',
                },
                {
                  label: 'Şikâyetler',
                  value: `${photo.report_count} toplam · ${photo.reports.filter(
                    (item) => item.status === 'open' || item.status === 'reviewing'
                  ).length} açık`,
                },
                {
                  label: 'Orijinal',
                  value: photo.has_original ? photo.content_type : 'Arşivde yok',
                },
              ]}
            />

            <SectionCard title="Başlık">
              <AppText variant="caption">{photo.caption?.trim() || 'Başlık yazılmamış.'}</AppText>
            </SectionCard>

            {originalUri ? (
              <View style={{ gap: spacing.xs }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Orijinali tam ekran aç"
                  onPress={() => setFullscreen(true)}
                >
                  <Image
                    source={{ uri: originalUri }}
                    style={{ width: '100%', aspectRatio: 0.8, borderRadius: radius.md, backgroundColor: colors.surfaceStrong }}
                    contentFit="cover"
                    transition={200}
                  />
                </Pressable>
                <AppText variant="small" color={colors.muted}>
                  Orijinal içerik (dokunmatik: tam ekran). Bu görüntüleme denetim kaydına işlenir.
                </AppText>
              </View>
            ) : null}
            {originalLoading ? <LoadingBlock label="Orijinal yükleniyor…" /> : null}
            {originalError ? <ErrorBlock message={originalError} onRetry={() => void openOriginal()} /> : null}

            <SectionCard title={`Şikâyetler (${photo.reports.length})`}>
              {photo.reports.length === 0 ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Bu ilana ait şikâyet kaydı yok.
                </AppText>
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {photo.reports.map((report) => (
                    <View key={report.id} style={{ gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                        <StatusBadge
                          label={report.status}
                          tone={
                            report.status === 'resolved'
                              ? 'danger'
                              : report.status === 'dismissed'
                                ? 'neutral'
                                : 'warning'
                          }
                        />
                        <AppText variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                          {report.reason ?? '—'} · @{report.reporter_username ?? '—'}
                        </AppText>
                      </View>
                      <AppText variant="small" color={colors.textSecondary}>
                        {fmtDateTime(report.created_at)}
                        {report.details ? ` · ${report.details}` : ''}
                        {report.resolution ? ` → ${report.resolution}` : ''}
                      </AppText>
                    </View>
                  ))}
                </View>
              )}
            </SectionCard>

            <SectionCard
              title={`Ekran görüntüsü denemeleri (${photo.screenshot_attempts.length})`}
            >
              {photo.screenshot_attempts.length === 0 ? (
                <AppText variant="small" color={colors.textSecondary}>
                  Bu ilanın içeriği görüntülemeye çalışılmamış.
                </AppText>
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {photo.screenshot_attempts.map((attempt) => (
                    <AppText key={attempt.id} variant="small" color={colors.textSecondary}>
                      {fmtDateTime(attempt.created_at)} · @{attempt.username ?? '—'} ·{' '}
                      {attemptSurface(attempt.surface)} · {attempt.platform} ·{' '}
                      {attempt.protection_state}
                    </AppText>
                  ))}
                </View>
              )}
            </SectionCard>
          </View>
        ) : null}
      </Sheet>

      <FullscreenImageModal
        inline
        visible={fullscreen && Boolean(originalUri)}
        uri={originalUri ?? ''}
        onClose={() => setFullscreen(false)}
      />
    </View>
  );
}
