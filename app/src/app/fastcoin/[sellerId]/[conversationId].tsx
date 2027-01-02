import { FeatureGuard } from '@/features/featureControls';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { adminErrorMessage, adminInboxDeleteMessage } from '@/features/admin/api';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { FastcoinOfferCard } from '@/features/sellers/components/FastcoinOfferCard';
import { FastcoinOfferEditor } from '@/features/sellers/components/FastcoinOfferEditor';
import {
  draftSummary,
  formatUsd,
  type OfferDraft,
} from '@/features/sellers/offerDraft';
import {
  fetchSellerThread,
  markSellerThreadRead,
  replySellerThread,
  sellerPeerName,
  type SellerThreadMessage,
  type SellerThreadPeer,
  type SellerThreadResult,
} from '@/features/sellers/team';
import { useFastcoinSellers } from '@/features/sellers/useFastcoinTeam';
import { SuggestionBar } from '@/features/support/components/SuggestionBar';
import { supportSuggestions } from '@/features/support/suggestions';
import {
  isThreadMessageTranslatable,
  useThreadTranslations,
} from '@/features/sellers/useThreadTranslations';
import { useI18n, type TranslationKey } from '@/i18n';

function fmtClock(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  const clock = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return clock;
  return `${date.getDate()}.${date.getMonth() + 1} ${clock}`;
}

function messageSignature(result: SellerThreadResult): string {
  return result.messages
    .map(
      (message) =>
        `${message.messageId}:${message.deletedForAll ? 1 : 0}:${message.isRead ? 1 : 0}`
    )
    .join('|');
}

const KIND_FALLBACK: Record<string, TranslationKey> = {
  image: 'fastcoin.team.attachmentImage',
  video: 'fastcoin.team.attachmentVideo',
  audio: 'fastcoin.team.attachmentAudio',
  voice: 'fastcoin.team.attachmentAudio',
  file: 'fastcoin.team.attachmentFile',
  location: 'fastcoin.team.attachmentLocation',
};

