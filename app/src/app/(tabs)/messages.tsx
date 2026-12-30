import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { PageHeader } from '@/components/ui/PageHeader';
import { useTabBarBottomInset } from '@/constants/tabBar';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from '@/features/admin/api';
import { useAdminQuery } from '@/features/admin/hooks';
import { useDestekWaiting } from '@/features/admin/useDestekInbox';
import { AutoMessageNudgeCard } from '@/features/autoMessage/AutoMessageNudgeCard';
import { useAutoMessageNudge } from '@/features/autoMessage/useAutoMessageNudge';
import { fetchBulkSendAccess } from '@/features/bulkMessage/api';
import { CallHistoryPanel } from '@/features/calls/components/CallHistoryPanel';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { clearConversationHistory } from '@/features/messages/api';
import { ConversationRow } from '@/features/messages/components/ConversationRow';
import { SheetAction } from '@/features/messages/components/SheetAction';
import type { ConversationSummary } from '@/features/messages/types';
import { peerName } from '@/features/messages/utils';
import { useConversations } from '@/features/messages/useConversations';
import { primeChatConversation } from '@/features/messages/useChat';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useFastcoinSellers, useFastcoinTotals } from '@/features/sellers/useFastcoinTeam';
import { FriendSuggestionStrip } from '@/features/suggestions/components/FriendSuggestionStrip';
import { SupportQuickButton } from '@/features/support/components/SupportQuickEntry';
import { subscribeTabReset } from '@/features/tabs/tabReset';

type Tab = 'all' | 'archived';
type Segment = 'chats' | 'calls';

const SEGMENTS: { key: Segment; label: TranslationKey; icon: 'chatbubbles-outline' | 'videocam-outline' }[] = [
  { key: 'chats', label: 'messages.segmentChats', icon: 'chatbubbles-outline' },
  { key: 'calls', label: 'messages.segmentCalls', icon: 'videocam-outline' },
];

// Sohbet sıralaması: Sigo'nun sistem odası en üstte, sonra sabitlenenler, sonra
// son mesaj zamanına göre yeniden eskiye. Eşit zamanlı satırlar (ör. henüz mesajı
// olmayan sohbetler veya aynı ana düşen toplu mesajlar) kimlikle sabitlenir;
// sunucu eşitliklerde farklı sıra döndürse bile satırlar iki tazeleme arasında
// yer değiştirip zıplamaz.
function systemRoomRank(item: ConversationSummary): number {
  return item.systemRoom === 'publishers' ? 0 : 1;
}

