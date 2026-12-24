import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminErrorMessage } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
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
  SectionCard,
  SearchField,
  StatGrid,
  StatTile,
  StatusBadge,
  TabsBar,
} from '@/features/admin/ui';
import { SettingsPanel } from '@/features/announcements/admin/SettingsPanel';
import type { AdminAnnouncementRow, AdminSettingsRow } from '@/features/announcements/adminApi';
import {
  ANNOUNCEMENT_STATUSES,
  CATEGORY_OPTIONS,
  STATUS_LABELS,
  STATUS_TONES,
  URGENCY_OPTIONS,
  deleteAnnouncement,
  getAnnouncementSettings,
  listAnnouncements,
  setAnnouncementStatus,
} from '@/features/announcements/adminApi';

/**
 * 5. bölüm — duyuru yönetim ekranı. Özet kutuları, filtreli liste ve platform
 * ayarları tek yerde. Satırın kendisi sihirbaza gider; hızlı durum geçişleri
 * burada da var, çünkü yönetici en sık “yayına al / duraklat” yapıyor.
 *
 * Sayaçlar sunucudan gelen toplama sütunlardır (banner_shows/detail_views/
 * link_taps/inline_taps/readers); istemci hiçbir sayıyı yeniden hesaplamaz.
 */

const PAGE_SIZE = 25;

const STATUS_FILTERS = [
  { value: 'all', label: 'Tümü' },
  ...ANNOUNCEMENT_STATUSES.map((value) => ({ value, label: STATUS_LABELS[value] }))
];

const CATEGORY_FILTERS = [
  { value: 'all', label: 'Tüm türler' },
  ...CATEGORY_OPTIONS.map((option) => ({ value: option.value, label: option.label }))
];