function ThreadBubble({
  message,
  translation,
  translating,
  canTranslate,
  onTranslate,
  onDelete,
  deleting,
}: {
  message: SellerThreadMessage;
  translation: string | null;
  translating: boolean;
  canTranslate: boolean;
  onTranslate: () => void;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const { t } = useI18n();
  const mine = message.isFromSeller;
  const media = message.attachments.slice(0, 4);
  const fallbackKind = KIND_FALLBACK[message.kind];
  const bodyColor = mine ? colors.onPrimary : colors.text;
  const metaColor = mine ? colors.onPrimary : colors.muted;

  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: 3 }}>
      {message.replyToBody ? (
        <View
          style={{
            borderLeftWidth: 2,
            borderLeftColor: colors.borderStrong,
            paddingLeft: spacing.sm,
            maxWidth: '82%',
          }}
        >
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {message.replyToBody}
          </AppText>
        </View>
      ) : null}
      <Pressable
        onLongPress={!message.deletedForAll && onDelete && !deleting ? onDelete : undefined}
        delayLongPress={350}
        style={{
          maxWidth: '82%',
          borderRadius: radius.md,
          borderBottomRightRadius: mine ? 4 : radius.md,
          borderBottomLeftRadius: mine ? radius.md : 4,
          backgroundColor: mine ? colors.accent : colors.surface,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          gap: 5,
        }}
      >
        {message.deletedForAll ? (
          <AppText variant="body" color={mine ? colors.accentSoft : colors.muted}>
            {t('fastcoin.team.deleted')}
          </AppText>
        ) : (
          <>
            {message.body ? (
              <AppText variant="body" color={bodyColor}>
                {message.body}
              </AppText>
            ) : message.kind === 'gift' && message.giftName ? (
              <AppText variant="body" color={bodyColor}>
                {t('fastcoin.team.gift', { name: message.giftName })}
              </AppText>
            ) : fallbackKind || media.length === 0 ? (
              <AppText variant="body" color={mine ? colors.accentSoft : colors.textSecondary}>
                {fallbackKind ? t(fallbackKind) : `[${message.kind}]`}
              </AppText>
            ) : null}
            {message.sellerOffer ? (
              <View style={{ marginTop: 2 }}>
                <FastcoinOfferCard offer={message.sellerOffer} />
              </View>
            ) : null}
            {media.map((item, index) =>
              item.kind === 'image' ? (
                <Pressable
                  key={`${message.messageId}-${index}`}
                  accessibilityRole="button"
                  accessibilityLabel={t('fastcoin.team.attachmentImage')}
                  onPress={() => void Linking.openURL(item.url)}
                >
                  <Image
                    source={{ uri: item.url }}
                    style={{ width: 150, height: 150, borderRadius: radius.md }}
                    contentFit="cover"
                  />
                </Pressable>
              ) : (
                <Pressable
                  key={`${message.messageId}-${index}`}
                  accessibilityRole="button"
                  onPress={() => void Linking.openURL(item.url)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                    minHeight: 32,
                  }}
                >
                  <Ionicons
                    name={item.kind === 'video' ? 'videocam-outline' : 'document-outline'}
                    size={16}
                    color={mine ? colors.onPrimary : colors.accent}
                  />
                  <AppText
                    variant="small"
                    color={mine ? colors.onPrimary : colors.accent}
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {item.fileName ||
                      t(
                        item.kind === 'video'
                          ? 'fastcoin.team.attachmentVideo'
                          : item.kind === 'audio' || item.kind === 'voice'
                            ? 'fastcoin.team.attachmentAudio'
                            : 'fastcoin.team.attachmentFile'
                      )}
                  </AppText>
                </Pressable>
              )
            )}
            {translation ? (
              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: mine ? colors.accentSoft : colors.border,
                  paddingTop: 4,
                  gap: 2,
                }}
              >
                <View
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}
                  accessibilityLabel={t('messages.translation')}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={11}
                    color={mine ? colors.onPrimary : colors.success}
                  />
                  <AppText
                    variant="small"
                    color={mine ? colors.onPrimary : colors.success}
                    style={{ fontWeight: '600' }}
                  >
                    {t('messages.translation')}
                  </AppText>
                </View>
                <AppText variant="body" color={bodyColor}>
                  {translation}
                </AppText>
              </View>
            ) : canTranslate ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.translate')}
                onPress={onTranslate}
                disabled={translating}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 3,
                  alignSelf: 'flex-start',
                  paddingTop: 2,
                }}
              >
                {translating ? (
                  <ActivityIndicator
                    size="small"
                    color={mine ? colors.onPrimary : colors.accent}
                  />
                ) : (
                  <Ionicons
                    name="language-outline"
                    size={12}
                    color={mine ? colors.onPrimary : colors.accent}
                  />
                )}
                <AppText
                  variant="small"
                  color={mine ? colors.onPrimary : colors.accent}
                  style={{ fontSize: 11.5, fontWeight: '600' }}
                >
                  {translating ? t('messages.translating') : t('messages.translateInline')}
                </AppText>
              </Pressable>
            ) : null}
          </>
        )}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            alignSelf: mine ? 'flex-end' : 'flex-start',
            gap: 3,
          }}
        >
          <AppText variant="small" color={metaColor} style={{ fontSize: 11, opacity: mine ? 0.85 : 1 }}>
            {fmtClock(message.createdAt)}
          </AppText>
          {mine && !message.deletedForAll ? (
            <Ionicons
              name={message.isRead ? 'checkmark-done' : 'checkmark'}
              size={13}
              color={message.isRead ? colors.onPrimary : colors.accentSoft}
            />
          ) : null}
          {!message.deletedForAll && onDelete ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.delete')}
              hitSlop={10}
              disabled={deleting}
              onPress={onDelete}
              style={{
                marginLeft: spacing.xs,
                minHeight: 24,
                justifyContent: 'center',
                opacity: deleting ? 0.4 : 0.85,
              }}
            >
              <Ionicons
                name="trash-outline"
                size={13}
                color={mine ? colors.onPrimary : colors.danger}
              />
            </Pressable>
          ) : null}
        </View>
      </Pressable>
    </View>
  );
}

