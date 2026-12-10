import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { callErrorMessage } from '@/features/calls/api';
import { useCall } from '@/features/calls/CallContext';
import { formatLastSeen } from '@/features/discover/utils';
import { fetchMyLocation } from '@/features/maps/api';
import type { GeoPoint } from '@/features/maps/types';
import { LocationPickerModal, type LocationPickerResult } from '@/features/maps/components/LocationPickerModal';
import { LocationViewModal } from '@/features/maps/components/LocationViewModal';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { MessageBubble } from '@/features/messages/components/MessageBubble';
import { SheetAction } from '@/features/messages/components/SheetAction';
import {
  listConversations,
  markConversationUnread,
  putTranslation,
  sendMessage,
  translateText,
} from '@/features/messages/api';
import type { ChatMessage, ConversationSummary, MessageAttachment } from '@/features/messages/types';
import { newClientId, peerName, sameDay } from '@/features/messages/utils';import { useChat } from '@/features/messages/useChat';
import { uploadMedia } from '@/features/media/upload';
import { blockUser } from '@/features/safety/api';
import { useI18n } from '@/i18n';
import { DataError } from '@/services/dataErrors';

type Row =
  | { type: 'message'; message: ChatMessage }
  | { type: 'date'; id: string; date: string };

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function dateLabel(iso: string, today: string, yesterday: string, formatDate: (value: string) => string): string {
  if (sameDay(iso, new Date().toISOString())) return today;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (sameDay(iso, y.toISOString())) return yesterday;
  return formatDate(iso);
}

