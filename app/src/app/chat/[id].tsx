import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFeature } from '@/features/featureControls';
import * as Clipboard from 'expo-clipboard';
import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ListRenderItem,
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
import { useAuth } from '@/contexts/AuthContext';
import { useCall } from '@/features/calls/CallContext';
import { useCallableCallee, useProfileGender } from '@/features/calls/calleePolicy';
import { CallPriceChip } from '@/features/calls/components/CallPriceChip';
import { useCoinPurchaseSheet } from '@/features/coins/components/useCoinPurchaseSheet';
import { formatLastSeen } from '@/features/discover/utils';
import { ChatGiftButton } from '@/features/gifts/ChatGiftButton';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import {
  STICKER_ACTION_PREVIEW_SIZE,
  stickerCreatorLabel,
  type Sticker,
  type StickerSnapshot,
} from '@/features/stickers/types';
import { stickerOutgoingAttachment } from '@/features/stickers/outgoing';
import { saveStickerToLibrary } from '@/features/stickers/save';
import type { GeoPoint } from '@/features/maps/types';
import { LocationViewModal } from '@/features/maps/components/LocationViewModal';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { linkCopyValue, messageLinks } from '@/features/messages/links';
import { openMessageLink, openMessageLinkExternally } from '@/features/messages/openMessageLink';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import { UserName } from '@/features/nameBadges/components/UserName';
import { SupporterBadge } from '@/features/supporter/components/SupporterBadge';
import { AttachmentSendBar } from '@/features/messages/components/AttachmentSendBar';
import { ChatCameraModal } from '@/features/messages/components/ChatCameraModal';
import { ComposerMediaPreviewModal } from '@/features/messages/components/ComposerMediaPreviewModal';
import { ComposerMediaStrip } from '@/features/messages/components/ComposerMediaStrip';
import { MediaSendTray } from '@/features/messages/components/MediaSendTray';
import { MediaViewerModal } from '@/features/messages/components/MediaViewerModal';
import { MessageBubble } from '@/features/messages/components/MessageBubble';
import { VoiceRecorderBar } from '@/features/messages/components/VoiceRecorderBar';
import { buildNextVoiceIdMap } from '@/features/messages/audioChain';
import { readerIds } from '@/features/messages/readers';
import { ReplyQuoteBar } from '@/features/messages/components/ReplyQuoteBar';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { replyTick } from '@/features/messages/haptics';
import { VideoPlayerModal } from '@/features/messages/components/VideoPlayerModal';
import {
  ViewOnceViewer,
  type ViewOnceViewerMedia,
} from '@/features/messages/components/ViewOnceViewer';
import {
  consumeViewOnceAttachment,
  listConversations,
  markConversationUnread,
  openViewOnceAttachment,
  sendMessage,
} from '@/features/messages/api';
import type { ChatAttachmentDestination } from '@/features/messages/attachmentDestination';
import { DIRECT_MESSAGE_FEE_COINS } from '@/features/messages/types';
import type { ChatMessage, ConversationSummary, MessageAttachment } from '@/features/messages/types';
import { newClientId, peerName, sameDay } from '@/features/messages/utils';
import { useDirectMessageFee } from '@/features/messages/useDirectMessageFee';
import { useAutoTranslate } from '@/features/messages/useAutoTranslate';
import { useChat } from '@/features/messages/useChat';
import { useChatPeerClientInfo } from '@/features/messages/useChatPeerClientInfo';
import { ChatComposerRow, type ChatComposerHandle } from '@/features/messages/components/ChatComposerRow';
import { usePeerInCall } from '@/features/messages/usePeerInCall';
import { useChatDeviceStripPref } from '@/features/messages/useChatDeviceStripPref';
import { prefetchPublicProfile, readPublicProfileCache } from '@/features/profile/publicProfileCache';
import { useChatMediaComposer } from '@/features/messages/useChatMediaComposer';
import type { ChatMediaGroupDestination } from '@/features/messages/useChatMediaSend';
import { usePdfSender } from '@/features/messages/usePdfSender';
import { useVoiceMessageSender } from '@/features/messages/useVoiceMessageSender';
import { DataError } from '@/services/dataErrors';
import { blockUser } from '@/features/safety/api';
import { SellerOfferMessage } from '@/features/sellers/components/SellerOfferMessage';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useChatMediaExport } from '@/features/chatMediaExport/useChatMediaExport';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import { useVipFlags } from '@/features/vip/flagsCache';
import { useI18n } from '@/i18n';

type Row =
  | { type: 'message'; message: ChatMessage }
  | { type: 'date'; id: string; date: string };

type ActiveViewOnce = ViewOnceViewerMedia & {
  messageId: string;
  attachmentId: string;
};

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

function dateLabel(iso: string, today: string, yesterday: string, formatDate: (value: string) => string): string {
  if (sameDay(iso, new Date().toISOString())) return today;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  if (sameDay(iso, y.toISOString())) return yesterday;
  return formatDate(iso);
}

