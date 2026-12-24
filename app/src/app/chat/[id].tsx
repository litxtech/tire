import { Ionicons } from '@expo/vector-icons';
import { useFeature } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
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
import { FullscreenImageModal } from '@/components/ui/FullscreenImageModal';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { VerifiedBadge } from '@/components/ui/VerifiedBadge';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { useCall } from '@/features/calls/CallContext';
import { CallPriceChip } from '@/features/calls/components/CallPriceChip';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import { formatLastSeen } from '@/features/discover/utils';
import { ChatGiftButton } from '@/features/gifts/ChatGiftButton';
import { mediaCompressionAvailable } from '@/features/media/compress';
import type { GeoPoint } from '@/features/maps/types';
import { LocationViewModal } from '@/features/maps/components/LocationViewModal';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { MediaComposerModal } from '@/features/messages/components/MediaComposerModal';
import { MediaSendTray } from '@/features/messages/components/MediaSendTray';
import { MediaViewerModal } from '@/features/messages/components/MediaViewerModal';
import { MessageBubble } from '@/features/messages/components/MessageBubble';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { VideoPlayerModal } from '@/features/messages/components/VideoPlayerModal';
import {
  listConversations,
  markConversationUnread,
  sendMessage,
} from '@/features/messages/api';
import type { ChatMessage, ConversationSummary, MessageAttachment } from '@/features/messages/types';
import { newClientId, peerName, sameDay } from '@/features/messages/utils';
import { useAutoTranslate } from '@/features/messages/useAutoTranslate';
import { useChat } from '@/features/messages/useChat';
import { prefetchPublicProfile, readPublicProfileCache } from '@/features/profile/publicProfileCache';
import {
  MAX_CHAT_MEDIA,
  useChatMediaSend,
  type ChatMediaAsset,
  type ChatMediaGroupDestination,
} from '@/features/messages/useChatMediaSend';
import { blockUser } from '@/features/safety/api';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useI18n } from '@/i18n';

type Row =
  | { type: 'message'; message: ChatMessage }
  | { type: 'date'; id: string; date: string };

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp'];
const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  qt: 'video/quicktime',
  webm: 'video/webm',
  m4v: 'video/x-m4v',
  '3gp': 'video/3gpp',
};