export default function ChatScreen() {
  const { t, language, locale, isRTL, formatDate } = useI18n();
  const router = useRouter();
  const { startCall } = useCall();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = id ?? '';

  const {
    messages,
    conversation,
    peer,
    loading,
    error,
    hasMore,
    loadingMore,
    typing,
    viewerId,
    send,
    retry,
    loadOlder,
    edit,
    remove,
    react,
    notifyTyping,
    markReadSoon,
    updateFlags,
    addTranslation,
  } = useChat(conversationId);

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [forwardTargets, setForwardTargets] = useState<ConversationSummary[]>([]);
  const [forwardLoading, setForwardLoading] = useState(false);
  const [forwardBusyId, setForwardBusyId] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationInitial, setLocationInitial] = useState<{
    point: GeoPoint | null;
    label: string | null;
  }>({ point: null, label: null });
  const [viewingLocation, setViewingLocation] = useState<{
    point: GeoPoint;
    label: string | null;
  } | null>(null);

  const listRef = useRef<FlatList<Row>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const previousFirstRef = useRef<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      markReadSoon();
    }, [markReadSoon])
  );

  const rows = useMemo<Row[]>(() => {
    const needle = search.trim().toLowerCase();
    const filtered = needle
      ? messages.filter((message) => (message.body ?? '').toLowerCase().includes(needle))
      : messages;
    const result: Row[] = [];
    filtered.forEach((message, index) => {
      result.push({ type: 'message', message });
      const older = filtered[index + 1];
      if (!older || !sameDay(message.createdAt, older.createdAt)) {
        result.push({ type: 'date', id: `date-${message.id}`, date: message.createdAt });
      }
    });
    return result;
  }, [messages, search]);

  const byId = useMemo(() => new Map(messages.map((message) => [message.id, message])), [messages]);

  const newestId = messages[0]?.id ?? null;
  useEffect(() => {
    if (!newestId) return;
    const previous = previousFirstRef.current;
    previousFirstRef.current = newestId;
    if (previous && previous !== newestId && atBottom) {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }
  }, [atBottom, newestId]);

  const name = peer ? peerName(peer) : t('common.loading');
  const lastSeen = conversation?.lastSeenAt
    ? formatLastSeen(conversation.lastSeenAt, locale)
    : null;
  const statusText = typing
    ? t('messages.typing')
    : conversation?.online
      ? t('messages.online')
      : lastSeen
        ? t('discover.lastSeen', { time: lastSeen })
        : '';

  function handleSend() {
    if (editing) {
      const body = draft.trim();
      if (!body) return;
      void edit(editing.id, body).catch(() => Alert.alert(t('messages.errorTitle'), t('messages.editFailed')));
      setEditing(null);
      setDraft('');
      return;
    }
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    void send(body, { replyToId: replyTo?.id ?? null });
    setReplyTo(null);
  }

  async function handlePickPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('messages.photoPermissionTitle'), t('messages.photoPermissionBody'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setUploading(true);
    try {
      const uploaded = await uploadMedia(
        {
          uri: asset.uri,
          name: asset.fileName ?? `chat-${Date.now()}.jpg`,
          contentType: asset.mimeType ?? 'image/jpeg',
        },
        'chat'
      );
      const attachment: MessageAttachment = {
        id: uploaded.key,
        kind: 'image',
        url: uploaded.url,
        fileName: asset.fileName ?? null,
        contentType: uploaded.contentType,
        sizeBytes: uploaded.size,
        durationMs: null,
        width: asset.width ?? null,
        height: asset.height ?? null,
        metadata: null,
      };
      await send('', {
        kind: 'image',
        attachment: {
          kind: 'image',
          url: attachment.url,
          storageKey: uploaded.key,
          fileName: attachment.fileName ?? undefined,
          contentType: attachment.contentType ?? undefined,
          sizeBytes: attachment.sizeBytes ?? undefined,
          width: attachment.width ?? undefined,
          height: attachment.height ?? undefined,
        },
      });
    } catch {
      Alert.alert(t('messages.errorTitle'), t('errors.uploadFailed'));
    } finally {
      setUploading(false);
    }
  }

  async function openLocationPicker() {
    try {
      const current = await fetchMyLocation();
      setLocationInitial({ point: current.point, label: current.label });
    } catch {
      setLocationInitial({ point: null, label: null });
    }
    setLocationPickerOpen(true);
  }

  async function handleShareLocation(result: LocationPickerResult) {
    const { latitude, longitude } = result.point;
    const url =
      `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}` +
      `#map=16/${latitude}/${longitude}`;
    await send('', {
      kind: 'location',
      attachment: {
        kind: 'location',
        url,
        metadata: {
          latitude,
          longitude,
          label: result.label,
        },
      },
    });
  }

  function handleCall() {
    if (!peer) return;
    startCall(peer.id).catch((callError) => {
      Alert.alert(t('calls.errorTitle'), t(callErrorMessage(callError)));
    });
  }

  function openMessageActions(message: ChatMessage) {
    setActionMessage(message);
  }

  function startReply(message: ChatMessage) {
    setEditing(null);
    setDraft('');
    setReplyTo(message);
    setActionMessage(null);
    inputRef.current?.focus();
  }

  function startEdit(message: ChatMessage) {
    setReplyTo(null);
    setEditing(message);
    setDraft(message.body ?? '');
    setActionMessage(null);
    inputRef.current?.focus();
  }

  function confirmDelete(message: ChatMessage) {
    setActionMessage(null);
    const canForAll = message.senderId === viewerId && !message.deletedForAll;
    Alert.alert(t('messages.deleteConfirmTitle'), t('messages.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('messages.deleteForMe'),
        style: 'destructive',
        onPress: () => {
          void remove(message, false).catch(() =>
            Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed'))
          );
        },
      },
      ...(canForAll
        ? [
            {
              text: t('messages.deleteForAll'),
              style: 'destructive' as const,
              onPress: () => {
                void remove(message, true).catch(() =>
                  Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed'))
                );
              },
            },
          ]
        : []),
    ]);
  }

  function confirmBlock() {
    if (!peer) return;
    Alert.alert(t('safety.blockConfirmTitle'), t('safety.blockConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('safety.block'),
        style: 'destructive',
        onPress: () => {
          void blockUser(peer.id)
            .then(() => router.replace('/(tabs)/messages'))
            .catch(() => Alert.alert(t('messages.errorTitle'), t('errors.unknown')));
        },
      },
    ]);
  }

  async function handleTranslate(message: ChatMessage) {
    setActionMessage(null);
    if (!message.body || message.deletedForAll || message.translations[language]) return;
    setTranslatingId(message.id);
    try {
      const translation = await translateText(message.body, language);
      await putTranslation(message.id, language, translation);
      addTranslation(message.id, language, translation);
    } catch (error) {
      Alert.alert(
        t('messages.errorTitle'),
        t(error instanceof DataError ? error.messageKey : 'messages.translateFailed')
      );
    } finally {
      setTranslatingId(null);
    }
  }

  function openForward(message: ChatMessage) {
    setActionMessage(null);
    setForwarding(message);
    setForwardTargets([]);
    setForwardLoading(true);
    listConversations()
      .then((rows) => setForwardTargets(rows.filter((row) => row.id !== conversationId)))
      .catch(() => Alert.alert(t('messages.errorTitle'), t('errors.loadFailed')))
      .finally(() => setForwardLoading(false));
  }

  async function forwardTo(target: ConversationSummary) {
    if (!forwarding) return;
    const attachment = forwarding.attachments[0];
    setForwardBusyId(target.id);
    try {
      await sendMessage({
        conversationId: target.id,
        clientId: newClientId(),
        body: forwarding.body,
        kind: forwarding.kind,
        replyToId: null,
        attachment: attachment
          ? {
              kind: attachment.kind,
              url: attachment.url,
              fileName: attachment.fileName ?? undefined,
              contentType: attachment.contentType ?? undefined,
              sizeBytes: attachment.sizeBytes ?? undefined,
              durationMs: attachment.durationMs ?? undefined,
              width: attachment.width ?? undefined,
              height: attachment.height ?? undefined,
              metadata: attachment.metadata ?? undefined,
            }
          : undefined,
        createdAt: new Date().toISOString(),
        attempts: 0,
      });
      setForwarding(null);
      Alert.alert(t('messages.forwarded'));
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.forwardFailed'));
    } finally {
      setForwardBusyId(null);
    }
  }

  const chatActionsVisible = actionsOpen;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={8}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/messages'))}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name={isRTL ? 'chevron-forward' : 'chevron-back'} size={22} color={colors.text} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={!peer}
            onPress={() => peer && router.push(`/u/${peer.username}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}
          >
            <Avatar uri={peer?.avatarUrl} name={name} size={38} />
            <View style={{ flex: 1 }}>
              <AppText variant="body" style={{ fontWeight: '600' }} numberOfLines={1}>
                {name}
              </AppText>
              {statusText ? (
                <AppText
                  variant="small"
                  color={typing || conversation?.online ? colors.success : colors.muted}
                  numberOfLines={1}
                >
                  {statusText}
                </AppText>
              ) : null}
            </View>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('discover.call')}
            hitSlop={8}
            onPress={handleCall}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="call-outline" size={21} color={colors.accent} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.actions')}
            hitSlop={8}
            onPress={() => setActionsOpen(true)}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
          </Pressable>
        </View>

        {searchOpen ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
            }}
          >
            <View style={{ flex: 1 }}>
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder={t('messages.searchInChat')}
                autoFocus
                style={{ height: 40 }}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              onPress={() => {
                setSearch('');
                setSearchOpen(false);
              }}
              style={{ padding: spacing.xs }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {error ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
            <Notice tone="error" message={t(error)} />
          </View>
        ) : null}

        {loading ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={rows}
            inverted
            keyExtractor={(row) => (row.type === 'message' ? row.message.id : row.id)}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
              flexGrow: 1,
            }}
            keyboardShouldPersistTaps="handled"
            onScroll={(event) => {
              const y = event.nativeEvent.contentOffset.y;
              setAtBottom(y < 120);
            }}
            scrollEventThrottle={120}
            onEndReached={() => {
              if (hasMore) void loadOlder();
            }}
            onEndReachedThreshold={0.25}
            ListFooterComponent={
              loadingMore ? (
                <View style={{ paddingVertical: spacing.md }}>
                  <ActivityIndicator color={colors.accent} />
                </View>
              ) : undefined
            }
            ListEmptyComponent={
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: [{ scaleY: -1 }],
                  paddingVertical: spacing.xxl,
                  gap: spacing.sm,
                }}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={36} color={colors.muted} />
                <AppText variant="body" color={colors.muted}>
                  {search.trim() ? t('messages.noResults') : t('messages.chatEmpty')}
                </AppText>
              </View>
            }
            renderItem={({ item }) =>
              item.type === 'date' ? (
                <View style={{ alignItems: 'center', marginVertical: spacing.md }}>
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 3,
                    }}
                  >
                    <AppText variant="small" color={colors.textSecondary}>
                      {dateLabel(item.date, t('messages.today'), t('messages.yesterday'), formatDate)}
                    </AppText>
                  </View>
                </View>
              ) : (
                <MessageBubble
                  message={item.message}
                  isOwn={item.message.senderId === viewerId}
                  viewerId={viewerId}
                  replyTo={item.message.replyToId ? (byId.get(item.message.replyToId) ?? null) : null}
                  translation={item.message.translations[language] ?? null}
                  translating={translatingId === item.message.id}
                  onLongPress={openMessageActions}
                  onRetry={(message) => void retry(message)}
                  onOpenLocation={(point, label) => setViewingLocation({ point, label })}
                />
              )
            }
          />
        )}

        {!atBottom && !loading ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              listRef.current?.scrollToOffset({ offset: 0, animated: true });
              setAtBottom(true);
            }}
            style={{
              position: 'absolute',
              right: spacing.lg,
              bottom: 88,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.text,
              alignItems: 'center',
              justifyContent: 'center',
              shadowColor: colors.text,
              shadowOpacity: 0.15,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              elevation: 3,
            }}
          >
            <Ionicons name="chevron-down" size={20} color={colors.onPrimary} />
          </Pressable>
        ) : null}

        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingBottom: insets.bottom > 0 ? insets.bottom : 0,
          }}
        >
          {replyTo || editing ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.sm,
                paddingVertical: spacing.sm,
              }}
            >
              <Ionicons
                name={editing ? 'pencil' : 'arrow-undo'}
                size={16}
                color={colors.accent}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="small" color={colors.accent}>
                  {editing ? t('messages.edit') : t('messages.replyingTo')}
                </AppText>
                <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                  {(editing ?? replyTo)?.body || t('messages.previewPhoto')}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
                onPress={() => {
                  setReplyTo(null);
                  if (editing) {
                    setEditing(null);
                    setDraft('');
                  }
                }}
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color={colors.muted} />
              </Pressable>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              gap: spacing.sm,
              paddingBottom: spacing.sm,
              paddingTop: spacing.xs,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('maps.shareLocation')}
              onPress={() => void openLocationPicker()}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
              }}
            >
              <Ionicons name="location-outline" size={20} color={colors.accent} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.addPhoto')}
              onPress={() => void handlePickPhoto()}
              disabled={uploading}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
                opacity: uploading ? 0.5 : 1,
              }}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={colors.accent} />
              ) : (
                <Ionicons name="image-outline" size={20} color={colors.accent} />
              )}
            </Pressable>

            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={(value) => {
                setDraft(value);
                if (value.trim()) notifyTyping();
              }}
              placeholder={t('messages.messagePlaceholder')}
              placeholderTextColor={colors.muted}
              multiline
              maxLength={4000}
              style={{
                flex: 1,
                minHeight: 40,
                maxHeight: 110,
                borderRadius: radius.lg,
                backgroundColor: colors.surface,
                paddingHorizontal: spacing.md,
                paddingTop: 10,
                paddingBottom: 10,
                fontSize: 15,
                color: colors.text,
                textAlign: isRTL ? 'right' : 'left',
                writingDirection: isRTL ? 'rtl' : 'ltr',
              }}
            />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={editing ? t('messages.saveEdit') : t('messages.send')}
              onPress={handleSend}
              disabled={!draft.trim()}
              style={{
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: draft.trim() ? colors.accent : colors.surfaceStrong,
              }}
            >
              <Ionicons
                name={editing ? 'checkmark' : 'send'}
                size={19}
                color={draft.trim() ? colors.onPrimary : colors.muted}
              />
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      <BottomSheet
        visible={Boolean(actionMessage)}
        title={actionMessage?.senderId === viewerId ? t('messages.you') : name}
        onClose={() => setActionMessage(null)}
      >
        {actionMessage ? (
          <>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingVertical: spacing.sm,
                paddingHorizontal: spacing.xs,
              }}
            >
              {QUICK_REACTIONS.map((emoji) => (
                <Pressable
                  key={emoji}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('messages.react')} ${emoji}`}
                  onPress={() => {
                    void react(actionMessage, emoji);
                    setActionMessage(null);
                  }}
                  style={({ pressed }) => ({
                    padding: spacing.xs,
                    borderRadius: radius.full,
                    backgroundColor: pressed ? colors.surface : 'transparent',
                  })}
                >
                  <AppText variant="title">{emoji}</AppText>
                </Pressable>
              ))}
            </View>

            {!actionMessage.deletedForAll ? (
              <SheetAction icon="arrow-undo-outline" label={t('messages.reply')} onPress={() => startReply(actionMessage)} />
            ) : null}
            {actionMessage.body ? (
              <SheetAction
                icon="copy-outline"
                label={t('messages.copy')}
                onPress={() => {
                  const body = actionMessage.body ?? '';
                  void Clipboard.setStringAsync(body);
                  setActionMessage(null);
                }}
              />
            ) : null}
            {actionMessage.senderId === viewerId &&
            actionMessage.body &&
            !actionMessage.deletedForAll ? (
              <SheetAction icon="pencil-outline" label={t('messages.edit')} onPress={() => startEdit(actionMessage)} />
            ) : null}
            {actionMessage.body &&
            !actionMessage.deletedForAll &&
            !actionMessage.translations[language] ? (
              <SheetAction
                icon="language-outline"
                label={t('messages.translate')}
                onPress={() => void handleTranslate(actionMessage)}
              />
            ) : null}
            {(actionMessage.body || actionMessage.attachments.length > 0) &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="arrow-redo-outline"
                label={t('messages.forward')}
                onPress={() => openForward(actionMessage)}
              />
            ) : null}
            <SheetAction
              icon="trash-outline"
              label={t('messages.delete')}
              tone="danger"
              onPress={() => confirmDelete(actionMessage)}
            />
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={chatActionsVisible}
        title={name}
        onClose={() => setActionsOpen(false)}
      >
        <SheetAction
          icon={conversation?.pinned ? 'pin-outline' : 'pin'}
          label={conversation?.pinned ? t('messages.unpin') : t('messages.pin')}
          onPress={() => {
            void updateFlags({ pinned: !conversation?.pinned });
            setActionsOpen(false);
          }}
        />
        <SheetAction
          icon={conversation?.muted ? 'notifications-outline' : 'notifications-off-outline'}
          label={conversation?.muted ? t('messages.unmute') : t('messages.mute')}
          onPress={() => {
            void updateFlags({ muted: !conversation?.muted });
            setActionsOpen(false);
          }}
        />
        <SheetAction
          icon={conversation?.archived ? 'arrow-up-circle-outline' : 'archive-outline'}
          label={conversation?.archived ? t('messages.unarchive') : t('messages.archive')}
          onPress={() => {
            void updateFlags({ archived: !conversation?.archived });
            setActionsOpen(false);
          }}
        />
        <SheetAction
          icon="mail-unread-outline"
          label={t('messages.markUnread')}
          onPress={() => {
            void markConversationUnread(conversationId)
              .then(() => router.back())
              .catch(() => undefined);
            setActionsOpen(false);
          }}
        />
        <SheetAction
          icon="search-outline"
          label={t('messages.searchInChat')}
          onPress={() => {
            setSearchOpen(true);
            setActionsOpen(false);
          }}
        />
        <SheetAction
          icon="flag-outline"
          label={t('safety.report')}
          onPress={() => {
            setActionsOpen(false);
            if (peer) {
              router.push({ pathname: '/report/[userId]', params: { userId: peer.id } });
            }
          }}
        />
        <SheetAction
          icon="ban-outline"
          label={t('safety.block')}
          tone="danger"
          onPress={() => {
            setActionsOpen(false);
            confirmBlock();
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={Boolean(forwarding)}
        title={t('messages.forwardTo')}
        onClose={() => setForwarding(null)}
      >
        {forwardLoading ? (
          <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : forwardTargets.length === 0 ? (
          <AppText variant="caption" color={colors.muted} style={{ paddingVertical: spacing.lg }}>
            {t('messages.noChatsToForward')}
          </AppText>
        ) : (
          <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
            {forwardTargets.map((target) => {
              const targetName = peerName(target.peer);
              return (
                <Pressable
                  key={target.id}
                  accessibilityRole="button"
                  disabled={Boolean(forwardBusyId)}
                  onPress={() => void forwardTo(target)}
                  style={({ pressed }) => ({
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: spacing.sm,
                    paddingHorizontal: spacing.xs,
                    borderRadius: radius.md,
                    backgroundColor: pressed ? colors.surface : 'transparent',
                  })}
                >
                  <Avatar uri={target.peer.avatarUrl} name={targetName} size={40} />
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" style={{ fontWeight: '500' }} numberOfLines={1}>
                      {targetName}
                    </AppText>
                    <AppText variant="small" color={colors.muted} numberOfLines={1}>
                      @{target.peer.username}
                    </AppText>
                  </View>
                  {forwardBusyId === target.id ? (
                    <ActivityIndicator size="small" color={colors.accent} />
                  ) : (
                    <Ionicons name="arrow-redo-outline" size={18} color={colors.muted} />
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        )}
      </BottomSheet>

      <LocationPickerModal
        visible={locationPickerOpen}
        initialPoint={locationInitial.point}
        initialLabel={locationInitial.label}
        mode="chat"
        onClose={() => setLocationPickerOpen(false)}
        onConfirm={handleShareLocation}
      />
      <LocationViewModal
        visible={Boolean(viewingLocation)}
        point={viewingLocation?.point ?? null}
        label={viewingLocation?.label ?? null}
        onClose={() => setViewingLocation(null)}
      />
    </SafeAreaView>
  );
}
