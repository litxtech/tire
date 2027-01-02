import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n, type TranslationKey } from '@/i18n';
import { AppText, Avatar, BackHeader, Notice } from '@/features/agency/shell';
import { EmptyState, ErrorBlock, LoadingBlock } from '@/features/agency/ui';
import { AGENCY, colors, radius, spacing } from '@/features/agency/palette';
import { useAgencyContext } from '@/features/agency/hooks';
import { buildLocalMessage } from '@/features/messages/useChat';
import {
  listConversations,
  markMessagesDelivered,
  markMessagesRead,
  sendMessage,
} from '@/features/messages/api';
import { ensureAgencyRoom, fetchRoomMessages } from '@/features/messages/rooms';
import { resolveMediaContentType } from '@/features/messages/useChatMediaComposer';
import { MediaViewerModal } from '@/features/messages/components/MediaViewerModal';
import { newClientId } from '@/features/messages/utils';
import type { ChatMessage, MessageAttachment, OutgoingAttachment, QueuedMessage } from '@/features/messages/types';
import { uploadMedia } from '@/features/media/upload';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';

const PAGE = 50;
const MAX_PHOTOS = 8;
const PHOTO_W = 224;
const PHOTO_H = 156;

function sortByNewest(items: ChatMessage[]): ChatMessage[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

/** Sunucu kaydı gelince iyimser satırın yerini alır; aynı client_id tek satırda birleşir. */
function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) {
    const current = byId.get(message.id);
    if (!current || current.id.startsWith('local:') || message.senderId !== current.senderId) {
      byId.set(message.id, message);
    }
  }
  const byClient = new Map<string, ChatMessage>();
  for (const message of byId.values()) {
    const current = byClient.get(message.clientId);
    if (!current || current.id.startsWith('local:')) byClient.set(message.clientId, message);
  }
  return sortByNewest([...byClient.values()]);
}

function errorKeyOf(error: unknown, fallback: TranslationKey): TranslationKey {
  return (error as { messageKey?: TranslationKey })?.messageKey ?? fallback;
}

/**
 * Ajans içi sohbet ekranı.
 *
 * Uygulamanın normal sohbeti gibi çalışır (yazma, fotoğraf gönderme, anlık
 * Realtime akışı, okundu makbuzu) ama görünüm tamamen ajans portalının koyu
 * royal paletini taşır. Fotoğraflar tek mesajda grup olarak gider ve balonda
 * yana doğru kaydırılan şerit hâlinde dizilir; dokununca tam ekran görüntüleyici
 * açılır. Oda sunucuda idempotent olarak kurulur (`ensureAgencyRoom`); yönetici
 * olmayan üyeler mevcut ajans odasını kendi sohbet listesinden bulur.
 */
export default function AgencyChatScreen() {
  return (
    <FeatureGuard feature="agency.chat" fallback="/agency">
      <AgencyChatScreenInner />
    </FeatureGuard>
  );
}