function compareConversations(a: ConversationSummary, b: ConversationSummary): number {
  const roomRankDiff = systemRoomRank(a) - systemRoomRank(b);
  if (roomRankDiff !== 0) return roomRankDiff;
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  const timeDiff =
    new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime();
  if (timeDiff !== 0) return timeDiff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function compareRecent(a: ConversationSummary, b: ConversationSummary): number {
  const timeDiff =
    new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime();
  if (timeDiff !== 0) return timeDiff;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function conversationKey(item: ConversationSummary): string {
  return item.id;
}

export default function MessagesScreen() {
  const { t, formatNumber } = useI18n();
  const tabBarBottom = useTabBarBottomInset(spacing.lg);
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const {
    items,
    loading,
    refreshing,
    error,
    refresh,
    reload,
    setFlags,
    markUnread,
    deleteMany,
    restoreMany,
  } = useConversations();

  // Fastcoin (yetkili satıcı) ekibi: satıcı hesabına gelen sohbetler normal
  // sohbet listesinin üstünde tek bir "Fastcoin Mesajları" düğmesiyle açılır.
  // Erişimi olmayan hesaplarda satıcı listesi boş döner ve düğme hiç çizilmez.
  const fastcoin = useFastcoinSellers();
  const fastcoinTotals = useFastcoinTotals(fastcoin.sellers, fastcoin.sellers.length > 0);
  useScreenProtection('messages:inbox', Boolean(user) && !authLoading, {
    surface: 'messages_inbox',
  });

  const segmentChatsOn = useFeature('messages.segment_chats');
  const segmentCallsOn = useFeature('messages.segment_calls');
  // "Oto mesaj" kısayolu ayarlardaki otomatik mesaj özelliğinin kendisidir:
  // iki anahtardan biri kapalıysa kısayol da görünmez. (Kanca koşulsuz çağrılır.)
  const autoMessageShortcutOn = useFeature('messages.auto_message');
  const autoMessageSettingOn = useFeature('settings.auto_message');
  const autoMessageOn = autoMessageShortcutOn && autoMessageSettingOn;
  // Otomatik mesaj boşken sohbet listesinin başında hatırlatma kartı gösterilir;
  // kart kapatılırsa 14 gün boyunca gizli kalır (bkz. useAutoMessageNudge).
  const autoMessageNudge = useAutoMessageNudge(autoMessageOn, user?.id ?? null);
  const composeOn = useFeature('messages.compose');
  const menuOn = useFeature('messages.menu');
  const recentOn = useFeature('messages.recent');
  const searchOn = useFeature('messages.search');
  const archivedTabOn = useFeature('messages.tab_archived');
  const suggestionsOn = useFeature('messages.friend_suggestions');
  const selectOn = useFeature('messages.select_mode');
  const pinOn = useFeature('messages.action_pin');
  const muteOn = useFeature('messages.action_mute');
  const archiveOn = useFeature('messages.action_archive');
  const unreadOn = useFeature('messages.action_unread');
  const deleteOn = useFeature('messages.action_delete');
  // Ajans/grup odaları: liste satırları `list_conversations`'dan gelir, bu anahtar
  // yalnızca oda giriş düğmesini ve oda ekranını kapatır (`feature_enabled`).
  const roomsOn = useFeature('chat.groups');
  const supportQuickOn = useFeature('support.quick');
  // Toplu mesaj hapının kararını sunucu verir (`user_blast_access`): özellik anahtarı
  // açık olsa bile hap yalnızca uygun hesaplarda görünür. Erişim oturum başına bir kez
  // sorgulanır ve kullanıcı kimliğiyle eşleştirilir; hata durumunda hap gösterilmez.
  const bulkSendFlagOn = useFeature('messages.bulk_send');
  const [bulkSend, setBulkSend] = useState<{ uid: string; allowed: boolean } | null>(null);
  // Yönetici hesapları aynı hapı @sigo resmî hesabının toplu mesaj ekranına
  // götürür: kullanıcı blastına (kadın hesap şartı) erişimi olmayan yönetici de
  // Mesajlar sekmesinden toplu mesaj atabilsin. Yetki sunucudan gelir.
  const adminBroadcastFlagOn = useFeature('messages.admin_broadcast');
  const adminMe = useAdminQuery(
    useCallback(() => adminRpc<AdminMe>('admin_me').catch(() => null), []),
    adminBroadcastFlagOn && Boolean(user?.id)
  );

  const [segment, setSegment] = useState<Segment>('chats');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [actionItem, setActionItem] = useState<ConversationSummary | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [undoState, setUndoState] = useState<{ ids: string[]; label: string } | null>(null);
  const [suggestionsReload, setSuggestionsReload] = useState(0);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    },
    []
  );

  // Kapanan özellik anahtarı geçersiz segmenti/filtreyi bırakmasın. Durum
  // yazımı efekt gövdesinde değil mikro-görevde yapılır (lint: set-state-in-effect).
  useEffect(() => {
    if (segment === 'chats' && !segmentChatsOn && segmentCallsOn) {
      void Promise.resolve().then(() => setSegment('calls'));
    } else if (segment === 'calls' && !segmentCallsOn && segmentChatsOn) {
      void Promise.resolve().then(() => setSegment('chats'));
    }
  }, [segment, segmentChatsOn, segmentCallsOn]);

  useEffect(() => {
    if (!bulkSendFlagOn || !user?.id) return;
    const uid = user.id;
    let alive = true;
    void fetchBulkSendAccess().then((allowed) => {
      if (alive) setBulkSend({ uid, allowed });
    });
    return () => {
      alive = false;
    };
  }, [bulkSendFlagOn, user?.id]);

  const bulkSendOn = Boolean(
    bulkSendFlagOn && user && bulkSend && bulkSend.uid === user.id && bulkSend.allowed
  );

  const officialBroadcastOn =
    adminBroadcastFlagOn &&
    (adminMe.data?.role === 'super_admin' ||
      Boolean(adminMe.data?.permissions?.includes('official_messages.send')));

  // Destek kutusu (destek talepleri + @sigo sohbetleri) yönetim panelinden
  // kaldırılıp Mesajlar sekmesine taşındı. Düğme yalnızca yetkili yönetici
  // hesaplarında görünür; sayaç da yalnızca onlarda sorgulanır.
  const destekOn = Boolean(
    adminBroadcastFlagOn &&
      (adminMe.data?.role === 'super_admin' ||
        adminMe.data?.permissions?.includes('support.view') ||
        adminMe.data?.permissions?.includes('official_messages.view'))
  );
  const destek = useDestekWaiting(destekOn);

  useEffect(() => {
    if (tab === 'archived' && !archivedTabOn) {
      void Promise.resolve().then(() => setTab('all'));
    }
  }, [tab, archivedTabOn]);

  useEffect(() => {
    if (selectionMode && !selectOn) {
      void Promise.resolve().then(() => {
        setSelectionMode(false);
        setSelectedIds([]);
      });
    }
  }, [selectionMode, selectOn]);

  // Alt sekme menüsünden başka sekmeye geçilince arama ve arşiv filtresi sıfırlanır.
  const resetMessagesFilters = useCallback(() => {
    setQuery('');
    setTab('all');
    setMenuOpen(false);
    setActionItem(null);
  }, []);
  useEffect(
    () => subscribeTabReset('messages', resetMessagesFilters),
    [resetMessagesFilters]
  );

  const visibleItems = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items
      .filter((item) => (tab === 'archived' ? item.archived : !item.archived))
      .filter((item) => {
        if (!needle) return true;
        return (
          peerName(item.peer).toLowerCase().includes(needle) ||
          item.peer.username.toLowerCase().includes(needle) ||
          (item.lastMessagePreview ?? '').toLowerCase().includes(needle)
        );
      })
      .sort(compareConversations);
  }, [items, query, tab]);

  // Son konuşulan kişiler: yeni mesaj geldiğinde sohbet listenin başına geçer,
  // avatar şeridi de aynı sırayı izler. Odalar şeride girmez: avatarı kişi
  // değildir ve dokununca DM ekranı değil oda açılır.
  const recentItems = useMemo(
    () =>
      items
        .filter((item) => !item.archived && item.kind === 'direct')
        .sort(compareRecent)
        .slice(0, 12),
    [items]
  );

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]));
  }, []);

  const handleRowPress = useCallback(
    (conversation: ConversationSummary) => {
      if (selectionMode) {
        toggleSelect(conversation.id);
        return;
      }
      // Oda satırı kendi ekranında açılır: DM ekranı (fiyat, arama, profil)
      // oda bağlamında anlam taşımaz.
      if (conversation.kind !== 'direct') {
        router.push({ pathname: '/rooms/[id]', params: { id: conversation.id } });
        return;
      }
      primeChatConversation(user?.id ?? null, conversation);
      router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
    },
    [selectionMode, toggleSelect, user?.id, router]
  );

  const handleRowLongPress = useCallback(
    (conversation: ConversationSummary) => {
      if (selectionMode) {
        toggleSelect(conversation.id);
        return;
      }
      setActionItem(conversation);
    },
    [selectionMode, toggleSelect]
  );

  // Satır çizici referansı sabittir: arama yazmak, seçim durumu gibi listeden
  // bağımsız durum değişimleri satırların (avatar, rozet, önizleme) yeniden
  // çizilmesine yol açmaz.
  const renderConversation = useCallback(
    ({ item }: { item: ConversationSummary }) => (
      <ConversationRow
        conversation={item}
        selectable={selectionMode}
        selected={selectedIds.includes(item.id)}
        onPress={handleRowPress}
        onLongPress={handleRowLongPress}
      />
    ),
    [selectionMode, selectedIds, handleRowPress, handleRowLongPress]
  );

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds([]);
  }

  function enterSelection(conversation?: ConversationSummary) {
    setActionItem(null);
    setMenuOpen(false);
    setSelectionMode(true);
    setSelectedIds(conversation ? [conversation.id] : []);
  }

  function toggleSelectAll() {
    const ids = visibleItems.map((item) => item.id);
    setSelectedIds((prev) => (prev.length === ids.length ? [] : ids));
  }

  function showUndo(ids: string[], label: string) {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState({ ids, label });
    undoTimerRef.current = setTimeout(() => setUndoState(null), 12000);
  }

  async function handleUndo() {
    if (!undoState) return;
    const ids = undoState.ids;
    setUndoState(null);
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    try {
      await restoreMany(ids);
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed'));
    }
  }

  function runDelete(ids: string[]) {
    if (!ids.length) return;
    setBusy(true);
    void deleteMany(ids)
      .then(() => {
        exitSelection();
        showUndo(
          ids,
          ids.length === 1
            ? t('messages.chatDeleted')
            : t('messages.chatsDeleted', { count: ids.length })
        );
      })
      .catch(() => Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed')))
      .finally(() => setBusy(false));
  }

  function confirmDeleteChat(conversation: ConversationSummary) {
    setActionItem(null);
    Alert.alert(t('messages.deleteChatTitle'), t('messages.deleteChatBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('messages.delete'),
        style: 'destructive',
        onPress: () => runDelete([conversation.id]),
      },
    ]);
  }

  /** Grup sohbeti: geçmişi yalnız bu kullanıcı için temizler, oda listede kalır. */
  function confirmClearHistory(conversation: ConversationSummary) {
    setActionItem(null);
    Alert.alert(t('rooms.clearHistoryTitle'), t('rooms.clearHistoryBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.clearHistory'),
        style: 'destructive',
        onPress: () => {
          void clearConversationHistory(conversation.id)
            .then(() => reload())
            .catch(() =>
              Alert.alert(t('messages.errorTitle'), t('rooms.clearHistoryFailed'))
            );
        },
      },
    ]);
  }

  function confirmBulkDelete() {
    if (!selectedIds.length) return;
    const count = selectedIds.length;
    Alert.alert(
      t('messages.deleteChatsTitle'),
      t('messages.deleteChatsBody', { count }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('messages.delete'),
          style: 'destructive',
          onPress: () => runDelete([...selectedIds]),
        },
      ]
    );
  }

  if (authLoading) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <View style={{ flex: 1, paddingHorizontal: spacing.xl }}>
          <PageHeader title={t('messages.title')} subtitle={t('messages.subtitle')} />
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md }}>
            <View
              style={{
                width: 72,
                height: 72,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chatbubble-ellipses-outline" size={30} color={colors.muted} />
            </View>
            <AppText variant="heading" style={{ textAlign: 'center' }}>
              {t('messages.signInTitle')}
            </AppText>
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ textAlign: 'center', maxWidth: 280 }}
            >
              {t('messages.signInBody')}
            </AppText>
            <Button
              label={t('calls.signIn')}
              onPress={() => router.push('/login')}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const emptyKey: TranslationKey =
    tab === 'archived' ? 'messages.emptyArchivedTitle' : 'messages.emptyTitle';
  const emptyBodyKey: TranslationKey =
    tab === 'archived' ? 'messages.emptyArchivedBody' : 'messages.emptyBody';
  const listHeaderFiltered = tab === 'all' && !selectionMode && !query.trim();
  const showAutoNudge = autoMessageNudge.visible && listHeaderFiltered;
  const showSuggestions = suggestionsOn && segment === 'chats' && listHeaderFiltered;

  // Sohbet listesinin üstündeki kontroller (sekme/kısayol hapları, arama,
  // Tümü/Arşiv filtreleri) listenin başına taşındı: liste aşağı kaydırılınca
  // bunlar da kayıp gider; yalnızca PageHeader (başlık ve sağdaki düğmeler)
  // ekranda sabit kalır. Aramalar sekmesinde bu satır başlığın altında kalır.
  const segmentsRow = (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            rowGap: spacing.xs,
            columnGap: spacing.sm,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 2,
              padding: 3,
              borderRadius: radius.full,
              backgroundColor: colors.surface,
            }}
          >
          {SEGMENTS.filter((item) =>
            item.key === 'chats' ? segmentChatsOn || !segmentCallsOn : segmentCallsOn
          ).map((item) => {
            const selected = segment === item.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSegment(item.key)}
                hitSlop={8}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  paddingVertical: 5,
                  paddingHorizontal: 11,
                  borderRadius: radius.full,
                  backgroundColor: selected ? colors.background : 'transparent',
                  shadowColor: '#000000',
                  shadowOpacity: selected ? 0.1 : 0,
                  shadowRadius: 5,
                  shadowOffset: { width: 0, height: 1 },
                  elevation: selected ? 2 : 0,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Ionicons
                  name={item.icon}
                  size={13}
                  color={selected ? colors.text : colors.textSecondary}
                />
                <AppText
                  variant="caption"
                  color={selected ? colors.text : colors.textSecondary}
                  style={{ fontWeight: selected ? '600' : '500' }}
                >
                  {t(item.label)}
                </AppText>
              </Pressable>
            );
          })}
          {autoMessageOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.autoMessageA11y')}
              onPress={() => router.push('/settings/auto-message')}
              hitSlop={8}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                paddingVertical: 5,
                paddingHorizontal: 11,
                borderRadius: radius.full,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Ionicons name="sparkles-outline" size={13} color={colors.textSecondary} />
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ fontWeight: '500' }}
                numberOfLines={1}
              >
                {t('messages.autoMessage')}
              </AppText>
            </Pressable>
          ) : null}
          {bulkSendOn || officialBroadcastOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                bulkSendOn
                  ? t('messages.bulkSendA11y')
                  : '@sigo resmî hesabından toplu mesaj gönder'
              }
              onPress={() =>
                router.push(bulkSendOn ? '/messages/broadcast' : '/official/broadcast')
              }
              hitSlop={8}
              style={({ pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 5,
                paddingVertical: 5,
                paddingHorizontal: 11,
                borderRadius: radius.full,
                opacity: pressed ? 0.6 : 1,
              })}
            >
              <Ionicons name="megaphone-outline" size={13} color={colors.textSecondary} />
              <AppText
                variant="caption"
                color={colors.textSecondary}
                style={{ fontWeight: '500' }}
                numberOfLines={1}
              >
                {t('messages.bulkSend')}
              </AppText>
            </Pressable>
          ) : null}
          </View>
          {segment === 'chats' && supportQuickOn ? (
            <View style={{ marginStart: 'auto' }}>
              <SupportQuickButton />
            </View>
          ) : null}
        </View>
  );

  const chatsListHeader = (
    <View>
      {segmentsRow}
          <>
            {recentOn && recentItems.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0, marginTop: spacing.sm }}
                contentContainerStyle={{ gap: spacing.md, paddingVertical: spacing.xs }}
              >
                {recentItems.map((conversation) => {
                  const name = peerName(conversation.peer);
                  const unread = conversation.unreadCount > 0;
                  return (
                    <Pressable
                      key={conversation.id}
                      accessibilityRole="button"
                      accessibilityLabel={name}
                      onPress={() => {
                        primeChatConversation(user?.id ?? null, conversation);
                        router.push({ pathname: '/chat/[id]', params: { id: conversation.id } });
                      }}
                      style={{ width: 64, alignItems: 'center', gap: 4 }}
                    >
                      <View
                        style={{
                          padding: 2,
                          borderRadius: radius.full,
                          borderWidth: unread ? 2 : 0,
                          borderColor: colors.accent,
                        }}
                      >
                        <Avatar
                          uri={conversation.peer.avatarUrl}
                          name={name}
                          size={54}
                          userId={conversation.peer.id}
                        />
                      </View>
                      <AppText
                        variant="caption"
                        color={unread ? colors.text : colors.textSecondary}
                        numberOfLines={1}
                        style={{ maxWidth: 64, fontWeight: unread ? '600' : '400' }}
                      >
                        {name}
                      </AppText>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            {searchOn ? (
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder={t('messages.searchPlaceholder')}
                autoCapitalize="none"
                autoCorrect={false}
                style={{ height: 44, marginTop: spacing.md }}
              />
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                marginTop: spacing.md,
              }}
            >
              {(['all', 'archived'] as Tab[]).filter((value) => value === 'all' || archivedTabOn).map((value) => {
                const active = tab === value;
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="button"
                    onPress={() => setTab(value)}
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: 6,
                      borderRadius: radius.full,
                      backgroundColor: active ? colors.primary : colors.surface,
                    }}
                  >
                    <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary}>
                      {value === 'all' ? t('messages.all') : t('messages.archived')}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      {selectionMode ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            onPress={exitSelection}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="close" size={22} color={colors.text} />
          </Pressable>
          <AppText variant="body" style={{ flex: 1, fontWeight: '600' }}>
            {t('messages.selectedCount', { count: selectedIds.length })}
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={toggleSelectAll}
            hitSlop={8}
            style={{ paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}
          >
            <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
              {t('messages.selectAll')}
            </AppText>
          </Pressable>
          {deleteOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.delete')}
            disabled={!selectedIds.length || busy}
            onPress={confirmBulkDelete}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selectedIds.length ? colors.dangerSoft : 'transparent',
            }}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.danger} />
            ) : (
              <Ionicons
                name="trash-outline"
                size={20}
                color={selectedIds.length ? colors.danger : colors.muted}
              />
            )}
          </Pressable>
          ) : null}
        </View>
      ) : (
      <View style={{ paddingHorizontal: spacing.xl }}>
        <PageHeader
          title={segment === 'calls' ? t('calls.title') : t('messages.title')}
          subtitle={segment === 'calls' ? t('calls.subtitle') : t('messages.subtitle')}
          right={
            segment === 'chats' && (composeOn || menuOn || roomsOn) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                {roomsOn ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('rooms.title')}
                    hitSlop={8}
                    onPress={() => router.push('/rooms')}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.full,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="people-outline" size={20} color={colors.text} />
                  </Pressable>
                ) : null}
                {composeOn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.newMessage')}
                  hitSlop={8}
                  onPress={() => router.push('/messages/compose')}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons name="create-outline" size={20} color={colors.text} />
                </Pressable>
                ) : null}
                {menuOn && visibleItems.length > 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('messages.actions')}
                    hitSlop={8}
                    onPress={() => setMenuOpen(true)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.full,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
                  </Pressable>
                ) : null}
              </View>
            ) : undefined
          }
        />

        {segment === 'calls' ? segmentsRow : null}
      </View>
      )}

      {segment === 'calls' ? (
        <CallHistoryPanel />
      ) : (
        <>
          {loading ? (
            <>
              {!selectionMode ? (
                <View style={{ paddingHorizontal: spacing.xl }}>{chatsListHeader}</View>
              ) : null}
              <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.lg }}>
                {[0, 1, 2, 3, 4, 5, 6].map((slot) => (
                  <View key={slot} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface }} />
                    <View style={{ flex: 1, gap: 8 }}>
                      <View style={{ width: '45%', height: 13, borderRadius: 7, backgroundColor: colors.surface }} />
                      <View style={{ width: '70%', height: 10, borderRadius: 5, backgroundColor: colors.surface }} />
                    </View>
                    <View style={{ width: 28, height: 9, borderRadius: 5, backgroundColor: colors.surface }} />
                  </View>
                ))}
              </View>
            </>
          ) : (
            <FlatList
              data={visibleItems}
              keyExtractor={conversationKey}
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingBottom: tabBarBottom,
                flexGrow: 1,
              }}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={() => {
                    setSuggestionsReload((value) => value + 1);
                    void refresh();
                    fastcoinTotals.reload();
                    destek.reload();
                  }}
                  tintColor={colors.accent}
                />
              }
              initialNumToRender={10}
              maxToRenderPerBatch={10}
              windowSize={9}
              // Android'de removeClippedSubviews uzun listelerde satırları
              // söküp takarken görünür zıplama/titreme yapıyordu; bilinçli olarak
              // kapalı. Liste görünür bölümünü sabit tutar: üstteki bölümler
              // (öneriler, Fastcoin düğmesi, kısayollar) sonradan yüklenip yükseklik
              // değiştirse ya da yeni sohbet başa geçse bile okunan satır yerinde kalır.
              maintainVisibleContentPosition={{
                minIndexForVisible: 0,
                autoscrollToTopThreshold: 90,
              }}
              updateCellsBatchingPeriod={40}
              ListHeaderComponent={
                <>
                  {!selectionMode ? chatsListHeader : null}
                  {!selectionMode && tab === 'all' && destekOn ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        destek.waiting > 0
                          ? `Destek, ${formatNumber(destek.waiting)} yanıt bekliyor`
                          : 'Destek'
                      }
                      onPress={() => router.push('/destek')}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        marginTop: spacing.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm + 2,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: colors.accentSoft,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="help-buoy-outline" size={17} color={colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText style={{ fontWeight: '600' }} numberOfLines={1}>
                          Destek
                        </AppText>
                        {destek.waiting > 0 ? (
                          <AppText variant="caption" color={colors.accent} numberOfLines={1}>
                            {formatNumber(destek.waiting)} yanıt bekliyor
                          </AppText>
                        ) : destek.unread > 0 ? (
                          <AppText variant="caption" color={colors.accent} numberOfLines={1}>
                            {formatNumber(destek.unread)} okunmamış mesaj
                          </AppText>
                        ) : (
                          <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                            Destek talepleri ve mesajlar
                          </AppText>
                        )}
                      </View>
                      {destek.waiting > 0 ? (
                        <View
                          style={{
                            minWidth: 22,
                            height: 22,
                            borderRadius: 11,
                            paddingHorizontal: 6,
                            backgroundColor: colors.accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <AppText
                            style={{ fontSize: 11, fontWeight: '700', color: colors.onPrimary }}
                          >
                            {destek.waiting > 99 ? '99+' : formatNumber(destek.waiting)}
                          </AppText>
                        </View>
                      ) : null}
                      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                    </Pressable>
                  ) : null}
                  {!selectionMode && tab === 'all' && fastcoin.sellers.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        fastcoinTotals.unread > 0
                          ? `${t('fastcoin.team.inboxTitle')}, ${t('fastcoin.team.unreadCount', { count: fastcoinTotals.unread })}`
                          : t('fastcoin.team.inboxTitle')
                      }
                      onPress={() => router.push('/fastcoin')}
                      style={({ pressed }) => ({
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.sm,
                        marginTop: spacing.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm + 2,
                        borderRadius: radius.lg,
                        borderWidth: 1,
                        borderColor: colors.border,
                        backgroundColor: colors.surface,
                        opacity: pressed ? 0.75 : 1,
                      })}
                    >
                      <View
                        style={{
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          backgroundColor: colors.accentSoft,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Ionicons name="flash" size={17} color={colors.accent} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText style={{ fontWeight: '600' }} numberOfLines={1}>
                          {t('fastcoin.team.inboxTitle')}
                        </AppText>
                        {fastcoinTotals.unread > 0 ? (
                          <AppText variant="caption" color={colors.accent} numberOfLines={1}>
                            {t('fastcoin.team.unreadCount', { count: fastcoinTotals.unread })}
                          </AppText>
                        ) : null}
                      </View>
                      {fastcoinTotals.unread > 0 ? (
                        <View
                          style={{
                            minWidth: 22,
                            height: 22,
                            borderRadius: 11,
                            paddingHorizontal: 6,
                            backgroundColor: colors.accent,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <AppText
                            style={{ fontSize: 11, fontWeight: '700', color: colors.onPrimary }}
                          >
                            {fastcoinTotals.unread > 99
                              ? '99+'
                              : formatNumber(fastcoinTotals.unread)}
                          </AppText>
                        </View>
                      ) : null}
                      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                    </Pressable>
                  ) : null}
                  {showAutoNudge ? (
                    <AutoMessageNudgeCard
                      onOpen={() => router.push('/settings/auto-message')}
                      onDismiss={autoMessageNudge.dismiss}
                    />
                  ) : null}
                  {showSuggestions ? (
                    <FriendSuggestionStrip viewerId={user.id} reloadToken={suggestionsReload} />
                  ) : null}
                  {error ? (
                    <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                      <Notice tone="error" message={t(error)} />
                      <Button label={t('common.retry')} variant="secondary" onPress={() => void reload()} />
                    </View>
                  ) : null}
                </>
              }
              renderItem={renderConversation}
              ListEmptyComponent={
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.xxl }}>
                  <View
                    style={{
                      width: 72,
                      height: 72,
                      borderRadius: radius.full,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Ionicons
                      name={tab === 'archived' ? 'archive-outline' : 'chatbubble-ellipses-outline'}
                      size={30}
                      color={colors.muted}
                    />
                  </View>
                  <AppText variant="heading" style={{ textAlign: 'center' }}>
                    {t(emptyKey)}
                  </AppText>
                  <AppText
                    variant="caption"
                    color={colors.textSecondary}
                    style={{ textAlign: 'center', maxWidth: 280 }}
                  >
                    {t(emptyBodyKey)}
                  </AppText>
                  {tab === 'all' ? (
                    <Button
                      label={t('messages.newMessage')}
                      variant="secondary"
                      onPress={() => router.push('/messages/compose')}
                      style={{ marginTop: spacing.sm }}
                    />
                  ) : null}
                </View>
              }
            />
          )}
        </>
      )}

      <BottomSheet
        visible={Boolean(actionItem)}
        title={actionItem ? peerName(actionItem.peer) : undefined}
        onClose={() => setActionItem(null)}
      >
        {actionItem ? (
          <>
            {/* Sistem odası (Sigo Yayıncılar) listenin başına sabittir:
                kaldırılamaz, silinemez; yalnız susturulabilir. */}
            {actionItem.systemRoom === 'publishers' ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingVertical: spacing.md,
                  paddingHorizontal: spacing.sm,
                }}
              >
                <Ionicons name="pin" size={20} color={colors.muted} />
                <AppText variant="body" color={colors.muted}>
                  {t('rooms.systemPinnedNote')}
                </AppText>
              </View>
            ) : null}
            {pinOn && actionItem.systemRoom !== 'publishers' ? (
            <SheetAction
              icon={actionItem.pinned ? 'pin-outline' : 'pin'}
              label={actionItem.pinned ? t('messages.unpin') : t('messages.pin')}
              onPress={() => {
                void setFlags(actionItem.id, { pinned: !actionItem.pinned });
                setActionItem(null);
              }}
            />
            ) : null}
            {muteOn ? (
            <SheetAction
              icon={actionItem.muted ? 'notifications-outline' : 'notifications-off-outline'}
              label={actionItem.muted ? t('messages.unmute') : t('messages.mute')}
              onPress={() => {
                void setFlags(actionItem.id, { muted: !actionItem.muted });
                setActionItem(null);
              }}
            />
            ) : null}
            {archiveOn ? (
            <SheetAction
              icon={actionItem.archived ? 'arrow-up-circle-outline' : 'archive-outline'}
              label={actionItem.archived ? t('messages.unarchive') : t('messages.archive')}
              onPress={() => {
                void setFlags(actionItem.id, { archived: !actionItem.archived });
                setActionItem(null);
              }}
            />
            ) : null}
            {unreadOn ? (
            <SheetAction
              icon="mail-unread-outline"
              label={t('messages.markUnread')}
              onPress={() => {
                void markUnread(actionItem.id);
                setActionItem(null);
              }}
            />
            ) : null}
            {selectOn ? (
            <SheetAction
              icon="checkmark-circle-outline"
              label={t('messages.select')}
              onPress={() => enterSelection(actionItem)}
            />
            ) : null}
            {/* Rapor kişiye gider; oda satırında `peer.id` bir kullanıcı değildir. */}
            {actionItem.kind === 'direct' ? (
              <SheetAction
                icon="flag-outline"
                label={t('safety.reportAction')}
                tone="danger"
                onPress={() => {
                  const targetId = actionItem.peer?.id;
                  setActionItem(null);
                  if (targetId) {
                    router.push({ pathname: '/report/[userId]', params: { userId: targetId } });
                  }
                }}
              />
            ) : null}
            {deleteOn && actionItem.systemRoom !== 'publishers' ? (
            <SheetAction
              icon="trash-outline"
              label={t('messages.deleteChat')}
              tone="danger"
              onPress={() => confirmDeleteChat(actionItem)}
            />
            ) : null}
            {/* Grup sohbetini temizle: geçmiş yalnız bu kullanıcı için silinir,
                oda listede kalır. Sistem odasında da (Sigo Yayıncılar) geçerli;
                orada yalnız "sil" kapalıdır, "temizle" açıktır. */}
            {actionItem.kind !== 'direct' ? (
            <SheetAction
              icon="brush-outline"
              label={t('rooms.clearHistory')}
              onPress={() => confirmClearHistory(actionItem)}
            />
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={menuOpen && menuOn && selectOn}
        title={t('messages.actions')}
        onClose={() => setMenuOpen(false)}
      >
        <SheetAction
          icon="checkmark-circle-outline"
          label={t('messages.select')}
          onPress={() => enterSelection()}
        />
      </BottomSheet>

      {undoState ? (
        <View
          style={{
            position: 'absolute',
            bottom: spacing.xl,
            start: spacing.xl,
            end: spacing.xl,
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderRadius: radius.md,
            backgroundColor: colors.primary,
          }}
        >
          <Ionicons name="checkmark-circle" size={17} color={colors.onPrimary} />
          <AppText variant="caption" color={colors.onPrimary} style={{ flex: 1 }} numberOfLines={2}>
            {undoState.label}
          </AppText>
          <Pressable accessibilityRole="button" onPress={() => void handleUndo()} hitSlop={8}>
            <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '700' }}>
              {t('messages.undo')}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}