export default function AdminAnnouncementsScreen() {
  const router = useRouter();
  const { has } = useAdmin();
  const [tab, setTab] = useState('list');
  const [status, setStatus] = useState('all');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState<{ row: AdminAnnouncementRow; status: string } | null>(null);
  const [removal, setRemoval] = useState<AdminAnnouncementRow | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<AdminSettingsRow | null>(null);

  const query = useDebouncedValue(search, 350);
  const list = useAdminQuery(
    useCallback(
      () =>
        listAnnouncements({
          status: status === 'all' ? null : status,
          category: category === 'all' ? null : category,
          q: query.trim() || null,
          limit: PAGE_SIZE,
          offset,
        }),
      [category, offset, query, status]
    )
  );

  const summary = list.data?.summary ?? null;
  const manage = has('app_announcements.manage');

  const filters = useMemo(
    () => status !== 'all' || category !== 'all' || Boolean(query.trim()),
    [category, query, status]
  );

  if (!has('app_announcements.view')) {
    return (
      <AdminPage>
        <AdminHeader title="Duyuru Yönetimi" />
        <InfoBanner tone="danger">
          Duyuru yönetimi için app_announcements.view yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const runStatus = async () => {
    if (!action) return;
    setBusy(true);
    setError(null);
    try {
      await setAnnouncementStatus(action.row.id, action.status as never, reason.trim() || null);
      setAction(null);
      setReason('');
      list.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const runDelete = async () => {
    if (!removal) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAnnouncement(removal.id, reason.trim());
      setRemoval(null);
      setReason('');
      list.reload();
    } catch (caught) {
      setError(adminErrorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminPage>
      <AdminHeader
        title="Duyuru Yönetimi"
        subtitle="Banner, duyuru merkezi, çeviriler ve metin içi butonlar"
        right={
          manage ? (
            <ActionPill
              label="Yeni duyuru"
              icon="add"
              onPress={() => router.push('/admin/announcements/new')}
            />
          ) : null
        }
      />

      <TabsBar
        tabs={[
          { key: 'list', label: 'Duyurular' },
          { key: 'settings', label: 'Platform ayarları' },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'settings' ? (
        <SettingsTab loaded={settings} onLoaded={setSettings} manage={manage} />
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
          {summary ? (
            <StatGrid>
              <StatTile label="Toplam duyuru" value={fmtNumber(summary.total)} hint={`${summary.locales} dilde kayıt`} />
              <StatTile label="Yayında" value={fmtNumber(summary.live)} tone="success" hint="bannerda ve merkezde" />
              <StatTile label="Planlandı" value={fmtNumber(summary.scheduled)} tone="accent" hint="cron saatinde açılır" />
              <StatTile label="Taslak" value={fmtNumber(summary.draft)} hint="yayın kapısını bekliyor" />
              <StatTile label="Makine çevirisi onay bekliyor" value={fmtNumber(summary.pending_machine)} tone="danger" hint="onaysız yayınlanmaz" />
              <StatTile label="Push açık" value={fmtNumber(summary.push_on)} hint="duraklatmada kuyruk durur" />
              <StatTile label="Banner gösterimi" value={fmtNumber(summary.banner_shows)} />
              <StatTile label="Detay görüntüleme" value={fmtNumber(summary.detail_views)} />
              <StatTile label="Okuyan kullanıcı" value={fmtNumber(summary.readers)} />
              <StatTile label="Buton dokunuşu" value={fmtNumber(summary.link_taps + summary.inline_taps)} hint="alt bağlantı + metin içi" />
            </StatGrid>
          ) : null}

          <SectionCard title="Filtreler">
            <View style={{ gap: spacing.sm }}>
              <SearchField
                value={search}
                onChangeText={(value) => {
                  setSearch(value);
                  setOffset(0);
                }}
                placeholder="Başlık, kod veya özet içinde ara…"
              />
              <ChipBar
                options={STATUS_FILTERS}
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setOffset(0);
                }}
              />
              <ChipBar
                options={CATEGORY_FILTERS}
                value={category}
                onChange={(value) => {
                  setCategory(value);
                  setOffset(0);
                }}
              />
            </View>
          </SectionCard>

          {list.loading && !list.data ? <LoadingBlock label="Duyurular yükleniyor…" /> : null}
          {list.error ? <ErrorBlock message={list.error} onRetry={list.reload} /> : null}

          {list.data ? (
            <SectionCard
              title={`${fmtNumber(list.data.total)} kayıt`}
              subtitle={filters ? 'Filtre uygulanmış sonuçlar' : 'Yeniden eskiye'}
            >
              {!list.data.items.length ? (
                <EmptyBlock
                  title="Bu filtrelerde duyuru yok"
                  hint="Filtreleri temizle ya da yeni bir duyuru oluştur."
                />
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {list.data.items.map((row) => (
                    <AnnouncementRow
                      key={row.id}
                      row={row}
                      manage={manage}
                      onOpen={() => router.push(`/admin/announcements/${row.id}`)}
                      onStatus={(next) => {
                        setError(null);
                        setReason('');
                        setAction({ row, status: next });
                      }}
                      onDelete={() => {
                        setError(null);
                        setReason('');
                        setRemoval(row);
                      }}
                    />
                  ))}
                </View>
              )}
              <Pager
                total={list.data.total}
                limit={list.data.limit}
                offset={list.data.offset}
                onChange={setOffset}
              />
            </SectionCard>
          ) : null}
        </ScrollView>
      )}

      <ReasonSheet
        visible={Boolean(action)}
        title={action ? `“${action.row.title || action.row.code}” → ${STATUS_LABELS[action.status as never]}` : ''}
        description="Durum geçişi sunucuda denenir; İngilizce onayı veya buton hedefi eksikse yayınlanmaz."
        reason={reason}
        onChangeReason={setReason}
        reasonLabel={
          action?.status === 'paused' || action?.status === 'archived'
            ? 'İşlem nedeni (en az 3 karakter)'
            : 'İşlem nedeni (opsiyonel)'
        }
        danger={action?.status === 'archived'}
        busy={busy}
        error={error}
        confirmDisabled={
          (action?.status === 'paused' || action?.status === 'archived') && reason.trim().length < 3
        }
        onCancel={() => {
          setAction(null);
          setReason('');
        }}
        onConfirm={runStatus}
      />

      <ReasonSheet
        visible={Boolean(removal)}
        title={removal ? `“${removal.title || removal.code}” silinsin mi?` : ''}
        description="Yayındaki veya planlanmış duyuru silinemez; önce duraklat ya da arşivle. Silme, ölçüm satırlarını da kaldırır."
        reason={reason}
        onChangeReason={setReason}
        danger
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          setRemoval(null);
          setReason('');
        }}
        onConfirm={runDelete}
      />
    </AdminPage>
  );
}

function AnnouncementRow({
  row,
  manage,
  onOpen,
  onStatus,
  onDelete
}: {
  row: AdminAnnouncementRow;
  manage: boolean;
  onOpen: () => void;
  onStatus: (status: string) => void;
  onDelete: () => void;
}) {
  const window = `${dateLabel(row.starts_at)}${row.ends_at ? ` → ${dateLabel(row.ends_at)}` : ' → süresiz'}`;
  const deletable = row.status === 'draft' || row.status === 'paused' || row.status === 'expired' || row.status === 'archived';
  return (
    <View
      style={{
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <Pressable accessibilityRole="button" onPress={onOpen} style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
          <AppText variant="body" style={{ flex: 1, fontWeight: '600' }} numberOfLines={2}>
            {row.title || 'Başlıksız duyuru'}
          </AppText>
          <StatusBadge label={STATUS_LABELS[row.status]} tone={STATUS_TONES[row.status]} />
        </View>
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {row.code} · {categoryLabel(row.category)} · {urgencyLabel(row.urgency)} · kaynak {row.source_locale}
        </AppText>
        <AppText variant="small" color={colors.textSecondary}>
          {window}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md, paddingTop: 2 }}>
          <Counter label="Banner" value={row.banner_shows} />
          <Counter label="Detay" value={row.detail_views} />
          <Counter label="Okuyan" value={row.readers} />
          <Counter label="Buton" value={row.link_taps + row.inline_taps} />
          <Counter label="Çeviri" value={0} text={`${row.translations.completed}/${row.translations.total} onaylı`} />
          <Counter label="Çip" value={row.chips} />
        </View>
        {row.blocking ? (
          <AppText variant="small" color={colors.danger}>
            {row.blocking} yayın engeli var — sihirbazın kontrol listesine bak.
          </AppText>
        ) : null}
      </Pressable>
      {manage ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {row.status === 'live' ? (
            <ActionPill label="Duraklat" icon="pause-circle-outline" tone="neutral" onPress={() => onStatus('paused')} />
          ) : null}
          {row.status !== 'live' && row.status !== 'archived' ? (
            <ActionPill label="Yayına al" icon="rocket-outline" disabled={Boolean(row.blocking)} onPress={() => onStatus('live')} />
          ) : null}
          {row.status !== 'archived' ? (
            <ActionPill label="Arşivle" icon="archive-outline" tone="neutral" onPress={() => onStatus('archived')} />
          ) : null}
          {deletable ? <ActionPill label="Sil" icon="trash-outline" tone="danger" onPress={onDelete} /> : null}
          <ActionPill label="Düzenle" icon="create-outline" onPress={onOpen} />
        </View>
      ) : null}
    </View>
  );
}

function Counter({ label, value, text }: { label: string; value: number; text?: string }) {
  return (
    <AppText variant="small" color={colors.textSecondary}>
      {label}: <AppText variant="small" style={{ fontWeight: '700' }}>{text ?? fmtNumber(value)}</AppText>
    </AppText>
  );
}

function SettingsTab({
  loaded,
  onLoaded,
  manage,
}: {
  loaded: AdminSettingsRow | null;
  onLoaded: (row: AdminSettingsRow) => void;
  manage: boolean;
}) {
  const settings = useAdminQuery(useCallback(() => getAnnouncementSettings(), []));
  const row = loaded ?? settings.data;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.md }}>
      {!manage ? (
        <InfoBanner tone="warning">
          Ayarları değiştirmek için app_announcements.manage yetkisi gerekir; panel salt okunur.
        </InfoBanner>
      ) : null}
      {settings.loading && !row ? <LoadingBlock label="Ayarlar yükleniyor…" /> : null}
      {settings.error && !row ? <ErrorBlock message={settings.error} onRetry={settings.reload} /> : null}
      {row ? (
        <SectionCard
          title="Banner ve duyuru merkezi ayarları"
          subtitle="Animasyon simülasyonu gerçek şeridi çizdirir; kaydetmeden dene."
          right={<Ionicons name="options-outline" size={18} color={colors.textSecondary} />}
        >
          <SettingsPanel key={`${row.id}:${row.updated_at ?? ''}`} initial={row} onSaved={onLoaded} />
        </SectionCard>
      ) : null}
    </ScrollView>
  );
}

function categoryLabel(category: string): string {
  return CATEGORY_OPTIONS.find((option) => option.value === category)?.label ?? category;
}

function urgencyLabel(urgency: string): string {
  return URGENCY_OPTIONS.find((option) => option.value === urgency)?.label ?? urgency;
}

function dateLabel(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
