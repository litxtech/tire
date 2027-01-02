import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminPlatformInvites,
  type AdminPlatformInviteRow,
  type AdminPlatformInvitesResponse,
} from '@/features/admin/api';
import { chatPersonHandle, chatPersonName } from '@/features/admin/chatAudit';
import { fmtDateTime, fmtNumber, fmtRelative, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import {
  AdminHeader,
  AdminPage,
  EmptyBlock,
  ErrorBlock,
  InfoBanner,
  LoadingBlock,
  Pager,
  SearchField,
  SegmentedControl,
} from '@/features/admin/ui';

/**
 * Sakıncalı Platform Yönlendirmesi — kullanıcıları Telegram / WhatsApp /
 * Instagram vb. platformlara taşımaya çalışan davetlerin tek listesi.
 *
 * İki kaynak birleşir:
 *   * Sohbet mesajı: kayıtlı mesajlar sunucuda yazılırken otomatik taranır;
 *     "Sohbeti aç" ilgili sohbet kaydına gider.
 *   * Arama içi sohbet: görüşme sırasındaki yazılar yeni sürüm istemciyle
 *     arka planda kaydedilir; "Arama yazılarını gör" o aramanın TÜM yazılarını
 *     işaretliler vurgulu gösterir.
 *
 * Salt okunurdur; yalnızca `chats.view` yetkisi olan yöneticiler erişir ve
 * sunucu her çağrıda yetkiyi yeniden doğrular.
 */

const LIMIT = 25;

type SourceTab = 'all' | 'message' | 'call';

const TABS: { value: SourceTab; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'message', label: 'Mesajlar' },
  { value: 'call', label: 'Arama içi' },
];

const SEVERITY_META: Record<number, { label: string; tone: 'danger' | 'warning' | 'accent' | 'neutral' }> = {
  4: { label: 'Kritik', tone: 'danger' },
  3: { label: 'Yüksek', tone: 'warning' },
  2: { label: 'Orta', tone: 'accent' },
  1: { label: 'Düşük', tone: 'neutral' },
};

function severityMeta(value: number | null | undefined) {
  return SEVERITY_META[Number(value ?? 0)] ?? SEVERITY_META[2];
}

function InviteCard({
  row,
  onOpenChat,
  onOpenCall,
}: {
  row: AdminPlatformInviteRow;
  onOpenChat: (conversationId: string) => void;
  onOpenCall: (callId: string) => void;
}) {
  const meta = severityMeta(row.max_severity);
  const name = chatPersonName({
    first_name: row.sender_first_name,
    last_name: row.sender_last_name,
    username: row.sender_username,
  });
  const handle = chatPersonHandle({ username: row.sender_username });
  const when = fmtRelative(row.message_at) || fmtDateTime(row.message_at);
  const canOpenChat = row.source === 'message' && Boolean(row.conversation_id);
  const canOpenCall = row.source === 'call' && Boolean(row.call_id);

  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.xs,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Avatar uri={row.sender_avatar_url} name={name} size={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
            {name}
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {handle ? `${handle} · ` : ''}
            {when}
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
        <Badge
          label={row.source === 'call' ? 'Arama içi sohbet' : 'Sohbet mesajı'}
          tone={row.source === 'call' ? 'accent' : 'neutral'}
        />
        <Badge label={`${meta.label} risk`} tone={meta.tone} />
      </View>

      <View
        style={{
          backgroundColor: colors.surfaceStrong,
          borderRadius: radius.md,
          padding: spacing.sm,
        }}
      >
        <AppText variant="body" numberOfLines={4}>
          {row.body}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
        {row.terms.map((term) => (
          <View
            key={`${row.ref_id}:${term.term}`}
            style={{
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
              borderRadius: radius.full,
              backgroundColor: colors.dangerSoft,
            }}
          >
            <AppText variant="small" color={colors.danger}>
              {term.term}
            </AppText>
          </View>
        ))}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: 2 }}>
        <Pressable
          accessibilityRole="button"
          disabled={row.source === 'message' ? !canOpenChat : !canOpenCall}
          onPress={() =>
            row.source === 'message'
              ? row.conversation_id && onOpenChat(row.conversation_id)
              : row.call_id && onOpenCall(row.call_id)
          }
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            minHeight: 36,
            paddingHorizontal: spacing.md,
            borderRadius: radius.full,
            backgroundColor: colors.accentSoft,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Ionicons
            name={row.source === 'call' ? 'call-outline' : 'chatbubble-ellipses-outline'}
            size={14}
            color={colors.accent}
          />
          <AppText variant="small" color={colors.accent}>
            {row.source === 'call' ? 'Arama yazılarını gör' : 'Sohbeti aç'}
          </AppText>
        </Pressable>
        <AppText variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>
          {row.source === 'message'
            ? `Sohbet ${shortId(row.conversation_id)}`
            : `Arama ${shortId(row.call_id)}`}
        </AppText>
      </View>
    </View>
  );
}