/**
 * Fastcoin (yetkili satıcı) ekip sohbeti: satıcı hesabına yazan kullanıcıyla
 * yazışma görülür ve yanıtlar satıcı hesabı adına gönderilir. Yetki sunucuda
 * `seller_operator_require` ile denetlenir; ekibe eklenmemiş hesaplar giremez.
 */
export default function FastcoinThreadScreen() {
  return (
    <FeatureGuard feature="fastcoin.inbox" fallback="/messages">
    <FeatureGuard feature="fastcoin.thread" fallback="/fastcoin">
      <FastcoinThreadScreenInner />
    </FeatureGuard>
    </FeatureGuard>
  );
}

function FastcoinThreadScreenInner() {
  const { t, language } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    sellerId?: string;
    conversationId?: string;
    sellerName?: string;
    peerName?: string;
  }>();
  const sellerId = typeof params.sellerId === 'string' ? params.sellerId : '';
  const conversationId =
    typeof params.conversationId === 'string' ? params.conversationId : '';
  const paramSellerName = typeof params.sellerName === 'string' ? params.sellerName : '';
  const paramPeerName = typeof params.peerName === 'string' ? params.peerName : '';

  const {
    sellers,
    loading: sellersLoading,
    error: sellersError,
    reload: reloadSellers,
  } = useFastcoinSellers();
  const seller =
    sellers.find((item) => item.id === sellerId) ?? null;
  const sellerName = seller?.displayName || paramSellerName || 'Fastcoin';

  const androidManualLift = Platform.OS === 'android' && Number(Platform.Version) >= 35;
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    enabled: androidManualLift,
  });

  const [messages, setMessages] = useState<SellerThreadMessage[]>([]);
  const [peer, setPeer] = useState<SellerThreadPeer | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [attachOffer, setAttachOffer] = useState(false);
  const [offerDraft, setOfferDraft] = useState<OfferDraft | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [deleteMsgId, setDeleteMsgId] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const signatureRef = useRef('');
  const requestRef = useRef(0);
  const markedRef = useRef<string>('');

  const applyResult = useCallback((result: SellerThreadResult) => {
    const signature = messageSignature(result);
    if (signature !== signatureRef.current) {
      signatureRef.current = signature;
      setMessages(result.messages);
    }
    if (result.peer) setPeer(result.peer);
  }, []);

  const markReadIfNeeded = useCallback(
    (result: SellerThreadResult) => {
      if (!sellerId || !conversationId) return;
      const hasUnread = result.messages.some(
        (message) => !message.isFromSeller && !message.isRead && !message.deletedForAll
      );
      if (!hasUnread) return;
      const key = `${sellerId}:${conversationId}:${result.messages.length}`;
      if (markedRef.current === key) return;
      markedRef.current = key;
      void markSellerThreadRead(sellerId, conversationId).catch(() => undefined);
    },
    [sellerId, conversationId]
  );

  const load = useCallback(
    (mode: 'initial' | 'silent' | 'manual') => {
      if (!sellerId || !conversationId) return;
      const requestId = ++requestRef.current;
      fetchSellerThread(sellerId, conversationId)
        .then((result) => {
          if (requestRef.current !== requestId) return;
          applyResult(result);
          setError(null);
          markReadIfNeeded(result);
        })
        .catch((caught) => {
          if (requestRef.current !== requestId) return;
          if (mode !== 'silent') setError(adminErrorMessage(caught));
        })
        .finally(() => {
          if (requestRef.current !== requestId) return;
          setLoading(false);
          setRefreshing(false);
        });
    },
    [sellerId, conversationId, applyResult, markReadIfNeeded]
  );

  // İlk yükleme: yükleme bayrağı başlangıçta true olduğundan efekt içinde
  // eşzamanlı durum yazılmaz.
  useEffect(() => {
    signatureRef.current = '';
    markedRef.current = '';
    if (sellerId && conversationId) void load('initial');
    return () => {
      requestRef.current += 1;
    };
  }, [load, sellerId, conversationId]);

  // Ekran odaktayken yeni mesajlar sessizce yoklanır (realtime, satıcı hesabının
  // katılımcısı olmayan ekip üyelerine olay yaymaz).
  useFocusEffect(
    useCallback(() => {
      if (!sellerId || !conversationId) return undefined;
      const timer = setInterval(() => {
        if (AppState.currentState !== 'active') return;
        void load('silent');
      }, 8000);
      return () => clearInterval(timer);
    }, [sellerId, conversationId, load])
  );

  const orderedMessages = useMemo(() => [...messages].reverse(), [messages]);
  const { translations, translatingIds, translateMessage } = useThreadTranslations({
    threadKey: `${sellerId}:${conversationId}`,
    messages: orderedMessages,
    language,
    enabled: Boolean(sellerId && conversationId && !error),
  });
  const name = sellerPeerName(peer) || paramPeerName || t('fastcoin.team.threadTitle');

  const suggestions = useMemo(
    () =>
      supportSuggestions({
        kind: 'fastcoin',
        messages: orderedMessages.map((message) => ({
          body: message.body,
          fromUser: !message.isFromSeller,
          deleted: message.deletedForAll,
        })),
      }),
    [orderedMessages]
  );

  const canSend = Boolean(draft.trim() || attachOffer || offerDraft) && !sending;
  const offerSummary = draftSummary(offerDraft);

  async function send() {
    if (sending || !canSend || !sellerId || !conversationId) return;
    setSending(true);
    setSendError(null);
    setNotice(null);
    try {
      await replySellerThread({
        sellerId,
        conversationId,
        body: draft,
        attachOffer,
        offer: offerDraft,
      });
      setDraft('');
      setAttachOffer(false);
      setOfferDraft(null);
      setEditorOpen(false);
      setNotice(t('fastcoin.team.sent', { seller: sellerName }));
      const result = await fetchSellerThread(sellerId, conversationId);
      applyResult(result);
    } catch (caught) {
      setSendError(adminErrorMessage(caught));
    } finally {
      setSending(false);
    }
  }

  /** Ekip yetkisiyle tek bir Fastcoin mesajını herkes için siler. */
  const confirmDeleteMessage = (messageId: string) => {
    if (!sellerId || deleteMsgId) return;
    Alert.alert(
      'Mesajı sil',
      'Bu mesaj kullanıcı ve ekip için “silindi” olarak görünecek. Bu işlem geri alınamaz.',
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('messages.delete'),
          style: 'destructive',
          onPress: () => {
            setDeleteMsgId(messageId);
            setSendError(null);
            setNotice(null);
            adminInboxDeleteMessage({
              kind: 'fastcoin',
              targetId: sellerId,
              messageId,
            })
              .then((result) => {
                setNotice(result.already_deleted ? 'Mesaj zaten silinmişti.' : 'Mesaj silindi.');
                void load('silent');
              })
              .catch((caught) => setSendError(adminErrorMessage(caught)))
              .finally(() => setDeleteMsgId(null));
          },
        },
      ]
    );
  };

  const openPeerProfile = () => {
    if (!peer?.username) return;
    router.push({
      pathname: '/u/[username]',
      params: { username: peer.username, id: peer.userId },
    });
  };

  const headerSubtitle = peer?.username
    ? `@${peer.username} · ${t('fastcoin.team.onBehalf', { seller: sellerName })}`
    : t('fastcoin.team.onBehalf', { seller: sellerName });

  const peerInactive = Boolean(peer?.accountStatus && peer.accountStatus !== 'active');
  const missingTarget = !sellerId || !conversationId;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={{ paddingHorizontal: spacing.xl }}>
            <BackHeader
              title={name}
              subtitle={headerSubtitle}
              fallbackHref="/fastcoin"
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
                  {peer?.username ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('fastcoin.team.peerProfile')}
                      hitSlop={8}
                      onPress={openPeerProfile}
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        backgroundColor: colors.surface,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="person-outline" size={18} color={colors.text} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('fastcoin.team.refresh')}
                    hitSlop={8}
                    disabled={refreshing}
                    onPress={() => {
                      setRefreshing(true);
                      void load('manual');
                    }}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: colors.surface,
                      alignItems: 'center',
                      justifyContent: 'center',
                      opacity: refreshing ? 0.5 : 1,
                    }}
                  >
                    <Ionicons name="refresh" size={18} color={colors.text} />
                  </Pressable>
                </View>
              }
            />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginHorizontal: spacing.xl,
              marginBottom: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.xs,
              borderRadius: radius.lg,
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name="flash" size={14} color={colors.accent} />
            <AppText
              variant="small"
              color={colors.accent}
              style={{ flex: 1, fontWeight: '600', fontSize: 12 }}
            >
              {t('fastcoin.team.onBehalfNote', { seller: sellerName })}
            </AppText>
            {peer ? (
              <AppText variant="small" color={peer.isOnline ? colors.success : colors.muted} style={{ fontSize: 11 }}>
                {peer.isOnline ? t('fastcoin.team.online') : ''}
              </AppText>
            ) : null}
          </View>

          {peerInactive ? (
            <View style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.sm }}>
              <Notice tone="error" message={t('fastcoin.team.peerInactive')} />
            </View>
          ) : null}

          {!sellersLoading && !seller ? (
            <View style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.sm }}>
              <Notice
                tone="error"
                message={
                  sellers.length === 0 && !sellersError
                    ? t('fastcoin.team.noAccessBody')
                    : sellersError ?? t('fastcoin.team.noAccessBody')
                }
              />
              {sellersError ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={reloadSellers}
                  style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}
                >
                  <AppText variant="small" color={colors.accent} style={{ fontWeight: '600' }}>
                    {t('common.retry')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {missingTarget ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
              <Notice tone="error" message={t('fastcoin.team.noAccessBody')} />
            </View>
          ) : loading ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : error && messages.length === 0 ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.md }}>
              <Notice tone="error" message={error} />
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setLoading(true);
                  void load('initial');
                }}
                style={{
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.full,
                  backgroundColor: colors.primary,
                }}
              >
                <AppText variant="caption" color={colors.onPrimary} style={{ fontWeight: '600' }}>
                  {t('common.retry')}
                </AppText>
              </Pressable>
            </View>
          ) : (
            <FlatList
              data={orderedMessages}
              inverted
              keyExtractor={(item) => item.messageId}
              initialNumToRender={12}
              maxToRenderPerBatch={8}
              windowSize={5}
              updateCellsBatchingPeriod={40}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.sm,
                paddingBottom: spacing.md,
                gap: spacing.sm,
                flexGrow: 1,
              }}
              renderItem={({ item }) => (
                <ThreadBubble
                  message={item}
                  translation={translations[item.messageId] ?? null}
                  translating={translatingIds.has(item.messageId)}
                  canTranslate={isThreadMessageTranslatable(item, language)}
                  onTranslate={() => void translateMessage(item)}
                  deleting={deleteMsgId === item.messageId}
                  onDelete={
                    seller && !item.deletedForAll
                      ? () => confirmDeleteMessage(item.messageId)
                      : undefined
                  }
                />
              )}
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
                  <Ionicons name="chatbubble-ellipses-outline" size={34} color={colors.muted} />
                  <AppText variant="body" color={colors.muted}>
                    {t('fastcoin.team.threadEmpty')}
                  </AppText>
                </View>
              }
            />
          )}

          {error && messages.length > 0 ? (
            <View style={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.xs }}>
              <Notice tone="error" message={error} />
            </View>
          ) : null}

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: colors.border,
              backgroundColor: colors.background,
              paddingHorizontal: spacing.md,
              paddingTop: spacing.xs,
              paddingBottom: keyboardHeight > 0 ? spacing.xs : insets.bottom > 0 ? insets.bottom : spacing.xs,
            }}
          >
            {sendError ? (
              <AppText variant="small" color={colors.danger} style={{ marginBottom: spacing.xs }}>
                {sendError}
              </AppText>
            ) : null}
            {notice ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.xs }}>
                <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                <AppText variant="small" color={colors.success}>
                  {notice}
                </AppText>
              </View>
            ) : null}

            {seller ? (
              <View style={{ marginBottom: spacing.xs }}>
                <SuggestionBar
                  suggestions={suggestions}
                  disabled={sending}
                  onPick={(suggestion) => {
                    setDraft((prev) =>
                      prev.trim() ? `${prev.trimEnd()} ${suggestion.text}` : suggestion.text
                    );
                    setSendError(null);
                    setNotice(null);
                  }}
                />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs }}>
              {!offerDraft ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: attachOffer }}
                  accessibilityLabel={t('fastcoin.team.attachOffer')}
                  onPress={() => {
                    setAttachOffer((value) => !value);
                    setSendError(null);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.xs,
                    paddingVertical: 6,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.full,
                    backgroundColor: attachOffer ? colors.accentSoft : colors.surface,
                  }}
                >
                  <Ionicons
                    name={attachOffer ? 'checkbox' : 'square-outline'}
                    size={16}
                    color={attachOffer ? colors.accent : colors.muted}
                  />
                  <AppText
                    variant="small"
                    color={attachOffer ? colors.accent : colors.textSecondary}
                    style={{ fontWeight: attachOffer ? '700' : '500', fontSize: 12.5 }}
                  >
                    {t('fastcoin.team.attachOffer')}
                  </AppText>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.team.editOffer')}
                onPress={() => {
                  setEditorOpen((value) => !value);
                  setSendError(null);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.xs,
                  paddingVertical: 6,
                  paddingHorizontal: spacing.sm,
                  borderRadius: radius.full,
                  backgroundColor: offerDraft || editorOpen ? colors.accentSoft : colors.surface,
                }}
              >
                <Ionicons
                  name={offerDraft ? 'create-outline' : 'list-outline'}
                  size={15}
                  color={offerDraft || editorOpen ? colors.accent : colors.muted}
                />
                <AppText
                  variant="small"
                  color={offerDraft || editorOpen ? colors.accent : colors.textSecondary}
                  style={{ fontWeight: offerDraft ? '700' : '500', fontSize: 12.5 }}
                >
                  {offerDraft
                    ? t('fastcoin.team.offerChip', {
                        count: offerSummary.count,
                        price:
                          offerSummary.minPriceUsdMinor === null
                            ? '—'
                            : formatUsd(offerSummary.minPriceUsdMinor),
                      })
                    : t('fastcoin.team.editOffer')}
                </AppText>
              </Pressable>

              {offerDraft ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('fastcoin.team.offerClear')}
                  onPress={() => {
                    setOfferDraft(null);
                    setEditorOpen(false);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 3,
                    paddingVertical: 6,
                    paddingHorizontal: spacing.sm,
                    borderRadius: radius.full,
                    backgroundColor: colors.surface,
                  }}
                >
                  <Ionicons name="close-circle-outline" size={15} color={colors.muted} />
                  <AppText variant="small" color={colors.muted} style={{ fontSize: 12.5 }}>
                    {t('fastcoin.team.offerClear')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>

            {editorOpen ? (
              <View style={{ marginBottom: spacing.xs }}>
                <FastcoinOfferEditor
                  sellerId={sellerId}
                  value={offerDraft}
                  onApply={(next) => {
                    setOfferDraft(next);
                    setAttachOffer(false);
                    setEditorOpen(false);
                  }}
                  onClose={() => setEditorOpen(false)}
                />
              </View>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm }}>
              <TextInput
                value={draft}
                onChangeText={(value) => {
                  setDraft(value);
                  if (sendError) setSendError(null);
                  if (notice) setNotice(null);
                }}
                placeholder={t('fastcoin.team.replyPlaceholder', { seller: sellerName })}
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
                }}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('fastcoin.team.reply')}
                onPress={() => void send()}
                disabled={!canSend}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: canSend ? colors.accent : colors.surfaceStrong,
                }}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons
                    name="send"
                    size={19}
                    color={canSend ? colors.onPrimary : colors.muted}
                  />
                )}
              </Pressable>
            </View>
            <AppText variant="small" color={colors.muted} style={{ fontSize: 11, marginTop: 4 }}>
              {offerDraft
                ? t('fastcoin.team.offerOnHint', { count: offerSummary.count })
                : attachOffer
                  ? t('fastcoin.team.attachOfferOnHint')
                  : t('fastcoin.team.replyHint', { seller: sellerName })}
            </AppText>
          </View>

          {androidManualLift ? <Animated.View style={{ height: keyboardLift }} /> : null}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
