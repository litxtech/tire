import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';
import { useAdmin } from '@/features/admin/AdminContext';
import { useAdminTabGate } from '@/features/admin/tabGate';
import {
  adminChatConversations,
  type AdminChatListResponse,
  type AdminChatParticipant,
  type AdminChatRow,
  type AdminChatSearchMatch,
} from '@/features/admin/api';
import {
  CHAT_KIND_LABELS,
  CHAT_MESSAGE_KIND_LABELS,
  chatPersonHandle,
  chatPersonName,
  chatRoomTitle,
} from '@/features/admin/chatAudit';
import { fmtDateTime, fmtNumber, fmtRelative, shortId } from '@/features/admin/format';
import { useAdminQuery, useDebouncedValue } from '@/features/admin/hooks';
import { accountStatus } from '@/features/admin/labels';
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
 * Sohbet görüşmeleri (salt okunur denetim).
 *
 * Üstteki sekmeler listeyi medya türüne göre ayırır: "Tümü", "Resimli",
 * "Videolu". Resimli/videolu sekmelerinde yalnızca o tür ek içeren sohbetler
 * listelenir (karışık gösterilmez). Arama kutusu kullanıcı adı, isim, mesaj
 * metni veya sohbet ID'sinde arar. Liste her zaman son gönderilen mesaja göre
 * yeniden eskiye sıralıdır.
 *
 * Bir katılımcıya (kullanıcı çipine) dokununca liste o kullanıcının tüm
 * sohbetlerine süzülür: sırayla kiminle, en son ne zaman sohbet ettiği görülür.
 * Sohbete dokununca mesaj geçmişi `/admin/chats/[id]` ekranında açılır; açılış
 * `chat_audit.view` denetim kaydına yazılır. `chats.view` yetkisi olmayan
 * yönetici listeyi göremez ve sunucu da her çağrıda yetkiyi yeniden doğrular.
 */

const LIMIT = 25;

type ChatTab = 'all' | 'image' | 'video';

const TABS: { value: ChatTab; label: string }[] = [
  { value: 'all', label: 'Tümü' },
  { value: 'image', label: 'Resimli' },
  { value: 'video', label: 'Videolu' },
];

function MetaChip({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Ionicons name={icon} size={12} color={colors.muted} />
      <AppText variant="small" color={colors.textSecondary}>
        {text}
      </AppText>
    </View>
  );
}

function matchSender(match: AdminChatSearchMatch): string {
  return chatPersonName({
    first_name: match.sender_first_name,
    last_name: match.sender_last_name,
    username: match.sender_username,
  });
}

