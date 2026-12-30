import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import {
  adminRpc,
  type AdminStoryRow,
  type AdminStorySettings,
  type CursorPage,
} from '@/features/admin/api';
import { fmtDateTime, fmtRelative } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { STORY_STATUS_OPTIONS, storyStatus } from '@/features/admin/labels';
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
  ReasonSheet,
  SearchField,
  SectionCard,
  Sheet,
  StatusBadge,
} from '@/features/admin/ui';

type Cursor = { created_at: string; id: string } | null;

/**
 * Mobil hikâye moderasyonu. Web panelindeki aynı RPC sözleşmesini kullanır:
 * liste keyset imleçle ilerler, kaldırma `story.manage` ister ve medya temizleme
 * kuyruğuna düşer. Ayar sheet'i global `story_settings` satırını günceller.
 */
export default function AdminStoriesScreen() {
  const { has } = useAdmin();
  if (!has('story.view')) return <InfoBanner tone="warning">Hikâyeler için yetki gerekir.</InfoBanner>;
  return (
    <AdminPage>
      <AdminHeader title="Hikâyeler" subtitle="24 saatlik içerikler ve küresel ayarlar" />
      <StoriesTab canManage={has('story.manage')} />
    </AdminPage>
  );
}

function StoriesTab({ canManage }: { canManage: boolean }) {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [cursor, setCursor] = useState<Cursor>(null);
  const [stack, setStack] = useState<Cursor[]>([]);
  const [selected, setSelected] = useState<AdminStoryRow | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<CursorPage<AdminStoryRow>>('admin_list_stories', {
        p_status: status || null,
        p_search: debounced || null,
        p_cursor: cursor?.created_at ?? null,
        p_cursor_id: cursor?.id ?? null,
        p_limit: 20,
      }),
    [status, debounced, cursor]
  );
  const query = useAdminQuery(load);

  return (
    <View style={{ flex: 1, gap: spacing.sm }}>
      <SearchField
        value={search}
        onChangeText={(value) => {
          setSearch(value);
          setCursor(null);
          setStack([]);
        }}
        placeholder="Kullanıcı adı veya açıklama"
      />
      <ChipBar
        options={[{ value: '', label: 'Tümü' }, ...STORY_STATUS_OPTIONS]}
        value={status}
        onChange={(value) => {
          setStatus(value);
          setCursor(null);
          setStack([]);
        }}
      />
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}>
        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {canManage ? (
          <ActionPill
            label="Hikâye ayarları"
            icon="settings-outline"
            tone="neutral"
            onPress={() => setSettingsOpen(true)}
          />
        ) : null}
        {query.data && query.data.items.length === 0 ? (
          <EmptyBlock title="Hikâye bulunamadı" hint="Filtreyi veya aramayı değiştirin." />
        ) : null}
        {query.data?.items.map((story) => {
          const meta = storyStatus(story.expired && story.status === 'visible' ? 'expired' : story.status);
          const thumb = story.media[0]?.thumb_url ?? story.media[0]?.url ?? null;
          return (
            <Pressable key={story.id} accessibilityRole="button" onPress={() => setSelected(story)}>
              <SectionCard
                title={`@${story.username ?? '—'}`}
                subtitle={`${fmtRelative(story.created_at)}${
                  story.caption ? ` · ${story.caption.slice(0, 60)}` : ''
                }`}
                right={<StatusBadge label={meta.label} tone={meta.tone} />}
              >
                <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
                  {thumb ? (
                    <Image
                      source={{ uri: thumb }}
                      style={{ width: 54, height: 80, borderRadius: radius.md, backgroundColor: colors.surfaceStrong }}
                      resizeMode="cover"
                    />
                  ) : null}
                  <AppText variant="small" color={colors.textSecondary}>
                    {story.view_count} izlenme · {story.like_count} beğeni · {story.reply_count} yanıt ·{' '}
                    {story.report_count} şikâyet
                    <AppText variant="small" color={colors.muted}>
                      {`\n${story.media_count} segment · bitiş ${fmtDateTime(story.expires_at)}`}
                    </AppText>
                  </AppText>
                </View>
              </SectionCard>
            </Pressable>
          );
        })}
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {stack.length > 0 ? (
            <ActionPill
              label="Önceki sayfa"
              icon="chevron-back"
              tone="neutral"
              onPress={() => {
                const previous = stack[stack.length - 1];
                setStack(stack.slice(0, -1));
                setCursor(previous);
              }}
            />
          ) : null}
          {query.data?.next_cursor ? (
            <ActionPill
              label="Sonraki sayfa"
              icon="chevron-forward"
              onPress={() => {
                setStack([...stack, cursor]);
                setCursor(query.data?.next_cursor ?? null);
              }}
            />
          ) : null}
        </View>
      </ScrollView>

      {selected ? (
        <StorySheet
          story={selected}
          canManage={canManage}
          onClose={() => setSelected(null)}
          onChanged={() => {
            setSelected(null);
            query.reload();
          }}
        />
      ) : null}
      {settingsOpen ? (
        <StorySettingsSheet
          onClose={() => setSettingsOpen(false)}
          onSaved={() => {
            setSettingsOpen(false);
            query.reload();
          }}
        />
      ) : null}
    </View>
  );
}