export default function AdminPlatformInvitesScreen() {
  const { has } = useAdmin();
  const router = useRouter();
  const canView = has('chats.view');

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 350);
  const [rawTab, setTab] = useState<SourceTab>('all');
  const canTab = useAdminTabGate('platform_invites');
  const visibleTabs = useMemo(() => TABS.filter((item) => canTab(item.value)), [canTab]);
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.value ?? rawTab) as SourceTab;
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () =>
      adminPlatformInvites({
        source: tab === 'all' ? null : tab,
        search: debounced,
        limit: LIMIT,
        offset,
      }),
    [tab, debounced, offset]
  );
  const query = useAdminQuery<AdminPlatformInvitesResponse>(load, canView);

  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const counts = query.data?.counts ?? { message: 0, call: 0, total: 0 };
  const searchTerm = debounced.length >= 2 ? debounced : '';
  const singleCharHint = search.trim().length === 1;

  const tabsWithCounts = visibleTabs.map((item) => ({
    ...item,
    label:
      item.value === 'all'
        ? `${item.label} (${fmtNumber(counts.total)})`
        : item.value === 'message'
          ? `${item.label} (${fmtNumber(counts.message)})`
          : `${item.label} (${fmtNumber(counts.call)})`,
  }));

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Sakıncalı Platform Yönlendirmesi" fallbackHref={'/admin' as Href} />
        <InfoBanner tone="warning">
          Platform yönlendirmesini görmek için “Sohbet denetimi” (chats.view) yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <FlatList<AdminPlatformInviteRow>
        data={rows}
        keyExtractor={(item) => `${item.source}:${item.ref_id}`}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <AdminHeader
              title="Sakıncalı Platform Yönlendirmesi"
              subtitle="Telegram, WhatsApp, Instagram, telefon numarası, kullanıcı adı ve bağlantı paylaşımı tespitleri"
              fallbackHref={'/admin' as Href}
            />

            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Kelime, mesaj metni, kullanıcı adı veya kimlik ara"
            />

            <SegmentedControl
              options={tabsWithCounts}
              value={tab}
              onChange={(value) => {
                setTab(value as SourceTab);
                setOffset(0);
              }}
            />

            {singleCharHint ? (
              <AppText variant="small" color={colors.muted}>
                Arama için en az 2 karakter yazın.
              </AppText>
            ) : query.data ? (
              <AppText variant="small" color={colors.textSecondary}>
                {searchTerm ? `“${searchTerm}” için ` : ''}
                {fmtNumber(total)} tespit · en yeni üstte
              </AppText>
            ) : null}

            <InfoBanner>
              Salt okunur denetim: mesajlarda tespit sunucuda mesaj yazılırken otomatik yapılır;
              arama içi sohbet yeni sürüm uygulamada arka planda bildirilir. Arama yazıları 30 gün
              saklanır.
            </InfoBanner>

            {query.loading && !query.data ? <LoadingBlock label="Tespitler yükleniyor…" /> : null}
            {query.error && !query.data ? (
              <ErrorBlock message={query.error} onRetry={query.reload} />
            ) : null}
            {query.error && query.data ? <InfoBanner tone="warning">{query.error}</InfoBanner> : null}
          </View>
        }
        ListEmptyComponent={
          query.data && !query.loading ? (
            <EmptyBlock
              title="Yönlendirme tespiti yok"
              hint="Bu filtrelerle eşleşen platform dışı davet bulunamadı."
            />
          ) : undefined
        }
        renderItem={({ item }) => (
          <InviteCard
            row={item}
            onOpenChat={(conversationId) =>
              router.push(`/admin/chats/${encodeURIComponent(conversationId)}` as Href)
            }
            onOpenCall={(callId) =>
              router.push(`/admin/platform-invites/${encodeURIComponent(callId)}` as Href)
            }
          />
        )}
        ListFooterComponent={
          query.data && total > 0 ? (
            <Pager total={total} limit={LIMIT} offset={offset} onChange={setOffset} />
          ) : undefined
        }
      />
    </AdminPage>
  );
}