/** Sohbet satırı: başlık, son mesaj, katılımcı çipleri, medya sayıları ve risk. */
function ConversationCard({
  row,
  focusUserId,
  searchActive,
  onOpen,
  onPickUser,
}: {
  row: AdminChatRow;
  focusUserId: string;
  searchActive: boolean;
  onOpen: () => void;
  onPickUser: (person: AdminChatParticipant) => void;
}) {
  const title = chatRoomTitle(row, focusUserId || null);
  const activeParticipants = row.participants.filter((person) => !person.left_at);
  const shownParticipants = activeParticipants.slice(0, 3);
  const hiddenCount = Math.max(0, row.member_count - shownParticipants.length);
  const avatar = row.avatar_url || activeParticipants.find((person) => person.avatar_url)?.avatar_url || null;
  const counts = row.media_counts;
  const otherCount = (counts.audio ?? 0) + (counts.file ?? 0);
  const when = row.last_message_at ? fmtRelative(row.last_message_at) || fmtDateTime(row.last_message_at) : '—';
  const preview = row.last_message_preview?.trim();
  const kindLabel = CHAT_KIND_LABELS[row.kind] ?? row.kind;
  const lastKindLabel = row.last_message_kind
    ? CHAT_MESSAGE_KIND_LABELS[row.last_message_kind] ?? row.last_message_kind
    : null;
  const match = searchActive ? row.search_match ?? null : null;
  const matchBody = match?.body?.trim();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title} sohbetini aç`}
      onPress={onOpen}
      style={({ pressed }) => ({
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.md,
        gap: spacing.xs,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
        <Avatar uri={avatar} name={title} size={44} />
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <AppText variant="body" numberOfLines={1} style={{ flex: 1, fontWeight: '700' }}>
              {title}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {when}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
            <Badge label={kindLabel} tone={row.kind === 'agency' ? 'accent' : 'neutral'} />
            {row.risk_hits > 0 ? (
              <Badge label={`Risk ${row.risk_max}/4 · ${fmtNumber(row.risk_hits)}`} tone="danger" />
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs }}>
            {lastKindLabel ? (
              <AppText variant="small" color={colors.muted}>
                {lastKindLabel}
              </AppText>
            ) : null}
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2} style={{ flex: 1 }}>
              {preview || 'Mesaj önizlemesi yok'}
            </AppText>
          </View>
        </View>
      </View>

      {row.participants.length > 0 ? (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: spacing.xs,
            marginTop: 2,
          }}
        >
          {shownParticipants.map((person) => {
            const isFocus = Boolean(focusUserId) && person.id === focusUserId;
            const name = chatPersonName(person);
            const handle = chatPersonHandle(person);
            return (
              <Pressable
                key={person.id}
                accessibilityRole="button"
                accessibilityLabel={`${name} kullanıcısının tüm sohbetlerini göster`}
                disabled={isFocus}
                onPress={() => onPickUser(person)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  minHeight: 32,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.full,
                  backgroundColor: isFocus ? colors.surfaceStrong : colors.accentSoft,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Ionicons
                  name={isFocus ? 'person' : 'person-outline'}
                  size={12}
                  color={isFocus ? colors.textSecondary : colors.accent}
                />
                <AppText
                  variant="small"
                  color={isFocus ? colors.textSecondary : colors.accent}
                  numberOfLines={1}
                >
                  {handle || name}
                </AppText>
              </Pressable>
            );
          })}
          {hiddenCount > 0 ? (
            <AppText variant="small" color={colors.muted}>
              +{hiddenCount} kişi
            </AppText>
          ) : null}
        </View>
      ) : null}

      {match ? (
        <View
          style={{
            backgroundColor: colors.accentSoft,
            borderRadius: radius.md,
            padding: spacing.sm,
            gap: 2,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <Badge label="Arama" tone="accent" />
            {(row.search_hits ?? 0) > 1 ? (
              <AppText variant="small" color={colors.textSecondary}>
                {fmtNumber(row.search_hits)} eşleşme
              </AppText>
            ) : null}
          </View>
          <AppText variant="small" numberOfLines={2}>
            “{matchBody || '(medya veya sistem mesajı)'}”
          </AppText>
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {matchSender(match)} · {fmtDateTime(match.created_at)}
          </AppText>
        </View>
      ) : null}

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: spacing.md,
          marginTop: 2,
        }}
      >
        <MetaChip icon="chatbubble-outline" text={`${fmtNumber(row.message_count)} mesaj`} />
        {counts.image > 0 ? (
          <MetaChip icon="image-outline" text={`${fmtNumber(counts.image)} resim`} />
        ) : null}
        {counts.video > 0 ? (
          <MetaChip icon="videocam-outline" text={`${fmtNumber(counts.video)} video`} />
        ) : null}
        {otherCount > 0 ? <MetaChip icon="attach-outline" text={`${fmtNumber(otherCount)} diğer`} /> : null}
        {row.member_count > 2 ? <MetaChip icon="people-outline" text={`${fmtNumber(row.member_count)} kişi`} /> : null}
      </View>

      {row.risk_hits > 0 && row.risk_terms.length > 0 ? (
        <AppText variant="small" color={colors.danger} numberOfLines={1}>
          Riskli kelime: {row.risk_terms.slice(0, 4).map((item) => item.term).join(', ')}
        </AppText>
      ) : null}
    </Pressable>
  );
}

export default function AdminChatsScreen() {
  const params = useLocalSearchParams<{ user?: string; name?: string }>();
  const userId = typeof params.user === 'string' ? params.user : '';
  const nameParam = typeof params.name === 'string' ? params.name : '';
  const { has } = useAdmin();
  const router = useRouter();
  const canView = has('chats.view');

  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search.trim(), 350);
  const [rawTab, setTab] = useState<ChatTab>('all');
  const canTab = useAdminTabGate('admin_chats');
  const visibleTabs = TABS.filter((item) => canTab(item.value));
  const tab = (canTab(rawTab) ? rawTab : visibleTabs[0]?.value ?? rawTab) as ChatTab;
  const [offset, setOffset] = useState(0);

  const load = useCallback(
    () =>
      adminChatConversations({
        userId: userId || null,
        search: debounced,
        mediaKind: tab === 'all' ? null : tab,
        sort: 'recent',
        limit: LIMIT,
        offset,
      }),
    [userId, debounced, tab, offset]
  );
  const query = useAdminQuery<AdminChatListResponse>(load, canView);

  const user = query.data?.user ?? null;
  const userLabel = user
    ? `${chatPersonName(user)}${chatPersonHandle(user) ? ` (${chatPersonHandle(user)})` : ''}`
    : nameParam || 'Kullanıcı';
  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? 0;
  const searchTerm = debounced.length >= 2 ? debounced : '';
  const singleCharHint = search.trim().length === 1;

  const openUserChats = (person: AdminChatParticipant) => {
    if (person.id === userId) return;
    const label = chatPersonName(person);
    const href = `/admin/chats?user=${encodeURIComponent(person.id)}&name=${encodeURIComponent(
      label
    )}` as Href;
    setSearch('');
    setTab('all');
    setOffset(0);
    if (userId) router.replace(href);
    else router.push(href);
  };

  const clearUserFilter = () => {
    setSearch('');
    setTab('all');
    setOffset(0);
    router.replace('/admin/chats' as Href);
  };

  const openThread = (row: AdminChatRow) => {
    router.push(
      `/admin/chats/${row.id}${userId ? `?focus=${encodeURIComponent(userId)}` : ''}` as Href
    );
  };

  if (!canView) {
    return (
      <AdminPage>
        <AdminHeader title="Sohbet görüşmeleri" fallbackHref={'/admin' as Href} />
        <InfoBanner tone="warning">
          Sohbetleri görmek için “Sohbet denetimi” (chats.view) yetkisi gerekir.
        </InfoBanner>
      </AdminPage>
    );
  }

  const emptyTitle =
    tab === 'image'
      ? 'Resim içeren sohbet bulunamadı'
      : tab === 'video'
        ? 'Video içeren sohbet bulunamadı'
        : 'Sohbet bulunamadı';
  const emptyHint =
    tab === 'image'
      ? 'Bu sekmede yalnızca resim gönderilmiş sohbetler listelenir. Aramayı değiştirin veya başka sekmeye bakın.'
      : tab === 'video'
        ? 'Bu sekmede yalnızca video gönderilmiş sohbetler listelenir. Aramayı değiştirin veya başka sekmeye bakın.'
        : userId
          ? 'Bu kullanıcının başka sohbeti yok ya da arama hiçbir sonuçla eşleşmedi.'
          : 'Arama terimini değiştirin, sekmeyi değiştirin ya da kullanıcı filtresini kaldırın.';

  return (
    <AdminPage>
      <FlatList<AdminChatRow>
        data={rows}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: spacing.xxl, gap: spacing.sm }}
        ListHeaderComponent={
          <View style={{ gap: spacing.md }}>
            <AdminHeader
              title="Sohbet görüşmeleri"
              subtitle={
                userId
                  ? userLabel
                  : 'Son mesaj en üstte · Resimli ve videolu sohbetler ayrı sekmelerde'
              }
              fallbackHref={'/admin' as Href}
            />

            {userId ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  backgroundColor: colors.surface,
                  borderRadius: radius.lg,
                  padding: spacing.md,
                }}
              >
                <Avatar uri={user?.avatar_url} name={user ? chatPersonName(user) : nameParam} size={42} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                    {user ? chatPersonName(user) : nameParam || 'Kullanıcı'}
                  </AppText>
                  <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                    {user?.username ? `@${user.username}` : shortId(userId)}
                    {query.data ? ` · ${fmtNumber(total)} sohbet` : ''}
                  </AppText>
                  {user?.status && user.status !== 'active' ? (
                    <Badge label={accountStatus(user.status).label} tone={accountStatus(user.status).tone} />
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kullanıcı filtresini kaldır"
                  onPress={clearUserFilter}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    minHeight: 36,
                    paddingHorizontal: spacing.md,
                    borderRadius: radius.full,
                    backgroundColor: colors.surfaceStrong,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Ionicons name="close" size={14} color={colors.text} />
                  <AppText variant="small">Kaldır</AppText>
                </Pressable>
              </View>
            ) : null}

            <SearchField
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setOffset(0);
              }}
              placeholder="Kullanıcı adı, isim, mesaj veya sohbet ID ara"
            />

            <SegmentedControl
              options={visibleTabs}
              value={tab}
              onChange={(value) => {
                setTab(value as ChatTab);
                setOffset(0);
              }}
            />

            {tab !== 'all' ? (
              <AppText variant="small" color={colors.textSecondary}>
                {tab === 'image'
                  ? 'Yalnızca resim içeren sohbetler listeleniyor.'
                  : 'Yalnızca video içeren sohbetler listeleniyor.'}
              </AppText>
            ) : null}

            {singleCharHint ? (
              <AppText variant="small" color={colors.muted}>
                Arama için en az 2 karakter yazın.
              </AppText>
            ) : query.data ? (
              <AppText variant="small" color={colors.textSecondary}>
                {searchTerm ? `“${searchTerm}” için ` : ''}
                {fmtNumber(total)} sohbet{userId ? ' · sırayla, en son sohbet en üstte' : ' · son gönderilen mesaj en üstte'}
              </AppText>
            ) : null}

            <InfoBanner>
              Salt okunur denetim: bu ekrandan mesaj gönderilemez. Açılan her sohbet denetim kaydına
              yazılır. Bir kullanıcıya dokununca yalnızca onun sohbetleri sırayla listelenir.
            </InfoBanner>

            {query.loading && !query.data ? <LoadingBlock label="Sohbetler yükleniyor…" /> : null}
            {query.error && !query.data ? <ErrorBlock message={query.error} onRetry={query.reload} /> : null}
            {query.error && query.data ? <InfoBanner tone="warning">{query.error}</InfoBanner> : null}
          </View>
        }
        ListEmptyComponent={
          query.data && !query.loading ? <EmptyBlock title={emptyTitle} hint={emptyHint} /> : undefined
        }
        renderItem={({ item }) => (
          <ConversationCard
            row={item}
            focusUserId={userId}
            searchActive={Boolean(searchTerm)}
            onOpen={() => openThread(item)}
            onPickUser={openUserChats}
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