/** Worker yalnızca bu MIME'ları kabul eder; uzantıdan güvenli bir tür türet. */
function resolveMediaContentType(
  kind: 'image' | 'video',
  mimeType: string | null | undefined,
  fileName: string
): string {
  const allowed = kind === 'video' ? VIDEO_CONTENT_TYPES : IMAGE_CONTENT_TYPES;
  if (mimeType && allowed.includes(mimeType)) return mimeType;
  const extension = fileName.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_CONTENT_TYPES[extension] ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg');
}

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
  const coins = useCoinPurchaseSheet();
  const insets = useSafeAreaInsets();
  // Android 15+ zorunlu edge-to-edge: pencere klavye için küçülmediğinden
  // KeyboardAvoidingView tek başına yetmiyor ve giriş klavyenin altında kalıyor.
  // Klavye yüksekliği + nefes payı kadar boşluk ekleyerek giriş kutusunu
  // klavyenin hemen üstüne, iOS'taki gibi yerleştiriyoruz.
  const androidManualLift = Platform.OS === 'android' && Number(Platform.Version) >= 35;
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    enabled: androidManualLift,
  });
  const { id } = useLocalSearchParams<{ id: string }>();
  const conversationId = id ?? '';
  const screenOn = useFeature('chat.screen');
  const callOn = useFeature('chat.call');
  const actionsMenuOn = useFeature('chat.actions_menu');
  const searchOn = useFeature('chat.search');
  const mediaOn = useFeature('chat.media');
  const cameraPhotoOn = useFeature('chat.camera_photo');
  const cameraVideoOn = useFeature('chat.camera_video');
  const replyOn = useFeature('chat.reply');
  const editMessageOn = useFeature('chat.edit_message');
  const forwardOn = useFeature('chat.forward');
  const deleteMessageOn = useFeature('chat.delete_message');
  const giftOn = useFeature('chat.gift');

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
    removeMany,
    restoreByIds,
    undoEdit,
    react,
    notifyTyping,
    markReadSoon,
    updateFlags,
    addTranslation,
    applyServerMessage,
  } = useChat(conversationId);

  useScreenProtection(`chat:${conversationId || 'unknown'}`, true, {
    surface: 'chat',
    entityType: 'conversation',
    entityId: conversationId || null,
    targetUserId: peer?.id ?? null,
    targetUsername: peer?.username ?? null,
  });

  const { translatingIds } = useAutoTranslate({
    conversationId,
    messages,
    viewerId,
    language,
    addTranslation,
  });

  // Fotoğraf/video grubu: cihazda sıkıştır → en fazla üçü eşzamanlı yükle →
  // hepsi hazır olunca tek mesaj olarak gönder. Başarısız öğeler şeritte kalır.
  const mediaSend = useChatMediaSend(
    useCallback(
      async (group: ChatMediaGroupDestination) => {
        await send('', {
          kind: group.kind,
          attachments: group.attachments.map((media) => ({
            kind: media.kind,
            url: media.url,
            storageKey: media.storageKey,
            fileName: media.fileName,
            contentType: media.contentType,
            sizeBytes: media.sizeBytes ?? undefined,
            durationMs: media.durationMs,
            width: media.width,
            height: media.height,
          })),
        });
      },
      [send]
    )
  );

  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [undoState, setUndoState] = useState<{ ids: string[]; label: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [forwarding, setForwarding] = useState<ChatMessage | null>(null);
  const [forwardTargets, setForwardTargets] = useState<ConversationSummary[]>([]);
  const [forwardLoading, setForwardLoading] = useState(false);
  const [forwardBusyId, setForwardBusyId] = useState<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);
  const atBottomRef = useRef(true);
  const syncAtBottom = useCallback((next: boolean) => {
    if (next === atBottomRef.current) return;
    atBottomRef.current = next;
    setAtBottom(next);
  }, []);
  const [viewingLocation, setViewingLocation] = useState<{
    point: GeoPoint;
    label: string | null;
  } | null>(null);
  const [viewingVideo, setViewingVideo] = useState<string | null>(null);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [viewingMedia, setViewingMedia] = useState<{
    attachments: MessageAttachment[];
    index: number;
  } | null>(null);
  const [peerPhotoOpen, setPeerPhotoOpen] = useState(false);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [composerAssets, setComposerAssets] = useState<ChatMediaAsset[]>([]);

  const listRef = useRef<FlatList<Row>>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const previousFirstRef = useRef<string | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingMediaActionRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    },
    []
  );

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

  const handleListScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      syncAtBottom(event.nativeEvent.contentOffset.y < 120);
    },
    [syncAtBottom]
  );
  const handleRetryMessage = useCallback(
    (message: ChatMessage) => {
      void retry(message);
    },
    [retry]
  );
  const handleOpenLocation = useCallback((point: GeoPoint, label: string | null) => {
    setViewingLocation({ point, label });
  }, []);
  const handleOpenVideo = useCallback((url: string) => {
    setViewingVideo(url);
  }, []);
  const handleOpenImage = useCallback((url: string) => {
    setViewingImage(url);
  }, []);
  const handleOpenMedia = useCallback((attachments: MessageAttachment[], index: number) => {
    setViewingMedia({ attachments, index });
  }, []);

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
  const vip = useVipFlags(peer?.id);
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

  // Arama butonunun yanındaki dakikalık fiyat. Sohbet özetinden gelmezse son
  // profil ziyareti önbelleğine düşülür; hiç bilinmiyorsa gösterge çizilmez.
  const peerPrice =
    peer?.pricePerMinute ?? readPublicProfileCache(peer?.id)?.profile.pricePerMinute ?? null;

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

  function assetsFromPicker(picked: ImagePicker.ImagePickerAsset[]): ChatMediaAsset[] {
    return picked.flatMap((asset) => {
      // Canlı fotoğraf görsel sayılır; türü belirsiz öğeler atlanır.
      const kind: 'image' | 'video' | null =
        asset.type === 'video'
          ? 'video'
          : asset.type === 'image' || asset.type === 'livePhoto'
            ? 'image'
            : null;
      if (!kind) return [];
      const rawName = asset.fileName ?? `chat-${Date.now()}.${kind === 'video' ? 'mp4' : 'jpg'}`;
      const contentType = resolveMediaContentType(kind, asset.mimeType, rawName);
      const fileName =
        contentType === 'image/jpeg' && /\.(heic|heif)$/i.test(rawName)
          ? rawName.replace(/\.(heic|heif)$/i, '.jpg')
          : rawName;
      // Boyut sınırı yok: büyük dosyalar sıkıştırılıp parçalı yüklenir.
      return [
        {
          kind,
          uri: asset.uri,
          fileName,
          contentType,
          // iOS video süresi ondalıklı milisaniye dönebilir; veritabanı integer
          // beklediği için seçim anında en yakın tam sayıya yuvarlanır.
          sizeBytes:
            asset.fileSize != null && Number.isFinite(asset.fileSize)
              ? Math.round(asset.fileSize)
              : null,
          durationMs:
            kind === 'video' && asset.duration != null && Number.isFinite(asset.duration)
              ? Math.round(asset.duration)
              : undefined,
          width: asset.width ? Math.round(asset.width) : undefined,
          height: asset.height ? Math.round(asset.height) : undefined,
        },
      ];
    });
  }

  function appendComposerAssets(assets: ChatMediaAsset[]) {
    if (assets.length === 0) return;
    const room = MAX_CHAT_MEDIA - composerAssets.length;
    if (room <= 0) {
      Alert.alert(t('messages.errorTitle'), t('messages.mediaTooMany'));
      return;
    }
    if (assets.length > room) {
      Alert.alert(t('messages.errorTitle'), t('messages.mediaTooMany'));
    }
    setComposerAssets([...composerAssets, ...assets.slice(0, room)]);
    setComposerOpen(true);
  }

  /**
   * Seçim sayfası (BottomSheet) kapanırken picker'ı hemen sunmak iOS'ta sunum
   * çakışmasına yol açıyor. Sabit bir gecikme yerine modalın kapanış
   * animasyonunun bitişini (onDismiss) bekleriz; Android'de bekleme gereksiz.
   */
  function runMediaAction(action: () => Promise<void>) {
    if (Platform.OS === 'ios') {
      pendingMediaActionRef.current = () => void action();
      setMediaOpen(false);
      return;
    }
    setMediaOpen(false);
    void action();
  }

  function handleMediaSheetDismiss() {
    const action = pendingMediaActionRef.current;
    pendingMediaActionRef.current = null;
    if (action) action();
  }

  async function openMediaLibrary() {
    // Android 13+ sistem fotoğraf seçicisini kullanır ve çalışma zamanı izni
    // gerektirmez. Android 14'te "Seçili fotoğraflar" (limited) modunda izin
    // yanıtı granted=false dönebildiği için burada izin istemiyoruz; aksi
    // halde kullanıcı medya seçemeden hata görüyordu.
    if (Platform.OS === 'ios') {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges !== 'limited') {
        Alert.alert(t('messages.photoPermissionTitle'), t('messages.photoPermissionBody'));
        return;
      }
    }

    try {
      // Cihazda sıkıştırma varsa picker orijinal dosyayı anında döndürür
      // (quality 1 + Current); JPEG/H.264 dönüşümü gönderim sırasında tek
      // geçişte yapılır. Eski derlemede sıkıştırıcı yoksa picker içinde uyumlu
      // temsile (JPEG) çevrilir.
      const fastLibrary = mediaCompressionAvailable();
      const result = await ImagePicker.launchImageLibraryAsync({
        // Tek seferde karışık fotoğraf + video seçimi.
        mediaTypes: ['images', 'videos'],
        allowsMultipleSelection: true,
        orderedSelection: true,
        selectionLimit: Math.max(1, MAX_CHAT_MEDIA - composerAssets.length),
        quality: fastLibrary ? 1 : 0.8,
        ...(Platform.OS === 'ios'
          ? {
              preferredAssetRepresentationMode: fastLibrary
                ? ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Current
                : ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
            }
          : {}),
      });
      if (result.canceled) return;
      appendComposerAssets(assetsFromPicker(result.assets));
    } catch (error) {
      const detail = __DEV__ && error instanceof Error ? `\n${error.message}` : '';
      Alert.alert(t('messages.errorTitle'), `${t('messages.mediaUploadFailed')}${detail}`);
    }
  }

  async function openCamera(kind: 'image' | 'video') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      Alert.alert(t('messages.cameraPermissionTitle'), t('messages.cameraPermissionBody'));
      return;
    }
    try {
      const fastCapture = mediaCompressionAvailable();
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: [kind === 'video' ? 'videos' : 'images'],
        // iPhone kamera videoları .MOV/HEVC olabilir; H.264 MP4'e çevrim
        // seçim anında değil gönderim sırasında (ilerleme göstergesiyle) yapılır.
        quality: fastCapture ? 1 : 0.8,
      });
      if (result.canceled) return;
      appendComposerAssets(assetsFromPicker(result.assets));
    } catch (error) {
      const detail = __DEV__ && error instanceof Error ? `\n${error.message}` : '';
      Alert.alert(t('messages.errorTitle'), `${t('messages.mediaUploadFailed')}${detail}`);
    }
  }

  function handleComposerSend(assets: ChatMediaAsset[]) {
    if (assets.length === 0) return;
    mediaSend.start(assets);
    setComposerAssets([]);
    setComposerOpen(false);
  }

  function handleDismissMedia() {
    if (mediaSend.busy) {
      Alert.alert(t('messages.mediaCancelTitle'), t('messages.mediaCancelBody'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('messages.mediaCancelAll'),
          style: 'destructive',
          onPress: mediaSend.dismissAll,
        },
      ]);
      return;
    }
    mediaSend.dismissAll();
  }

  function handleCall() {
    if (!peer) return;
    startCall(peer.id).catch(coins.alertCallError);
  }

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((entry) => entry !== id) : [...prev, id]));
  }, []);

  const openMessageActions = useCallback(
    (message: ChatMessage) => {
      if (selectionMode) {
        toggleSelect(message.id);
        return;
      }
      setActionMessage(message);
    },
    [selectionMode, toggleSelect]
  );

  const handleToggleSelect = useCallback(
    (message: ChatMessage) => {
      toggleSelect(message.id);
    },
    [toggleSelect]
  );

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
      await restoreByIds(ids);
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.undoExpired'));
    }
  }

  function enterSelection(message: ChatMessage) {
    setActionMessage(null);
    setSelectionMode(true);
    setSelectedIds([message.id]);
  }

  function exitSelection() {
    setSelectionMode(false);
    setSelectedIds([]);
  }

  function toggleSelectAll() {
    const ids = messages.filter((message) => !message.deletedForAll).map((message) => message.id);
    setSelectedIds((prev) => (prev.length === ids.length ? [] : ids));
  }

  function confirmBulkDelete() {
    if (!selectedIds.length) return;
    const count = selectedIds.length;
    Alert.alert(
      t('messages.bulkDeleteTitle'),
      t('messages.bulkDeleteBody', { count }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('messages.delete'),
          style: 'destructive',
          onPress: () => {
            const ids = [...selectedIds];
            setBusy(true);
            void removeMany(ids)
              .then(() => {
                exitSelection();
                showUndo(ids, t('messages.bulkDeleted', { count }));
              })
              .catch(() => Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed')))
              .finally(() => setBusy(false));
          },
        },
      ]
    );
  }

  async function handleUndoEdit(message: ChatMessage) {
    setActionMessage(null);
    try {
      await undoEdit(message.id);
      Alert.alert(t('messages.editUndone'));
    } catch {
      Alert.alert(t('messages.errorTitle'), t('messages.noEditHistory'));
    }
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
          void remove(message, false)
            .then(() => showUndo([message.id], t('messages.deletedForEveryone')))
            .catch(() => Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed')));
        },
      },
      ...(canForAll
        ? [
            {
              text: t('messages.deleteForAll'),
              style: 'destructive' as const,
              onPress: () => {
                void remove(message, true)
                  .then(() => showUndo([message.id], t('messages.deletedForEveryone')))
                  .catch(() => Alert.alert(t('messages.errorTitle'), t('messages.deleteFailed')));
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
    setForwardBusyId(target.id);
    try {
      await sendMessage({
        conversationId: target.id,
        clientId: newClientId(),
        body: forwarding.body,
        kind: forwarding.kind,
        replyToId: null,
        attachments:
          forwarding.attachments.length > 0
            ? forwarding.attachments.map((attachment) => ({
                kind: attachment.kind,
                url: attachment.url,
                fileName: attachment.fileName ?? undefined,
                contentType: attachment.contentType ?? undefined,
                sizeBytes: attachment.sizeBytes ?? undefined,
                durationMs: attachment.durationMs ?? undefined,
                width: attachment.width ?? undefined,
                height: attachment.height ?? undefined,
                metadata: attachment.metadata ?? undefined,
              }))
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

  const chatActionsVisible = actionsOpen && actionsMenuOn;

  if (!screenOn) return <Redirect href="/(tabs)/messages" />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
        <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {selectionMode ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
              backgroundColor: colors.surface,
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
          </View>
        ) : (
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
            onPress={() => {
              if (!peer) return;
              prefetchPublicProfile({ id: peer.id, username: peer.username });
              router.push({ pathname: '/u/[username]', params: { username: peer.username, id: peer.id } });
            }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}
          >
            <Avatar
              uri={peer?.avatarUrl}
              name={name}
              size={38}
              userId={peer?.id}
              onPress={peer?.avatarUrl ? () => setPeerPhotoOpen(true) : undefined}
              accessibilityLabel={t('profile.avatar.view')}
            />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <AppText variant="body" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
                  {name}
                </AppText>
                {peer?.identityVerified ? (
                  <VerifiedBadge size={14} gender={peer.identityGender} />
                ) : null}
                {vip.showBadge ? <VipBadge size="xs" /> : null}
              </View>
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

          {callOn ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
            <CallPriceChip price={peerPrice} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('discover.call')}
              hitSlop={8}
              onPress={handleCall}
              style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="call-outline" size={21} color={colors.accent} />
            </Pressable>
          </View>
          ) : null}
          {actionsMenuOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('messages.actions')}
            hitSlop={8}
            onPress={() => setActionsOpen(true)}
            style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
          </Pressable>
          ) : null}
        </View>
        )}

        {searchOpen && searchOn ? (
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
          <View style={{ flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.xl, gap: spacing.md }}>
            {[0, 1, 2, 3, 4, 5].map((slot) => (
              <View
                key={slot}
                style={{
                  alignSelf: slot % 2 === 0 ? 'flex-start' : 'flex-end',
                  width: slot % 2 === 0 ? '62%' : '48%',
                  height: slot % 3 === 0 ? 54 : 40,
                  borderRadius: radius.lg,
                  backgroundColor: colors.surface,
                }}
              />
            ))}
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
            onScroll={handleListScroll}
            scrollEventThrottle={120}
            onEndReached={() => {
              if (hasMore) void loadOlder();
            }}
            onEndReachedThreshold={0.25}
            initialNumToRender={12}
            maxToRenderPerBatch={8}
            windowSize={5}
            updateCellsBatchingPeriod={40}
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
                  translating={translatingIds.has(item.message.id)}
                  onLongPress={openMessageActions}
                  onRetry={handleRetryMessage}
                  onOpenLocation={handleOpenLocation}
                  onOpenVideo={handleOpenVideo}
                  onOpenImage={handleOpenImage}
                  onOpenMedia={handleOpenMedia}
                  selectable={selectionMode}
                  selected={selectedIds.includes(item.message.id)}
                  onToggleSelect={handleToggleSelect}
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
              syncAtBottom(true);
            }}
            style={{
              position: 'absolute',
              right: spacing.lg,
              bottom: 88,
              width: 40,
              height: 40,
              borderRadius: 20,
              backgroundColor: colors.primary,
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

        {undoState ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              marginHorizontal: spacing.md,
              marginBottom: spacing.xs,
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

        <View
          style={{
            display: selectionMode ? 'none' : 'flex',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingBottom: keyboardHeight > 0 ? 0 : insets.bottom > 0 ? insets.bottom : 0,
          }}
        >
          {!editing && !replyTo && messages.length === 0 && !draft ? (
            <View style={{ paddingTop: spacing.sm, gap: 6 }}>
              <AppText variant="small" color={colors.muted} style={{ fontWeight: '600' }}>
                {t('messages.suggestionsTitle')}
              </AppText>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm, paddingRight: spacing.md }}
                keyboardShouldPersistTaps="handled"
              >
                {(
                  [
                    'messages.suggestionHi',
                    'messages.suggestionHow',
                    'messages.suggestionNice',
                    'messages.suggestionCall',
                  ] as const
                ).map((key) => (
                  <Pressable
                    key={key}
                    accessibilityRole="button"
                    onPress={() => {
                      setDraft(t(key));
                      inputRef.current?.focus();
                    }}
                    style={{
                      borderRadius: radius.full,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.surface,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 7,
                    }}
                  >
                    <AppText variant="caption" color={colors.text}>
                      {t(key)}
                    </AppText>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
          {mediaSend.pending.length > 0 ? (
            <MediaSendTray
              items={mediaSend.pending}
              onRetry={mediaSend.retry}
              onCancel={mediaSend.cancel}
              onDismiss={handleDismissMedia}
            />
          ) : null}
          {replyOn && (replyTo || editing) ? (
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
            {mediaOn ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('messages.addMedia')}
              onPress={() => {
                pendingMediaActionRef.current = null;
                setMediaOpen(true);
              }}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: colors.surface,
              }}
            >
              <Ionicons name="add" size={22} color={colors.accent} />
            </Pressable>
            ) : null}

            {giftOn && peer ? (
              <ChatGiftButton
                conversationId={conversationId}
                selfId={viewerId}
                onMessage={applyServerMessage}
              />
            ) : null}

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

        {/* Android 15+: klavye + nefes payı kadar boşluk, böylece mesaj girişi
            klavyeye değmez ve mesaj listesi görünür kalır. */}
        {androidManualLift ? <Animated.View style={{ height: keyboardLift }} /> : null}
      </KeyboardAvoidingView>

      <BottomSheet
        visible={mediaOpen && mediaOn}
        title={t('messages.addMedia')}
        onClose={() => setMediaOpen(false)}
        onDismiss={handleMediaSheetDismiss}
      >
        <SheetAction
          icon="images-outline"
          label={t('messages.mediaLibraryTitle')}
          onPress={() => runMediaAction(openMediaLibrary)}
        />
        {cameraPhotoOn ? (
        <SheetAction
          icon="camera-outline"
          label={t('feed.cameraPhoto')}
          onPress={() => runMediaAction(() => openCamera('image'))}
        />
        ) : null}
        {cameraVideoOn ? (
        <SheetAction
          icon="videocam-outline"
          label={t('feed.recordVideo')}
          onPress={() => runMediaAction(() => openCamera('video'))}
        />
        ) : null}
      </BottomSheet>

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

            {replyOn && !actionMessage.deletedForAll ? (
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
            {editMessageOn && actionMessage.senderId === viewerId &&
            actionMessage.body &&
            !actionMessage.deletedForAll ? (
              <SheetAction icon="pencil-outline" label={t('messages.edit')} onPress={() => startEdit(actionMessage)} />
            ) : null}
            {forwardOn &&
            (actionMessage.body || actionMessage.attachments.length > 0) &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="arrow-redo-outline"
                label={t('messages.forward')}
                onPress={() => openForward(actionMessage)}
              />
            ) : null}
            {!actionMessage.deletedForAll ? (
              <SheetAction
                icon="checkmark-circle-outline"
                label={t('messages.select')}
                onPress={() => enterSelection(actionMessage)}
              />
            ) : null}
            {actionMessage.senderId === viewerId &&
            actionMessage.editedAt &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="time-outline"
                label={t('messages.undoEdit')}
                onPress={() => void handleUndoEdit(actionMessage)}
              />
            ) : null}
            {actionMessage.senderId === viewerId && actionMessage.deletedForAll ? (
              <SheetAction
                icon="arrow-undo-outline"
                label={t('messages.undo')}
                onPress={() => {
                  const id = actionMessage.id;
                  setActionMessage(null);
                  void restoreByIds([id]).catch(() =>
                    Alert.alert(t('messages.errorTitle'), t('messages.undoExpired'))
                  );
                }}
              />
            ) : null}
            {deleteMessageOn && !actionMessage.deletedForAll ? (
              <SheetAction
                icon="trash-outline"
                label={t('messages.delete')}
                tone="danger"
                onPress={() => confirmDelete(actionMessage)}
              />
            ) : null}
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
        {searchOn ? (
        <SheetAction
          icon="search-outline"
          label={t('messages.searchInChat')}
          onPress={() => {
            setSearchOpen(true);
            setActionsOpen(false);
          }}
        />
        ) : null}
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
        visible={Boolean(forwarding) && forwardOn}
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
                  <Avatar uri={target.peer.avatarUrl} name={targetName} size={40} userId={target.peer.id} />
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

      <LocationViewModal
        visible={Boolean(viewingLocation)}
        point={viewingLocation?.point ?? null}
        label={viewingLocation?.label ?? null}
        onClose={() => setViewingLocation(null)}
      />
      <VideoPlayerModal
        visible={Boolean(viewingVideo)}
        url={viewingVideo}
        onClose={() => setViewingVideo(null)}
      />
      <FullscreenImageModal
        visible={Boolean(viewingImage)}
        uri={viewingImage}
        onClose={() => setViewingImage(null)}
      />
      <FullscreenImageModal
        visible={peerPhotoOpen}
        uri={peer?.avatarUrl ?? null}
        onClose={() => setPeerPhotoOpen(false)}
      />

      {viewingMedia ? (
        <MediaViewerModal
          visible
          attachments={viewingMedia.attachments}
          initialIndex={viewingMedia.index}
          onClose={() => setViewingMedia(null)}
        />
      ) : null}

      </SafeAreaView>

      <MediaComposerModal
        visible={composerOpen}
        assets={composerAssets}
        onClose={() => {
          setComposerOpen(false);
          setComposerAssets([]);
        }}
        onSend={handleComposerSend}
        onPickMore={() => void openMediaLibrary()}
        onRemove={(index) =>
          setComposerAssets((prev) => prev.filter((_, itemIndex) => itemIndex !== index))
        }
        onMove={(from, to) =>
          setComposerAssets((prev) => {
            const next = [...prev];
            const [item] = next.splice(from, 1);
            if (item) next.splice(to, 0, item);
            return next;
          })
        }
      />
      {coins.sheet}
    </View>
  );
}
