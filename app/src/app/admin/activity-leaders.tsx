import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { colors, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { adminRpc } from '@/features/admin/api';
import { fmtNumber } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { accountStatus, type Tone } from '@/features/admin/labels';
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
} from '@/features/admin/ui';
import { UserRestrictionsSheet } from '@/features/admin/UserRestrictionsSheet';

type Metric = 'messages' | 'calls' | 'posts';

interface LeaderRow {
  user_id: string;
  username: string;
  first_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  account_status: string;
  message_daily_limit: number | null;
  post_daily_limit: number | null;
  posts_blocked: boolean;
  messages_sent: number;
  calls_started: number;
  posts_created: number;
  metric_value: number;
}

interface LeadersPayload {
  metric: Metric;
  days: number;
  limit: number;
  offset: number;
  total: number;
  items: LeaderRow[];
}

const LIMIT = 25;

const METRICS: { value: Metric; label: string; column: string }[] = [
  { value: 'messages', label: 'Mesaj', column: 'Gönderilen mesaj' },
  { value: 'calls', label: 'Arama', column: 'Başlatılan arama' },
  { value: 'posts', label: 'Gönderi', column: 'Paylaşılan gönderi' },
];

const DAY_OPTIONS = [
  { value: '1', label: 'Son 1 gün' },
  { value: '7', label: 'Son 7 gün' },
  { value: '30', label: 'Son 30 gün' },
  { value: '90', label: 'Son 90 gün' },
];

export default function AdminActivityLeadersScreen() {
  const router = useRouter();
  const { me, has } = useAdmin();
  const canView = has('users.view');
  const canManage = has('users.manage');

  const [metric, setMetric] = useState<Metric>('messages');
  const [days, setDays] = useState(7);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const debounced = useDebouncedValue(search);

  const load = useCallback(
    () =>
      adminRpc<LeadersPayload>('admin_activity_leaders', {
        p_metric: metric,
        p_days: days,
        p_search: debounced.trim() || null,
        p_limit: LIMIT,
        p_offset: offset,
      }),
    [metric, days, debounced, offset]
  );
  const query = useAdminQuery(load, canView);

  const [target, setTarget] = useState<LeaderRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Aktivite Liderleri" />
        <InfoBanner tone="danger">
          Aktivite sıralamasını görmek için kullanıcı görüntüleme yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const rows = query.data?.items ?? [];
  const total = query.data?.total ?? 0;
  const metricMeta = METRICS.find((item) => item.value === metric) ?? METRICS[0];

  return (
    <AdminPage>
      <AdminHeader
        title="Aktivite Liderleri"
        subtitle="Dönem içinde en çok mesaj atan, en çok arama başlatan ve en çok gönderi paylaşan hesaplar"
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
        {notice ? <InfoBanner>{notice}</InfoBanner> : null}

        <ChipBar
          options={METRICS.map((item) => ({ value: item.value, label: item.label }))}
          value={metric}
          onChange={(value) => {
            if (value === 'messages' || value === 'calls' || value === 'posts') {
              setMetric(value);
              setOffset(0);
            }
          }}
          scroll={false}
        />
        <ChipBar
          options={DAY_OPTIONS}
          value={String(days)}
          onChange={(value) => {
            const next = Number(value);
            if (Number.isFinite(next) && next > 0) {
              setDays(next);
              setOffset(0);
            }
          }}
        />
        <SearchField
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setOffset(0);
          }}
          placeholder="Kullanıcı adı, isim veya ID ara…"
        />

        {query.loading && !query.data ? <LoadingBlock /> : null}
        {query.error ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
        {query.data && rows.length === 0 ? (
          <EmptyBlock
            title="Kayıt bulunamadı"
            hint={
              search.trim()
                ? 'Aramayla eşleşen etkinlik yok.'
                : 'Bu dönemde seçilen ölçüte göre etkinlik yok.'
            }
          />
        ) : null}

        {rows.map((row, index) => {
          const status = accountStatus(row.account_status);
          const own = row.user_id === me?.user_id;
          const restricted =
            row.message_daily_limit != null || row.post_daily_limit != null || row.posts_blocked;
          const badges: { label: string; tone: Tone }[] = [];
          if (row.message_daily_limit != null) {
            badges.push({ label: `Mesaj: günde ${row.message_daily_limit}`, tone: 'warning' });
          }
          if (row.posts_blocked) {
            badges.push({ label: 'Gönderi kapalı', tone: 'danger' });
          } else if (row.post_daily_limit != null) {
            badges.push({ label: `Gönderi: günde ${row.post_daily_limit}`, tone: 'warning' });
          }
          return (
            <SectionCard
              key={`${row.user_id}-${index}`}
              title={`#${offset + index + 1} @${row.username}`}
              subtitle={[row.first_name, row.country_code].filter(Boolean).join(' · ') || undefined}
              right={<Badge label={status.label} tone={status.tone} />}
            >
              <View style={{ gap: 4 }}>
                <AppText variant="heading" color={colors.accent}>
                  {`${metricMeta.column}: ${fmtNumber(row.metric_value)}`}
                </AppText>
                <AppText variant="small" color={colors.textSecondary}>
                  {`Mesaj: ${fmtNumber(row.messages_sent)} · Arama: ${fmtNumber(
                    row.calls_started
                  )} · Gönderi: ${fmtNumber(row.posts_created)}`}
                </AppText>
              </View>

              {restricted ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {badges.map((badge) => (
                    <Badge key={badge.label} label={badge.label} tone={badge.tone} />
                  ))}
                </View>
              ) : (
                <AppText variant="caption" color={colors.muted}>
                  Kısıt yok
                </AppText>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <ActionPill
                  label="Kullanıcıyı aç"
                  icon="person-outline"
                  tone="neutral"
                  onPress={() => router.push(`/admin/users/${row.user_id}`)}
                />
                {canManage && !own ? (
                  <ActionPill
                    label="Kısıtla"
                    icon="shield-outline"
                    tone="danger"
                    onPress={() => {
                      setNotice(null);
                      setTarget(row);
                    }}
                  />
                ) : null}
              </View>
              {canManage && own ? (
                <AppText variant="caption" color={colors.muted}>
                  Kendi hesabınıza kısıt uygulayamazsınız.
                </AppText>
              ) : null}
            </SectionCard>
          );
        })}

        {query.data && rows.length > 0 ? (
          <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
        ) : null}
      </ScrollView>

      {target ? (
        <UserRestrictionsSheet
          visible={target !== null}
          userId={target.user_id}
          username={target.username}
          onClose={() => setTarget(null)}
          onSaved={(message) => {
            setTarget(null);
            setNotice(message);
            query.reload();
          }}
        />
      ) : null}
    </AdminPage>
  );
}