function StorySheet({
  story,
  canManage,
  onClose,
  onChanged,
}: {
  story: AdminStoryRow;
  canManage: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const meta = storyStatus(story.expired && story.status === 'visible' ? 'expired' : story.status);

  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_remove_story', { p_story_id: story.id, p_reason: reason.trim() });
      setBusy(false);
      setConfirming(false);
      onChanged();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'İşlem tamamlanamadı.');
    }
  }

  return (
    <>
      <Sheet visible title="Hikâye detayı" subtitle={`@${story.username ?? '—'}`} onClose={onClose}>
        <ScrollView contentContainerStyle={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
            {story.media.map((item, index) => (
              <View key={`${item.url}-${index}`} style={{ width: 92, gap: 4 }}>
                <Image
                  source={{ uri: item.thumb_url ?? item.url }}
                  style={{
                    width: 92,
                    height: 138,
                    borderRadius: radius.md,
                    backgroundColor: colors.surfaceStrong,
                  }}
                  resizeMode="cover"
                />
                <AppText variant="small" color={colors.muted}>
                  #{index + 1} {item.kind === 'video' ? 'video' : 'foto'}
                </AppText>
              </View>
            ))}
          </View>
          {story.caption ? <AppText variant="body">{story.caption}</AppText> : null}
          <SectionCard title="Kayıt" right={<StatusBadge label={meta.label} tone={meta.tone} />}>
            <KeyValueList
              rows={[
                { label: 'Yayınlanma', value: fmtDateTime(story.created_at) },
                { label: 'Bitiş', value: `${fmtDateTime(story.expires_at)}${story.expired ? ' (doldu)' : ''}` },
                {
                  label: 'Konum',
                  value: story.location_label ? `${story.location_label} (${story.country_code ?? '—'})` : '—',
                },
                { label: 'İzlenme', value: String(story.view_count) },
                { label: 'Beğeni / yanıt', value: `${story.like_count} / ${story.reply_count}` },
                { label: 'Şikâyet', value: String(story.report_count) },
                { label: 'İnceleme güvenli', value: story.review_safe === null ? '—' : story.review_safe ? 'Evet' : 'Hayır' },
                {
                  label: 'Kaldırma',
                  value: story.removed_at ? `${fmtDateTime(story.removed_at)} · ${story.removal_reason ?? '—'}` : '—',
                },
              ]}
            />
          </SectionCard>
          {canManage && story.status !== 'removed' && story.status !== 'deleted' ? (
            <ActionPill
              label="Hikâyeyi kaldır"
              icon="trash-outline"
              tone="danger"
              onPress={() => {
                setError(null);
                setConfirming(true);
              }}
            />
          ) : null}
          {!canManage ? <InfoBanner tone="warning">Kaldırma için story.manage yetkisi gerekir.</InfoBanner> : null}
        </ScrollView>
      </Sheet>

      <ReasonSheet
        visible={confirming}
        title="Hikâyeyi kaldır"
        description="Hikâye tüm izleyicilerden gizlenir, medya temizleme kuyruğuna alınır ve denetim kaydına yazılır."
        reason={reason}
        onChangeReason={setReason}
        confirmLabel="Kaldır"
        danger
        busy={busy}
        error={error}
        confirmDisabled={reason.trim().length < 3}
        onCancel={() => {
          if (!busy) {
            setConfirming(false);
            setReason('');
          }
        }}
        onConfirm={() => void remove()}
      />
    </>
  );
}