export default function ChatScreen() {
  const { t, language, locale, isRTL, formatDate, formatTime } = useI18n();
  const { user } = useAuth();
  // Yönetici hesaplarda sohbet ekranında ekran görüntüsü serbesttir.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  const router = useRouter();
  const { startCall } = useCall();
  const coins = useCoinPurchaseSheet(user?.id);
  const openCoinSheet = coins.open;
  const insets = useSafeAreaInsets();
  // Android 15+ zorunlu edge-to-edge: pencere klavye için küçülmediğinden
  // KeyboardAvoidingView tek başına yetmiyor ve giriş klavyenin altında kalıyor.
  // Klavye yüksekliği + nefes payı kadar boşluk ekleyerek giriş kutusunu
  // klavyenin hemen üstüne, iOS'taki gibi yerleştiriyoruz.
  const androidManualLift = Platform.OS === 'android' && Number(Platform.Version) >= 35;
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    enabled: androidManualLift,
  });
  const { id, focus, code } = useLocalSearchParams<{ id: string; focus?: string; code?: string }>();
  const conversationId = id ?? '';
  /** Davet bağlantısındaki grup kodu (`/chat/<oda>?code=<kod>`). */
  const inviteCode = typeof code === 'string' ? code.trim() : '';
  // Yönetici hesabında sohbetin tüm ekleri tek ZIP olarak indirilebilir;
  // buton yalnızca admin hesabında görünür, yetki sunucuda `chats.view`dır.
  const mediaExport = useChatMediaExport(conversationId || null);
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
  const stickersOn = useFeature('chat.stickers');
  const feeOn = useFeature('chat.women_message_fee');
  const fastcoinOffersOn = useFeature('fastcoin.chat_offers');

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
    discardLocal,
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
    markViewOnceOpened,
    dropViewOnceAttachment,
  } = useChat(conversationId);

  // Sohbet başlığındaki arama düğmesi aranabilirlik kuralına uyar: aynı
  // cinsiyet yasağı (kadın kadını, erkek erkeği arayamaz) ve
  // calls.women_only_callees. Karşı tarafın cinsiyeti önbellekten gelir, yoksa
  // tek seferlik sorguyla alınır; bilinene kadar düğme gizlenmez, kural
  // sunucudaki create_call içinde de denetlenir.
  const canCallCallee = useCallableCallee();
  const peerGender = useProfileGender(peer?.id ?? null);
  const peerCallable = canCallCallee(peerGender);

  const {
    fee: messageFee,
    refresh: refreshMessageFee,
    markUnlocked: markMessageUnlocked,
  } = useDirectMessageFee(
    conversationId,
    feeOn && !loading && conversation?.kind === 'direct'
  );
  const feePrice = messageFee?.priceCoins ?? DIRECT_MESSAGE_FEE_COINS;
  const feeBalance = coins.wallet?.totalCoins ?? messageFee?.balanceTotal ?? 0;
  const feeRequired = feeOn && messageFee?.required === true;
  const feeInsufficient = feeRequired && feeBalance < feePrice;
  const feeConfirmOpenRef = useRef(false);

  /** Ücretli ilk mesajdan önce tek seferlik 12 coin onayı alır; bakiyeyse
   *  coin satın alma sayfasını açar. Onaylanınca verilen aksiyonu çalıştırır. */
  const confirmFeeAction = useCallback(
    (action: () => void) => {
      if (!feeOn || !feeRequired) {
        action();
        return;
      }
      if (feeInsufficient) {
        openCoinSheet();
        return;
      }
      if (feeConfirmOpenRef.current) return;
      feeConfirmOpenRef.current = true;
      Alert.alert(
        t('chat.messageFee.confirmTitle'),
        t('chat.messageFee.confirmBody', { coins: feePrice }),
        [
          {
            text: t('common.cancel'),
            style: 'cancel',
            onPress: () => {
              feeConfirmOpenRef.current = false;
            },
          },
          {
            text: t('chat.messageFee.confirmAction'),
            onPress: () => {
              feeConfirmOpenRef.current = false;
              action();
            },
          },
        ],
        {
          cancelable: true,
          onDismiss: () => {
            feeConfirmOpenRef.current = false;
          },
        }
      );
    },
    [feeInsufficient, feeOn, feePrice, feeRequired, openCoinSheet, t]
  );

  // Yönetici hesapta karşı tarafın kayıtlı cihazı ve uygulama sürümü görünür;
  // şerit gizlenebilir ve tercih hesap başına kalıcıdır. İstek yalnızca şerit
  // görünürken ve admin hesabı açıksa atılır, yetki sunucuda `chats.view`dır.
  const deviceStrip = useChatDeviceStripPref(user?.id ?? null, isAdminAccount);
  const deviceStripOn = isAdminAccount && deviceStrip.visible === true;
  const peerClientInfo = useChatPeerClientInfo(
    conversationId || null,
    deviceStripOn,
    peer?.id ?? null
  );

  useScreenProtection(`chat:${conversationId || 'unknown'}`, !isAdminAccount, {
    surface: 'chat',
    entityType: 'conversation',
    entityId: conversationId || null,
    targetUserId: peer?.id ?? null,
    targetUsername: peer?.username ?? null,
  });

  // Karşı tarafın uygulama dili. Gelen mesajlar görüntüleyenin diline, giden
  // mesajlar onun diline çevrilir; balonda da aynı hedef kullanılır.
  const peerLanguage = peer?.language ?? null;

  const { translatingIds, translateMessage } = useAutoTranslate({
    conversationId,
    messages,
    viewerId,
    language,
    addTranslation,
    // Karşı tarafın uygulama dilini de ver: gelen mesajlar benim dilime,
    // benim gönderdiğim mesajlar onun diline otomatik çevrilsin.
    peerLanguage,
  });

  // Fotoğraf/video grubu: cihazda sıkıştır → en fazla üçü eşzamanlı yükle →
  // hepsi hazır olunca tek mesaj olarak gönder. Başarısız öğeler şeritte kalır.
  // Seçim akışı (`useChatMediaComposer`) oda ekranıyla paylaşılmış tek kaynaktır.
  const media = useChatMediaComposer(
    useCallback(
      async (group: ChatMediaGroupDestination) => {
        const result = await send('', {
          kind: group.kind,
          replyToId: group.replyToId,
          attachments: group.attachments.map((item) => ({
            kind: item.kind,
            url: item.url,
            storageKey: item.storageKey,
            fileName: item.fileName,
            contentType: item.contentType,
            sizeBytes: item.sizeBytes ?? undefined,
            durationMs: item.durationMs,
            width: item.width,
            height: item.height,
            viewOnce: item.viewOnce,
            preview: item.preview,
          })),
        });
        if (result.errorKey) {
          if (result.errorKey === 'messages.insufficientCoins') {
            discardLocal(result.clientId);
            refreshMessageFee();
            openCoinSheet();
          }
          // useChatMediaSend hata fırlatılınca gruptaki işleri "gönderildi"
          // değil "hata" olarak işaretler; yetersiz bakiyede medya yeniden
          // denenebilir kalır.
          throw new Error(result.errorKey);
        }
        markMessageUnlocked();
      },
      [discardLocal, markMessageUnlocked, openCoinSheet, refreshMessageFee, send]
    )
  );
  const { mediaSend } = media;
  // Girişin üstündeki önizleme şeridinde bekleyen medya var mı (gönder düğmesi
  // yazı olmasa da medyayı gönderebilsin).
  const hasPendingMedia = media.composerAssets.length > 0;

  /** Anlık taslak: son tuş vuruşu henüz render'a yansımadan gönder'e basılsa bile
      metin kaybolmasın (onPressIn ile gönderimde stale closure önlenir).
      Taslak metnin kendisi giriş satırı bileşeninin durumundadır; her tuş
      vuruşunda yalnızca o küçük satır yeniden çizilir. */
  const draftRef = useRef('');
  /** Giriş kutusunu dışarıdan yönlendirme (metin verme, temizleme, odak). */
  const composerRef = useRef<ChatComposerHandle | null>(null);
  /** Girişte boş olmayan metin var mı (öneri şeridini gizlemek için). */
  const [hasDraft, setHasDraft] = useState(false);
  const lastSendPressAtRef = useRef(0);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const pdfSender = usePdfSender(
    useCallback(
      async (destination: ChatAttachmentDestination) => {
        const result = await send('', {
          kind: 'file',
          replyToId: replyTo?.id ?? null,
          attachment: {
            kind: 'file',
            url: destination.url,
            storageKey: destination.storageKey,
            fileName: destination.fileName,
            contentType: destination.contentType,
            sizeBytes: destination.sizeBytes ?? undefined,
            durationMs: destination.durationMs,
          },
        });
        if (!result.errorKey) {
          markMessageUnlocked();
          setReplyTo(null);
          return;
        }
        if (result.errorKey === 'messages.insufficientCoins') {
          discardLocal(result.clientId);
          refreshMessageFee();
          openCoinSheet();
        }
      },
      [discardLocal, markMessageUnlocked, openCoinSheet, refreshMessageFee, replyTo, send]
    )
  );
  const voiceSender = useVoiceMessageSender(
    useCallback(
      async (destination: ChatAttachmentDestination) => {
        const result = await send('', {
          kind: 'audio',
          replyToId: replyTo?.id ?? null,
          attachment: {
            kind: 'audio',
            url: destination.url,
            storageKey: destination.storageKey,
            fileName: destination.fileName,
            contentType: destination.contentType,
            sizeBytes: destination.sizeBytes ?? undefined,
            durationMs: destination.durationMs,
          },
        });
        if (!result.errorKey) {
          setReplyTo(null);
          markMessageUnlocked();
          return;
        }
        if (result.errorKey === 'messages.insufficientCoins') {
          discardLocal(result.clientId);
          refreshMessageFee();
          openCoinSheet();
          return;
        }
        throw new Error(result.errorKey);
      },
      [discardLocal, markMessageUnlocked, openCoinSheet, refreshMessageFee, replyTo, send]
    )
  );
  const voiceOn = mediaOn && voiceSender.available;
  const attachmentBusy = voiceSender.uploading || pdfSender.busy;
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [stickerNotice, setStickerNotice] = useState<{
    tone: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);
  const stickerNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickerSaveBusyRef = useRef(false);
  // Uzun basma menüsünden "Yanıtla" seçilince panel kapanışı bitince girişe
  // odaklanılır; kapanış anındaki klavye indirme ile yarışı önler.
  const replyFocusOnSheetDismissRef = useRef(false);
  const [readersMessage, setReadersMessage] = useState<ChatMessage | null>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  // Uzun basma menüsündeki bağlantı eylemleri: mesajdaki adresler burada
  // toplanır (aynı adres tek satır olsun); açılış her zaman uygulama
  // içindeki sayfada olur.
  const actionSticker = useMemo(() => {
    if (!actionMessage || actionMessage.deletedForAll) return null;
    return actionMessage.attachments.find((attachment) => attachment.sticker)?.sticker ?? null;
  }, [actionMessage]);
  const actionLinks = useMemo(() => {
    if (!actionMessage) return [];
    const seen = new Set<string>();
    return messageLinks(actionMessage.body).filter((link) => {
      if (seen.has(link.href)) return false;
      seen.add(link.href);
      return true;
    });
  }, [actionMessage]);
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
  /** Tek kullanımlık medya: URL yalnızca bu görüntüleyici açıkken bellekte tutulur. */
  const [viewOnceMedia, setViewOnceMedia] = useState<ActiveViewOnce | null>(null);
  const viewOnceMediaRef = useRef<ActiveViewOnce | null>(null);
  /** Açma RPC'si sürerken çift dokunuşu engeller (ikinci istek already_viewed hatası verir). */
  const viewOnceOpeningRef = useRef(false);
  const [viewingMedia, setViewingMedia] = useState<{
    attachments: MessageAttachment[];
    index: number;
  } | null>(null);
  const [peerPhotoOpen, setPeerPhotoOpen] = useState(false);
  // Alıntının hedefi olan balon: kaydırma sonrası kısa süre vurgulanır.
  const [flashMessageId, setFlashMessageId] = useState<string | null>(null);

  const listRef = useRef<FlatList<Row>>(null);
  const previousFirstRef = useRef<string | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      // Görüntüleyici açıkken ekrandan çıkılırsa tek kullanımlık ek yine tüketilsin.
      const openViewOnce = viewOnceMediaRef.current;
      viewOnceMediaRef.current = null;
      if (openViewOnce) {
        void consumeViewOnceAttachment(openViewOnce.attachmentId).catch(() => undefined);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      markReadSoon();
      refreshMessageFee();
    }, [markReadSoon, refreshMessageFee])
  );

  // Görüşme sonrası "Mesaj gönder" ile gelindiyse giriş kutusu hemen odaklanır;
  // kullanıcı sohbet yüklenir yüklenmez yazmaya başlayabilir.
  const initialFocusDoneRef = useRef(false);
  useEffect(() => {
    if (focus !== '1' || loading || initialFocusDoneRef.current) return undefined;
    initialFocusDoneRef.current = true;
    const timer = setTimeout(() => composerRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [focus, loading]);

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
  const nextVoiceById = useMemo(() => buildNextVoiceIdMap(messages), [messages]);

  const handleListScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { y: number } } }) => {
      syncAtBottom(event.nativeEvent.contentOffset.y < 120);
    },
    [syncAtBottom]
  );
  const handleRetryMessage = useCallback(
    (message: ChatMessage) => {
      confirmFeeAction(() => {
        void retry(message).then((result) => {
          if (!result.errorKey) {
            markMessageUnlocked();
            return;
          }
          if (result.errorKey === 'messages.insufficientCoins') {
            discardLocal(result.clientId);
            refreshMessageFee();
            openCoinSheet();
          }
        });
      });
    },
    [
      confirmFeeAction,
      discardLocal,
      markMessageUnlocked,
      openCoinSheet,
      refreshMessageFee,
      retry,
    ]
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
  /**
   * Tek kullanımlık ek: URL yalnızca sunucudan bir kez gelir, hemen ardından
   * yerel mesaj "görüldü" olarak işaretlenir ve içerik açılır.
   */
  const handleOpenViewOnce = useCallback(
    async (message: ChatMessage, attachment: MessageAttachment) => {
      if (viewOnceOpeningRef.current) return;
      viewOnceOpeningRef.current = true;
      try {
        const opened = await openViewOnceAttachment(attachment.id);
        markViewOnceOpened(message.id, attachment.id);
        const active: ActiveViewOnce = {
          kind: opened.kind === 'video' ? 'video' : 'image',
          url: opened.url,
          messageId: message.id,
          attachmentId: attachment.id,
        };
        viewOnceMediaRef.current = active;
        setViewOnceMedia(active);
      } catch (error) {
        const key =
          error instanceof DataError ? error.messageKey : 'messages.viewOnceOpenFailed';
        if (key === 'messages.viewOnceAlreadyOpened') {
          markViewOnceOpened(message.id, attachment.id);
        }
        Alert.alert(t('messages.errorTitle'), t(key));
      } finally {
        viewOnceOpeningRef.current = false;
      }
    },
    [markViewOnceOpened, t]
  );

  /**
   * Tek kullanımlık görüntüleyici kapanınca ek sunucuda tüketilir ve yerel
   * balondan hemen düşürülür; sunucu tüm alıcıları silinmiş olarak işaretler,
   * karşı taraf da realtime UPDATE ile mesajı kaldırır.
   */
  const handleCloseViewOnce = useCallback(() => {
    const current = viewOnceMediaRef.current;
    viewOnceMediaRef.current = null;
    setViewOnceMedia(null);
    if (!current) return;
    dropViewOnceAttachment(current.messageId, current.attachmentId);
    void consumeViewOnceAttachment(current.attachmentId).catch(() => undefined);
  }, [dropViewOnceAttachment]);

  // Balondaki gönderen avatarına dokunuş: karşı tarafın profilini açar; kendi
  // mesajımızın avatarı kendi profil sekmesine gider.
  const handlePressAvatar = useCallback(
    (message: ChatMessage) => {
      if (message.senderId === viewerId) {
        router.push('/(tabs)/profile');
        return;
      }
      const handle = (message.sender.username || peer?.username || '').trim();
      const targetId = message.senderId || peer?.id || '';
      if (!handle || handle === 'deleted-user' || !targetId) return;
      prefetchPublicProfile({ id: targetId, username: handle });
      router.push({ pathname: '/u/[username]', params: { username: handle, id: targetId } });
    },
    [peer?.id, peer?.username, router, viewerId]
  );

  // Alıntı bloğuna dokunmak yanıtlanan mesaja gider. Liste ters çevrili olduğu
  // için satır indeksi en yeniden başlar; hedef yüklenmemişse kaydırma denenmez,
  // yalnızca kısa bir vurgu yapılır.
  const handleOpenReplyTo = useCallback(
    (target: ChatMessage) => {
      const index = rows.findIndex(
        (row) => row.type === 'message' && row.message.id === target.id
      );
      if (index >= 0) {
        listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.6 });
      }
      setFlashMessageId(target.id);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      flashTimerRef.current = setTimeout(() => {
        flashTimerRef.current = null;
        setFlashMessageId(null);
      }, 1400);
    },
    [rows]
  );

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
  // Karşı taraf başkasıyla görüşmedeyse başlıkta "Çevrimiçi" yerine
  // "Görüşmede" gösterilir; canlı çağrı durumu sunucudan yenilenir.
  const peerInCall = usePeerInCall(
    conversation?.kind === 'direct' ? peer?.id ?? null : null,
    Boolean(conversation)
  );
  const lastSeen = conversation?.lastSeenAt
    ? formatLastSeen(conversation.lastSeenAt, locale)
    : null;
  const statusText = typing
    ? t('messages.typing')
    : peerInCall
      ? t('discover.inCall')
      : conversation?.online
        ? t('messages.online')
        : lastSeen
          ? t('discover.lastSeen', { time: lastSeen })
          : '';

  // Yönetici şeridi: karşı tarafın cihaz modeli, işletim sistemi, tarayıcı ve
  // uygulama sürümü tek satırda. Sunucu yanıtı gelmeden veya yetki yoksa
  // (status !== 'ready') şerit çizilmez.
  const adminDeviceParts = useMemo<string[] | null>(() => {
    if (!isAdminAccount || peerClientInfo.status !== 'ready') return null;
    const client = peerClientInfo.client;
    if (!client) return [];
    const parts: string[] = [];
    if (client.device_model) parts.push(client.device_model);
    const os = [client.os_name, client.os_version].filter(Boolean).join(' ').trim();
    if (os) parts.push(os);
    if (client.browser) parts.push(client.browser);
    if (client.app_version) parts.push(t('chatAdminDevice.app', { version: client.app_version }));
    if (parts.length === 0) {
      if (client.platform === 'ios') parts.push('iOS');
      else if (client.platform === 'android') parts.push('Android');
      else if (client.platform === 'web') parts.push(t('chatAdminDevice.platformWeb'));
      else parts.push(t('chatAdminDevice.platformOther'));
    }
    return parts;
  }, [isAdminAccount, peerClientInfo, t]);
  const adminDeviceLastSeen =
    isAdminAccount && peerClientInfo.status === 'ready' && peerClientInfo.client?.last_seen_at
      ? formatLastSeen(peerClientInfo.client.last_seen_at, locale)
      : null;

  // Arama butonunun yanındaki dakikalık fiyat. Sohbet özetinden gelmezse son
  // profil ziyareti önbelleğine düşülür; hiç bilinmiyorsa gösterge çizilmez.
  const peerPrice =
    peer?.pricePerMinute ?? readPublicProfileCache(peer?.id)?.profile.pricePerMinute ?? null;

  /** Uzun basmadaki "Görenler" listesi: DM'de tek karşı taraf, okuma zamanıyla. */
  const dmReaderRows = useMemo(() => {
    if (!readersMessage) return [];
    return readerIds(readersMessage, viewerId).map((reader) => {
      const isPeer = Boolean(peer && reader.id === peer.id);
      return {
        id: reader.id,
        name: isPeer ? name : t('rooms.readersUnknown'),
        username: isPeer ? (peer?.username ?? null) : null,
        avatarUrl: isPeer ? (peer?.avatarUrl ?? null) : null,
        readAt: reader.readAt,
      };
    });
  }, [name, peer, readersMessage, t, viewerId]);

  async function handleSend() {
    if (editing) {
      const body = draftRef.current.trim();
      if (!body) return;
      void edit(editing.id, body).catch(() => Alert.alert(t('messages.errorTitle'), t('messages.editFailed')));
      draftRef.current = '';
      setEditing(null);
      composerRef.current?.clear();
      return;
    }
    // Girişin üstünde bekleyen medya varsa gönder düğmesi onları yollar.
    if (hasPendingMedia) {
      if (feeInsufficient) {
        openCoinSheet();
        return;
      }
      confirmFeeAction(() => {
        const mediaReplyId = replyTo?.id ?? null;
        setReplyTo(null);
        media.handleComposerSend(media.composerAssets, mediaReplyId);
      });
      return;
    }
    const body = draftRef.current.trim();
    if (!body) return;
    // İlk mesaj ücreti gerekiyor ve bakiye yetmiyorsa hiç göndermeden coin
    // satın alma sayfasını alttan aç; yazılan metin ve yanıt korunur.
    if (feeInsufficient) {
      openCoinSheet();
      return;
    }
    confirmFeeAction(() => {
      void (async () => {
        const replyMessage = replyTo;
        const replyId = replyMessage?.id ?? null;
        draftRef.current = '';
        composerRef.current?.clear();
        setReplyTo(null);
        const result = await send(body, { replyToId: replyId });
        if (!result.errorKey) {
          markMessageUnlocked();
          return;
        }
        if (result.errorKey === 'messages.insufficientCoins') {
          discardLocal(result.clientId);
          if (!draftRef.current.trim()) {
            draftRef.current = body;
            composerRef.current?.setText(body);
          }
          if (replyMessage) setReplyTo((prev) => prev ?? replyMessage);
          refreshMessageFee();
          openCoinSheet();
        }
      })();
    });
  }

  /** Önizleme ekranındaki gönder düğmesi: bekleyen medyayı aynı kurallarla yollar. */
  function handlePreviewMediaSend() {
    if (media.composerAssets.length === 0) return;
    if (feeInsufficient) {
      media.closeComposerPreview();
      openCoinSheet();
      return;
    }
    confirmFeeAction(() => {
      const mediaReplyId = replyTo?.id ?? null;
      setReplyTo(null);
      media.handleComposerSend(media.composerAssets, mediaReplyId);
    });
  }

  /**
   * Gönder düğmesi parmak kaldırılmadan (onPressIn) tetiklenir: klavye açıkken
   * ilk dokunuş klavyeyi kapatıp yerleşimi oynattığında onPress (parmak kalkışı)
   * iptal olabiliyor ve kullanıcı ikinci kez basmak zorunda kalıyordu. Aynı
   * basışın ardından gelen onPress yine de çalıştırılmaz; erişilebilirlik/klavye
   * aktivasyonlarında onPressIn gelmediği için onPress yedek yol olarak kalır.
   */
  function onSendPressIn() {
    if (editing ? !draftRef.current.trim() : !draftRef.current.trim() && !hasPendingMedia) return;
    lastSendPressAtRef.current = Date.now();
    void handleSend();
  }

  function onSendPress() {
    if (Date.now() - lastSendPressAtRef.current < 400) return;
    void handleSend();
  }

  const handleSendSticker = useCallback(
    (sticker: Sticker) => {
      confirmFeeAction(() => {
        void (async () => {
          const replyId = replyTo?.id ?? null;
          setReplyTo(null);
          const result = await send('', {
            kind: 'image',
            replyToId: replyId,
            attachment: stickerOutgoingAttachment(sticker),
          });
          if (!result.errorKey) {
            markMessageUnlocked();
            return;
          }
          if (result.errorKey === 'messages.insufficientCoins') {
            discardLocal(result.clientId);
            refreshMessageFee();
            openCoinSheet();
          }
        })();
      });
    },
    [
      confirmFeeAction,
      discardLocal,
      markMessageUnlocked,
      openCoinSheet,
      refreshMessageFee,
      replyTo,
      send,
    ]
  );

  const showStickerNotice = useCallback(
    (tone: 'info' | 'success' | 'error', message: string) => {
      if (stickerNoticeTimerRef.current) {
        clearTimeout(stickerNoticeTimerRef.current);
        stickerNoticeTimerRef.current = null;
      }
      setStickerNotice({ tone, message });
      if (tone !== 'info') {
        stickerNoticeTimerRef.current = setTimeout(() => {
          stickerNoticeTimerRef.current = null;
          setStickerNotice(null);
        }, 4000);
      }
    },
    []
  );

  useEffect(
    () => () => {
      if (stickerNoticeTimerRef.current) clearTimeout(stickerNoticeTimerRef.current);
    },
    []
  );

  const handleSaveSticker = useCallback(
    async (sticker: StickerSnapshot) => {
      if (stickerSaveBusyRef.current) return;
      stickerSaveBusyRef.current = true;
      showStickerNotice('info', t('stickers.savingToLibrary'));
      try {
        const result = await saveStickerToLibrary(sticker, t('stickers.savedPackTitle'));
        showStickerNotice(
          'success',
          result.alreadySaved ? t('stickers.alreadyInLibrary') : t('stickers.savedToLibrary')
        );
      } catch (error) {
        const message =
          error instanceof DataError ? t(error.messageKey) : t('stickers.errors.save');
        showStickerNotice('error', message);
      } finally {
        stickerSaveBusyRef.current = false;
      }
    },
    [showStickerNotice, t]
  );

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
      replyFocusOnSheetDismissRef.current = false;
      // Açılışta klavye kapanır; kart klavye lift animasyonuyla çakışmadan açılır.
      Keyboard.dismiss();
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
    const ids = messages
      .filter((message) => !message.deletedForAll && message.kind !== 'call')
      .map((message) => message.id);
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

  const startReply = useCallback((message: ChatMessage) => {
    setEditing(null);
    setReplyTo(message);
    setActionMessage(null);
    composerRef.current?.focus();
  }, []);

  // Satır çizici referansı sabit tutulur: taslak yazmak gibi ekran içi durum
  // değişimleri görünür mesaj balonlarını (video kareleri, rozetler, avatarlar)
  // yeniden çizmez. Yalnızca satırı gerçekten etkileyen değerler değişince
  // kimlik yenilenir.
  const renderRow = useCallback<ListRenderItem<Row>>(
    ({ item }) => {
      if (item.type === 'date') {
        return (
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
        );
      }
      const isOwn = item.message.senderId === viewerId;
      // Gelen mesaj görüntüleyenin diline, giden mesaj karşı tarafın diline
      // çevrilir. Gönderen de kendi balonunda "Çeviri" tikini ve karşı tarafın
      // gördüğü çeviriyi görsün diye hedef dil yöne göre seçilir; iki taraf aynı
      // message_translations satırını (hedef dil) paylaşır.
      const translationTarget = isOwn
        ? peerLanguage && peerLanguage !== language
          ? peerLanguage
          : null
        : language;
      const translation = translationTarget
        ? item.message.translations[translationTarget] ?? null
        : null;
      // Yetkili satıcı teklif/sipariş kartları kendi özel balonuyla çizilir;
      // silinmiş mesajlarda sunucu seller_offer'ı zaten null gönderir.
      if (fastcoinOffersOn && item.message.sellerOffer && !item.message.deletedForAll) {
        return (
          <SellerOfferMessage
            message={item.message}
            isOwn={isOwn}
            translation={translation}
            translating={translatingIds.has(item.message.id) && !isOwn}
            onTranslate={translateMessage}
            highlighted={flashMessageId === item.message.id}
            onLongPress={openMessageActions}
            onPressAvatar={handlePressAvatar}
            selectable={selectionMode}
            selected={selectedIds.includes(item.message.id)}
            onToggleSelect={handleToggleSelect}
          />
        );
      }
      return (
        <MessageBubble
          message={item.message}
          isOwn={isOwn}
          viewerId={viewerId}
          replyTo={item.message.replyToId ? (byId.get(item.message.replyToId) ?? null) : null}
          translation={translation}
          senderHeader={
            !isOwn && item.message.supportName ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 2, marginBottom: 2 }}>
                <Ionicons name="headset-outline" size={11} color={colors.muted} />
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {t('chat.supportByName', { name: item.message.supportName })}
                </AppText>
              </View>
            ) : undefined
          }
          onLongPress={openMessageActions}
          onReply={replyOn ? startReply : undefined}
          onOpenReplyTo={handleOpenReplyTo}
          animateIn={isOwn && item.message.id.startsWith('local:')}
          highlighted={flashMessageId === item.message.id}
          onRetry={handleRetryMessage}
          showAvatar
          onOpenLocation={handleOpenLocation}
          onOpenVideo={handleOpenVideo}
          onOpenImage={handleOpenImage}
          onOpenMedia={handleOpenMedia}
          onOpenViewOnce={handleOpenViewOnce}
          onPressAvatar={handlePressAvatar}
          selectable={selectionMode}
          selected={selectedIds.includes(item.message.id)}
          onToggleSelect={handleToggleSelect}
          audioNextMessageId={
            nextVoiceById.get(item.message.clientId || item.message.id) ?? null
          }
        />
      );
    },
    [
      t,
      formatDate,
      viewerId,
      language,
      peerLanguage,
      translatingIds,
      translateMessage,
      flashMessageId,
      openMessageActions,
      handlePressAvatar,
      selectionMode,
      selectedIds,
      handleToggleSelect,
      byId,
      replyOn,
      startReply,
      handleOpenReplyTo,
      handleRetryMessage,
      handleOpenLocation,
      handleOpenVideo,
      handleOpenImage,
      handleOpenMedia,
      handleOpenViewOnce,
      nextVoiceById,
      fastcoinOffersOn,
    ]
  );

  function startEdit(message: ChatMessage) {
    setReplyTo(null);
    setEditing(message);
    composerRef.current?.setText(message.body ?? '', true);
    setActionMessage(null);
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
      // Yönleme hedefleri kişidir: oda satırında `forward_message` akışı
      // (tek eş, gizlilik, blok kontrolü) geçerli değildir.
      .then((rows) =>
        setForwardTargets(rows.filter((row) => row.id !== conversationId && row.kind === 'direct'))
      )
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
    } catch (error) {
      if (error instanceof DataError && error.messageKey === 'messages.insufficientCoins') {
        setForwarding(null);
        openCoinSheet();
      } else {
        Alert.alert(t('messages.errorTitle'), t('messages.forwardFailed'));
      }
    } finally {
      setForwardBusyId(null);
    }
  }

  const chatActionsVisible = actionsOpen && actionsMenuOn;

  // Bestçi şeridi hem yanıt hem düzenleme modunda aynı gövdeyi gösterir;
  // düzenleme önceliklidir çünkü o anda gönderilecek şey alıntı değil düzeltme.
  const quoteMessage = editing ?? replyTo;
  const actionSeenCount = actionMessage ? readerIds(actionMessage, viewerId).length : 0;

  if (!screenOn) return <Redirect href="/(tabs)/messages" />;

  // Grup davet bağlantısı (`/chat/<oda>?code=<kod>`): kod oda ekranına
  // taşınır; kişi üye değilse oda ekranı `group_join_by_code` ile katılır.
  if (inviteCode) {
    return (
      <Redirect
        href={{ pathname: '/rooms/[id]', params: { id: conversationId, code: inviteCode } }}
      />
    );
  }

  // Bildirim derin bağlantısı oda mesajı için de `/chat/<id>` verir (sunucu
  // sözleşmesi). Oda satırında `peer` gerçek bir kişi olmadığı için DM akışı
  // burada çalışmaz; conversation yüklendiği anda oda ekranına devredilir.
  if (conversation && conversation.kind !== 'direct') {
    return <Redirect href={{ pathname: '/rooms/[id]', params: { id: conversationId } }} />;
  }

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
                <UserName
                  name={name}
                  userId={peer?.id}
                  surface="message"
                  badgeSize="sm"
                  variant="body"
                  numberOfLines={1}
                  gap={4}
                  style={{ fontWeight: '600', flexShrink: 1 }}
                  rowStyle={{ flexShrink: 1, minWidth: 0 }}
                  trailing={
                    <>
                      {peer?.identityVerified ? (
                        <VerifiedBadge size={14} gender={peer.identityGender} />
                      ) : null}
                      {peer?.supporterTier ? (
                        <SupporterBadge tier={peer.supporterTier} size="sm" iconOnly />
                      ) : null}
                      {vip.showBadge ? <VipBadge size="xs" /> : null}
                    </>
                  }
                />
              </View>
              {statusText ? (
                <AppText
                  variant="small"
                  color={
                    typing || conversation?.online
                      ? peerInCall
                        ? colors.danger
                        : colors.success
                      : colors.muted
                  }
                  numberOfLines={1}
                >
                  {statusText}
                </AppText>
              ) : null}
            </View>
          </Pressable>

          {callOn && peerCallable && peer ? (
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

        {deviceStripOn && adminDeviceParts ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              marginHorizontal: spacing.md,
              marginTop: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: radius.md,
              backgroundColor: colors.accentSoft,
            }}
          >
            <Ionicons name="phone-portrait-outline" size={16} color={colors.accent} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" color={colors.accent}>
                {t('chatAdminDevice.title')}
              </AppText>
              <AppText variant="small" color={colors.text} numberOfLines={2}>
                {adminDeviceParts.length
                  ? adminDeviceParts.join(' · ')
                  : t('chatAdminDevice.empty')}
              </AppText>
              {adminDeviceLastSeen ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {t('chatAdminDevice.lastSeen', { time: adminDeviceLastSeen })}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chatAdminDevice.hideAction')}
              hitSlop={8}
              onPress={deviceStrip.toggle}
              style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="eye-off-outline" size={17} color={colors.textSecondary} />
            </Pressable>
          </View>
        ) : null}

        {isAdminAccount && mediaExport.running ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.sm,
              marginHorizontal: spacing.md,
              marginTop: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.md,
              backgroundColor: colors.accentSoft,
            }}
          >
            <ActivityIndicator size="small" color={colors.accent} />
            <View style={{ flex: 1, gap: 1 }}>
              <AppText variant="caption" color={colors.accent}>
                {t('chatExport.running')}
              </AppText>
              {mediaExport.label ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {mediaExport.label}
                </AppText>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chatExport.cancel')}
              onPress={mediaExport.cancel}
              hitSlop={8}
              style={{ paddingHorizontal: spacing.sm, paddingVertical: 6 }}
            >
              <AppText variant="caption" color={colors.danger}>
                {t('chatExport.cancel')}
              </AppText>
            </Pressable>
          </View>
        ) : null}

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

        {stickerNotice ? (
          <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.sm }}>
            <Notice tone={stickerNotice.tone} message={stickerNotice.message} />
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
            onScrollToIndexFailed={(info) => {
              // Henüz ölçülmemiş satırlar: ortalama yükseklikle tahmini bir
              // konuma kaydırılır, vurgu balonu zaten görünür kılar.
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }}
            keyExtractor={(row) =>
              row.type === 'message'
                ? // İyimser balon sunucu onayına kadar `local:…` kimliğiyle durur.
                  // Sunucu satırı gelince anahtar UUID'ye döner ve balon komple
                  // yeniden kurulurdu; bu, mesaj yazıldıktan hemen sonra görülen
                  // ani ışık/titreme idi. gönderimin kendi kimliği (clientId)
                  // her iki satırda da aynı olduğu için balon yerinde kalır.
                  (row.message.clientId || row.message.id)
                : row.id
            }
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
            renderItem={renderRow}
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
          {!editing && !replyTo && messages.length === 0 && !hasDraft ? (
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
                      composerRef.current?.setText(t(key), true);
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
              onDismiss={media.handleDismissMedia}
            />
          ) : null}
          {hasPendingMedia ? (
            <ComposerMediaStrip
              assets={media.composerAssets}
              onPreview={media.openComposerPreview}
              onRemove={media.removeComposerAsset}
              onToggleViewOnce={media.toggleComposerViewOnce}
              onPickMore={media.openMediaSheet}
            />
          ) : null}
          {pdfSender.busy ? (
            <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xs }}>
              <AttachmentSendBar
                icon="document-text-outline"
                label={t('messages.pdfUploading', {
                  percent: Math.round(pdfSender.progress * 100),
                })}
                progress={pdfSender.progress}
              />
            </View>
          ) : null}
          {replyOn && quoteMessage ? (
            <ReplyQuoteBar
              message={quoteMessage}
              viewerId={viewerId}
              mode={editing ? 'edit' : 'reply'}
              onCancel={() => {
                setReplyTo(null);
                if (editing) {
                  setEditing(null);
                  composerRef.current?.clear();
                }
              }}
            />
          ) : null}

          {feeRequired && !editing ? (
            <View style={styles.feeBanner}>
              <View style={styles.feeIconWrap}>
                <Ionicons name="logo-bitcoin" size={15} color={colors.coin} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="caption" style={styles.feeBannerTitle}>
                  {t('chat.messageFee.banner', { coins: feePrice })}
                </AppText>
                <AppText
                  variant="small"
                  color={feeInsufficient ? colors.danger : colors.textSecondary}
                >
                  {feeInsufficient
                    ? t('chat.messageFee.insufficient', { coins: feePrice })
                    : t('chat.messageFee.hint')}
                </AppText>
              </View>
              {feeInsufficient ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('chat.messageFee.buy')}
                  onPress={openCoinSheet}
                  style={({ pressed }) => [
                    styles.feeBuyButton,
                    pressed ? { opacity: 0.75 } : null,
                  ]}
                >
                  <AppText variant="caption" style={styles.feeBuyLabel}>
                    {t('chat.messageFee.buy')}
                  </AppText>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {voiceSender.recording || voiceSender.draft ? (
            <VoiceRecorderBar
              mode={voiceSender.draft ? 'preview' : 'recording'}
              durationMs={
                voiceSender.draft ? voiceSender.previewPositionMs : voiceSender.durationMs
              }
              totalMs={voiceSender.draft?.durationMs}
              preparing={voiceSender.preparing}
              playing={voiceSender.previewPlaying}
              uploading={voiceSender.uploading}
              uploadProgress={voiceSender.uploadProgress}
              onCancel={() => void voiceSender.cancel()}
              onStop={() => void voiceSender.stopRecording()}
              onTogglePlay={() => void voiceSender.togglePreview()}
              onSend={() => confirmFeeAction(() => void voiceSender.sendDraft())}
            />
          ) : (
            <ChatComposerRow
              handleRef={composerRef}
              draftRef={draftRef}
              editing={Boolean(editing)}
              hasPendingMedia={hasPendingMedia}
              voiceOn={voiceOn}
              voicePreparing={voiceSender.preparing}
              attachmentBusy={attachmentBusy}
              stickersOn={stickersOn}
              mediaOn={mediaOn}
              cameraOn={cameraPhotoOn || cameraVideoOn}
              onTyping={notifyTyping}
              onHasTextChange={setHasDraft}
              onSendPressIn={onSendPressIn}
              onSendPress={onSendPress}
              onVoicePress={() => {
                // Gönder düğmesinden aynı basışta mikrofon düğmesine geçen
                // parmak kalkışı ses kaydını istemsiz başlatmasın.
                if (Date.now() - lastSendPressAtRef.current < 700) return;
                if (feeInsufficient) {
                  openCoinSheet();
                  return;
                }
                void voiceSender.start();
              }}
              onStickerPress={() => {
                Keyboard.dismiss();
                setStickerOpen(true);
              }}
              onAttachPress={media.openMediaSheet}
              onCameraPress={() => void media.openCamera(cameraPhotoOn ? 'image' : 'video')}
              gift={
                giftOn && peer && !editing ? (
                  <ChatGiftButton
                    conversationId={conversationId}
                    selfId={viewerId}
                    onMessage={applyServerMessage}
                  />
                ) : undefined
              }
            />
          )}
        </View>

        {/* Android 15+: klavye + nefes payı kadar boşluk, böylece mesaj girişi
            klavyeye değmez ve mesaj listesi görünür kalır. */}
        {androidManualLift ? <Animated.View style={{ height: keyboardLift }} /> : null}
      </KeyboardAvoidingView>

      <BottomSheet
        visible={media.mediaOpen && mediaOn}
        title={t('messages.addMedia')}
        onClose={() => media.setMediaOpen(false)}
        onDismiss={media.handleMediaSheetDismiss}
      >
        <SheetAction
          icon="images-outline"
          label={t('messages.mediaLibraryTitle')}
          onPress={() => media.runMediaAction(media.openMediaLibrary)}
        />
        {cameraPhotoOn ? (
        <SheetAction
          icon="camera-outline"
          label={t('feed.cameraPhoto')}
          onPress={() => media.runMediaAction(() => media.openCamera('image'))}
        />
        ) : null}
        {cameraVideoOn ? (
        <SheetAction
          icon="videocam-outline"
          label={t('feed.recordVideo')}
          onPress={() => media.runMediaAction(() => media.openCamera('video'))}
        />
        ) : null}
        <SheetAction
          icon="document-text-outline"
          label={t('messages.attachPdf')}
          onPress={() => {
            if (feeInsufficient) {
              media.setMediaOpen(false);
              openCoinSheet();
              return;
            }
            confirmFeeAction(() => {
              media.setMediaOpen(false);
              media.runMediaAction(pdfSender.pickAndSend);
            });
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={Boolean(actionMessage)}
        title={actionMessage?.senderId === viewerId ? t('messages.you') : name}
        onClose={() => setActionMessage(null)}
        dismissKeyboardOnHide={false}
        keyboardAware={false}
        onDismiss={() => {
          if (!replyFocusOnSheetDismissRef.current) return;
          replyFocusOnSheetDismissRef.current = false;
          composerRef.current?.focus();
        }}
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

            {actionSticker ? (
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  padding: spacing.sm,
                  marginBottom: spacing.xs,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Image
                  source={{ uri: actionSticker.url }}
                  style={{
                    width: STICKER_ACTION_PREVIEW_SIZE,
                    height: STICKER_ACTION_PREVIEW_SIZE,
                  }}
                  contentFit="contain"
                  transition={100}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '700' }}>
                    {stickerCreatorLabel(actionSticker)
                      ? t('stickers.stickerOf', {
                          creator: stickerCreatorLabel(actionSticker),
                        })
                      : t('stickers.unknownCreator')}
                  </AppText>
                  {actionSticker.creatorUsername && actionSticker.creatorName ? (
                    <AppText variant="caption" color={colors.textSecondary} numberOfLines={1}>
                      @{actionSticker.creatorUsername}
                    </AppText>
                  ) : null}
                  {actionSticker.packTitle ? (
                    <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                      {t('stickers.fromPack', { pack: actionSticker.packTitle })}
                    </AppText>
                  ) : null}
                </View>
              </View>
            ) : null}
            {actionSticker ? (
              <SheetAction
                icon="download-outline"
                label={t('stickers.addToLibrary')}
                onPress={() => {
                  const target = actionSticker;
                  setActionMessage(null);
                  void handleSaveSticker(target);
                }}
              />
            ) : null}
            {replyOn && !actionMessage.deletedForAll ? (
              <SheetAction
                icon="arrow-undo-outline"
                label={t('messages.reply')}
                onPress={() => {
                  replyTick();
                  replyFocusOnSheetDismissRef.current = true;
                  startReply(actionMessage);
                  if (Platform.OS === 'android') {
                    setTimeout(() => {
                      if (!replyFocusOnSheetDismissRef.current) return;
                      replyFocusOnSheetDismissRef.current = false;
                      composerRef.current?.focus();
                    }, 240);
                  }
                }}
              />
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
            {actionLinks.length > 0 ? (
              <>
                {actionLinks.slice(0, 3).map((link) => (
                  <SheetAction
                    key={link.href}
                    icon="open-outline"
                    label={
                      actionLinks.length > 1
                        ? `${t('messages.openLink')} · ${link.host}`
                        : t('messages.openLink')
                    }
                    onPress={() => {
                      openMessageLink(link);
                      setActionMessage(null);
                    }}
                  />
                ))}
                <SheetAction
                  icon="link-outline"
                  label={t('messages.copyLink')}
                  onPress={() => {
                    void Clipboard.setStringAsync(linkCopyValue(actionLinks[0]));
                    setActionMessage(null);
                  }}
                />
                <SheetAction
                  icon="globe-outline"
                  label={t('messages.openInBrowser')}
                  onPress={() => {
                    openMessageLinkExternally(actionLinks[0]);
                    setActionMessage(null);
                  }}
                />
              </>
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
            {peer && actionMessage.senderId !== viewerId && !actionMessage.deletedForAll ? (
              <SheetAction
                icon="flag-outline"
                label={t('safety.report')}
                onPress={() => {
                  const target = actionMessage;
                  setActionMessage(null);
                  // Sohbet ekranı ekran korumalıdır (ekran görüntüsü alınamaz);
                  // sunucu mesajın ve eklerinin anlık görüntüsünü şikayete yazar.
                  router.push({
                    pathname: '/report/[userId]',
                    params: {
                      userId: peer.id,
                      contentType: 'message',
                      contentId: target.id,
                      surface: 'chat',
                    },
                  });
                }}
              />
            ) : null}
            {actionSeenCount > 0 ? (
              <SheetAction
                icon="eye-outline"
                label={t('rooms.viewedBy', { count: actionSeenCount })}
                onPress={() => {
                  const target = actionMessage;
                  setActionMessage(null);
                  if (target) setReadersMessage(target);
                }}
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
        visible={Boolean(readersMessage)}
        title={t('rooms.readersTitle')}
        onClose={() => setReadersMessage(null)}
      >
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {t('rooms.viewedBy', { count: dmReaderRows.length })}
        </AppText>
        {dmReaderRows.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
            {t('rooms.readersEmpty')}
          </AppText>
        ) : (
          dmReaderRows.map((row) => {
            const seenAt = row.readAt
              ? `${sameDay(row.readAt, new Date().toISOString()) ? '' : `${formatDate(row.readAt)} `}${formatTime(row.readAt)}`
              : null;
            return (
              <View
                key={row.id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 }}
              >
                <Avatar
                  uri={row.avatarUrl}
                  name={row.name}
                  size={34}
                  userId={row.id}
                  onPress={
                    peer && row.id === peer.id
                      ? () => {
                          setReadersMessage(null);
                          prefetchPublicProfile({ id: peer.id, username: peer.username });
                          router.push({
                            pathname: '/u/[username]',
                            params: { username: peer.username, id: peer.id },
                          });
                        }
                      : undefined
                  }
                  accessibilityLabel={row.name}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                    {row.name}
                  </AppText>
                  {seenAt ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 }}>
                      <Ionicons name="time-outline" size={12} color={colors.muted} />
                      <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                        {seenAt}
                      </AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })
        )}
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
        {isAdminAccount ? (
          <>
            <SheetAction
              icon={deviceStrip.visible === false ? 'eye-outline' : 'eye-off-outline'}
              label={t(
                deviceStrip.visible === false
                  ? 'chatAdminDevice.showAction'
                  : 'chatAdminDevice.hideAction'
              )}
              onPress={() => {
                deviceStrip.toggle();
                setActionsOpen(false);
              }}
            />
            <SheetAction
              icon="cloud-download-outline"
              label={t('chatExport.action')}
              onPress={() => {
                setActionsOpen(false);
                void mediaExport.run(null);
              }}
            />
            <AppText
              variant="caption"
              color={colors.textSecondary}
              style={{ paddingHorizontal: spacing.sm, paddingBottom: spacing.md }}
            >
              {mediaExport.hint}
            </AppText>
          </>
        ) : null}
        <SheetAction
          icon="flag-outline"
          label={t('safety.report')}
          onPress={() => {
            setActionsOpen(false);
            if (peer) {
              router.push({
                pathname: '/report/[userId]',
                params: { userId: peer.id, surface: 'chat' },
              });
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

      <StickerPicker
        visible={stickerOpen && stickersOn}
        onClose={() => setStickerOpen(false)}
        onSend={(sticker) => {
          void handleSendSticker(sticker);
        }}
        onOpenManage={() => router.push('/settings/stickers')}
        onOpenDiscover={() => router.push({ pathname: '/settings/stickers', params: { tab: 'discover' } })}
      />

      </SafeAreaView>

      <ChatCameraModal
        visible={media.cameraOpen}
        session={media.cameraSession}
        initialMode={media.cameraInitialMode}
        photoEnabled={cameraPhotoOn}
        videoEnabled={cameraVideoOn}
        onClose={media.closeCamera}
        onDismiss={media.handleCameraDismiss}
        onCaptured={media.handleCameraCaptured}
        onFallback={media.handleCameraFallback}
      />
      <ComposerMediaPreviewModal
        visible={media.composerPreviewIndex !== null}
        assets={media.composerAssets}
        initialIndex={media.composerPreviewIndex ?? 0}
        onClose={media.closeComposerPreview}
        onToggleViewOnce={media.toggleComposerViewOnce}
        onSend={handlePreviewMediaSend}
      />
      {coins.sheet}
      <ViewOnceViewer media={viewOnceMedia} onClose={handleCloseViewOnce} />
    </View>
  );
}

const styles = StyleSheet.create({
  feeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.coinSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  feeIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  feeBannerTitle: {
    fontWeight: '700',
    color: colors.text,
  },
  feeBuyButton: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  feeBuyLabel: {
    fontWeight: '700',
    color: colors.onPrimary,
  },
});