function AgencyChatScreenInner() {
  const { t, formatTime, isRTL } = useI18n();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const { user } = useAuth();
  const viewerId = user?.id ?? null;
  const { agencyId, capabilities } = useAgencyContext(params.agencyId ?? null);
  const canManageTeam = capabilities.manageTeam;

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);
  const [resolveError, setResolveError] = useState<TranslationKey | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFailure, setSendFailure] = useState<string | null>(null);
  const [uploading, setUploading] = useState<{ done: number; total: number } | null>(null);
  const [viewer, setViewer] = useState<{ attachments: MessageAttachment[]; index: number } | null>(null);

  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
    },
    []
  );

  // 1) Odayı bul/kur.
  const resolveRoom = useCallback(async () => {
    if (!agencyId) {
      setResolving(false);
      setConversationId(null);
      return;
    }
    setResolving(true);
    setResolveError(null);
    try {
      let id: string | null = null;
      if (canManageTeam) {
        const created = await ensureAgencyRoom(agencyId);
        id = created.conversationId || null;
      }
      if (!id) {
        const rows = await listConversations(undefined, { includeBadges: false });
        const room = rows.find((row) => row.kind !== 'direct' && row.room?.agencyId === agencyId);
        id = room?.id ?? null;
      }
      if (!mountedRef.current) return;
      setConversationId(id);
    } catch (caught) {
      if (!mountedRef.current) return;
      setResolveError(errorKeyOf(caught, 'agency.command.chatLoadError'));
    } finally {
      if (mountedRef.current) setResolving(false);
    }
  }, [agencyId, canManageTeam]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- ajans odası açılışta sunucudan çözülür; durum yalnızca yanıtla güncellenir
    void resolveRoom();
  }, [resolveRoom]);

  // 2) İlk sayfa.
  const loadPage = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    setError(null);
    try {
      const page = await fetchRoomMessages(conversationId, { limit: PAGE, viewerId });
      if (!mountedRef.current) return;
      setMessages((prev) => mergeMessages(prev, page.messages));
      setHasMore(page.hasMore);
    } catch (caught) {
      if (!mountedRef.current) return;
      setError(errorKeyOf(caught, 'agency.command.chatLoadError'));
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [conversationId, viewerId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- oda değişince önceki sayfa temizlenir; yeni sayfa sunucudan gelir
    setMessages([]);
    setHasMore(false);
    if (conversationId) void loadPage();
  }, [conversationId, loadPage]);

  const markRead = useCallback(() => {
    if (!conversationId) return;
    const newest = messagesRef.current[0];
    if (!newest || newest.id.startsWith('local:')) return;
    void markMessagesRead(conversationId, newest.createdAt).catch(() => undefined);
  }, [conversationId]);

  useEffect(() => {
    if (!loading && !error && conversationId) markRead();
  }, [conversationId, error, loading, messages.length, markRead]);

  // 3) Realtime: yeni mesaj gelince sayfayı tazele, makbuzları işle.
  useEffect(() => {
    if (!conversationId) return;
    const topic = realtimeTopic(`room:${conversationId}`);
    const channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: { new?: Record<string, unknown> }) => {
          const sender = payload.new?.sender_id;
          if (sender && sender !== viewerId) {
            void markMessagesDelivered(conversationId).catch(() => undefined);
          }
          if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
          refreshTimerRef.current = setTimeout(() => {
            refreshTimerRef.current = null;
            void (async () => {
              try {
                const page = await fetchRoomMessages(conversationId, { limit: PAGE, viewerId });
                if (!mountedRef.current) return;
                setMessages((prev) => mergeMessages(prev, page.messages));
                markRead();
              } catch {
                // Sessiz: sonraki olayda ya da sayfa açılışında tekrar denenir.
              }
            })();
          }, 350);
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [conversationId, markRead, viewerId]);

  const loadMore = useCallback(async () => {
    if (!conversationId || loadingMore || !hasMore) return;
    const oldest = messagesRef.current[messagesRef.current.length - 1];
    if (!oldest) return;
    setLoadingMore(true);
    try {
      const page = await fetchRoomMessages(conversationId, {
        before: oldest.createdAt,
        limit: PAGE,
        viewerId,
      });
      if (!mountedRef.current) return;
      setMessages((prev) => mergeMessages(prev, page.messages));
      setHasMore(page.hasMore);
    } catch {
      // Sayfalama hatasında ekran zaten yüklü; sessiz geç.
    } finally {
      if (mountedRef.current) setLoadingMore(false);
    }
  }, [conversationId, hasMore, loadingMore, viewerId]);

  /** İyimser balon ekler, sunucu yanıtı gelince yerine gerçek satırı koyar. */
  const deliver = useCallback(
    async (item: QueuedMessage) => {
      if (!viewerId) return;
      setSendFailure(null);
      setMessages((prev) => mergeMessages(prev, [buildLocalMessage(item, viewerId)]));
      try {
        const server = await sendMessage(item);
        if (!mountedRef.current) return;
        setMessages((prev) =>
          prev.map((message) =>
            message.clientId === item.clientId && message.id.startsWith('local:')
              ? { ...server, status: 'sent' }
              : message
          )
        );
      } catch {
        if (!mountedRef.current) return;
        setSendFailure(t('agency.command.chatSendFailed'));
        setMessages((prev) =>
          prev.map((message) =>
            message.clientId === item.clientId && message.id.startsWith('local:')
              ? { ...message, status: 'failed' }
              : message
          )
        );
      }
    },
    [t, viewerId]
  );

  const sendText = async () => {
    const text = body.trim();
    if (!text || !conversationId || sending) return;
    setBody('');
    setSending(true);
    const item: QueuedMessage = {
      conversationId,
      clientId: newClientId(),
      body: text,
      kind: 'text',
      replyToId: null,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    try {
      await deliver(item);
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  const pickPhotos = async () => {
    if (!conversationId || uploading) return;
    try {
      if (Platform.OS === 'ios') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          Alert.alert(t('agency.command.chatTitle'), t('agency.command.chatPermission'));
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: MAX_PHOTOS,
        quality: 0.8,
      });
      if (result.canceled || result.assets.length === 0) return;
      const assets = result.assets.slice(0, MAX_PHOTOS);
      setSendFailure(null);
      setUploading({ done: 0, total: assets.length });
      const outgoing: OutgoingAttachment[] = [];
      for (let index = 0; index < assets.length; index += 1) {
        const asset = assets[index];
        const rawName = asset.fileName ?? `agency-${Date.now()}-${index}.jpg`;
        const contentType = resolveMediaContentType('image', asset.mimeType, rawName);
        const fileName =
          contentType === 'image/jpeg' && /\.(heic|heif)$/i.test(rawName)
            ? rawName.replace(/\.(heic|heif)$/i, '.jpg')
            : rawName;
        const uploaded = await uploadMedia({ uri: asset.uri, name: fileName, contentType }, 'messages');
        outgoing.push({
          kind: 'image',
          url: uploaded.url,
          storageKey: uploaded.key,
          fileName,
          contentType: uploaded.contentType,
          sizeBytes: uploaded.size,
          width: asset.width ? Math.round(asset.width) : undefined,
          height: asset.height ? Math.round(asset.height) : undefined,
        });
        if (mountedRef.current) setUploading({ done: index + 1, total: assets.length });
      }
      if (!mountedRef.current) return;
      const item: QueuedMessage = {
        conversationId,
        clientId: newClientId(),
        body: null,
        kind: 'image',
        replyToId: null,
        attachments: outgoing,
        createdAt: new Date().toISOString(),
        attempts: 0,
      };
      await deliver(item);
    } catch {
      if (mountedRef.current) setSendFailure(t('agency.command.chatSendFailed'));
    } finally {
      if (mountedRef.current) setUploading(null);
    }
  };

  const openMedia = useCallback((attachments: MessageAttachment[], index: number) => {
    setViewer({ attachments, index });
  }, []);

  const composerDisabled = !conversationId || Boolean(uploading);
  const noRoom = !resolving && !resolveError && !conversationId;

  const listEmpty = useMemo(
    () =>
      loading ? (
        <View style={{ paddingTop: spacing.xxl }}>
          <LoadingBlock />
        </View>
      ) : (
        <View style={{ paddingTop: spacing.xxl, alignItems: 'center', gap: spacing.sm }}>
          <Ionicons name="chatbubbles-outline" size={34} color={colors.muted} />
          <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {t('agency.command.chatEmpty')}
          </AppText>
        </View>
      ),
    [loading, t]
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      <LinearGradient
        colors={[AGENCY.canvasGlowFade, AGENCY.canvasGlow]}
        pointerEvents="none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 460 }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={{ paddingHorizontal: spacing.xl }}>
          <BackHeader
            title={t('agency.command.chatTitle')}
            subtitle={t('agency.command.chatSubtitle')}
            fallbackHref="/agency"
          />
        </View>

        {resolving ? (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl }}>
            <LoadingBlock />
          </View>
        ) : resolveError ? (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl }}>
            <ErrorBlock message={t(resolveError)} onRetry={() => void resolveRoom()} />
          </View>
        ) : noRoom ? (
          <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl }}>
            <EmptyState
              icon="lock-closed-outline"
              title={t('agency.command.chatTitle')}
              body={t('agency.command.chatNotMember')}
            />
          </View>
        ) : (
          <>
            {error && messages.length === 0 ? (
              <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: spacing.xl }}>
                <ErrorBlock message={t(error)} onRetry={() => void loadPage()} />
              </View>
            ) : messages.length === 0 ? (
              <View style={{ flex: 1, paddingHorizontal: spacing.xl }}>{listEmpty}</View>
            ) : (
              <FlatList
                data={messages}
                inverted
                keyExtractor={(item) => item.id}
                contentContainerStyle={{
                  paddingHorizontal: spacing.lg,
                  paddingTop: spacing.sm,
                  paddingBottom: spacing.md,
                }}
                keyboardShouldPersistTaps="handled"
                onEndReached={() => void loadMore()}
                onEndReachedThreshold={0.6}
                initialNumToRender={16}
                maxToRenderPerBatch={16}
                windowSize={9}
                ListFooterComponent={
                  loadingMore ? (
                    <View style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
                      <ActivityIndicator color={colors.accent} size="small" />
                    </View>
                  ) : undefined
                }
                renderItem={({ item }) => (
                  <ChatBubble
                    message={item}
                    own={item.senderId === viewerId}
                    formatTime={formatTime}
                    onOpenMedia={openMedia}
                  />
                )}
              />
            )}

            {sendFailure ? (
              <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.xs }}>
                <Notice tone="error" message={sendFailure} />
              </View>
            ) : null}

            {uploading ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.xl,
                  paddingBottom: spacing.xs,
                }}
              >
                <ActivityIndicator color={colors.accent} size="small" />
                <AppText variant="small" color={colors.textSecondary}>
                  {t('agency.command.chatUploading', { done: uploading.done, total: uploading.total })}
                </AppText>
              </View>
            ) : null}

            <View
              style={{
                flexDirection: isRTL ? 'row-reverse' : 'row',
                alignItems: 'flex-end',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.sm,
                paddingBottom: spacing.sm,
                borderTopWidth: 1,
                borderTopColor: AGENCY.hairline,
                backgroundColor: AGENCY.barBg,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('agency.command.chatAttach')}
                disabled={composerDisabled}
                onPress={() => void pickPhotos()}
                style={({ pressed }) => ({
                  width: 42,
                  height: 42,
                  borderRadius: 21,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
                  borderWidth: 1,
                  borderColor: AGENCY.hairline,
                  opacity: composerDisabled ? 0.5 : 1,
                })}
              >
                <Ionicons name="image-outline" size={21} color={colors.accent} />
              </Pressable>

              <TextInput
                value={body}
                onChangeText={setBody}
                placeholder={t('agency.command.chatPlaceholder')}
                placeholderTextColor={colors.muted}
                editable={!composerDisabled}
                multiline
                maxLength={4000}
                style={{
                  flex: 1,
                  minHeight: 42,
                  maxHeight: 112,
                  borderRadius: 21,
                  borderWidth: 1,
                  borderColor: AGENCY.hairlineStrong,
                  backgroundColor: 'rgba(255,255,255,0.05)',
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
                accessibilityLabel={t('agency.command.chatSend')}
                disabled={composerDisabled || body.trim().length === 0 || sending}
                onPress={() => void sendText()}
                style={({ pressed }) => ({
                  borderRadius: 21,
                  opacity: composerDisabled || body.trim().length === 0 ? 0.45 : pressed ? 0.85 : 1,
                })}
              >
                <LinearGradient
                  colors={['#FF2D9F', '#B3106A']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Ionicons
                    name="send"
                    size={19}
                    color={colors.onPrimary}
                    style={isRTL ? { transform: [{ scaleX: -1 }] } : undefined}
                  />
                </LinearGradient>
              </Pressable>
            </View>
          </>
        )}
      </KeyboardAvoidingView>

      {viewer ? (
        <MediaViewerModal
          visible
          attachments={viewer.attachments}
          initialIndex={viewer.index}
          onClose={() => setViewer(null)}
        />
      ) : null}
    </SafeAreaView>
  );
}

