import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage, adminRpc } from '@/features/admin/api';
import { fmtDateTime } from '@/features/admin/format';
import { useAdminQuery } from '@/features/admin/hooks';
import {
  normalizeAdminPopupAnnouncements,
  type AdminPopupAnnouncement,
} from '@/features/announcements/types';
import {
  AnnouncementPreviewModal,
  PopupAnnouncementEditor,
} from '@/features/admin/PopupAnnouncementEditor';
import { ANNOUNCEMENT_STATUS_META } from '@/features/admin/popupAnnouncements';
import {
  ActionPill,
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  SectionCard,
  StatusBadge,
} from '@/features/admin/ui';

/**
 * Açılır Duyurular — yöneticinin mobil panelden tam ekran duyuru kartları
 * hazırladığı, canlı önizlediği ve yayınladığı ekran.
 *
 * Sunucu sözleşmesi: supabase/migrations/20270615000100_popup_announcements.sql
 *   admin_list_popup_announcements           → announcements.view
 *   admin_save_popup_announcement            → announcements.manage
 *   admin_set_popup_announcement_status      → announcements.manage
 *   admin_delete_popup_announcement          → announcements.manage
 */
export default function AdminAnnouncementsScreen() {
  const { has } = useAdmin();
  const canView = has('announcements.view');
  const canManage = has('announcements.manage');

  const [editing, setEditing] = useState<{ row: AdminPopupAnnouncement | null } | null>(null);
  const [preview, setPreview] = useState<{
    eyebrow: string;
    cards: AdminPopupAnnouncement['cards'];
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useAdminQuery(
    useCallback(async () => {
      const result = await adminRpc<{ items?: unknown }>('admin_list_popup_announcements');
      return normalizeAdminPopupAnnouncements(result?.items ?? result);
    }, []),
    canView
  );

  const changeStatus = async (row: AdminPopupAnnouncement, status: 'published' | 'hidden') => {
    if (busyId) return;
    setBusyId(row.id);
    setActionError(null);
    setFeedback(null);
    try {
      await adminRpc<unknown>('admin_set_popup_announcement_status', {
        p_id: row.id,
        p_status: status,
        p_reason: null,
      });
      setFeedback(
        status === 'published'
          ? `“${row.eyebrow}” yayınlandı. Kullanıcılar kapatmadıysa güncel sürüm bir kez gösterilir.`
          : `“${row.eyebrow}” gizlendi; yeni kullanıcılara artık gösterilmez.`
      );
      query.reload();
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  const removeRow = async (row: AdminPopupAnnouncement) => {
    if (busyId) return;
    setBusyId(row.id);
    setActionError(null);
    setFeedback(null);
    try {
      await adminRpc<unknown>('admin_delete_popup_announcement', {
        p_id: row.id,
        p_reason: null,
      });
      setFeedback(`“${row.eyebrow}” duyurusu silindi.`);
      query.reload();
    } catch (caught) {
      setActionError(adminErrorMessage(caught));
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = (row: AdminPopupAnnouncement) => {
    Alert.alert(
      'Duyuruyu sil',
      `“${row.eyebrow}” kalıcı olarak silinsin mi? Kullanıcıların kapatma kayıtları da silinir.`,
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Sil', style: 'destructive', onPress: () => void removeRow(row) },
      ]
    );
  };

  if (editing) {
    return (
      <PopupAnnouncementEditor
        key={editing.row?.id ?? 'new'}
        initial={editing.row}
        onCancel={() => setEditing(null)}
        onSaved={(message) => {
          setEditing(null);
          setActionError(null);
          setFeedback(message);
          query.reload();
        }}
      />
    );
  }

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Açılır Duyurular" />
        <InfoBanner tone="danger">
          Açılır duyuruları görmek için duyuru görüntüleme yetkisi (announcements.view) gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = query.data ?? [];

  return (
    <AdminPage>
      <AdminHeader
        title="Açılır Duyurular"
        subtitle="Tam ekran duyuru kartları: metin, resim, video, bağlantı ve canlı önizleme"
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
          Yayınlanan duyuru, kullanıcı uygulamaya girdiğinde komisyon tanıtım kartlarıyla aynı
          tasarımda tam ekran gösterilir. Kullanıcı kartı kapatınca aynı sürüm bir daha gösterilmez;
          içerik değiştirilip yeniden yayınlanırsa güncel hâli bir kez daha görünür.
        </InfoBanner>

        {feedback ? <InfoBanner>{feedback}</InfoBanner> : null}
        {actionError ? <InfoBanner tone="danger">{actionError}</InfoBanner> : null}

        {!canManage ? (
          <InfoBanner tone="warning">
            Görüntüleme yetkisiyle çalışıyorsun: duyuruları görebilir ve önizleyebilirsin; yeni duyuru
            oluşturamaz, yayınlayamaz veya silemezsin (announcements.manage gerekir).
          </InfoBanner>
        ) : null}

        {canManage ? (
          <Button
            label="Yeni duyuru oluştur"
            onPress={() => {
              setFeedback(null);
              setActionError(null);
              setEditing({ row: null });
            }}
          />
        ) : null}

        {query.loading && !query.data ? <LoadingBlock label="Duyurular yükleniyor…" /> : null}
        {query.error && !query.data ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && query.error ? (
          <ErrorBlock message={query.error} onRetry={query.reload} />
        ) : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Henüz duyuru yok"
            hint="“Yeni duyuru oluştur” ile ilk tam ekran duyuruyu hazırlayın; önizleyip yayınlayın."
          />
        ) : null}

        {rows.map((row) => {
          const statusMeta = ANNOUNCEMENT_STATUS_META[row.status];
          const busy = busyId === row.id;
          return (
            <SectionCard key={row.id}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="heading" numberOfLines={2}>
                    {row.eyebrow}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary}>
                    Sürüm v{row.revision} · {row.cards.length} kart · Öncelik {row.priority}
                  </AppText>
                </View>
                <StatusBadge label={statusMeta.label} tone={statusMeta.tone} />
              </View>

              {row.cards.length > 0 ? (
                <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
                  {row.cards.map((card) => card.title).join(' · ')}
                </AppText>
              ) : null}

              <AppText variant="caption" color={colors.muted}>
                Kartı kapatan: {row.dismissedCount} kullanıcı
                {row.status === 'published' && row.publishedAt
                  ? ` · Yayın: ${fmtDateTime(row.publishedAt)}`
                  : ''}
              </AppText>
              <AppText variant="caption" color={colors.muted}>
                Güncellendi: {fmtDateTime(row.updatedAt)}
              </AppText>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs }}>
                <ActionPill
                  label="Önizle"
                  icon="eye-outline"
                  tone="neutral"
                  onPress={() => {
                    setFeedback(null);
                    setActionError(null);
                    setPreview({ eyebrow: row.eyebrow, cards: row.cards });
                  }}
                />
                {canManage ? (
                  <ActionPill
                    label="Düzenle"
                    icon="create-outline"
                    tone="neutral"
                    disabled={busy}
                    onPress={() => {
                      setFeedback(null);
                      setActionError(null);
                      setEditing({ row });
                    }}
                  />
                ) : null}
                {canManage && row.status === 'published' ? (
                  <ActionPill
                    label="Gizle"
                    icon="eye-off-outline"
                    tone="neutral"
                    disabled={busy}
                    onPress={() => void changeStatus(row, 'hidden')}
                  />
                ) : null}
                {canManage && row.status !== 'published' ? (
                  <ActionPill
                    label="Yayınla"
                    icon="rocket-outline"
                    tone="accent"
                    disabled={busy}
                    onPress={() => void changeStatus(row, 'published')}
                  />
                ) : null}
                {canManage ? (
                  <ActionPill
                    label="Sil"
                    icon="trash-outline"
                    tone="danger"
                    disabled={busy}
                    onPress={() => confirmDelete(row)}
                  />
                ) : null}
              </View>
            </SectionCard>
          );
        })}
      </ScrollView>

      <AnnouncementPreviewModal
        visible={preview !== null}
        eyebrow={preview?.eyebrow ?? ''}
        cards={preview?.cards ?? []}
        onClose={() => setPreview(null)}
      />
    </AdminPage>
  );
}