interface Draft {
  enabled: boolean;
  max_segments: string;
  image_ms: string;
  max_video_seconds: string;
  max_image_bytes: string;
  max_video_bytes: string;
  daily_limit: string;
  link_allowed: boolean;
  location_allowed: boolean;
  ttl_hours: string;
}

function draftOf(settings: AdminStorySettings): Draft {
  return {
    enabled: settings.enabled,
    max_segments: String(settings.max_segments),
    image_ms: String(settings.image_ms),
    max_video_seconds: String(settings.max_video_seconds),
    max_image_bytes: String(settings.max_image_bytes),
    max_video_bytes: String(settings.max_video_bytes),
    daily_limit: String(settings.daily_limit),
    link_allowed: settings.link_allowed,
    location_allowed: settings.location_allowed,
    ttl_hours: String(settings.ttl_hours),
  };
}

const DRAFT_FIELDS: [keyof Draft, string][] = [
  ['max_segments', 'Segment sayısı'],
  ['image_ms', 'Foto süresi (ms)'],
  ['max_video_seconds', 'Maks. video (sn)'],
  ['max_image_bytes', 'Maks. foto (bayt)'],
  ['max_video_bytes', 'Maks. video (bayt)'],
  ['daily_limit', 'Günlük paylaşım limiti'],
  ['ttl_hours', 'Yayın süresi (saat)'],
];

function StorySettingsSheet({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const load = useCallback(() => adminRpc<AdminStorySettings>('story_client_settings'), []);
  const query = useAdminQuery(load);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = draft ?? (query.data ? draftOf(query.data) : null);

  async function save() {
    if (!current) return;
    setBusy(true);
    setError(null);
    try {
      await adminRpc('admin_update_story_settings', {
        p_patch: {
          enabled: current.enabled,
          max_segments: Number(current.max_segments),
          image_ms: Number(current.image_ms),
          max_video_seconds: Number(current.max_video_seconds),
          max_image_bytes: Number(current.max_image_bytes),
          max_video_bytes: Number(current.max_video_bytes),
          daily_limit: Number(current.daily_limit),
          link_allowed: current.link_allowed,
          location_allowed: current.location_allowed,
          ttl_hours: Number(current.ttl_hours),
        },
        p_reason: reason.trim() || null,
      });
      setBusy(false);
      onSaved();
    } catch (caught) {
      setBusy(false);
      setError(caught instanceof Error ? caught.message : 'Kaydedilemedi.');
    }
  }

  return (
    <ReasonSheet
      visible
      title="Hikâye ayarları"
      description="Tüm kullanıcılar için geçerli global limitler; değişiklik denetim kaydına yazılır."
      reason={reason}
      onChangeReason={setReason}
      confirmLabel="Kaydet"
      busy={busy}
      error={error}
      confirmDisabled={!current || reason.trim().length < 3}
      onCancel={() => {
        if (!busy) onClose();
      }}
      onConfirm={() => void save()}
    >
      {query.loading && !current ? <LoadingBlock /> : null}
      {query.error && !current ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
      {current ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <ActionPill
              label={current.enabled ? 'Özellik açık ✓' : 'Özelliği aç'}
              onPress={() => setDraft({ ...current, enabled: true })}
            />
            <ActionPill
              label={current.enabled ? 'Özelliği kapat' : 'Özellik kapalı ✓'}
              tone="danger"
              onPress={() => setDraft({ ...current, enabled: false })}
            />
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <ActionPill
              label={current.link_allowed ? 'Bağlantı açık ✓' : 'Bağlantıyı aç'}
              tone="neutral"
              onPress={() => setDraft({ ...current, link_allowed: !current.link_allowed })}
            />
            <ActionPill
              label={current.location_allowed ? 'Konum açık ✓' : 'Konumu aç'}
              tone="neutral"
              onPress={() => setDraft({ ...current, location_allowed: !current.location_allowed })}
            />
          </View>
          {DRAFT_FIELDS.map(([key, label]) => (
            <View key={key} style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {label}
              </AppText>
              <TextInput
                value={current[key] as string}
                onChangeText={(value) => setDraft({ ...current, [key]: value })}
                keyboardType="number-pad"
                style={styles.field}
                placeholderTextColor={colors.muted}
              />
            </View>
          ))}
        </View>
      ) : null}
    </ReasonSheet>
  );
}

const styles = themedStyles(() => ({
  field: {
    height: 46,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    color: colors.text,
    fontSize: 15,
  },
}));
