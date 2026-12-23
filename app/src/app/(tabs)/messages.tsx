import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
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
import { CallHistoryPanel } from '@/features/calls/components/CallHistoryPanel';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { ConversationRow } from '@/features/messages/components/ConversationRow';
import { SheetAction } from '@/features/messages/components/SheetAction';
import type { ConversationSummary } from '@/features/messages/types';
import { peerName } from '@/features/messages/utils';
import { useConversations } from '@/features/messages/useConversations';
import { primeChatConversation } from '@/features/messages/useChat';
import { useScreenProtection } from '@/features/security/useScreenProtection';

type Tab = 'all' | 'archived';
type Segment = 'chats' | 'calls';

const SEGMENTS: { key: Segment; label: TranslationKey; icon: 'chatbubbles-outline' | 'videocam-outline' }[] = [
  { key: 'chats', label: 'messages.segmentChats', icon: 'chatbubbles-outline' },
  { key: 'calls', label: 'messages.segmentCalls', icon: 'videocam-outline' },
];

export default function MessagesScreen() {
  const { t } = useI18n();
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
  useScreenProtection('messages:inbox', Boolean(user) && !authLoading, {
    surface: 'messages_inbox',
  });

  const segmentChatsOn = useFeature('messages.segment_chats');
  const segmentCallsOn = useFeature('messages.segment_calls');
  const composeOn = useFeature('messages.compose');
  const menuOn = useFeature('messages.menu');
  const recentOn = useFeature('messages.recent');
  const searchOn = useFeature('messages.search');
  const archivedTabOn = useFeature('messages.tab_archived');
  const selectOn = useFeature('messages.select_mode');
  const pinOn = useFeature('messages.action_pin');
  const muteOn = useFeature('messages.action_mute');
  const archiveOn = useFeature('messages.action_archive');
  const unreadOn = useFeature('messages.action_unread');
  const deleteOn = useFeature('messages.action_delete');

  const [segment, setSegment] = useState<Segment>('chats');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [actionItem, setActionItem] = useState<ConversationSummary | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [undoState, setUndoState] = useState<{ ids: string[]; label: string } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (segment === 'chats' && !segmentChatsOn && segmentCallsOn) setSegment('calls');
    else if (segment === 'calls' && !segmentCallsOn && segmentChatsOn) setSegment('chats');
  }, [segment, segmentChatsOn, segmentCallsOn]);

  useEffect(() => {
    if (tab === 'archived' && !archivedTabOn) setTab('all');
  }, [tab, archivedTabOn]);

  useEffect(() => {
    if (selectionMode && !selectOn) {
      setSelectionMode(false);
      setSelectedIds([]);
    }
  }, [selectionMode, selectOn]);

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
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return (
          new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime()
        );
      });
  }, [items, query, tab]);

  // Son konuşulan kişiler: yeni mesaj geldiğinde sohbet listenin başına geçer,
  // avatar şeridi de aynı sırayı izler.
  const recentItems = useMemo(
    () =>
      items
        .filter((item) => !item.archived)
        .sort(
          (a, b) =>
            new Date(b.lastMessageAt ?? 0).getTime() - new Date(a.lastMessageAt ?? 0).getTime()
        )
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
            segment === 'chats' && (composeOn || menuOn) ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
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

        <View
          style={{
            flexDirection: 'row',
            padding: 4,
            borderRadius: radius.full,
            borderWidth: 1,
            borderColor: colors.border,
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
                style={{
                  flex: 1,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  paddingVertical: 8,
                  borderRadius: radius.full,
                  backgroundColor: selected ? colors.primary : 'transparent',
                }}
              >
                <Ionicons
                  name={item.icon}
                  size={15}
                  color={selected ? colors.onPrimary : colors.textSecondary}
                />
                <AppText
                  variant="body"
                  color={selected ? colors.onPrimary : colors.textSecondary}
                  style={{ fontWeight: selected ? '600' : '500' }}
                >
                  {t(item.label)}
                </AppText>
              </Pressable>
            );
          })}
        </View>

        {segment === 'chats' ? (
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
        ) : null}
      </View>
      )}

      {segment === 'calls' ? (
        <CallHistoryPanel />
      ) : (
        <>
          {error ? (
            <View style={{ paddingHorizontal: spacing.xl, marginTop: spacing.md, gap: spacing.sm }}>
              <Notice tone="error" message={t(error)} />
              <Button label={t('common.retry')} variant="secondary" onPress={() => void reload()} />
            </View>
          ) : null}

          {loading ? (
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
          ) : (
            <FlatList
              data={visibleItems}
              keyExtractor={(item) => item.id}
              contentContainerStyle={{
                paddingHorizontal: spacing.xl,
                paddingBottom: tabBarBottom,
                flexGrow: 1,
              }}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.accent} />
              }
              initialNumToRender={10}
              maxToRenderPerBatch={8}
              windowSize={5}
              removeClippedSubviews={Platform.OS === 'android'}
              updateCellsBatchingPeriod={40}
              renderItem={({ item }) => (
                <ConversationRow
                  conversation={item}
                  selectable={selectionMode}
                  selected={selectedIds.includes(item.id)}
                  onPress={handleRowPress}
                  onLongPress={handleRowLongPress}
                />
              )}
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
            {pinOn ? (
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
            {deleteOn ? (
            <SheetAction
              icon="trash-outline"
              label={t('messages.deleteChat')}
              tone="danger"
              onPress={() => confirmDeleteChat(actionItem)}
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