function senderName(message: ChatMessage): string {
  const full = [message.sender.firstName, message.sender.lastName]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  if (full) return full;
  if (message.sender.username) return `@${message.sender.username}`;
  return '—';
}

/**
 * Tek mesaj balonu. Metin ve fotoğraf grupları aynı balonda durabilir;
 * fotoğraflar yana doğru kaydırılan şeride dizilir, sayı rozeti kaç fotoğraf
 * olduğunu söyler, dokunuş tam ekran görüntüleyiciyi açar.
 */
function ChatBubble({
  message,
  own,
  formatTime,
  onOpenMedia,
}: {
  message: ChatMessage;
  own: boolean;
  formatTime: (iso: string) => string;
  onOpenMedia: (attachments: MessageAttachment[], index: number) => void;
}) {
  const { t } = useI18n();

  if (message.kind === 'system') {
    return (
      <View style={{ alignItems: 'center', marginVertical: spacing.sm }}>
        <View
          style={{
            paddingHorizontal: spacing.md,
            paddingVertical: 4,
            borderRadius: radius.full,
            backgroundColor: AGENCY.glass,
            borderWidth: 1,
            borderColor: AGENCY.hairline,
          }}
        >
          <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>
            {message.body ?? ''}
          </AppText>
        </View>
      </View>
    );
  }

  const attachments = message.attachments.filter(
    (attachment) => attachment.kind === 'image' || attachment.kind === 'video'
  );
  const deleted = Boolean(message.deletedForAll || message.deletedAt);
  const text = deleted ? '' : (message.body ?? '').trim();
  const showName = !own && !message.asAgency;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: own ? 'flex-end' : 'flex-start',
        gap: spacing.sm,
        marginVertical: 4,
      }}
    >
      {!own ? (
        <Avatar
          uri={message.asAgency ? message.asAgency.logoUrl : message.sender.avatarUrl}
          name={message.asAgency ? message.asAgency.name : senderName(message)}
          userId={message.asAgency ? null : message.sender.id}
          size={28}
        />
      ) : null}

      <View style={{ maxWidth: '82%', gap: 4, alignItems: own ? 'flex-end' : 'flex-start' }}>
        {showName ? (
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
            {senderName(message)}
          </AppText>
        ) : message.asAgency ? (
          <AppText variant="small" color={AGENCY.ink.accent} numberOfLines={1}>
            {message.asAgency.name ?? t('agency.command.chatTitle')}
          </AppText>
        ) : null}

        <View
          style={{
            borderRadius: 18,
            borderBottomRightRadius: own ? 6 : 18,
            borderBottomLeftRadius: own ? 18 : 6,
            backgroundColor: own ? colors.primary : colors.surfaceStrong,
            borderWidth: own ? 0 : 1,
            borderColor: AGENCY.hairline,
            paddingHorizontal: text || attachments.length === 0 ? spacing.md : 6,
            paddingVertical: text || attachments.length === 0 ? 8 : 6,
            gap: 6,
          }}
        >
          {attachments.length > 0 ? (
            <View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                decelerationRate="fast"
                snapToInterval={PHOTO_W + 6}
                contentContainerStyle={{ gap: 6 }}
              >
                {attachments.map((attachment, index) => {
                  const isVideo = attachment.kind === 'video';
                  const mediaWidth =
                    attachments.length === 1
                      ? Math.min(PHOTO_W + 16, 240)
                      : PHOTO_W;
                  return (
                    <Pressable
                      key={attachment.id}
                      accessibilityRole="imagebutton"
                      onPress={() => onOpenMedia(attachments, index)}
                      style={({ pressed }) => ({
                        width: mediaWidth,
                        height: PHOTO_H,
                        borderRadius: 14,
                        overflow: 'hidden',
                        backgroundColor: 'rgba(0,0,0,0.35)',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.85 : 1,
                      })}
                    >
                      {isVideo ? (
                        <View style={{ alignItems: 'center', gap: 6, padding: spacing.sm }}>
                          <Ionicons name="play-circle" size={40} color={colors.text} />
                          <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>
                            {attachment.fileName ?? t('agency.command.chatTitle')}
                          </AppText>
                        </View>
                      ) : (
                        <MessagePhoto attachment={attachment} width={mediaWidth} height={PHOTO_H} />
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>
              {attachments.length > 1 ? (
                <View
                  style={{
                    position: 'absolute',
                    top: 8,
                    right: 8,
                    paddingHorizontal: 8,
                    paddingVertical: 2,
                    borderRadius: radius.full,
                    backgroundColor: 'rgba(11,6,22,0.72)',
                    borderWidth: 1,
                    borderColor: AGENCY.hairline,
                  }}
                >
                  <AppText variant="small" color={colors.text} style={{ fontVariant: ['tabular-nums'] }}>
                    {t('agency.command.chatPhotos', { count: attachments.length })}
                  </AppText>
                </View>
              ) : null}
            </View>
          ) : null}

          {deleted ? (
            <AppText variant="caption" color={own ? 'rgba(255,255,255,0.8)' : colors.muted} style={{ fontStyle: 'italic' }}>
              {t('messages.deletedForEveryone')}
            </AppText>
          ) : text ? (
            <AppText
              variant="body"
              color={own ? colors.onPrimary : colors.text}
              style={{ lineHeight: 20, paddingHorizontal: attachments.length > 0 ? 6 : 0, paddingBottom: attachments.length > 0 ? 2 : 0 }}
            >
              {text}
            </AppText>
          ) : attachments.length === 0 ? (
            <AppText variant="caption" color={own ? 'rgba(255,255,255,0.8)' : colors.muted}>
              —
            </AppText>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 4 }}>
          <AppText variant="small" color={colors.muted}>
            {formatTime(message.createdAt)}
          </AppText>
          {own && message.status === 'sending' ? (
            <Ionicons name="time-outline" size={11} color={colors.muted} />
          ) : null}
          {own && message.status === 'sent' ? (
            <Ionicons name="checkmark" size={12} color={colors.muted} />
          ) : null}
          {own && message.status === 'delivered' ? (
            <Ionicons name="checkmark-done" size={12} color={colors.muted} />
          ) : null}
          {own && message.status === 'read' ? (
            <Ionicons name="checkmark-done" size={12} color={colors.accent} />
          ) : null}
          {own && message.status === 'failed' ? (
            <Ionicons name="alert-circle" size={12} color={colors.danger} />
          ) : null}
          {own && message.id.startsWith('local:') && message.status === 'sending' ? (
            <ActivityIndicator size={9} color={colors.muted} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Tek fotoğraf: uzak adresten yüklenir, kutuya kaplama yapar. */
function MessagePhoto({
  attachment,
  width,
  height,
}: {
  attachment: MessageAttachment;
  width: number;
  height: number;
}) {
  return (
    <Image
      source={{ uri: attachment.url }}
      style={{ width, height, backgroundColor: 'rgba(255,255,255,0.04)' }}
      contentFit="cover"
      cachePolicy="memory-disk"
      transition={120}
    />
  );
}
