import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { FeatureGuard, useFeature } from '@/features/featureControls';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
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
  Share,
  StyleSheet,
  TextInput,
  View,
  type ListRenderItem,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { DataError } from '@/services/dataErrors';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import { StickerPicker } from '@/features/stickers/StickerPicker';
import {
  STICKER_ACTION_PREVIEW_SIZE,
  stickerCreatorLabel,
  type Sticker,
  type StickerSnapshot,
} from '@/features/stickers/types';
import { stickerOutgoingAttachment } from '@/features/stickers/outgoing';
import { saveStickerToLibrary } from '@/features/stickers/save';
import {
  consumeViewOnceAttachment,
  deleteMessage,
  fetchMessage,
  markMessagesDelivered,
  markMessagesRead,
  openViewOnceAttachment,
  resolveStatus,
  sendMessage,
} from '@/features/messages/api';
import { buildLocalMessage } from '@/features/messages/useChat';
import { removeViewOnceAttachment } from '@/features/messages/viewOnce';
import { AttachmentSendBar } from '@/features/messages/components/AttachmentSendBar';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { useRoomTopCardsPref } from '@/features/messages/useRoomTopCardsPref';
import { ChatCameraModal } from '@/features/messages/components/ChatCameraModal';
import { ComposerMediaPreviewModal } from '@/features/messages/components/ComposerMediaPreviewModal';
import { ComposerMediaStrip } from '@/features/messages/components/ComposerMediaStrip';
import { MediaSendTray } from '@/features/messages/components/MediaSendTray';
import { MediaViewerModal } from '@/features/messages/components/MediaViewerModal';
import {
  ViewOnceViewer,
  type ViewOnceViewerMedia,
} from '@/features/messages/components/ViewOnceViewer';
import { MessageBubble } from '@/features/messages/components/MessageBubble';
import { ReplyQuoteBar } from '@/features/messages/components/ReplyQuoteBar';
import {
  PERSONAL_BUBBLE_COLORS,
  personalBubbleColorLabel,
} from '@/features/messages/personalBubbleColors';
import { usePersonalBubbleColor } from '@/features/messages/usePersonalBubbleColor';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { linkCopyValue, messageLinks } from '@/features/messages/links';
import { openMessageLink, openMessageLinkExternally } from '@/features/messages/openMessageLink';
import { VoiceRecorderBar } from '@/features/messages/components/VoiceRecorderBar';
import { buildNextVoiceIdMap } from '@/features/messages/audioChain';
import type { ChatAttachmentDestination } from '@/features/messages/attachmentDestination';
import { replyTick } from '@/features/messages/haptics';
import { useAutoTranslate } from '@/features/messages/useAutoTranslate';
import { useChatMediaComposer } from '@/features/messages/useChatMediaComposer';
import type { ChatMediaGroupDestination } from '@/features/messages/useChatMediaSend';
import { usePdfSender } from '@/features/messages/usePdfSender';
import { useVoiceMessageSender } from '@/features/messages/useVoiceMessageSender';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import {
  addRoomMembers,
  clearRoomHistory,
  fetchAsAgencyStatus,
  fetchMessageReaders,
  fetchRoomInfo,
  fetchRoomMembers,
  fetchRoomMessages,
  groupInviteLink,
  joinRoomByCode,
  leaveRoom,
  muteRoomMember,
  pinRoomMessage,
  removeRoomMember,
  renameRoom,
  resetRoomInvite,
  setRoomMemberRole,
  setRoomNotifMode,
  unbanRoomMember,
  unpinRoomMessage,
  updateRoomSettings,
  type AsAgencyStatus,
  type RoomInfo,
  type RoomMember,
  type RoomReaderPerson,
  type RoomSearchUser,
  type RoomSettingsPatch,
} from '@/features/messages/rooms';
import { useRoomUserSearch } from '@/features/messages/useRoomUserSearch';
import {
  subscribeRoomTyping,
  type RoomTypingSubscription,
} from '@/features/messages/roomTyping';
import { PublisherSuggestionsStrip } from '@/features/suggestions/components/PublisherSuggestionsStrip';
import { uploadMedia } from '@/features/media/upload';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import { enqueueMessage, queuedForConversation, removeQueuedMessage } from '@/features/messages/queue';
import { canAuditReaders, readerIds, unreadIds, type MessageReader } from '@/features/messages/readers';
import { newClientId, sameDay } from '@/features/messages/utils';
import { prefetchPublicProfile } from '@/features/profile/publicProfileCache';
import type {
  AgencyAuthorStamp,
  ChatMessage,
  MessageAttachment,
  QueuedMessage,
  RoomNotifMode,
} from '@/features/messages/types';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import { useAdminAccount } from '@/features/security/adminCaptureAccess';
import { useScreenProtection } from '@/features/security/useScreenProtection';
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';
import {
  AdminProfilePanel,
  useAdminProfileMe,
  type AdminProfileTarget,
} from '@/features/admin/AdminProfilePanel';
import { AiReplyAssistant } from '@/features/admin/AiReplyAssistant';
import { PublisherProfileSheet, type PublisherProfileTarget } from '@/features/publishers/PublisherProfileSheet';
import { PublisherWallpaper } from '@/features/publishers/PublisherWallpaper';
import { PublishersLiveStrip } from '@/features/publishers/PublishersLiveStrip';
import { PublishersEarningsSheet } from '@/features/publishers/PublishersEarningsSheet';
import { RoomVoiceStrip } from '@/features/roomVoice/RoomVoiceStrip';
import { useRoomVoiceSession } from '@/features/roomVoice/RoomVoiceSession';
import { RoomMusicGroupBar } from '@/features/roomVoice/RoomMusicGroupBar';
import { SenderHeader } from '@/features/publishers/SenderHeader';
import { usdMinor } from '@/features/publishers/format';
import { MentionSuggestions } from '@/features/mentions/MentionSuggestions';
import {
  applyMention,
  caretAfterEdit,
  filterMentionCandidates,
  findActiveMention,
  type MentionCandidate,
} from '@/features/mentions/core';
import { usePublishersAdmin } from '@/features/publishers/usePublishersAdmin';
import type { PublisherGroupMember } from '@/features/publishers/types';

/**
 * Oda sohbet ekranı (§11.6).
 *
 * DM ekranından (`app/chat/[id].tsx`) veri akışı bakımından ayrıdır: oradaki her
 * akış (fiyat, arama, profil, çeviri çifti, `useChat`) tek kişiye görelidir. Oda
 * tarafında ise yetkinin tamamı sunucudan okunur — `messaging_room_of` hangi
 * satırları verdiyse onlar çizilir, `can_send`/`role`/`banned` istemcide yeniden
 * hesaplanmaz.
 *
 * Sunum ise DM ekranıyla birebir aynı dili kullanır: başlıktaki kimlik satırı ve
 * kenarsız ikonlar, balonların arasındaki gün ayıracı, yüzey renkli kenarsız
 * yazma alanı, solda “+” medya düğmesi ve sağda dairesel gönderme düğmesi. Balonun
 * kendisi zaten ortak `MessageBubble` olduğu için iki ekran aynı görünür.
 *
 * Kimlik kuralı (WhatsApp kanalları gibi): sahip/yöneticinin yazdığı metin
 * kendiliğinden ajans adına yayınlanır, ayrı bir anahtar yoktur. Kaçış yolu
 * gönderme düğmesine uzun basmaktır; oradan “kendi hesabımla” seçilebilir.
 * Fotoğraf/video her zaman kişinin kendi hesabından gider, ajans kimliği yalnız
 * metindedir. Anahtarın açık/kapalı olduğunu sunucu söyler (`agency_room_post_gate`),
 * istemci yalnızca çizer.
 */

type Sheet = 'none' | 'members' | 'settings' | 'add' | 'message' | 'identity' | 'readers';

const PAGE = 30;

/** Gün ayıracının kararlı anahtarı: yerel gün sınırı. */
function localDayKey(iso: string): string {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** Liste satırı: mesaj ya da gün ayıracı. DM ekranındaki iki türle aynı. */
type Row =
  | { type: 'message'; id: string; message: ChatMessage; tightTop: boolean }
  | { type: 'date'; id: string; date: string };

/** "Kimler gördü" sayfasının satırı: ad, kullanıcı adı ve avatar. */
type ReaderRow = {
  id: string;
  name: string;
  username: string | null;
  avatarUrl: string | null;
  readAt: string | null;
};

/** Gün ayıracının etiketi: Bugün, Dün ya da biçimli tarih. */
function dayLabel(
  iso: string,
  labels: { today: string; yesterday: string },
  formatDate: (value: string) => string
): string {
  if (sameDay(iso, new Date().toISOString())) return labels.today;
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (sameDay(iso, yesterday.toISOString())) return labels.yesterday;
  return formatDate(iso);
}

function sortByNewest(items: ChatMessage[]): ChatMessage[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
}

function mergeMessages(existing: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map<string, ChatMessage>();
  for (const message of existing) byId.set(message.id, message);
  for (const message of incoming) {
    const current = byId.get(message.id);
    // Sunucu kaydı geldiyse iyimser satır yerini ona bırakır.
    if (!current || current.id.startsWith('local:') || message.senderId !== current.senderId) {
      byId.set(message.id, message);
    }
  }
  // Aynı client_id'nin iyimser + sunucu kopyaları tek satırda birleşsin.
  const byClient = new Map<string, ChatMessage>();
  for (const message of byId.values()) {
    const current = byClient.get(message.clientId);
    if (!current || current.id.startsWith('local:')) byClient.set(message.clientId, message);
  }
  return sortByNewest([...byClient.values()]);
}

type ActiveViewOnce = ViewOnceViewerMedia & {
  messageId: string;
  attachmentId: string;
};

function keyOfError(error: unknown, fallback: TranslationKey): TranslationKey {
  return (error as { messageKey?: TranslationKey }).messageKey ?? fallback;
}

function pickErrorKey(error: unknown): TranslationKey {
  if (error instanceof AvatarPickError) {
    return error.code === 'permission'
      ? 'profile.avatar.permission'
      : error.code === 'size'
        ? 'errors.fileTooLarge'
        : 'errors.fileType';
  }
  return keyOfError(error, 'errors.uploadFailed');
}

function memberDisplayName(
  member: Pick<RoomMember | RoomSearchUser, 'firstName' | 'lastName' | 'username'>
): string {
  const full = [member.firstName, member.lastName].filter(Boolean).join(' ').trim();
  if (full) return full;
  return member.username ? `@${member.username}` : '—';
}

function messageSenderName(message: ChatMessage): string {
  const full = [message.sender.firstName, message.sender.lastName]
    .filter(Boolean)
    .join(' ')
    .trim();
  if (full) return full;
  return message.sender.username ? `@${message.sender.username}` : 'Kullanıcı';
}

/** Son görülme / okuma zamanı: bugünse saat, değilse tarih + saat. */
function stampLabel(
  value: string | null,
  formatTime: (iso: string) => string,
  formatDate: (iso: string) => string
): string {
  if (!value) return '';
  return sameDay(value, new Date().toISOString())
    ? formatTime(value)
    : `${formatDate(value)} ${formatTime(value)}`;
}

function memberRoleKey(role: RoomMember['role']): TranslationKey {
  if (role === 'owner') return 'rooms.roleOwner';
  if (role === 'admin') return 'rooms.roleAdmin';
  if (role === 'guest') return 'rooms.roleGuest';
  return 'rooms.roleMember';
}

/**
 * Yönetici susturması yalnız `mute_until` alanından okunur (`infinity` kalıcı).
 * `muted` kolonu kullanıcının kendi bildirim tercihidir; susturma göstergesi sayılmaz.
 */
function isMemberMuted(member: RoomMember): boolean {
  const until = member.muteUntil;
  if (!until) return false;
  if (until.toLowerCase().includes('infinity')) return true;
  const stamp = new Date(until).getTime();
  return Number.isFinite(stamp) && stamp > Date.now();
}

export default function RoomChatScreen() {
  return (
    <FeatureGuard feature="chat.groups" fallback="/rooms">
      <FeatureGuard feature="chat.group_screen" fallback="/rooms">
        <RoomChatScreenInner />
      </FeatureGuard>
    </FeatureGuard>
  );
}

function RoomChatScreenInner() {
  const params = useLocalSearchParams<{ id: string; code?: string }>();
  const conversationId = params.id ?? '';
  /** Davet bağlantısından gelen kod (`/rooms/<oda>?code=<kod>`); yoksa boş. */
  const inviteCode = typeof params.code === 'string' ? params.code.trim() : '';
  const router = useRouter();
  const { openFull: openVoiceRoom } = useRoomVoiceSession();
  const { t, language, formatTime, formatDate, isRTL } = useI18n();
  const { user } = useAuth();
  // Yönetici hesapta DM ekranıyla aynı şekilde ekran görüntüsü serbesttir.
  const isAdminAccount = useAdminAccount(user?.id ?? null);
  const insets = useSafeAreaInsets();
  // DM ekranıyla aynı klavye davranışı: Android 15+ edge-to-edge nedeniyle pencere
  // klavye için küçülmüyor, giriş kutusu elle kaldırılıyor.
  const androidManualLift = Platform.OS === 'android' && Number(Platform.Version) >= 35;
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    enabled: androidManualLift,
  });
  // Yazarken üst kartlar (sesli sohbet, canlı özet, öneri şeridi) geçici
  // olarak gizlenir: klavye açıkken sohbete daha fazla dikey alan kalır.
  // Bileşenler monte kalır (display: none), böylece açık/kapalı durumları ve
  // abonelikleri klavye kapanınca kaybolmaz.
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  // Grup müziği paneli açıkken klavye açılsa bile onu barındıran üst kartlar
  // gizlenmemelidir: display:none olan kapsayıcı içindeki Modal kapanıp
  // açılıyor, arama alanına odaklanınca kart titriyordu.
  const [musicSheetOpen, setMusicSheetOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardOpen(true)
    );
    const hide = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardOpen(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const viewerId = user?.id ?? null;
  useScreenProtection(`room:${conversationId || 'unknown'}`, !isAdminAccount, {
    surface: 'chat',
    entityType: 'conversation',
    entityId: conversationId || null,
    targetUserId: null,
    targetUsername: null,
  });
  // Kullanıcının grup sohbetlerindeki kendi baloncuk rengi; hesap başına
  // saklanır ve elle değiştirilene kadar tüm gruplarda aynı renk korunur.
  const {
    colorKey: myBubbleColorKey,
    colorHex: myBubbleColorHex,
    setColorKey: setMyBubbleColorKey,
  } = usePersonalBubbleColor(viewerId);
  // DM ekranıyla aynı özellik anahtarları: medya kapalıysa “+” hiç çizilmez.
  const mediaOn = useFeature('chat.media');
  const stickersOn = useFeature('chat.stickers');
  const deleteMessageOn = useFeature('chat.delete_message');
  const cameraPhotoOn = useFeature('chat.camera_photo');
  const cameraVideoOn = useFeature('chat.camera_video');
  // Grup sesli sohbeti: başlık altındaki katılımcı avatar şeridi + salonu.
  const roomVoiceMasterOn = useFeature('chat.room_voice');
  const roomVoiceGroupsOn = useFeature('chat.room_voice_groups');
  const roomVoiceOn = roomVoiceMasterOn && roomVoiceGroupsOn;

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [text, setText] = useState('');
  /** Metin girişindeki imleç konumu; aktif `@etiket` sorgusunu bulmak için. */
  const [caret, setCaret] = useState(0);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  // Alıntının hedefi olan balon: kaydırma sonrası kısa süre vurgulanır.
  const [flashMessageId, setFlashMessageId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>('none');
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [stickerOpen, setStickerOpen] = useState(false);
  const [stickerNotice, setStickerNotice] = useState<{
    tone: 'info' | 'success' | 'error';
    message: string;
  } | null>(null);
  const stickerNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stickerSaveBusyRef = useRef(false);
  // Uzun basma menüsündeki bağlantı eylemleri (DM sohbetiyle aynı düzen):
  // aynı adres tek satırda gösterilir, açılış uygulama içindeki sayfada olur.
  const actionLinks = useMemo(() => {
    if (!actionMessage?.body) return [];
    const seen = new Set<string>();
    return messageLinks(actionMessage.body).filter((link) => {
      if (seen.has(link.href)) return false;
      seen.add(link.href);
      return true;
    });
  }, [actionMessage]);
  const actionSticker = useMemo(() => {
    if (!actionMessage || actionMessage.deletedForAll) return null;
    return actionMessage.attachments.find((attachment) => attachment.sticker)?.sticker ?? null;
  }, [actionMessage]);
  // Uzun basma panelinden yanıt seçilince panel kapanışı bitince girişe odak
  // verilir; BottomSheet'in kapanışta klavye indirmesiyle yarışmaz.
  const replyFocusOnSheetDismissRef = useRef(false);
  const [agency, setAgency] = useState<AsAgencyStatus | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [memberTotal, setMemberTotal] = useState(0);
  const [memberQuery, setMemberQuery] = useState('');
  const [membersLoading, setMembersLoading] = useState(false);
  /** Üye satırında süren rol/susturma/çıkarma işlemi; çift dokunuşu engeller. */
  const [memberBusyId, setMemberBusyId] = useState<string | null>(null);
  /** Oda fotoğrafı yükleniyor/kaldırılıyor. */
  const [photoBusy, setPhotoBusy] = useState(false);
  /** Ayar sheet'indeki sayısal alanlar; sheet açılırken sunucu değeriyle doldurulur. */
  const [slowInput, setSlowInput] = useState('0');
  const [limitInput, setLimitInput] = useState('');
  /** Üye ekleme sheet'i: arama, seçilen rol ve satır bazlı işlem durumu. */
  const [addQuery, setAddQuery] = useState('');
  const [addRole, setAddRole] = useState<'member' | 'admin'>('member');
  const [addBusyId, setAddBusyId] = useState<string | null>(null);
  const [addNotice, setAddNotice] = useState<string | null>(null);
  const [addError, setAddError] = useState<TranslationKey | null>(null);
  /**
   * Avatar defteri. "Görenler" listesi makbuzdaki kullanıcı kimliğini
   * ad/avatare çevirmek zorunda; makbuzlar mesajla zaten geldiği için eksik
   * olan tek şey kimlik bilgisi. Onu da oda açılırken tek `group_members`
   * çağrısıyla topluyoruz.
   */
  const [people, setPeople] = useState<RoomMember[]>([]);
  /** Şu an bu odada yazmakta olan diğer üyelerin kimlikleri. */
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  // Uzun basma menüsündeki "Görenler" düğmesinin açtığı liste.
  const [readersMessage, setReadersMessage] = useState<ChatMessage | null>(null);
  const [readersRemote, setReadersRemote] = useState<{
    messageId: string;
    restricted: boolean;
    people: RoomReaderPerson[];
  } | null>(null);
  const [renameValue, setRenameValue] = useState<string | null>(null);
  const [media, setMedia] = useState<{ attachments: MessageAttachment[]; index: number } | null>(
    null
  );
  /** Tek kullanımlık medya: URL yalnızca görüntüleyici açıkken bellekte tutulur. */
  const [viewOnceMedia, setViewOnceMedia] = useState<ActiveViewOnce | null>(null);
  const viewOnceMediaRef = useRef<ActiveViewOnce | null>(null);
  /** Açma RPC'si sürerken çift dokunuşu engeller (ikinci istek already_viewed hatası verir). */
  const viewOnceOpeningRef = useRef(false);
  /** Sigo Yayıncılar: yönetici kişi kartı ve yönetici işlemleri paneli hedefi. */
  const [publisherProfileTarget, setPublisherProfileTarget] = useState<PublisherProfileTarget | null>(
    null
  );
  /** Sigo Yayıncılar: toplam şeridine dokununca açılan kazanç dağılımı paneli. */
  const [earningsOpen, setEarningsOpen] = useState(false);
  const [adminActionTarget, setAdminActionTarget] = useState<AdminProfileTarget | null>(null);
  // DM ekranındaki "en alta dön" düğmesi: ters listede offset 0 alt kenardır.
  const listRef = useRef<FlatList<Row>>(null);
  /** En güncel satır listesi: alıntı hedefine kaydırma geri çağrısını sabit tutar. */
  const rowsRef = useRef<Row[]>([]);
  const [atBottom, setAtBottom] = useState(true);
  /** Davet bağlantısıyla yeni katılınınca üye/ajans defterini tazelemek için sayaç. */
  const [inviteJoinTick, setInviteJoinTick] = useState(0);

  const mountedRef = useRef(true);
  const messagesRef = useRef<ChatMessage[]>([]);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const caretRef = useRef(0);
  /** Davet koduyla katılma denemesi yapılan `oda:kod` çifti; aynı kodla döngüye girilmez. */
  const inviteAttemptRef = useRef<string | null>(null);
  const roomTypingRef = useRef<RoomTypingSubscription | null>(null);
  const typingTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const lastTypingSentRef = useRef(0);
  const lastSendPressAtRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
      if (stickerNoticeTimerRef.current) clearTimeout(stickerNoticeTimerRef.current);
      // Görüntüleyici açıkken odadan çıkılırsa tek kullanımlık ek yine tüketilsin.
      const openViewOnce = viewOnceMediaRef.current;
      viewOnceMediaRef.current = null;
      if (openViewOnce) {
        void consumeViewOnceAttachment(openViewOnce.attachmentId).catch(() => undefined);
      }
    };
  }, []);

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

  const handleSaveSticker = useCallback(
    async (sticker: StickerSnapshot) => {
      if (stickerSaveBusyRef.current) return;
      stickerSaveBusyRef.current = true;
      showStickerNotice('info', t('stickers.savingToLibrary'));
      try {
        const result = await saveStickerToLibrary(sticker, t('stickers.savedPackTitle'));
        if (!mountedRef.current) return;
        showStickerNotice(
          'success',
          result.alreadySaved ? t('stickers.alreadyInLibrary') : t('stickers.savedToLibrary')
        );
      } catch (error) {
        if (!mountedRef.current) return;
        const message =
          error instanceof DataError ? t(error.messageKey) : t('stickers.errors.save');
        showStickerNotice('error', message);
      } finally {
        stickerSaveBusyRef.current = false;
      }
    },
    [showStickerNotice, t]
  );

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const addTranslation = useCallback((messageId: string, target: string, body: string) => {
    setMessages((prev) =>
      prev.map((message) =>
        message.id === messageId
          ? { ...message, translations: { ...message.translations, [target]: body } }
          : message
      )
    );
  }, []);

  // Oda mesajları görüntüleyenin diline otomatik çevrilir. Çeviri balonun
  // altına ayrı blok olarak eklenmez; gövde metninin yerini alır (bkz.
  // MessageBubble). Böylece geç gelen çeviri balonu büyütüp listeyi oynatmaz.
  useAutoTranslate({
    conversationId,
    messages,
    viewerId,
    language,
    addTranslation,
    initialLimit: 10,
    outgoingLimit: 0,
  });

  const loadRoom = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) setLoading(true);
      const inviteKey = inviteCode ? `${conversationId}:${inviteCode}` : '';
      let joinedByInvite = false;
      const fetchBundle = () =>
        Promise.all([
          fetchRoomInfo(conversationId),
          fetchRoomMessages(conversationId, { limit: PAGE }),
        ]);
      const joinThenFetch = async () => {
        inviteAttemptRef.current = inviteKey;
        await joinRoomByCode(inviteCode);
        joinedByInvite = true;
        return fetchBundle();
      };
      try {
        let bundle: Awaited<ReturnType<typeof fetchBundle>>;
        try {
          bundle = await fetchBundle();
          // Davet bağlantısından gelen kişi henüz üye değilse (oda bilgisi
          // null dönerse) kodla katılır. Üyede join çağrılmaz; böylece
          // mevcut üyeye yeni bir "katıldı" sistem mesajı yazılmaz.
          if (!bundle[0] && inviteKey && inviteAttemptRef.current !== inviteKey) {
            bundle = await joinThenFetch();
          }
        } catch (firstError) {
          // group_info üye olmayana not_a_member döndürür; davet kodu varsa
          // katılım denenir ve oda yeniden okunur.
          if (
            keyOfError(firstError, 'rooms.loadFailed') === 'rooms.notMember' &&
            inviteKey &&
            inviteAttemptRef.current !== inviteKey
          ) {
            bundle = await joinThenFetch();
          } else {
            throw firstError;
          }
        }
        const [info, page] = bundle;
        if (!mountedRef.current) return;
        if (!info) {
          setError('rooms.noAccessTitle');
          setMessages([]);
        } else {
          setRoom(info);
          setError(null);
          setMessages((prev) => mergeMessages(prev, page.messages));
          setHasMore(page.hasMore);
          if (joinedByInvite) setInviteJoinTick((value) => value + 1);
        }
      } catch (loadError) {
        if (!mountedRef.current) return;
        setError(keyOfError(loadError, inviteCode ? 'rooms.joinFailed' : 'rooms.loadFailed'));
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [conversationId, inviteCode]
  );

  // Liderin ajans kimliğiyle yazıp yazamayacağının dürüst durumu: sunucu karar
  // verir, istemci yalnızca çizer. Ajans odası olmayan odada RPC `allowed:false`
  // döner ve ekran normal (kişisel) sohbete düşer.
  const loadAgencyStatus = useCallback(async () => {
    try {
      const status = await fetchAsAgencyStatus(conversationId);
      if (!mountedRef.current) return;
      setAgency(status);
    } catch {
      if (mountedRef.current) setAgency(null);
    }
  }, [conversationId]);

  /**
   * Kimlik defteri (avatar + ad) tek istekte gelir. Oda 300 üyeden büyükse
   * listesi kesilir; o durumda kalan kişiler "görenler" sayfasında tek nokta ile
   * gösterilir, "Görenler" düğmesindeki sayı yine doğrudur çünkü sunucu `read_count`
   * alanını mesajla birlikte veriyor.
   */
  const loadPeople = useCallback(async () => {
    try {
      const result = await fetchRoomMembers(conversationId, { limit: 300 });
      if (!mountedRef.current) return;
      setPeople(result.members);
    } catch {
      if (mountedRef.current) setPeople([]);
    }
  }, [conversationId]);

  /**
   * İyimser balonun ajans damgası. Sunucu yanıtı gerçek damgayı (kaydedilmiş
   * ajans adı/logosu) zaten taşır; bu yalnızca gönderim anındaki boşluğu kapatır.
   */
  const agencyStamp: AgencyAuthorStamp | null = useMemo(() => {
    if (!agency?.allowed || !agency.agencyUserId) return null;
    return {
      id: agency.agencyUserId,
      name: agency.agencyName,
      slug: null,
      logoUrl: agency.agencyLogoUrl,
      username: null,
      byPerson: null,
    };
  }, [agency]);

  useEffect(() => {
    if (!conversationId) return;
    // Açılışta oda ve kuyruk sunucudan çekilir; durum yalnızca yanıt gelince değişir.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadRoom();
    void loadAgencyStatus();
    void loadPeople();
  }, [conversationId, loadRoom, loadAgencyStatus, loadPeople]);

  // Davet bağlantısıyla sonradan katılan kişide açılış istekleri üyelikten
  // önce yapılmıştı; üye ve ajans defterini katılımdan sonra bir kez tazele.
  useEffect(() => {
    if (inviteJoinTick === 0) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAgencyStatus();
    void loadPeople();
  }, [inviteJoinTick, loadAgencyStatus, loadPeople]);

  const loadMore = useCallback(async () => {
    const oldest = messagesRef.current[messagesRef.current.length - 1];
    if (!oldest || loadingMore || !hasMore) return;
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

  const markRead = useCallback(() => {
    const newest = messagesRef.current[0];
    if (!newest || newest.id.startsWith('local:')) return;
    void markMessagesRead(conversationId, newest.createdAt).catch(() => undefined);
  }, [conversationId]);

  // Ajans damgası efektin amacı değil: kuyruk bir kez boşaltılır. Durum
  // tazelemesi efektin bağımlılığını değiştirip gönderimi yeniden denemesin diye
  // güncel değer render sırasında referansa yazılır.
  const agencyStampRef = useRef<AgencyAuthorStamp | null>(null);
  useEffect(() => {
    agencyStampRef.current = agencyStamp;
  }, [agencyStamp]);

  // Kuyruk + iyimser mesajlar: ekrandan çıkıldığında bekleyen mesaj ertesi
  // açılışta yeniden denenir (DM akışıyla aynı kuyruk, konuşma bazlı).
  useEffect(() => {
    if (!conversationId || !viewerId) return;
    let cancelled = false;
    void (async () => {
      const queued = await queuedForConversation(conversationId).catch(() => [] as QueuedMessage[]);
      if (cancelled || queued.length === 0) return;
      setMessages((prev) =>
        mergeMessages(
          prev,
          queued.map((item) =>
            buildLocalMessage(item, viewerId, item.asAgency ? agencyStampRef.current : null)
          )
        )
      );
      for (const item of queued) {
        try {
          const server = await sendMessage(item);
          await removeQueuedMessage(conversationId, item.clientId);
          if (cancelled) continue;
          setMessages((prev) =>
            prev.map((message) =>
              message.clientId === item.clientId && message.id.startsWith('local:')
                ? { ...server, status: 'sent' }
                : message
            )
          );
        } catch {
          if (!cancelled) {
            setMessages((prev) =>
              prev.map((message) =>
                message.clientId === item.clientId && message.id.startsWith('local:')
                  ? { ...message, status: 'failed' }
                  : message
              )
            );
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId, viewerId]);

  const clearTypingUser = useCallback((userId: string) => {
    const timer = typingTimersRef.current.get(userId);
    if (timer) clearTimeout(timer);
    typingTimersRef.current.delete(userId);
    setTypingUsers((prev) => (prev.includes(userId) ? prev.filter((id) => id !== userId) : prev));
  }, []);

  // Grup "yazıyor…" yayını: mesaj dinleyicilerinden ayrı, deterministik konulu
  // bir broadcast kanalı kullanır; böylece odadaki her istemci aynı yayını alır.
  useEffect(() => {
    if (!conversationId || !viewerId) return undefined;
    const timers = typingTimersRef.current;
    const subscription = subscribeRoomTyping(conversationId, (userId) => {
      if (!mountedRef.current || !userId || userId === viewerId) return;
      setTypingUsers((prev) => (prev.includes(userId) ? prev : [...prev, userId]));
      const existing = timers.get(userId);
      if (existing) clearTimeout(existing);
      timers.set(
        userId,
        setTimeout(() => {
          timers.delete(userId);
          if (mountedRef.current) {
            setTypingUsers((prev) => prev.filter((id) => id !== userId));
          }
        }, 4000)
      );
    });
    roomTypingRef.current = subscription;
    return () => {
      roomTypingRef.current = null;
      subscription.unsubscribe();
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      setTypingUsers([]);
    };
  }, [conversationId, viewerId]);

  // Yeni mesajlar: payload'ı kendimiz yeniden kurmak yerine oda RPC'sinden
  // geçen sayfayı tazele. RLS'de SELECT politikası olduğu gibi durur, böylece
  // Realtime satırındaki ham alanlar hiçbir ekrana sızmaz.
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
          if (typeof sender === 'string') clearTypingUser(sender);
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
                // Sessiz: kullanıcı zaten ekranda, sonraki dokunuşta tekrar denenir.
              }
            })();
          }, 350);
        }
      )
      // UPDATE: tek kullanımlık ek tüketildiğinde mesaj/ek iki taraftan da
      // anında düşsün; düzenleme/silme gibi diğer değişiklikler de tazelensin.
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload: { new?: Record<string, unknown> }) => {
          const id = payload.new?.id;
          if (typeof id !== 'string' || !id) return;
          void fetchMessage(id)
            .then((message) => {
              if (!mountedRef.current) return;
              setMessages((prev) => {
                if (message.viewOnceConsumed) {
                  return prev.filter(
                    (entry) =>
                      entry.id !== message.id && entry.clientId !== message.clientId
                  );
                }
                const incoming = {
                  ...message,
                  status: resolveStatus(message, viewerId),
                };
                const index = prev.findIndex(
                  (entry) =>
                    entry.id === message.id ||
                    (entry.id.startsWith('local:') &&
                      entry.clientId === message.clientId)
                );
                if (index < 0) return mergeMessages(prev, [incoming]);
                const next = [...prev];
                next[index] = incoming;
                return sortByNewest(next);
              });
            })
            .catch(() => {
              if (!mountedRef.current) return;
              if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
              refreshTimerRef.current = setTimeout(() => {
                refreshTimerRef.current = null;
                void (async () => {
                  try {
                    const page = await fetchRoomMessages(conversationId, {
                      limit: PAGE,
                      viewerId,
                    });
                    if (!mountedRef.current) return;
                    setMessages((prev) => mergeMessages(prev, page.messages));
                  } catch {
                    // Sessiz: sonraki realtime/yenileme tetikleyicisi dener.
                  }
                })();
              }, 350);
            });
        }
      )
      // Okundu/bildirildi makbuzları: odada biri mesajı görünce yazarın
      // ekranında "Görenler" listesi ANINDA belirsin. Sunucu `read_count` alanını
      // ayrıca günceller ama makbuz olayı ondan önce gelir ve avatarlar
      // yerel makbuzlardan çizilir.
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'message_receipts' },
        (payload: { new?: Record<string, unknown> }) => {
          const row = payload.new as
            | {
                message_id?: string;
                user_id?: string;
                delivered_at?: string | null;
                read_at?: string | null;
              }
            | undefined;
          if (!row?.message_id || !row.user_id || !mountedRef.current) return;
          setMessages((prev) => {
            let changed = false;
            const next = prev.map((message) => {
              if (message.id !== row.message_id) return message;
              const receipts = message.receipts.filter(
                (receipt) => receipt.userId !== row.user_id
              );
              receipts.push({
                userId: row.user_id as string,
                deliveredAt: row.delivered_at ?? null,
                readAt: row.read_at ?? null,
              });
              changed = true;
              const updated = { ...message, receipts };
              return { ...updated, status: resolveStatus(updated, viewerId) };
            });
            return changed ? next : prev;
          });
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [clearTypingUser, conversationId, markRead, viewerId]);

  useEffect(() => {
    if (!loading && !error) markRead();
  }, [error, loading, markRead, messages.length]);

  const roomPolicy = room?.room;
  /**
   * Grup içi @etiketleme: öneriler odanın aktif üyelerinden yerel olarak
   * süzülür; yazdıkça liste daralır. Kendimiz, ayrılmış ve çıkarılmış üyeler
   * önerilmez. Tekli (DM) ekranında bu akış hiç kurulmaz.
   */
  const mentionCandidates = useMemo<MentionCandidate[]>(
    () =>
      people
        .filter(
          (person) =>
            !person.leftAt &&
            !person.bannedAt &&
            !person.isMe &&
            person.userId !== viewerId &&
            Boolean(person.username)
        )
        .map((person) => ({
          id: person.userId,
          username: person.username,
          displayName:
            [person.firstName, person.lastName].filter(Boolean).join(' ').trim() || null,
          avatarUrl: person.avatarUrl,
        })),
    [people, viewerId]
  );
  const activeMention = useMemo(() => findActiveMention(text, caret), [text, caret]);
  const mentionMatches = useMemo(
    () =>
      activeMention ? filterMentionCandidates(mentionCandidates, activeMention.query, 6) : [],
    [activeMention, mentionCandidates]
  );
  const canModerate = roomPolicy?.role === 'owner' || roomPolicy?.role === 'admin';
  const isOwner = (roomPolicy?.myRank ?? 0) >= 4;
  const onlineCount = useMemo(
    () => members.filter((member) => !member.bannedAt && member.online).length,
    [members]
  );
  /** Paylaşılabilir davet bağlantısı; davet kodu yalnız yöneticilere gelir. */
  const inviteLink =
    roomPolicy?.inviteCode && conversationId
      ? groupInviteLink(conversationId, roomPolicy.inviteCode)
      : null;
  const addSearch = useRoomUserSearch(conversationId, addQuery, sheet === 'add' && canModerate);

  // Sigo Yayıncılar: yönetici için üyelerin canlı özeti (kazanç, süre, aktif
  // çağrı, cihaz). Normal kullanıcıda ve diğer odalarda hiç istek atılmaz.
  const isPublishersRoom = roomPolicy?.settings.systemRoom === 'publishers';
  const adminMe = useAdminProfileMe(isPublishersRoom && viewerId ? viewerId : null);
  const publishers = usePublishersAdmin(conversationId, adminMe, isPublishersRoom);
  // Üst kartların (sesli sohbet, canlı özet, öneriler) görünürlüğü hesap başına
  // kalıcıdır; kullanıcı istediği zaman başlıktaki göz düğmesiyle açıp kapatır.
  const topCards = useRoomTopCardsPref(viewerId);
  const topCardsVisible = topCards.visible !== false;
  const hasTopCards = Boolean(
    (roomVoiceOn &&
      conversationId &&
      !roomPolicy?.archived &&
      !roomPolicy?.left &&
      !roomPolicy?.banned) ||
      publishers.active ||
      (isPublishersRoom && viewerId)
  );
  const canAdminChats = Boolean(
    adminMe && (adminMe.role === 'super_admin' || adminMe.permissions.includes('chats.view'))
  );
  // Sigo Yayıncılar erkek yükleyen avatar şeridi: platform yöneticisi ya da
  // oda moderatörü/sahibi kişileri gizleyebilir ve şeridin tamamını kapatabilir.
  const canManagePublisherSuggestions = Boolean(
    canModerate ||
      (adminMe &&
        (adminMe.role === 'super_admin' ||
          adminMe.permissions.includes('publishers.view') ||
          adminMe.permissions.includes('chats.view')))
  );
  // Yeni mesaj geldikçe üyelerin bugünkü kazancı/aktif çağrısı tazelenir.
  const newestMessageId = messages[0]?.id ?? null;
  const refreshPublishers = publishers.refresh;
  useEffect(() => {
    if (!publishers.active || !newestMessageId) return;
    refreshPublishers();
  }, [newestMessageId, publishers.active, refreshPublishers]);

  const closed = Boolean(
    roomPolicy && (roomPolicy.banned || roomPolicy.left || roomPolicy.archived || !roomPolicy.canSend)
  );

  /** DeepSeek grup asistanının sohbet bağlamı: oda bilgisi + yönetici notu. */
  const aiReplyContext = useMemo(() => {
    if (!roomPolicy) return undefined;
    return [
      `Grup adı: ${roomPolicy.title}`,
      `Sohbet kimliği: ${roomPolicy.conversationId}`,
      `Üye sayısı: ${roomPolicy.memberCount}`,
      roomPolicy.agencyName ? `Bağlı ajans: ${roomPolicy.agencyName}` : null,
      'Yönetici sorularını ve yanıtlarını bu grup sohbetinin içinden yazıyor.',
    ]
      .filter((part): part is string => Boolean(part))
      .join(' · ');
  }, [roomPolicy]);

  const banner: { tone: 'info' | 'error'; message: string } | null = useMemo(() => {
    if (!roomPolicy) return null;
    if (roomPolicy.banned) return { tone: 'error', message: t('rooms.bannedBanner') };
    if (roomPolicy.left) return { tone: 'info', message: t('rooms.leftBanner') };
    if (roomPolicy.archived) return { tone: 'info', message: t('rooms.archivedBanner') };
    if (roomPolicy.muted && roomPolicy.muteUntil) {
      return { tone: 'info', message: t('rooms.mutedBanner', { time: formatTime(roomPolicy.muteUntil) }) };
    }
    if (!roomPolicy.canSend) return { tone: 'info', message: t('rooms.readOnlyBanner') };
    if (roomPolicy.slowModeSeconds > 0) {
      return { tone: 'info', message: t('rooms.slowModeHint', { seconds: roomPolicy.slowModeSeconds }) };
    }
    return null;
  }, [formatTime, roomPolicy, t]);

  /**
   * Metin gönderiminin tek yolu. Liderin yazısı varsayılan olarak ajans adına
   * gider (`agency_room_post_gate` izin veriyorsa); uzun basmadaki kaçış yolu
   * `asAgency = false` ile aynı akışı kişisel kimliğe çevirir. Kuyruğa da
   * bayrakla girer, böylece çevrimdışı yeniden denemede kimlik kaybolmaz.
   */
  async function deliverText(body: string, clientId: string, asAgency: boolean) {
    const item: QueuedMessage = {
      conversationId,
      clientId,
      body,
      kind: 'text',
      replyToId: replyTo?.id ?? null,
      asAgency: asAgency || undefined,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    setMessages((prev) =>
      mergeMessages(prev, [buildLocalMessage(item, viewerId ?? '', asAgency ? agencyStamp : null)])
    );
    setReplyTo(null);
    // Gönderilen balon her zaman görünür kalsın: ters listede offset 0 alt kenardır.
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    await enqueueMessage(item).catch(() => undefined);
    try {
      const server = await sendMessage(item);
      await removeQueuedMessage(conversationId, clientId);
      if (!mountedRef.current) return;
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...server, status: 'sent' }
            : message
        )
      );
      markRead();
      if (asAgency) {
        void loadAgencyStatus();
        void loadRoom({ silent: true });
      }
    } catch (sendError) {
      if (!mountedRef.current) return;
      const key = keyOfError(sendError, 'messages.sendFailed');
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...message, status: 'failed', errorKey: key }
            : message
        )
      );
      Alert.alert(t('messages.errorTitle'), t(key));
      // Ajans yolu reddedildiyse anahtarın gerçek durumu yeniden okunur; liderlik
      // yitirilmişse bir sonraki yazı kendiliğinden kişisel hale geçer.
      if (asAgency) void loadAgencyStatus();
    }
  }

  /**
   * Oda medyası her zaman kişinin kendi hesabından paylaşılır: ajans kimliği
   * yalnız metindedir. Hata yukarı fırlatılır ki şerit “başarısız” gösterip
   * yeniden deneme sunabilsin.
   */
  async function deliverMediaGroup(group: ChatMediaGroupDestination) {
    if (!viewerId) throw new Error('missing_viewer');
    const clientId = newClientId();
    const item: QueuedMessage = {
      conversationId,
      clientId,
      body: group.body,
      kind: group.kind,
      replyToId: group.replyToId ?? null,
      // Medya zaten yüklenmiş; kuyruk kaydı aynı ekleri taşır ki ekran
      // yenilenirse balon boş kalmasın.
      attachments: group.attachments.map((entry) => ({
        kind: entry.kind,
        url: entry.url,
        storageKey: entry.storageKey,
        fileName: entry.fileName,
        contentType: entry.contentType,
        sizeBytes: entry.sizeBytes ?? undefined,
        durationMs: entry.durationMs,
        width: entry.width,
        height: entry.height,
        viewOnce: entry.viewOnce || undefined,
        preview: entry.preview,
      })),
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    setMessages((prev) => mergeMessages(prev, [buildLocalMessage(item, viewerId)]));
    await enqueueMessage(item).catch(() => undefined);
    try {
      const server = await sendMessage(item);
      await removeQueuedMessage(conversationId, clientId);
      if (mountedRef.current) {
        setMessages((prev) =>
          prev.map((message) =>
            message.clientId === clientId && message.id.startsWith('local:')
              ? { ...server, status: 'sent' }
              : message
          )
        );
        markRead();
      }
    } catch (sendError) {
      if (mountedRef.current) {
        const key = keyOfError(sendError, 'messages.sendFailed');
        setMessages((prev) =>
          prev.map((message) =>
            message.clientId === clientId && message.id.startsWith('local:')
              ? { ...message, status: 'failed', errorKey: key }
              : message
          )
        );
      }
      throw sendError;
    }
  }

  /**
   * Yüklenmiş tek eki (sesli mesaj veya PDF) odaya yazar. Hata balonu
   * "başarısız" durumuna alır ve kullanıcıya bildirir; yükleme zaten bittiği
   * için gönderim hatası yeniden denenebilir bir mesaj satırı bırakır.
   */
  async function deliverAttachment(destination: ChatAttachmentDestination) {
    if (!viewerId) throw new Error('missing_viewer');
    const clientId = newClientId();
    const attachment = {
      kind: destination.kind,
      url: destination.url,
      storageKey: destination.storageKey,
      fileName: destination.fileName,
      contentType: destination.contentType,
      sizeBytes: destination.sizeBytes ?? undefined,
      durationMs: destination.durationMs,
    };
    const item: QueuedMessage = {
      conversationId,
      clientId,
      body: null,
      kind: destination.kind,
      replyToId: replyTo?.id ?? null,
      attachment,
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    setMessages((prev) => mergeMessages(prev, [buildLocalMessage(item, viewerId)]));
    setReplyTo(null);
    await enqueueMessage(item).catch(() => undefined);
    try {
      const server = await sendMessage(item);
      await removeQueuedMessage(conversationId, clientId);
      if (!mountedRef.current) return;
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...server, status: 'sent' }
            : message
        )
      );
      markRead();
    } catch (sendError) {
      if (!mountedRef.current) return;
      const key = keyOfError(sendError, 'messages.sendFailed');
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...message, status: 'failed', errorKey: key }
            : message
        )
      );
      Alert.alert(t('messages.errorTitle'), t(key));
    }
  }

  /**
   * Çıkartma (caps) gönderimi: görsel R2'de zaten bir kez yüklenmiş nesnedir,
   * mesaj yalnızca `send_sticker_message` ile bu nesneye başvurur. Oda medyası
   * gibi kişinin kendi hesabından gider; hata balonu yeniden denenebilir kalır.
   */
  async function deliverSticker(sticker: Sticker) {
    if (!viewerId) return;
    const clientId = newClientId();
    const item: QueuedMessage = {
      conversationId,
      clientId,
      body: null,
      kind: 'image',
      replyToId: replyTo?.id ?? null,
      attachment: stickerOutgoingAttachment(sticker),
      createdAt: new Date().toISOString(),
      attempts: 0,
    };
    setMessages((prev) => mergeMessages(prev, [buildLocalMessage(item, viewerId)]));
    setReplyTo(null);
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    await enqueueMessage(item).catch(() => undefined);
    try {
      const server = await sendMessage(item);
      await removeQueuedMessage(conversationId, clientId);
      if (!mountedRef.current) return;
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...server, status: 'sent' }
            : message
        )
      );
      markRead();
    } catch (sendError) {
      if (!mountedRef.current) return;
      const key = keyOfError(sendError, 'messages.sendFailed');
      setMessages((prev) =>
        prev.map((message) =>
          message.clientId === clientId && message.id.startsWith('local:')
            ? { ...message, status: 'failed', errorKey: key }
            : message
        )
      );
      Alert.alert(t('messages.errorTitle'), t(key));
    }
  }

  // Fotoğraf/video seçimi DM ile aynı paylaşılan akıştır (`useChatMediaComposer`).
  const composer = useChatMediaComposer(async (group) => {
    await deliverMediaGroup(group);
  });
  const mediaComposerOn = mediaOn && roomPolicy?.settings.allowMedia !== false;
  const stickersRoomOn = stickersOn && mediaComposerOn && !closed;
  // Sesli mesaj ve PDF gönderimi: yükleme Worker'a gider, mesaj yukarıdaki
  // tek-ek yoluyla yazılır. İkisi de medya iznine tabidir.
  const voiceSender = useVoiceMessageSender(deliverAttachment);
  const pdfSender = usePdfSender(deliverAttachment);
  const voiceOn = mediaComposerOn && voiceSender.available && !closed;
  const attachmentBusy = voiceSender.uploading || pdfSender.busy;

  /** Metin değişiminde imleci günceller; `@etiket` önerileri doğru yerde kalsın. */
  function handleTextChange(next: string) {
    const nextCaret = caretAfterEdit(text, next, caretRef.current);
    setText(next);
    caretRef.current = nextCaret;
    setCaret(nextCaret);
    // Yazarken odadaki diğer üyelere "yazıyor…" sinyali gönder (2,2 sn'de bir).
    if (!closed && viewerId && next.trim().length > 0) {
      const now = Date.now();
      if (now - lastTypingSentRef.current >= 2200) {
        lastTypingSentRef.current = now;
        roomTypingRef.current?.sendTyping(viewerId);
      }
    }
  }

  /** Öneriden kişi seçilince aktif `@sorgu`yu `@kullanici ` ile değiştirir. */
  function insertMention(candidate: MentionCandidate) {
    if (!activeMention) return;
    const next = applyMention(text, activeMention, candidate.username);
    setText(next.text);
    caretRef.current = next.caret;
    setCaret(next.caret);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelection(next.caret, next.caret);
    });
  }

  /**
   * Metni girişten bağımsız yollar: liderin yazısı varsayılan olarak ajans
   * adına gider (`agency_room_post_gate` izin veriyorsa); `asSelf` kaçış yolu
   * aynı akışı kişisel kimliğe çevirir. AI asistanının onaylı mesajı da buradan
   * gider; kuyruğa bayrakla girer, böylece çevrimdışı yeniden denemede kimlik
   * kaybolmaz.
   */
  function sendTextBody(bodyRaw: string, options: { asSelf?: boolean } = {}) {
    const body = bodyRaw.trim();
    if (!body || !viewerId || closed) return;
    const clientId = newClientId();
    const asAgency = !options.asSelf && Boolean(agencyStamp);
    // Ağ beklemeden iyimser balon anında düşer; ardışık mesajlar birbirini kilitlemez.
    void deliverText(body, clientId, asAgency);
  }

  /** Asistan önerisini giriş kutusuna koyar; yönetici düzenleyip kendisi yollar. */
  function applyAiReplyText(value: string) {
    setText(value);
    caretRef.current = value.length;
    setCaret(value.length);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelection(value.length, value.length);
    });
  }

  /** Asistan önerisi onaylandıktan sonra girişi temizleyip doğrudan yollar. */
  function sendAiReplyText(value: string) {
    setText('');
    caretRef.current = 0;
    setCaret(0);
    sendTextBody(value);
  }

  async function submit(options: { asSelf?: boolean } = {}) {
    // Girişin üstündeki önizleme şeridinde bekleyen medya varsa gönder düğmesi
    // onları yollar (oda medyası her zaman kişinin kendi hesabından gider).
    if (composer.composerAssets.length > 0) {
      if (!viewerId || closed) return;
      const mediaReplyId = replyTo?.id ?? null;
      setReplyTo(null);
      composer.handleComposerSend(composer.composerAssets, mediaReplyId);
      return;
    }
    const body = text.trim();
    if (!body || !viewerId || closed) return;
    setText('');
    caretRef.current = 0;
    setCaret(0);
    sendTextBody(body, options);
  }

  /** Önizleme ekranındaki gönder düğmesi: bekleyen medyayı doğrudan yollar. */
  function handlePreviewMediaSend() {
    if (composer.composerAssets.length === 0 || !viewerId || closed) return;
    const mediaReplyId = replyTo?.id ?? null;
    setReplyTo(null);
    composer.handleComposerSend(composer.composerAssets, mediaReplyId);
  }

  /** Gönderme düğmesine uzun basma: kimliği seçtirten kaçış yolu. */
  function askIdentity() {
    if (!text.trim() || closed) return;
    if (!agencyStamp) {
      // Tek kimlik var: sorulacak bir şey yok, kural yine de gösterilir.
      Alert.alert(t('rooms.asAgency'), t('rooms.asAgencyHint'));
      return;
    }
    setSheet('identity');
  }

  const retry = useCallback(
    async (message: ChatMessage) => {
    if (!viewerId) return;
    const item: QueuedMessage = {
      conversationId,
      clientId: message.clientId,
      body: message.body,
      kind: message.kind,
      // Medya yeniden denendiğinde ekler kaybolmasın: balondaki URL'ler zaten
      // yüklenmiş, yalnızca mesaj satırı açılıyor.
      attachments: message.attachments.map((entry) => ({
        kind: entry.kind,
        url: entry.url,
        fileName: entry.fileName ?? undefined,
        contentType: entry.contentType ?? undefined,
        sizeBytes: entry.sizeBytes ?? undefined,
        durationMs: entry.durationMs ?? undefined,
        width: entry.width ?? undefined,
        height: entry.height ?? undefined,
        metadata: entry.metadata ?? undefined,
        stickerId: entry.sticker?.id,
        sticker: entry.sticker ?? undefined,
        viewOnce: entry.viewOnce || undefined,
        preview: entry.preview ?? undefined,
      })),
      replyToId: message.replyToId,
      // Balonda ajans damgası varsa yeniden deneme de aynı kimlikle gider.
      asAgency: message.asAgency ? true : undefined,
      createdAt: message.createdAt,
      attempts: 1,
    };
    setMessages((prev) =>
      prev.map((entry) =>
        entry.clientId === message.clientId ? { ...entry, status: 'sending', errorKey: undefined } : entry
      )
    );
    try {
      const server = await sendMessage(item);
      await removeQueuedMessage(conversationId, message.clientId);
      setMessages((prev) =>
        prev.map((entry) => (entry.clientId === message.clientId ? { ...server, status: 'sent' } : entry))
      );
    } catch (sendError) {
      const key = keyOfError(sendError, 'messages.sendFailed');
      setMessages((prev) =>
        prev.map((entry) =>
          entry.clientId === message.clientId ? { ...entry, status: 'failed', errorKey: key } : entry
        )
      );
    }
  },
    [conversationId, viewerId]
  );

  /**
   * Tek kullanımlık ek: sunucu URL'yi yalnızca bu ilk açışta döndürür.
   * Yerel mesajdaki ek "görüldü" işaretlenir ve içerik görüntüleyicide açılır;
   * URL durumda tutulmadığı için kapatınca yeniden açılamaz.
   */
  const handleOpenViewOnce = useCallback(
    async (message: ChatMessage, attachment: MessageAttachment) => {
      const markViewed = () => {
        setMessages((prev) =>
          prev.map((entry) =>
            entry.id !== message.id
              ? entry
              : {
                  ...entry,
                  attachments: entry.attachments.map((item) =>
                    item.id === attachment.id ? { ...item, url: '', viewed: true } : item
                  ),
                }
          )
        );
      };
      if (viewOnceOpeningRef.current) return;
      viewOnceOpeningRef.current = true;
      try {
        const opened = await openViewOnceAttachment(attachment.id);
        markViewed();
        const active: ActiveViewOnce = {
          kind: opened.kind === 'video' ? 'video' : 'image',
          url: opened.url,
          messageId: message.id,
          attachmentId: attachment.id,
        };
        viewOnceMediaRef.current = active;
        setViewOnceMedia(active);
      } catch (openError) {
        const key = keyOfError(openError, 'messages.viewOnceOpenFailed');
        if (key === 'messages.viewOnceAlreadyOpened') markViewed();
        Alert.alert(t('messages.errorTitle'), t(key));
      } finally {
        viewOnceOpeningRef.current = false;
      }
    },
    [t]
  );

  /**
   * Alıcı görüntüleyiciyi kapatınca ek sunucuda tüketilir, yerel balondan
   * hemen düşürülür ve realtime UPDATE ile diğer üyelerden de kaldırılır.
   */
  const handleCloseViewOnce = useCallback(() => {
    const current = viewOnceMediaRef.current;
    viewOnceMediaRef.current = null;
    setViewOnceMedia(null);
    if (!current) return;
    setMessages((prev) =>
      removeViewOnceAttachment(prev, current.messageId, current.attachmentId)
    );
    void consumeViewOnceAttachment(current.attachmentId).catch(() => undefined);
  }, []);

  async function openMembers() {
    setSheet('members');
    setMembersLoading(true);
    try {
      const result = await fetchRoomMembers(conversationId, { q: memberQuery, limit: 100 });
      setMembers(result.members);
      setMemberTotal(result.total);
    } catch {
      setMembers([]);
      setMemberTotal(roomPolicy?.memberCount ?? 0);
    } finally {
      setMembersLoading(false);
    }
  }

  async function chooseNotifMode(next: RoomNotifMode) {
    try {
      await setRoomNotifMode(conversationId, next);
      setRoom((prev) =>
        prev ? { ...prev, room: { ...prev.room, notifMode: next } } : prev
      );
      Alert.alert(t('rooms.notifTitle'), t('rooms.notifUpdated'));
    } catch (modeError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(modeError, 'rooms.settingsFailed')));
    }
  }

  async function handleLeave() {
    // Sistem odası: ayrılığın bedeli farklı — katılım ancak yayıncılığın
    // yeniden onaylanmasıyla geri gelir, bunu onay penceresinde açıkça söyle.
    const publishersRoom = roomPolicy?.settings.systemRoom === 'publishers';
    Alert.alert(
      publishersRoom ? t('rooms.leavePublishersRoom') : t('rooms.leaveConfirmTitle'),
      publishersRoom ? t('rooms.leavePublishersRoomBody') : t('rooms.leaveConfirmBody'),
      [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.leaveRoom'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await leaveRoom(conversationId);
              router.replace('/rooms');
            } catch (leaveError) {
              Alert.alert(t('messages.errorTitle'), t(keyOfError(leaveError, 'rooms.leaveFailed')));
            }
          })();
        },
      },
    ]);
  }

  /**
   * "Sohbeti temizle": geçmiş yalnız bu kullanıcının görünümünden silinir.
   * Sunucu eski mesajları `message_deletions` defterine yazar; oda listede
   * kalır, üyelik ve diğer üyelerin geçmişi değişmez.
   */
  function handleClearHistory() {
    Alert.alert(t('rooms.clearHistoryTitle'), t('rooms.clearHistoryBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.clearHistory'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await clearRoomHistory(conversationId);
              setSheet('none');
              setMessages([]);
              setHasMore(false);
              Alert.alert(t('rooms.clearHistoryDone'));
            } catch (clearError) {
              Alert.alert(t('messages.errorTitle'), t(keyOfError(clearError, 'rooms.clearHistoryFailed')));
            }
          })();
        },
      },
    ]);
  }

  async function commitRename() {
    const next = (renameValue ?? '').trim();
    setRenameValue(null);
    if (!next || next === roomPolicy?.title) return;
    try {
      const updated = await renameRoom(conversationId, next);
      if (updated) setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, ...updated } } : prev));
      else void loadRoom({ silent: true });
    } catch (renameError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(renameError, 'rooms.settingsFailed')));
    }
  }

  /** Davet kodu yoksa üretir; kodu döndürür (hata halinde null). */
  async function ensureInviteCode(): Promise<string | null> {
    if (roomPolicy?.inviteCode) return roomPolicy.inviteCode;
    try {
      const fresh = await resetRoomInvite(conversationId);
      if (!fresh.code) return null;
      setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, inviteCode: fresh.code } } : prev));
      return fresh.code;
    } catch (inviteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(inviteError, 'rooms.inviteFailed')));
      return null;
    }
  }

  async function commitInvite() {
    const code = roomPolicy?.inviteCode;
    if (code) {
      await Clipboard.setStringAsync(code);
      Alert.alert(t('rooms.inviteCodeLabel'), t('rooms.inviteCopied'));
      return;
    }
    const fresh = await ensureInviteCode();
    if (!fresh) return;
    await Clipboard.setStringAsync(fresh);
    Alert.alert(t('rooms.inviteCodeLabel'), t('rooms.inviteCopied'));
  }

  /** Davet bağlantısını panoya kopyalar; kod yoksa önce üretir. */
  async function handleCopyInviteLink() {
    const code = await ensureInviteCode();
    if (!code) return;
    await Clipboard.setStringAsync(groupInviteLink(conversationId, code));
    Alert.alert(t('rooms.inviteLinkTitle'), t('rooms.inviteLinkCopied'));
  }

  /** Davet bağlantısını sistem paylaşım sayfasıyla paylaşır. */
  async function handleShareInviteLink() {
    const code = await ensureInviteCode();
    if (!code) return;
    const link = groupInviteLink(conversationId, code);
    const title = roomPolicy?.title || t('rooms.title');
    try {
      await Share.share({
        title: t('rooms.inviteLinkTitle'),
        message: t('rooms.inviteLinkShareMessage', { title, link }),
      });
    } catch (shareError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(shareError, 'rooms.inviteShareFailed')));
    }
  }

  async function rotateInviteCode() {
    try {
      const fresh = await resetRoomInvite(conversationId);
      if (!fresh.code) return;
      setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, inviteCode: fresh.code } } : prev));
      Alert.alert(t('rooms.inviteLinkTitle'), t('rooms.inviteLinkResetDone'));
    } catch (inviteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(inviteError, 'rooms.inviteFailed')));
    }
  }

  /** Eski bağlantıyı geçersiz kılacağı için yöneticiden onay ister. */
  function handleResetInviteLink() {
    if (!roomPolicy?.inviteCode) {
      void rotateInviteCode();
      return;
    }
    Alert.alert(t('rooms.inviteLinkResetTitle'), t('rooms.inviteLinkResetBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.inviteLinkReset'),
        style: 'destructive',
        onPress: () => void rotateInviteCode(),
      },
    ]);
  }

  function openSettings() {
    setRenameValue(null);
    setSlowInput(String(roomPolicy?.settings.slowModeSeconds ?? roomPolicy?.slowModeSeconds ?? 0));
    setLimitInput(String(roomPolicy?.memberLimit ?? 0));
    setSheet('settings');
  }

  async function refreshRoomAndMembers() {
    try {
      const [info, result] = await Promise.all([
        fetchRoomInfo(conversationId),
        fetchRoomMembers(conversationId, { q: memberQuery, limit: 100 }),
      ]);
      if (!mountedRef.current) return;
      if (info) setRoom(info);
      setMembers(result.members);
      setMemberTotal(result.total);
    } catch {
      // Liste zaten ekranda; tazeleme başarısızsa bir sonraki açılışta düzelir.
    }
  }

  async function handleRoomPhotoChange() {
    if (!user || photoBusy || !roomPolicy) return;
    setPhotoBusy(true);
    try {
      const picked = await pickAvatar();
      if (picked.status === 'cancelled') return;
      const uploaded = await uploadMedia(picked.file, `avatars/${user.id}`);
      const updated = await renameRoom(conversationId, roomPolicy.title, uploaded.url);
      if (updated) setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, ...updated } } : prev));
      else void loadRoom({ silent: true });
    } catch (photoError) {
      Alert.alert(t('messages.errorTitle'), t(pickErrorKey(photoError)));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleRoomPhotoRemove() {
    if (photoBusy || !roomPolicy?.avatarUrl) return;
    setPhotoBusy(true);
    try {
      const updated = await renameRoom(conversationId, roomPolicy.title, '');
      if (updated) setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, ...updated } } : prev));
      else void loadRoom({ silent: true });
    } catch (photoError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(photoError, 'rooms.settingsFailed')));
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleSettingsPatch(patch: RoomSettingsPatch) {
    try {
      const updated = await updateRoomSettings(conversationId, patch);
      if (updated) setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, ...updated } } : prev));
      else void loadRoom({ silent: true });
      return updated;
    } catch (settingsError) {
      Alert.alert(
        t('messages.errorTitle'),
        t(keyOfError(settingsError, 'rooms.settingsFailed'))
      );
      return null;
    }
  }

  function applySlowMode() {
    const parsed = Number.parseInt(slowInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 3600) {
      Alert.alert(t('messages.errorTitle'), t('rooms.settingsFailed'));
      return;
    }
    setSlowInput(String(parsed));
    void handleSettingsPatch({ slowModeSeconds: parsed });
  }

  function applyMemberLimit() {
    const parsed = Number.parseInt(limitInput.trim(), 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 5000) {
      Alert.alert(t('messages.errorTitle'), t('rooms.settingsFailed'));
      return;
    }
    setLimitInput(String(parsed));
    void handleSettingsPatch({ memberLimit: parsed });
  }

  async function handleSetMemberRole(member: RoomMember, next: 'admin' | 'member') {
    if (memberBusyId || member.userId === viewerId) return;
    setMemberBusyId(member.userId);
    try {
      await setRoomMemberRole(conversationId, member.userId, next);
      await refreshRoomAndMembers();
      Alert.alert(
        t('rooms.memberRole'),
        t('rooms.roleUpdated', {
          name: memberDisplayName(member),
          role: t(next === 'admin' ? 'rooms.roleAdmin' : 'rooms.roleMember'),
        })
      );
    } catch (roleError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(roleError, 'rooms.roleFailed')));
    } finally {
      setMemberBusyId(null);
    }
  }

  /** Sahiplik devri: yalnız mevcut sahip yapabilir; eski sahip moderatör olur. */
  function handleTransferOwner(member: RoomMember) {
    if (memberBusyId || member.userId === viewerId) return;
    const name = memberDisplayName(member);
    Alert.alert(t('rooms.transferOwnerTitle', { name }), t('rooms.transferOwnerBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.transferOwner'),
        onPress: () => {
          void (async () => {
            setMemberBusyId(member.userId);
            try {
              await setRoomMemberRole(conversationId, member.userId, 'owner');
              await refreshRoomAndMembers();
              Alert.alert(
                t('rooms.memberRole'),
                t('rooms.roleUpdated', { name, role: t('rooms.roleOwner') })
              );
            } catch (roleError) {
              Alert.alert(t('messages.errorTitle'), t(keyOfError(roleError, 'rooms.roleFailed')));
            } finally {
              setMemberBusyId(null);
            }
          })();
        },
      },
    ]);
  }

  function handleRemoveMember(member: RoomMember) {
    if (memberBusyId || member.userId === viewerId) return;
    const name = memberDisplayName(member);
    Alert.alert(t('rooms.removeConfirmTitle', { name }), t('rooms.removeConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('rooms.removeMember'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setMemberBusyId(member.userId);
            try {
              await removeRoomMember(conversationId, member.userId, false);
              await refreshRoomAndMembers();
              Alert.alert(t('rooms.removeMember'), t('rooms.removed'));
            } catch (removeError) {
              Alert.alert(
                t('messages.errorTitle'),
                t(keyOfError(removeError, 'rooms.removeFailed'))
              );
            } finally {
              setMemberBusyId(null);
            }
          })();
        },
      },
    ]);
  }

  async function handleUnbanMember(member: RoomMember) {
    if (memberBusyId) return;
    setMemberBusyId(member.userId);
    try {
      await unbanRoomMember(conversationId, member.userId);
      await refreshRoomAndMembers();
    } catch (unbanError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(unbanError, 'rooms.removeFailed')));
    } finally {
      setMemberBusyId(null);
    }
  }

  async function handleToggleMute(member: RoomMember) {
    if (memberBusyId || member.userId === viewerId) return;
    const muted = isMemberMuted(member);
    setMemberBusyId(member.userId);
    try {
      if (muted) {
        await muteRoomMember(conversationId, {
          userId: member.userId,
          until: null,
          forever: false,
        });
      } else {
        await muteRoomMember(conversationId, { userId: member.userId, forever: true });
      }
      await refreshRoomAndMembers();
    } catch (muteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(muteError, 'rooms.muteFailed')));
    } finally {
      setMemberBusyId(null);
    }
  }

  function openAddMembers() {
    setAddQuery('');
    setAddRole('member');
    setAddNotice(null);
    setAddError(null);
    setSheet('add');
  }

  async function handleAddMember(candidate: RoomSearchUser) {
    if (addBusyId) return;
    setAddNotice(null);
    setAddError(null);
    setAddBusyId(candidate.id);
    try {
      const result = await addRoomMembers(conversationId, [candidate.id], addRole);
      const state = result[0]?.state ?? 'skipped';
      if (state === 'added' || state === 'revived' || state === 'promoted' || state === 'existing') {
        setAddNotice(t('rooms.memberAdded', { name: memberDisplayName(candidate) }));
        await refreshRoomAndMembers();
        addSearch.reload();
      } else if (state === 'gender_blocked') {
        // Sigo Yayıncılar: erkek hesap yalnızca "Moderatör" rolüyle eklenebilir.
        setAddError('rooms.addGenderBlocked');
      } else {
        setAddError('rooms.addFailed');
      }
    } catch (addErr) {
      setAddError(keyOfError(addErr, 'rooms.addFailed'));
    } finally {
      setAddBusyId(null);
    }
  }

  async function handleUnbanCandidate(candidate: RoomSearchUser) {
    if (addBusyId) return;
    setAddNotice(null);
    setAddError(null);
    setAddBusyId(candidate.id);
    try {
      await unbanRoomMember(conversationId, candidate.id);
      setAddNotice(t('rooms.memberAdded', { name: memberDisplayName(candidate) }));
      await refreshRoomAndMembers();
      addSearch.reload();
    } catch (unbanError) {
      setAddError(keyOfError(unbanError, 'rooms.removeFailed'));
    } finally {
      setAddBusyId(null);
    }
  }

  async function handlePin(message: ChatMessage) {
    setActionMessage(null);
    setSheet('none');
    try {
      if (message.pinnedAt) await unpinRoomMessage(conversationId, message.id);
      else await pinRoomMessage(conversationId, message.id);
      void loadRoom({ silent: true });
    } catch (pinError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(pinError, 'rooms.pinFailed')));
    }
  }

  async function handleDeleteForEveryone(message: ChatMessage) {
    setActionMessage(null);
    setSheet('none');
    try {
      await deleteMessage(message.id, true);
      setMessages((prev) =>
        prev.map((entry) =>
          entry.id === message.id ? { ...entry, deletedAt: new Date().toISOString(), deletedForAll: true } : entry
        )
      );
    } catch (deleteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(deleteError, 'messages.deleteFailed')));
    }
  }

  /** Yalnızca bu kullanıcının listesinden siler; karşı tarafın mesajı değişmez. */
  async function handleDeleteForMe(message: ChatMessage) {
    setActionMessage(null);
    setSheet('none');
    try {
      await deleteMessage(message.id, false);
      setMessages((prev) => prev.filter((entry) => entry.id !== message.id));
    } catch (deleteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(deleteError, 'messages.deleteFailed')));
    }
  }

  /** Uzun basılan mesaj için onay ister; kendi mesajında iki silme seçeneği sunar. */
  function confirmDeleteMessage(message: ChatMessage) {
    setActionMessage(null);
    setSheet('none');
    const canForAll = message.senderId === viewerId && !message.deletedForAll;
    Alert.alert(t('messages.deleteConfirmTitle'), t('messages.deleteConfirmBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('messages.deleteForMe'),
        style: 'destructive',
        onPress: () => void handleDeleteForMe(message),
      },
      ...(canForAll
        ? [
            {
              text: t('messages.deleteForAll'),
              style: 'destructive' as const,
              onPress: () => void handleDeleteForEveryone(message),
            },
          ]
        : []),
    ]);
  }

  /** Moderatör başkasının mesajını silerken onay ister (geri alınamaz). */
  function handleModeratorDelete(message: ChatMessage) {
    Alert.alert(t('rooms.moderatorDeleteTitle'), t('rooms.moderatorDeleteBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('messages.delete'),
        style: 'destructive',
        onPress: () => void handleDeleteForEveryone(message),
      },
    ]);
  }

  /**
   * "Kimler gördü" sayfası. Liste anında yerel makbuzlardan çizilir (mesajla
   * birlikte gelen `receipts`), ardından `group_read_list` denenir: sunucu izin
   * verirse ad/avatarlar otoriter kaynaktan gelir — odadan ayrılmış kişiler de
   * böylece doğru listelenir. İzin vermezse (`restricted`) yerel çözüm ekranda
   * kalır, yalnızca üstte tek satır bilgilendirme eklenir.
   */
  const openReaders = useCallback(
    (message: ChatMessage) => {
      setReadersMessage(message);
      setReadersRemote(null);
      setSheet('readers');
      void (async () => {
        try {
          const result = await fetchMessageReaders(conversationId, message.id);
          if (!mountedRef.current) return;
          setReadersRemote({
            messageId: message.id,
            restricted: result.restricted,
            people: result.members,
          });
        } catch {
          // Liste alınamazsa yerel makbuzlar zaten gösteriliyor; sessiz geç.
        }
      })();
    },
    [conversationId]
  );

  const rows = useMemo<Row[]>(() => {
    // Ters listede (inverted) en yeniden eskiye: her mesaj kendi balonuyla
    // basılır, gün değişiminde araya ayıraç girer. DM ekranıyla aynı sıra.
    const result: Row[] = [];
    messages.forEach((message, index) => {
      const older = messages[index + 1];
      // Kararlı anahtar: iyimser `local:` satırı sunucu UUID'sine dönüşünce
      // balon yeniden monte edilmez (titreme/kayma olmaz).
      const key = message.clientId || message.id;
      // Aynı gönderenin ardışık mesajlarında üst boşluk kısalır (WhatsApp düzeni).
      const tightTop = Boolean(
        older &&
          older.senderId === message.senderId &&
          older.kind !== 'system' &&
          older.kind !== 'call' &&
          message.kind !== 'system' &&
          message.kind !== 'call' &&
          sameDay(message.createdAt, older.createdAt)
      );
      result.push({ type: 'message', id: key, message, tightTop });
      if (!older || !sameDay(message.createdAt, older.createdAt)) {
        result.push({ type: 'date', id: `date-${localDayKey(message.createdAt)}`, date: message.createdAt });
      }
    });
    return result;
  }, [messages]);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const nextVoiceById = useMemo(() => buildNextVoiceIdMap(messages), [messages]);

  // Alıntının çözüldüğü harita: DM ekranıyla aynı davranış — yanıtlanan mesaj
  // yüklenmişse balonun başında görünür, değilse alıntı çizilmez.
  const messageById = useMemo(
    () => new Map(messages.map((message) => [message.id, message])),
    [messages]
  );

  /** Kimlik → avatar/ad çözümü; "Görenler" listesi bunu kullanır. */
  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.userId, person])),
    [people]
  );

  /**
   * DeepSeek grup sohbeti asistanı için kronolojik son metinler. Silinmiş,
   * tek kullanımlık tüketilmiş ve başarısız mesajlar dışarıda kalır; kendi
   * mesajlarımız "Yönetici", diğerleri adlarıyla konuşur.
   */
  const aiReplyHistory = useMemo(() => {
    const peerLabel = (message: ChatMessage): string => {
      const person = peopleById.get(message.senderId);
      const username = person?.username || message.sender.username;
      const firstName = person?.firstName ?? message.sender.firstName;
      const lastName = person?.lastName ?? message.sender.lastName;
      const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
      if (fullName && username) return `${fullName} (@${username})`;
      if (fullName) return fullName;
      return username ? `@${username}` : 'Üye';
    };
    return [...messages]
      .reverse()
      .filter(
        (message) =>
          !message.deletedForAll &&
          !message.viewOnceConsumed &&
          message.status !== 'failed' &&
          (message.body ?? '').trim().length > 0
      )
      .slice(-20)
      .map((message) => {
        const body = (message.body ?? '').trim();
        return message.senderId === viewerId
          ? { role: 'admin' as const, text: body }
          : { role: 'user' as const, text: body, author: peerLabel(message) };
      });
  }, [messages, peopleById, viewerId]);

  /**
   * "Görenler" listesinin yerel verisi. Makbuzlar mesajla birlikte geldiği için
   * ayrı istek gerekmez; yalnız sıralıyor ve kendi makbuzumuzu düşürüyoruz.
   */
  const readersById = useMemo(() => {
    const map = new Map<string, MessageReader[]>();
    for (const message of messages) {
      const ids = readerIds(message, viewerId);
      if (ids.length) map.set(message.id, ids);
    }
    return map;
  }, [messages, viewerId]);

  /**
   * "Kimler gördü" satırları. Sunucu listesi izinliyse otoriter olan odur:
   * ad/avatarı profil tablosundan çeker ve odadan ayrılmış kişileri de görür.
   * İzin yoksa (`restricted`) ya da istek henüz dönmediyse mesajla gelen
   * makbuzlar + kimlik defteri kullanılır; sayı zaten her iki durumda da
   * sunucunun `read_count` alanıdır.
   */
  const readerRows = useMemo<ReaderRow[]>(() => {
    if (!readersMessage) return [];
    const remote =
      readersRemote && readersRemote.messageId === readersMessage.id ? readersRemote.people : [];
    if (remote.length) {
      return remote.map((person) => ({
        id: person.id,
        name:
          [person.firstName, person.lastName].filter(Boolean).join(' ') ||
          (person.username ? `@${person.username}` : '—'),
        username: person.username,
        avatarUrl: person.avatarUrl,
        readAt: person.readAt,
      }));
    }
    return (readersById.get(readersMessage.id) ?? []).map((reader) => {
      const person = peopleById.get(reader.id);
      return {
        id: reader.id,
        name: person
          ? [person.firstName, person.lastName].filter(Boolean).join(' ') || `@${person.username}`
          : t('rooms.readersUnknown'),
        username: person?.username ?? null,
        avatarUrl: person?.avatarUrl ?? null,
        readAt: reader.readAt,
      };
    });
  }, [peopleById, readersById, readersMessage, readersRemote, t]);

  /** "Henüz görmeyenler": makbuzu düşüp okumamış katılımcılar. */
  const unreadRows = useMemo<ReaderRow[]>(() => {
    if (!readersMessage) return [];
    const readSet = new Set<string>();
    for (const reader of readersById.get(readersMessage.id) ?? []) readSet.add(reader.id);
    if (readersRemote && readersRemote.messageId === readersMessage.id) {
      for (const person of readersRemote.people) readSet.add(person.id);
    }
    return unreadIds(readersMessage, viewerId)
      .filter((id) => !readSet.has(id))
      .map((id) => {
        const person = peopleById.get(id);
        return {
          id,
          name: person
            ? [person.firstName, person.lastName].filter(Boolean).join(' ') || `@${person.username}`
            : t('rooms.readersUnknown'),
          username: person?.username ?? null,
          avatarUrl: person?.avatarUrl ?? null,
          readAt: null,
        };
      });
  }, [peopleById, readersById, readersMessage, readersRemote, viewerId, t]);

  const readersTotal = readersMessage
    ? Math.max(
        readersMessage.readCount ?? 0,
        readersById.get(readersMessage.id)?.length ?? 0
      )
    : 0;
  const actionSeenCount = actionMessage
    ? Math.max(actionMessage.readCount ?? 0, readersById.get(actionMessage.id)?.length ?? 0)
    : 0;

  /**
   * Yanıt akışının tek girişi (uzun basma menüsü ve balona çift dokunuş).
   * Yazılmış metin silinmez: WhatsApp'ta da yanıtlamaya geçmek taslağı korur,
   * şerit yalnızca gönderilecek mesajın kimi yanıtladığını söyler.
   */
  const startRoomReply = useCallback((message: ChatMessage) => {
    setReplyTo(message);
    setSheet('none');
    setActionMessage(null);
    inputRef.current?.focus();
  }, []);

  const handleLongPressMessage = useCallback((target: ChatMessage) => {
    replyFocusOnSheetDismissRef.current = false;
    // Açılışta klavye kapanır; kart klavye lift animasyonuyla çakışmadan açılır.
    Keyboard.dismiss();
    setActionMessage(target);
    setSheet('message');
  }, []);

  const handleOpenMedia = useCallback((attachments: MessageAttachment[], index: number) => {
    setMedia({ attachments, index });
  }, []);

  // Alıntı bloğuna dokunmak yanıtlanan mesaja gider; ters listede indeks en
  // yeniden başladığı için bulunan satır doğrudan kaydırma hedefidir.
  const handleOpenReplyTo = useCallback(
    (target: ChatMessage) => {
      const index = rowsRef.current.findIndex(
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
    []
  );

  /**
   * Gönderenin profiline gider. Ajans kimliğiyle yazılmış satırda hedef ajansın
   * vitrin sayfasıdır: damgadaki kullanıcı adı ajans hesabının adıdır, ama
   * `/agencies/[username]` sayfasının `id` paramı ajans HESABININ uuid'sini
   * ister; yerel (iyimser) satırda senderId ajansın kayıt id'sini taşıdığı için
   * birlikte verilmez — sayfa adı kendisi çözer (önbellekli tek istek).
   */
  /** Kişi profilinin tek kapısı: kullanıcı adı yoksa veya hesap silinmişse dokunuş boşuna gitmez. */
  const openProfile = useCallback(
    (id: string, username: string | null) => {
      const handle = (username ?? '').trim();
      if (!handle || handle === 'deleted-user') return;
      // Dokunuşta ağ turunu başlat: profil ekranı aynı modül önbelleğini okur.
      prefetchPublicProfile({ id, username: handle });
      router.push({ pathname: '/u/[username]', params: { username: handle, id } });
    },
    [router]
  );

  // Balondaki gönderen avatarına dokunuş: ajans kimliğiyle yazılmış mesajda
  // avatar ajansın logosudur ve ajans vitrin sayfasına gider; kişisel mesajda
  // gönderenin profiline, kendi mesajımızda kendi profiline gider.
  const publishersRef = useRef(publishers);
  useEffect(() => {
    publishersRef.current = publishers;
  }, [publishers]);

  const handlePressAvatar = useCallback(
    (message: ChatMessage) => {
      const agencyName = message.asAgency?.username?.trim();
      if (agencyName) {
        router.push({ pathname: '/agencies/[username]', params: { username: agencyName } });
        return;
      }
      if (message.senderId === viewerId) {
        router.push('/(tabs)/profile');
        return;
      }
      // Yayıncılar grubunda yönetici, profil sayfasına gitmeden kişi kartını açar.
      const live = publishersRef.current;
      if (live.active && message.senderId) {
        const stats = live.members[message.senderId] ?? null;
        setPublisherProfileTarget({
          userId: message.senderId,
          name: stats?.name ?? messageSenderName(message),
          username: stats?.username ?? message.sender.username ?? null,
          avatarUrl: stats?.avatar_url ?? message.sender.avatarUrl ?? null,
        });
        return;
      }
      openProfile(message.senderId, message.sender.username);
    },
    [openProfile, router, viewerId]
  );

  const handlePressPublisherSender = useCallback(
    (message: ChatMessage, stats: PublisherGroupMember | null) => {
      if (!message.senderId) return;
      setPublisherProfileTarget({
        userId: message.senderId,
        name: stats?.name ?? messageSenderName(message),
        username: stats?.username ?? message.sender.username ?? null,
        avatarUrl: stats?.avatar_url ?? message.sender.avatarUrl ?? null,
      });
    },
    []
  );

  const keyExtractor = useCallback((row: Row) => row.id, []);

  // Satır çizici sabit referanslıdır ve MessageRow memo'ludur: yazı yazmak ya
  // da yeni mesaj göndermek görünürdeki eski balonları yeniden çizmez.
  const renderRow = useCallback<ListRenderItem<Row>>(
    ({ item }) => {
      /* Gün ayıracı: DM ekranındaki yüzey renkli hap. */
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
                {dayLabel(
                  item.date,
                  { today: t('messages.today'), yesterday: t('messages.yesterday') },
                  formatDate
                )}
              </AppText>
            </View>
          </View>
        );
      }
      const own = item.message.senderId === viewerId;
      // Okuyan bilgisi: balonun altında "N kişi gördü" satırı yalnız
      // mesajı denetleyebilen kişiye (kendi mesajı; ajans damgalıysa
      // yazan kişi veya oda yöneticisi) çizilir. Sunucu da tam listeyi
      // yalnız onlara verir; satıra dokununca "Görenler" sayfası açılır.
      const seenCount = Math.max(
        item.message.readCount ?? 0,
        readersById.get(item.message.id)?.length ?? 0
      );
      const canSeeReaders =
        seenCount > 0 &&
        canAuditReaders(item.message, { viewerId, myRank: roomPolicy?.myRank ?? 0 });
      // Sigo Yayıncılar: yöneticide gönderen başlığına canlı kazanç/aktif
      // çağrı özeti eklenir; diğer odalarda yalnız ad ve profil bağlantısı.
      const memberStats = isPublishersRoom
        ? (publishers.members[item.message.senderId] ?? null)
        : null;
      return (
        <MessageRow
          message={item.message}
          own={own}
          viewerId={viewerId}
          language={language}
          replyTo={
            item.message.replyToId ? (messageById.get(item.message.replyToId) ?? null) : null
          }
          isPublishersRoom={Boolean(isPublishersRoom)}
          memberStats={memberStats}
          publishersActive={publishers.active}
          onPressPublisher={handlePressPublisherSender}
          onLongPress={handleLongPressMessage}
          onReply={startRoomReply}
          onOpenReplyTo={handleOpenReplyTo}
          highlighted={flashMessageId === item.message.id}
          onRetry={retry}
          onOpenMedia={handleOpenMedia}
          onOpenViewOnce={handleOpenViewOnce}
          onPressAvatar={handlePressAvatar}
          seenCount={canSeeReaders ? seenCount : 0}
          onOpenReaders={openReaders}
          tightTop={item.tightTop}
          ownBubbleColor={myBubbleColorHex}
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
      readersById,
      roomPolicy?.myRank,
      messageById,
      isPublishersRoom,
      publishers.active,
      publishers.members,
      flashMessageId,
      handleLongPressMessage,
      startRoomReply,
      handleOpenReplyTo,
      retry,
      handleOpenMedia,
      handleOpenViewOnce,
      handlePressAvatar,
      handlePressPublisherSender,
      openReaders,
      myBubbleColorHex,
      nextVoiceById,
    ]
  );

  const title = roomPolicy?.title?.trim() || t('rooms.title');
  // Ajans odasında başlıkta ajans sahibi kişi görünür: adı ana satırda, kendi
  // profil fotoğrafı avatarda; oda başlığı alt bilgi satırına iner. Sahip
  // bilgisi yoksa (grup odası ya da eski yanıt) eski görünüm aynen sürer.
  const agencyOwner = roomPolicy?.kind === 'agency' ? (room?.agencyOwner ?? null) : null;
  const ownerName = agencyOwner
    ? [agencyOwner.firstName, agencyOwner.lastName].filter(Boolean).join(' ').trim() ||
      (agencyOwner.username ? `@${agencyOwner.username}` : null)
    : null;
  const headerName = ownerName ?? title;
  const subtitleParts: string[] = [];
  if (ownerName) subtitleParts.push(title);
  if (roomPolicy) subtitleParts.push(t('rooms.members', { count: roomPolicy.memberCount }));
  if (roomPolicy?.role === 'owner') subtitleParts.push(t('rooms.roleOwner'));
  else if (roomPolicy?.role === 'admin') subtitleParts.push(t('rooms.roleAdmin'));

  const typingLabel = (() => {
    if (typingUsers.length === 0) return null;
    const source = people.length ? people : members;
    const names = typingUsers.map((userId) => {
      const person = source.find((member) => member.userId === userId);
      if (!person) return t('rooms.typingSomeone');
      const full = [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
      if (full) return full;
      return person.username ? `@${person.username}` : t('rooms.typingSomeone');
    });
    if (names.length === 1) return t('rooms.typingOne', { name: names[0] });
    return t('rooms.typingMany', { count: names.length });
  })();

  const roomAvatar = roomPolicy?.avatarUrl ?? roomPolicy?.agencyLogoUrl ?? null;
  const headerAvatar = ownerName ? (agencyOwner?.avatarUrl ?? null) : roomAvatar;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Başlık: DM ekranındaki kimlik satırı. Kenarsız geri oku, küçük avatar,
            ad + rozetler, altında tek satır durum; sağda kenarsız ikonlar. */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.sm,
            paddingHorizontal: spacing.md,
            paddingVertical: 9,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
            hitSlop={8}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/rooms'))}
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
            accessibilityLabel={t('rooms.membersTitle')}
            onPress={() => void openMembers()}
            style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Avatar
              uri={headerAvatar}
              name={headerName}
              size={40}
              userId={agencyOwner?.id}
            />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppText
                  variant="body"
                  style={{ fontWeight: '800', flexShrink: 1 }}
                  numberOfLines={1}
                >
                  {headerName}
                </AppText>
                {roomPolicy?.kind === 'agency' ? (
                  <Badge label={t('rooms.badgeAgency')} tone="accent" />
                ) : null}
                {roomPolicy?.isPlatform ? (
                  <Badge label={t('rooms.badgePlatform')} tone="success" />
                ) : null}
                {roomPolicy?.settings.oversight ? (
                  <Badge label={t('rooms.badgeOversight')} tone="accent" />
                ) : null}
                {roomPolicy?.settings.court ? (
                  <Badge label={t('rooms.badgeCourt')} tone="warning" />
                ) : null}
                {roomPolicy?.settings.systemRoom === 'publishers' ? (
                  /* Telegram'daki doğrulanmış rozet gibi: uzun etiket yerine
                     başlığın yanında kompakt onay işareti; ad tam sığar. */
                  <View accessible accessibilityLabel={t('rooms.badgePublishers')}>
                    <Ionicons name="checkmark-circle" size={16} color={colors.accent} />
                  </View>
                ) : null}
              </View>
              {typingLabel ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <View
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: colors.accent,
                    }}
                  />
                  <AppText
                    variant="small"
                    color={colors.accent}
                    style={{ fontWeight: '700' }}
                    numberOfLines={1}
                  >
                    {typingLabel}
                  </AppText>
                </View>
              ) : subtitleParts.length ? (
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {subtitleParts.join(' · ')}
                </AppText>
              ) : null}
            </View>
          </Pressable>

          {hasTopCards ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                topCardsVisible ? 'rooms.hideTopCards' : 'rooms.showTopCards'
              )}
              hitSlop={8}
              onPress={topCards.toggle}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons
                name={topCardsVisible ? 'eye-off-outline' : 'eye-outline'}
                size={20}
                color={colors.text}
              />
            </Pressable>
          ) : null}
          {canAdminChats && isPublishersRoom ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('publishers.adminChats')}
              hitSlop={8}
              onPress={() => router.push('/admin/chats' as Href)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="chatbubbles-outline" size={20} color={colors.text} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.membersTitle')}
            hitSlop={8}
            onPress={() => void openMembers()}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="people-outline" size={21} color={colors.text} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.settingsTitle')}
            hitSlop={8}
            onPress={openSettings}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="ellipsis-vertical" size={20} color={colors.text} />
          </Pressable>
        </View>

        {banner ? (
          <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
            <Notice tone={banner.tone} message={banner.message} />
          </View>
        ) : null}
        {stickerNotice ? (
          <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
            <Notice tone={stickerNotice.tone} message={stickerNotice.message} />
          </View>
        ) : null}

        <View
          style={
            !musicSheetOpen && (keyboardOpen || !topCardsVisible)
              ? { display: 'none' }
              : undefined
          }
        >
        {roomVoiceOn && conversationId && !roomPolicy?.archived && !roomPolicy?.left && !roomPolicy?.banned ? (
          /* Sesli sohbet şeridi: başlığın hemen altında, o an sohbette olanların
             modern avatarları ve tek dokunuşluk "Katıl" düğmesi. Şerit yokken
             (özellik kapalı / sunucu hazır değil) hiçbir şey çizilmez. */
          <RoomVoiceStrip
            conversationId={conversationId}
            onOpen={() => openVoiceRoom(conversationId, title)}
            onPressParticipant={(participant) => {
              if (participant.is_me) {
                openVoiceRoom(conversationId, title);
                return;
              }
              openProfile(participant.user_id, participant.username);
            }}
          />
        ) : null}

        {roomVoiceOn && conversationId && !roomPolicy?.archived && !roomPolicy?.left && !roomPolicy?.banned ? (
          <RoomMusicGroupBar
            conversationId={conversationId}
            onJoinVoice={() => openVoiceRoom(conversationId, title)}
            onSheetOpenChange={setMusicSheetOpen}
          />
        ) : null}

        {publishers.active ? (
          <PublishersLiveStrip
            members={publishers.members}
            onPressTotal={() => setEarningsOpen(true)}
          />
        ) : null}

        {roomPolicy?.settings.systemRoom === 'publishers' && viewerId ? (
          /* Sigo Yayıncılar: yükleme yapan erkeklerin modern avatarları her
             zaman ilk sırada, sohbet listesinin (ters FlatList) dışında sabit
             durur. Sunucu normalde yalnız bu gruptaki kadın yayıncılara öneri
             döner; yönetici tüm adayları görür, tek tek gizler ve şeridi
             tamamen kapatabilir. Kapalıyken kadın yayıncılara hiç çizilmez. */
          <PublisherSuggestionsStrip
            viewerId={viewerId}
            enabled={roomPolicy.settings.publisherSuggestions !== false}
            canManage={canManagePublisherSuggestions}
            onReloadRoom={() => void loadRoom({ silent: true })}
          />
        ) : null}
        </View>

        {loading ? (
          /* DM ekranındaki gibi balon iskeleti: tek spinner yerine sohbetin
             doldurulacağı alan çizilir, ekran beklemede boş görünmez. */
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
        ) : error && !roomPolicy ? (
          <View style={{ flex: 1, justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.xl }}>
            <Notice tone="error" message={t(error)} />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('rooms.noAccessBody')}
            </AppText>
            <Button label={t('common.retry')} variant="secondary" onPress={() => void loadRoom()} />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            {isPublishersRoom ? <PublisherWallpaper /> : null}
            <FlatList
              ref={listRef}
            data={rows}
            inverted
            onScrollToIndexFailed={(info) => {
              // Henüz ölçülmemiş satırlar: ortalama yükseklikle tahmini konuma
              // kaydırılır; vurgu balonu zaten görünür kılar.
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: true,
              });
            }}
            keyExtractor={keyExtractor}
            contentContainerStyle={{
              paddingHorizontal: spacing.md,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
              flexGrow: 1,
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
            onScroll={(event) => setAtBottom(event.nativeEvent.contentOffset.y < 120)}
            scrollEventThrottle={120}
            onEndReached={() => void loadMore()}
            onEndReachedThreshold={0.6}
            initialNumToRender={14}
            maxToRenderPerBatch={14}
            windowSize={7}
            updateCellsBatchingPeriod={40}
            renderItem={renderRow}
            ListFooterComponent={
              <>
                {roomPolicy?.settings.oversight ? (
                  /* Denetim odası tanıtım kartı: ters listede alt bileşen görsel
                     olarak sohbetin en üstünde (ilk mesajların üzerinde) durur. */
                  <View
                    style={{
                      borderRadius: radius.lg,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: 'rgba(253,224,71,0.4)',
                      marginVertical: spacing.sm,
                    }}
                  >
                    <LinearGradient
                      colors={['#312E81', '#5B21B6', '#7C3AED']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={{ padding: spacing.md, gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                        <View
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: 'rgba(253,224,71,0.18)',
                            borderWidth: 1,
                            borderColor: 'rgba(253,224,71,0.55)',
                          }}
                        >
                          <Ionicons name="shield-checkmark" size={16} color="#FDE047" />
                        </View>
                        <AppText
                          variant="body"
                          color="#FFFFFF"
                          style={{ fontWeight: '800', flex: 1 }}
                          numberOfLines={2}
                        >
                          {t('rooms.oversightCardTitle')}
                        </AppText>
                      </View>
                      <AppText variant="small" color="rgba(255,255,255,0.88)" style={{ lineHeight: 18 }}>
                        {t('rooms.oversightCardBody')}
                      </AppText>
                    </View>
                  </View>
                ) : null}
                {roomPolicy?.settings.systemRoom === 'publishers' ? (
                  /* Sigo Yayıncılar tanıtım kartı: Telegram'daki grup açıklama
                     kartı gibi sade yüzeyli, koyu reklam bandı değil. Ters
                     listede alt bileşen sohbetin en üstünde durur. */
                  <View
                    style={{
                      alignSelf: 'center',
                      maxWidth: '92%',
                      borderRadius: radius.lg,
                      backgroundColor: colors.surface,
                      borderWidth: 1,
                      borderColor: colors.border,
                      padding: spacing.md,
                      gap: 6,
                      marginVertical: spacing.sm,
                      shadowColor: colors.text,
                      shadowOpacity: 0.05,
                      shadowRadius: 6,
                      shadowOffset: { width: 0, height: 1 },
                      elevation: 1,
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <View
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: colors.accentSoft,
                        }}
                      >
                        <Ionicons name="megaphone" size={16} color={colors.accent} />
                      </View>
                      <AppText variant="body" style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
                        {t('rooms.publishersCardTitle')}
                      </AppText>
                      <Ionicons name="checkmark-circle" size={16} color={colors.accent} />
                    </View>
                    <AppText variant="small" color={colors.textSecondary} style={{ lineHeight: 18 }}>
                      {t('rooms.publishersCardBody')}
                    </AppText>
                  </View>
                ) : null}
                {roomPolicy?.settings.court ? (
                  /* Şikayet mahkemesi tanıtım kartı: taraflar ve yönetim aynı
                     odada; ters listede alt bileşen sohbetin en üstünde durur. */
                  <View
                    style={{
                      borderRadius: radius.lg,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: 'rgba(96,165,250,0.45)',
                      marginVertical: spacing.sm,
                    }}
                  >
                    <LinearGradient
                      colors={['#0F172A', '#1E3A8A', '#2563EB']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={StyleSheet.absoluteFill}
                    />
                    <View style={{ padding: spacing.md, gap: 6 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                        <View
                          style={{
                            width: 30,
                            height: 30,
                            borderRadius: 15,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: 'rgba(147,197,253,0.18)',
                            borderWidth: 1,
                            borderColor: 'rgba(147,197,253,0.55)',
                          }}
                        >
                          <Ionicons name="scale-outline" size={16} color="#BFDBFE" />
                        </View>
                        <AppText
                          variant="body"
                          color="#FFFFFF"
                          style={{ fontWeight: '800', flex: 1 }}
                          numberOfLines={2}
                        >
                          {t('rooms.courtCardTitle')}
                        </AppText>
                      </View>
                      <AppText variant="small" color="rgba(255,255,255,0.88)" style={{ lineHeight: 18 }}>
                        {t('rooms.courtCardBody')}
                      </AppText>
                    </View>
                  </View>
                ) : null}
                {loadingMore ? (
                  <View style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
                    <ActivityIndicator size="small" color={colors.accent} />
                  </View>
                ) : hasMore ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void loadMore()}
                    style={{ paddingVertical: spacing.md, alignItems: 'center' }}
                  >
                    <AppText variant="caption" color={colors.accent}>
                      {t('rooms.loadEarlier')}
                    </AppText>
                  </Pressable>
                ) : null}
              </>
            }
            ListEmptyComponent={
              /* Ters listede boş durum da ters çevrilir: DM ekranındaki gibi
                 ekranın ortasında, ikon + tek satır karşılama. */
              <View
                style={{
                  flex: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  transform: [{ scaleY: -1 }],
                  paddingVertical: spacing.xxl,
                  gap: spacing.md,
                }}
              >
                <View
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 34,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <Ionicons name="chatbubbles-outline" size={30} color={colors.accent} />
                </View>
                <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
                  {t('messages.chatEmpty')}
                </AppText>
              </View>
            }
          />
          </View>
        )}

        {/* En alta dön: DM ekranındaki aynı yüzen düğme. */}
        {!atBottom && !loading && !error ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              listRef.current?.scrollToOffset({ offset: 0, animated: true });
              setAtBottom(true);
            }}
            style={{
              position: 'absolute',
              ...(isRTL ? { left: spacing.lg } : { right: spacing.lg }),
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

        {/* Yazma alanı: Telegram tarzı — solda ataç, ortada yüzey renkli
            yuvarlak giriş, sağda dairesel gönderme düğmesi; zemin duvar
            kâğıdından ayrı dursun diye arka plan rengiyle kapanır. */}
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingHorizontal: spacing.md,
            paddingTop: 6,
            paddingBottom: keyboardHeight > 0 ? spacing.xs : Math.max(insets.bottom, spacing.sm),
          }}
        >
          {replyTo ? (
            <ReplyQuoteBar message={replyTo} viewerId={viewerId} onCancel={() => setReplyTo(null)} />
          ) : null}

          {composer.mediaSend.pending.length > 0 ? (
            <MediaSendTray
              items={composer.mediaSend.pending}
              onRetry={composer.mediaSend.retry}
              onCancel={composer.mediaSend.cancel}
              onDismiss={composer.handleDismissMedia}
            />
          ) : null}

          {composer.composerAssets.length > 0 ? (
            <ComposerMediaStrip
              assets={composer.composerAssets}
              onPreview={composer.openComposerPreview}
              onRemove={composer.removeComposerAsset}
              onToggleViewOnce={composer.toggleComposerViewOnce}
              onPickMore={composer.openMediaSheet}
            />
          ) : null}

          {pdfSender.busy ? (
            <View style={{ paddingTop: spacing.xs }}>
              <AttachmentSendBar
                icon="document-text-outline"
                label={t('messages.pdfUploading', {
                  percent: Math.round(pdfSender.progress * 100),
                })}
                progress={pdfSender.progress}
              />
            </View>
          ) : null}

          {isAdminAccount && !closed && aiReplyHistory.length > 0 ? (
            <View style={{ paddingTop: spacing.xs }}>
              <AiReplyAssistant
                kind="chat"
                enabled={isAdminAccount && !closed}
                context={aiReplyContext}
                messages={aiReplyHistory}
                triggerLabel="DeepSeek"
                onUseText={applyAiReplyText}
                onSendText={sendAiReplyText}
              />
            </View>
          ) : null}

          {!closed &&
          !voiceSender.recording &&
          !voiceSender.draft &&
          activeMention &&
          mentionMatches.length > 0 ? (
            <MentionSuggestions candidates={mentionMatches} onSelect={insertMention} />
          ) : null}

          {!closed ? (
            voiceSender.recording || voiceSender.draft ? (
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
                onSend={() => void voiceSender.sendDraft()}
              />
            ) : (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: 8,
                paddingTop: spacing.xs,
                paddingBottom: 2,
              }}
            >
              {stickersRoomOn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('stickers.title')}
                  onPress={() => {
                    Keyboard.dismiss();
                    setStickerOpen(true);
                  }}
                  style={({ pressed }) => ({
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    opacity: pressed ? 0.72 : 1,
                  })}
                >
                  <Ionicons name="happy-outline" size={21} color={colors.accent} />
                </Pressable>
              ) : null}

              <View style={{ flex: 1, justifyContent: 'center' }}>
                <TextInput
                  ref={inputRef}
                  value={text}
                  onChangeText={handleTextChange}
                  onSelectionChange={(event) => {
                    const nextCaret = event.nativeEvent.selection.end;
                    caretRef.current = nextCaret;
                    if (nextCaret !== caret) setCaret(nextCaret);
                  }}
                  placeholder={t('rooms.sendPlaceholder')}
                  placeholderTextColor={colors.muted}
                  multiline
                  maxLength={4000}
                  submitBehavior="newline"
                  style={{
                    minHeight: 42,
                    maxHeight: 112,
                    borderRadius: 21,
                    backgroundColor: colors.surface,
                    borderWidth: 1,
                    borderColor: colors.border,
                    paddingLeft: spacing.md,
                    paddingRight: mediaComposerOn
                      ? cameraPhotoOn || cameraVideoOn
                        ? 86
                        : 46
                      : spacing.md,
                    paddingTop: 11,
                    paddingBottom: 11,
                    fontSize: 15,
                    color: colors.text,
                    textAlign: isRTL ? 'right' : 'left',
                    writingDirection: isRTL ? 'rtl' : 'ltr',
                  }}
                />
                {mediaComposerOn ? (
                  <View
                    pointerEvents="box-none"
                    style={{
                      position: 'absolute',
                      right: 4,
                      top: 0,
                      bottom: 0,
                      flexDirection: 'row',
                      alignItems: 'center',
                    }}
                  >
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('messages.addMedia')}
                      hitSlop={4}
                      onPress={composer.openMediaSheet}
                      style={({ pressed }) => ({
                        width: 34,
                        height: 34,
                        borderRadius: 17,
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: pressed ? 0.68 : 1,
                      })}
                    >
                      <Ionicons name="attach-outline" size={21} color={colors.textSecondary} />
                    </Pressable>
                    {cameraPhotoOn || cameraVideoOn ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t(cameraPhotoOn ? 'feed.cameraPhoto' : 'feed.recordVideo')}
                        hitSlop={4}
                        onPress={() =>
                          void composer.openCamera(cameraPhotoOn ? 'image' : 'video')
                        }
                        style={({ pressed }) => ({
                          width: 34,
                          height: 34,
                          borderRadius: 17,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: pressed ? 0.68 : 1,
                        })}
                      >
                        <Ionicons name="camera-outline" size={21} color={colors.textSecondary} />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>

              {!text.trim() && voiceOn && composer.composerAssets.length === 0 ? (
                /* Metin yokken gönderme düğmesi yeşil mikrofon olur: basınca ses
                   kaydı başlar, kayıt önizlemesi girişin yerini alır. */
                <Pressable
                  key="composer-voice"
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.recordVoice')}
                  disabled={voiceSender.preparing || attachmentBusy}
                  onPress={() => {
                    // Gönderimden hemen sonra düğme mikrofon olarak yeniden
                    // çizilse de aynı dokunuşun kaydı başlatmasını engelle.
                    if (Date.now() - lastSendPressAtRef.current < 700) return;
                    void voiceSender.start();
                  }}
                  hitSlop={4}
                  style={({ pressed }) => ({
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      voiceSender.preparing || attachmentBusy
                        ? colors.surfaceStrong
                        : colors.success,
                    opacity: pressed ? 0.84 : 1,
                  })}
                >
                  {voiceSender.preparing ? (
                    <ActivityIndicator size="small" color={colors.muted} />
                  ) : (
                    <Ionicons name="mic" size={21} color={colors.onPrimary} />
                  )}
                </Pressable>
              ) : (
                /* Uzun basma: lider için kimlik kaçış yolu ("kendi hesabımla"). */
                <Pressable
                  key="composer-send"
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.send')}
                  accessibilityHint={agencyStamp ? t('rooms.identityAskTitle') : undefined}
                  disabled={!text.trim() && composer.composerAssets.length === 0}
                  onPress={() => {
                    lastSendPressAtRef.current = Date.now();
                    void submit();
                  }}
                  onLongPress={askIdentity}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor:
                      text.trim() || composer.composerAssets.length > 0
                        ? colors.accent
                        : colors.surfaceStrong,
                  }}
                >
                  <Ionicons
                    name="paper-plane"
                    size={19}
                    color={
                      text.trim() || composer.composerAssets.length > 0
                        ? colors.onPrimary
                        : colors.muted
                    }
                    style={isRTL ? undefined : { marginLeft: -2 }}
                  />
                </Pressable>
              )}
            </View>
            )
          ) : null}
        </View>

        {/* Android 15+: klavye + nefes payı kadar boşluk, giriş bloğunun
            ALTINDA durur. Liste esneyen tek çocuk olduğu için boşluk girişin
            üstüne konursa listeyi kısaltır ve giriş yine ekranın dibinde,
            klavyenin altında kalır (DM ekranı da boşluğu sona koyar). */}
        {androidManualLift ? <Animated.View style={{ height: keyboardLift }} /> : null}
      </KeyboardAvoidingView>

      <BottomSheet
        visible={sheet === 'message'}
        title={actionMessage?.asAgency ? t('rooms.badgeAgency') : undefined}
        onClose={() => {
          setSheet('none');
          setActionMessage(null);
        }}
        dismissKeyboardOnHide={false}
        keyboardAware={false}
        onDismiss={() => {
          if (!replyFocusOnSheetDismissRef.current) return;
          replyFocusOnSheetDismissRef.current = false;
          inputRef.current?.focus();
        }}
      >
        {actionMessage ? (
          <>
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
                  setSheet('none');
                  setActionMessage(null);
                  void handleSaveSticker(target);
                }}
              />
            ) : null}
            <SheetAction
              icon="chatbox-outline"
              label={t('messages.reply')}
              onPress={() => {
                replyTick();
                replyFocusOnSheetDismissRef.current = true;
                startRoomReply(actionMessage);
                if (Platform.OS === 'android') {
                  setTimeout(() => {
                    if (!replyFocusOnSheetDismissRef.current) return;
                    replyFocusOnSheetDismissRef.current = false;
                    inputRef.current?.focus();
                  }, 240);
                }
              }}
            />
            {actionMessage.body ? (
              <SheetAction
                icon="copy-outline"
                label={t('messages.copy')}
                onPress={() => {
                  const body = actionMessage.body ?? '';
                  void Clipboard.setStringAsync(body);
                  setSheet('none');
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
                      setSheet('none');
                      setActionMessage(null);
                    }}
                  />
                ))}
                <SheetAction
                  icon="link-outline"
                  label={t('messages.copyLink')}
                  onPress={() => {
                    void Clipboard.setStringAsync(linkCopyValue(actionLinks[0]));
                    setSheet('none');
                    setActionMessage(null);
                  }}
                />
                {actionLinks.some((link) => link.kind === 'web') ? (
                  <SheetAction
                    icon="globe-outline"
                    label={t('messages.openInBrowser')}
                    onPress={() => {
                      openMessageLinkExternally(actionLinks.find((link) => link.kind === 'web'));
                      setSheet('none');
                      setActionMessage(null);
                    }}
                  />
                ) : null}
              </>
            ) : null}
            {deleteMessageOn &&
            actionMessage.senderId === viewerId &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="trash-outline"
                label={t('messages.delete')}
                tone="danger"
                onPress={() => confirmDeleteMessage(actionMessage)}
              />
            ) : null}
            {deleteMessageOn &&
            actionMessage.senderId !== viewerId &&
            actionMessage.kind !== 'system' &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="trash-outline"
                label={t('messages.deleteForMe')}
                tone="danger"
                onPress={() => confirmDeleteMessage(actionMessage)}
              />
            ) : null}
            {canModerate &&
            actionMessage.senderId !== viewerId &&
            actionMessage.kind !== 'system' &&
            !actionMessage.deletedForAll ? (
              <SheetAction
                icon="trash-outline"
                label={t('rooms.moderatorDelete')}
                tone="danger"
                onPress={() => handleModeratorDelete(actionMessage)}
              />
            ) : null}
            {actionMessage.status === 'sent' &&
            actionMessage.senderId !== viewerId &&
            actionMessage.kind !== 'system' ? (
              <SheetAction
                icon="flag-outline"
                label={t('safety.report')}
                onPress={() => {
                  const target = actionMessage;
                  setSheet('none');
                  setActionMessage(null);
                  // Sunucu mesajın ve eklerinin anlık görüntüsünü şikayete
                  // yazar; mesaj sonradan silinse de yönetici görür.
                  router.push({
                    pathname: '/report/[userId]',
                    params: {
                      userId: target.senderId,
                      contentType: 'room_message',
                      contentId: target.id,
                      surface: 'room',
                    },
                  });
                }}
              />
            ) : null}
            {/* Eskiden bu satır yalnız GELLEN mesajlarda çiziliyordu; oysa
                sunucu listeyi yazan hesaptan başkasına vermiyor. Artık satır
                balonu denetleyebilen herkese, denetleyemediğine hiç çıkmaz. */}
            {canAuditReaders(actionMessage, { viewerId, myRank: roomPolicy?.myRank ?? 0 }) ? (
              <SheetAction
                icon="eye-outline"
                label={t('rooms.viewedBy', { count: actionSeenCount })}
                onPress={() => {
                  setActionMessage(null);
                  openReaders(actionMessage);
                }}
              />
            ) : null}
            {canModerate ? (
              <SheetAction
                icon={actionMessage.pinnedAt ? 'pin' : 'pin-outline'}
                label={actionMessage.pinnedAt ? t('rooms.unpinMessage') : t('rooms.pinMessage')}
                onPress={() => void handlePin(actionMessage)}
              />
            ) : null}
          </>
        ) : null}
      </BottomSheet>

      <BottomSheet
        visible={sheet === 'identity'}
        title={t('rooms.identityAskTitle')}
        onClose={() => setSheet('none')}
      >
        {agencyStamp ? (
          <SheetAction
            icon="megaphone"
            label={t('rooms.identityAskAgency')}
            onPress={() => {
              setSheet('none');
              void submit();
            }}
          />
        ) : null}
        <SheetAction
          icon="person-outline"
          label={t('rooms.identityAskSelf')}
          onPress={() => {
            setSheet('none');
            void submit({ asSelf: true });
          }}
        />
      </BottomSheet>

      <BottomSheet
        visible={composer.mediaOpen && mediaComposerOn}
        title={t('messages.addMedia')}
        onClose={() => composer.setMediaOpen(false)}
        onDismiss={composer.handleMediaSheetDismiss}
      >
        <SheetAction
          icon="images-outline"
          label={t('messages.mediaLibraryTitle')}
          onPress={() => composer.runMediaAction(composer.openMediaLibrary)}
        />
        {cameraPhotoOn ? (
          <SheetAction
            icon="camera-outline"
            label={t('feed.cameraPhoto')}
            onPress={() => composer.runMediaAction(() => composer.openCamera('image'))}
          />
        ) : null}
        {cameraVideoOn ? (
          <SheetAction
            icon="videocam-outline"
            label={t('feed.recordVideo')}
            onPress={() => composer.runMediaAction(() => composer.openCamera('video'))}
          />
        ) : null}
        <SheetAction
          icon="document-text-outline"
          label={t('messages.attachPdf')}
          onPress={() => composer.runMediaAction(pdfSender.pickAndSend)}
        />
      </BottomSheet>

      <StickerPicker
        visible={stickerOpen && stickersRoomOn}
        onClose={() => setStickerOpen(false)}
        onSend={(sticker) => {
          void deliverSticker(sticker);
        }}
        onOpenManage={() => router.push('/settings/stickers')}
        onOpenDiscover={() => router.push({ pathname: '/settings/stickers', params: { tab: 'discover' } })}
      />

      <BottomSheet visible={sheet === 'members'} title={t('rooms.membersTitle')} onClose={() => setSheet('none')}>
        <Input
          value={memberQuery}
          onChangeText={setMemberQuery}
          placeholder={t('rooms.searchMembersPlaceholder')}
          autoCorrect={false}
          onSubmitEditing={() => void openMembers()}
          returnKeyType="search"
          style={{ height: 42, marginBottom: spacing.sm }}
        />
        {members.length > 0 ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginBottom: spacing.sm,
            }}
          >
            <View
              style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.success }}
            />
            <AppText variant="caption" color={colors.textSecondary}>
              {t('rooms.onlineCount', { count: onlineCount })}
            </AppText>
          </View>
        ) : null}
        {canModerate ? (
          <Button
            label={t('rooms.addMembers')}
            variant="secondary"
            onPress={openAddMembers}
            style={{ marginBottom: spacing.sm, minHeight: 40 }}
          />
        ) : null}
        {membersLoading ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : members.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
            {t('rooms.memberListEmpty')}
          </AppText>
        ) : (
          <FlatList
            data={members}
            keyExtractor={(item) => item.userId}
            style={{ maxHeight: 380 }}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            updateCellsBatchingPeriod={40}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const active = !item.bannedAt;
              const busy = memberBusyId === item.userId;
              const manageable =
                canModerate && active && item.userId !== viewerId && item.role !== 'owner';
              const muted = isMemberMuted(item);
              const stats = publishers.active
                ? (publishers.members[item.userId] ?? null)
                : null;
              const canOpenPublisherCard = publishers.active && Boolean(item.userId);
              return (
                <View style={{ paddingVertical: 8, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        canOpenPublisherCard
                          ? t('publishers.openProfile', { name: memberDisplayName(item) })
                          : undefined
                      }
                      disabled={!canOpenPublisherCard}
                      onPress={() => {
                        if (!canOpenPublisherCard) return;
                        const target: PublisherProfileTarget = {
                          userId: item.userId,
                          name: memberDisplayName(item),
                          username: item.username ?? null,
                          avatarUrl: item.avatarUrl ?? null,
                        };
                        // Üyeler sheet'i kapanış animasyonunu bitirmeden ikinci
                        // modal açmamak için kısa gecikmeyle kişi kartı açılır.
                        setSheet('none');
                        setTimeout(() => setPublisherProfileTarget(target), 240);
                      }}
                      style={{
                        flex: 1,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: spacing.md,
                      }}
                    >
                      <Avatar uri={item.avatarUrl} name={item.username} size={34} userId={item.userId} />
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                          {memberDisplayName(item)}
                        </AppText>
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                            marginTop: 1,
                          }}
                        >
                          {item.username ? (
                            <AppText variant="small" color={colors.muted} numberOfLines={1}>
                              @{item.username}
                            </AppText>
                          ) : null}
                          {item.bannedAt ? (
                            <AppText variant="small" color={colors.danger}>
                              {t('rooms.memberBanned')}
                            </AppText>
                          ) : item.role ? (
                            <AppText variant="small" color={colors.textSecondary}>
                              {t(memberRoleKey(item.role))}
                            </AppText>
                          ) : null}
                          {active && muted ? (
                            <Ionicons name="mic-off-outline" size={15} color={colors.danger} />
                          ) : null}
                        </View>
                        {active && (item.online || item.lastSeenAt) ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 4,
                              marginTop: 2,
                            }}
                          >
                            {item.online ? (
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 4,
                                  backgroundColor: colors.success,
                                }}
                              />
                            ) : (
                              <Ionicons name="time-outline" size={12} color={colors.muted} />
                            )}
                            <AppText
                              variant="small"
                              color={item.online ? colors.success : colors.muted}
                              numberOfLines={1}
                            >
                              {item.online
                                ? t('rooms.online')
                                : t('rooms.lastSeen', {
                                    time: stampLabel(item.lastSeenAt, formatTime, formatDate),
                                  })}
                            </AppText>
                          </View>
                        ) : null}
                        {stats ? (
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 6,
                              flexWrap: 'wrap',
                              marginTop: 2,
                            }}
                          >
                            <AppText variant="small" color={colors.coin} style={{ fontWeight: '700' }}>
                              {usdMinor(stats.today_minor)}
                            </AppText>
                            {stats.today_minutes > 0 ? (
                              <AppText variant="small" color={colors.textSecondary}>
                                {`${Math.round(stats.today_minutes)} dk`}
                              </AppText>
                            ) : null}
                            {stats.active_call ? (
                              <AppText
                                variant="small"
                                color={
                                  stats.active_call.status === 'accepted'
                                    ? colors.success
                                    : colors.warning
                                }
                                numberOfLines={1}
                              >
                                {stats.active_call.status === 'accepted'
                                  ? `${stats.active_call.peer_name} ile`
                                  : `${stats.active_call.peer_name} aranıyor`}
                              </AppText>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                      {canOpenPublisherCard ? (
                        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
                      ) : null}
                    </Pressable>
                    {canModerate && item.bannedAt && item.userId !== viewerId ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void handleUnbanMember(item)}
                        style={{
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: radius.full,
                          backgroundColor: colors.surfaceStrong,
                          opacity: busy ? 0.5 : 1,
                        }}
                      >
                        <AppText variant="small" color={colors.textSecondary}>
                          {t('rooms.unbanMember')}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                  {manageable ? (
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        flexWrap: 'wrap',
                        paddingLeft: 34 + spacing.md,
                        opacity: busy ? 0.5 : 1,
                      }}
                    >
                      {item.role === 'member' || item.role === 'guest' ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => void handleSetMemberRole(item, 'admin')}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: radius.full,
                            backgroundColor: colors.accentSoft,
                          }}
                        >
                          <AppText variant="small" color={colors.accent}>
                            {t('rooms.makeModerator')}
                          </AppText>
                        </Pressable>
                      ) : null}
                      {item.role === 'admin' ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => void handleSetMemberRole(item, 'member')}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: radius.full,
                            backgroundColor: colors.surfaceStrong,
                          }}
                        >
                          <AppText variant="small" color={colors.textSecondary}>
                            {t('rooms.removeModerator')}
                          </AppText>
                        </Pressable>
                      ) : null}
                      {isOwner && active ? (
                        <Pressable
                          accessibilityRole="button"
                          disabled={busy}
                          onPress={() => handleTransferOwner(item)}
                          style={{
                            paddingHorizontal: 9,
                            paddingVertical: 5,
                            borderRadius: radius.full,
                            backgroundColor: colors.accentSoft,
                          }}
                        >
                          <AppText variant="small" color={colors.accent}>
                            {t('rooms.transferOwner')}
                          </AppText>
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={muted ? t('rooms.unmuteMember') : t('rooms.muteMember')}
                        disabled={busy}
                        onPress={() => void handleToggleMute(item)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: radius.full,
                          backgroundColor: colors.surfaceStrong,
                        }}
                      >
                        <Ionicons
                          name={muted ? 'mic-outline' : 'mic-off-outline'}
                          size={13}
                          color={muted ? colors.textSecondary : colors.danger}
                        />
                        <AppText variant="small" color={colors.textSecondary}>
                          {muted ? t('rooms.unmuteMember') : t('rooms.muteMember')}
                        </AppText>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('rooms.removeMember')}
                        disabled={busy}
                        onPress={() => handleRemoveMember(item)}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 4,
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: radius.full,
                          backgroundColor: colors.surfaceStrong,
                        }}
                      >
                        <Ionicons name="trash-outline" size={13} color={colors.danger} />
                        <AppText variant="small" color={colors.danger}>
                          {t('rooms.removeMember')}
                        </AppText>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            }}
            ListFooterComponent={
              memberTotal > members.length ? (
                <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.sm }}>
                  {t('rooms.members', { count: memberTotal })}
                </AppText>
              ) : undefined
            }
          />
        )}
      </BottomSheet>

      <BottomSheet
        visible={sheet === 'add'}
        title={t('rooms.addMembers')}
        onClose={() => {
          setAddNotice(null);
          setAddError(null);
          setSheet('members');
          void openMembers();
        }}
      >
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.sm }}>
          {(['member', 'admin'] as const).map((role) => {
            const active = addRole === role;
            return (
              <Pressable
                key={role}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setAddRole(role)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 7,
                  borderRadius: radius.full,
                  backgroundColor: active ? colors.primary : colors.surface,
                }}
              >
                <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary}>
                  {t(role === 'admin' ? 'rooms.roleAdmin' : 'rooms.roleMember')}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        <Input
          value={addQuery}
          onChangeText={setAddQuery}
          placeholder={t('rooms.searchMembersPlaceholder')}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={{ height: 42, marginBottom: spacing.sm }}
        />
        {addError ? (
          <View style={{ marginBottom: spacing.sm }}>
            <Notice tone="error" message={t(addError)} />
          </View>
        ) : null}
        {addNotice ? (
          <View style={{ marginBottom: spacing.sm }}>
            <Notice tone="success" message={addNotice} />
          </View>
        ) : null}
        {addQuery.trim().length < 2 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
            {t('rooms.searchUsersHint')}
          </AppText>
        ) : addSearch.loading ? (
          <View style={{ paddingVertical: spacing.lg, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : addSearch.error ? (
          <Notice tone="error" message={t(addSearch.error)} />
        ) : addSearch.items.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
            {t('rooms.noUserFound')}
          </AppText>
        ) : (
          <FlatList
            data={addSearch.items}
            keyExtractor={(item) => item.id}
            style={{ maxHeight: 320 }}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={5}
            updateCellsBatchingPeriod={40}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const busy = addBusyId === item.id;
              return (
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing.md,
                    paddingVertical: 7,
                  }}
                >
                  <Avatar uri={item.avatarUrl} name={item.username} size={34} userId={item.id} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                      {memberDisplayName(item)}
                    </AppText>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        flexWrap: 'wrap',
                        marginTop: 1,
                      }}
                    >
                      {item.username ? (
                        <AppText variant="small" color={colors.muted} numberOfLines={1}>
                          @{item.username}
                        </AppText>
                      ) : null}
                      {item.inRoom && item.role ? (
                        <AppText variant="small" color={colors.textSecondary}>
                          {t(memberRoleKey(item.role))}
                        </AppText>
                      ) : item.banned ? (
                        <AppText variant="small" color={colors.danger}>
                          {t('rooms.memberBanned')}
                        </AppText>
                      ) : null}
                    </View>
                  </View>
                  {item.inRoom ? (
                    <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                  ) : item.banned ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleUnbanCandidate(item)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: radius.full,
                        backgroundColor: colors.surfaceStrong,
                        opacity: busy ? 0.5 : 1,
                      }}
                    >
                      <AppText variant="small" color={colors.textSecondary}>
                        {t('rooms.unbanMember')}
                      </AppText>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleAddMember(item)}
                      style={{
                        minWidth: 64,
                        alignItems: 'center',
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: radius.full,
                        backgroundColor: colors.accent,
                        opacity: busy ? 0.6 : 1,
                      }}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <AppText variant="small" color={colors.onPrimary}>
                          {t('rooms.addMembers')}
                        </AppText>
                      )}
                    </Pressable>
                  )}
                </View>
              );
            }}
          />
        )}
      </BottomSheet>

      {/* Görenler sayfası: uzun basma menüsündeki "Görenler" düğmesiyle açılır.
          Her satırda avatar, ad ve mesajın görüldüğü tarih/saat yer alır. */}
      <BottomSheet
        visible={sheet === 'readers'}
        title={t('rooms.readersTitle')}
        onClose={() => {
          setSheet('none');
          setReadersMessage(null);
          setReadersRemote(null);
        }}
      >
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: spacing.sm }}>
          {t('rooms.viewedBy', { count: readersTotal })}
        </AppText>
        <ScrollView style={{ maxHeight: 380 }} keyboardShouldPersistTaps="handled">
          {readerRows.length === 0 ? (
            <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
              {t('rooms.readersEmpty')}
            </AppText>
          ) : (
            readerRows.map((item) => {
              const seenAt = item.readAt
                ? `${sameDay(item.readAt, new Date().toISOString()) ? '' : `${formatDate(item.readAt)} `}${formatTime(item.readAt)}`
                : null;
              return (
                <View
                  key={item.id}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 }}
                >
                  <Avatar
                    uri={item.avatarUrl}
                    name={item.name}
                    size={34}
                    userId={item.id}
                    onPress={() => openProfile(item.id, item.username)}
                    accessibilityLabel={item.name}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                      {item.name}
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
          {readersTotal > readerRows.length ? (
            <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.sm }}>
              {t('rooms.readersMore', { count: readersTotal - readerRows.length })}
            </AppText>
          ) : readersRemote?.restricted ? (
            <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.sm }}>
              {t('rooms.readersRestricted')}
            </AppText>
          ) : null}
          {unreadRows.length > 0 ? (
            <>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: spacing.md,
                  marginBottom: spacing.xs,
                  paddingTop: spacing.sm,
                  borderTopWidth: 1,
                  borderTopColor: colors.border,
                }}
              >
                <Ionicons name="ellipse-outline" size={14} color={colors.muted} />
                <AppText variant="body" style={{ fontWeight: '700' }}>
                  {t('rooms.unreadTitle')}
                </AppText>
                <AppText variant="small" color={colors.muted}>
                  {unreadRows.length}
                </AppText>
              </View>
              {unreadRows.map((item) => (
                <View
                  key={item.id}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 }}
                >
                  <Avatar
                    uri={item.avatarUrl}
                    name={item.name}
                    size={34}
                    userId={item.id}
                    onPress={() => openProfile(item.id, item.username)}
                    accessibilityLabel={item.name}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="body" numberOfLines={1} style={{ fontWeight: '600' }}>
                      {item.name}
                    </AppText>
                    <AppText variant="caption" color={colors.muted} numberOfLines={1}>
                      {t('rooms.notSeenYet')}
                    </AppText>
                  </View>
                </View>
              ))}
            </>
          ) : null}
        </ScrollView>
      </BottomSheet>

      <BottomSheet visible={sheet === 'settings'} title={t('rooms.settingsTitle')} onClose={() => setSheet('none')}>
        <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: 4 }}>
          {t('rooms.bubbleMineTitle')}
        </AppText>
        <AppText variant="small" color={colors.muted} style={{ marginBottom: spacing.sm }}>
          {t('rooms.bubbleMineHint')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.xs }}>
          {PERSONAL_BUBBLE_COLORS.map((entry) => {
            const active = myBubbleColorKey === entry.key;
            const swatch = entry.hex ?? colors.accent;
            return (
              <Pressable
                key={entry.key}
                accessibilityRole="button"
                accessibilityLabel={t(entry.nameKey)}
                accessibilityState={{ selected: active }}
                hitSlop={2}
                onPress={() => {
                  setMyBubbleColorKey(entry.key);
                  replyTick();
                }}
                style={({ pressed }) => ({
                  width: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: swatch,
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderWidth: active ? 2.5 : 1,
                  borderColor: active ? colors.text : 'rgba(255,255,255,0.28)',
                  opacity: pressed ? 0.85 : 1,
                })}
              >
                {active ? (
                  <Ionicons name="checkmark" size={16} color={colors.onPrimary} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
        <AppText variant="small" color={colors.textSecondary} style={{ marginBottom: spacing.md }}>
          {t('rooms.bubbleMineSelected', {
            color: personalBubbleColorLabel(myBubbleColorKey, t),
          })}
        </AppText>
        <AppText variant="caption" color={colors.textSecondary} style={{ marginBottom: 4 }}>
          {t('rooms.notifTitle')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md, flexWrap: 'wrap' }}>
          {(['all', 'mentions', 'mute'] as RoomNotifMode[]).map((value) => {
            const active = roomPolicy?.notifMode === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                onPress={() => void chooseNotifMode(value)}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: 7,
                  borderRadius: radius.full,
                  backgroundColor: active ? colors.primary : colors.surface,
                }}
              >
                <AppText variant="caption" color={active ? colors.onPrimary : colors.textSecondary}>
                  {value === 'all'
                    ? t('rooms.notifAll')
                    : value === 'mentions'
                      ? t('rooms.notifMentions')
                      : t('rooms.notifMute')}
                </AppText>
              </Pressable>
            );
          })}
        </View>
        {agencyStamp ? (
          <View style={{ marginBottom: spacing.md }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('rooms.asAgency')}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {t('rooms.asAgencyHint')}
            </AppText>
          </View>
        ) : null}
        {canModerate ? (
          <View style={{ marginBottom: spacing.md, gap: spacing.xs }}>
            <AppText variant="caption" color={colors.textSecondary}>
              {t('rooms.inviteLinkTitle')}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {t('rooms.inviteLinkHint')}
            </AppText>
            {inviteLink ? (
              <AppText
                variant="small"
                color={colors.text}
                selectable
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radius.sm,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.sm,
                }}
              >
                {inviteLink}
              </AppText>
            ) : (
              <AppText variant="small" color={colors.muted}>
                {t('rooms.inviteLinkEmpty')}
              </AppText>
            )}
            <View style={{ flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs }}>
              <Button
                label={inviteLink ? t('rooms.inviteLinkCopy') : t('rooms.inviteLinkCreate')}
                variant="secondary"
                onPress={() => void handleCopyInviteLink()}
                style={{ flex: 1, minHeight: 40 }}
              />
              {inviteLink ? (
                <Button
                  label={t('rooms.inviteLinkShare')}
                  variant="secondary"
                  onPress={() => void handleShareInviteLink()}
                  style={{ flex: 1, minHeight: 40 }}
                />
              ) : null}
            </View>
            {roomPolicy?.inviteCode ? (
              <>
                <SheetAction
                  icon="copy-outline"
                  label={`${t('rooms.inviteCodeLabel')}: ${roomPolicy.inviteCode}`}
                  onPress={() => void commitInvite()}
                />
                <SheetAction
                  icon="refresh-outline"
                  label={t('rooms.inviteLinkReset')}
                  onPress={handleResetInviteLink}
                />
              </>
            ) : null}
          </View>
        ) : null}
        {canModerate && roomPolicy ? (
          <View style={{ marginTop: spacing.sm, gap: spacing.md }}>
            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.roomPhoto')}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                <Avatar
                  uri={roomPolicy.avatarUrl}
                  name={roomPolicy.title || t('rooms.title')}
                  size={56}
                />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Button
                    label={
                      photoBusy
                        ? t('autoMessage.uploading')
                        : roomPolicy.avatarUrl
                          ? t('profile.avatar.change')
                          : t('profile.avatar.ctaButton')
                    }
                    variant="secondary"
                    disabled={photoBusy || !user}
                    onPress={() => void handleRoomPhotoChange()}
                    style={{ minHeight: 40 }}
                  />
                  {roomPolicy.avatarUrl ? (
                    <Button
                      label={t('profile.avatar.remove')}
                      variant="ghost"
                      disabled={photoBusy}
                      onPress={() => void handleRoomPhotoRemove()}
                      style={{ minHeight: 36 }}
                    />
                  ) : null}
                </View>
              </View>
            </View>

            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.renameRoom')}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
                <Input
                  value={renameValue ?? roomPolicy.title}
                  onChangeText={setRenameValue}
                  maxLength={80}
                  style={{ flex: 1, height: 42 }}
                />
                <Button
                  label={t('common.save')}
                  variant="secondary"
                  onPress={() => void commitRename()}
                  style={{ minHeight: 42 }}
                />
              </View>
            </View>

            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.announcementTitle')}
              </AppText>
              <AppText variant="small" color={colors.muted}>
                {roomPolicy.settings.announcementOnly
                  ? t('rooms.announcementOn')
                  : t('rooms.announcementOff')}
              </AppText>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: roomPolicy.settings.announcementOnly }}
                hitSlop={6}
                onPress={() =>
                  void handleSettingsPatch({
                    announcementOnly: !roomPolicy.settings.announcementOnly,
                  })
                }
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 9,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                }}
              >
                <AppText variant="caption">{t('rooms.announcementTitle')}</AppText>
                <Ionicons
                  name={roomPolicy.settings.announcementOnly ? 'lock-closed' : 'chatbubbles-outline'}
                  size={16}
                  color={
                    roomPolicy.settings.announcementOnly ? colors.accent : colors.textSecondary
                  }
                />
              </Pressable>
            </View>

            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.whoCanWrite')}
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
                {(
                  [
                    { value: 'all', key: 'rooms.whoAll' },
                    { value: 'members', key: 'rooms.roleMember' },
                    { value: 'admins', key: 'rooms.roleAdmin' },
                  ] as const
                ).map((option) => {
                  const active = roomPolicy.settings.canSend === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => void handleSettingsPatch({ canSend: option.value })}
                      style={{
                        paddingHorizontal: spacing.md,
                        paddingVertical: 7,
                        borderRadius: radius.full,
                        backgroundColor: active ? colors.primary : colors.surface,
                      }}
                    >
                      <AppText
                        variant="caption"
                        color={active ? colors.onPrimary : colors.textSecondary}
                      >
                        {t(option.key)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: roomPolicy.settings.allowMedia }}
              hitSlop={6}
              onPress={() =>
                void handleSettingsPatch({ allowMedia: !roomPolicy.settings.allowMedia })
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: 11,
                borderRadius: radius.md,
                backgroundColor: colors.surface,
              }}
            >
              <AppText variant="caption">{t('rooms.allowMedia')}</AppText>
              <Ionicons
                name="image-outline"
                size={17}
                color={roomPolicy.settings.allowMedia ? colors.accent : colors.muted}
              />
            </Pressable>

            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: roomPolicy.settings.allowMemberList }}
              hitSlop={6}
              onPress={() =>
                void handleSettingsPatch({
                  allowMemberList: !roomPolicy.settings.allowMemberList,
                })
              }
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: 11,
                borderRadius: radius.md,
                backgroundColor: colors.surface,
              }}
            >
              <AppText variant="caption">{t('rooms.allowMemberList')}</AppText>
              <Ionicons
                name="people-outline"
                size={17}
                color={roomPolicy.settings.allowMemberList ? colors.accent : colors.muted}
              />
            </Pressable>

            {roomPolicy.settings.systemRoom === 'publishers' ? (
              /* Yönetici/oda sahibi erkek yükleme önerileri şeridini buradan
                 kapatıp açabilir; sunucu kapalıyken öneri döndürmez. */
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{
                  checked: roomPolicy.settings.publisherSuggestions !== false,
                }}
                hitSlop={6}
                onPress={() =>
                  void handleSettingsPatch({
                    publisherSuggestions: roomPolicy.settings.publisherSuggestions === false,
                  })
                }
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 11,
                  borderRadius: radius.md,
                  backgroundColor: colors.surface,
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="caption">{t('rooms.publisherSuggestionsSetting')}</AppText>
                  <AppText variant="small" color={colors.muted}>
                    {roomPolicy.settings.publisherSuggestions !== false
                      ? t('rooms.publisherSuggestionsOn')
                      : t('rooms.publisherSuggestionsOff')}
                  </AppText>
                </View>
                <Ionicons
                  name={
                    roomPolicy.settings.publisherSuggestions !== false
                      ? 'sparkles'
                      : 'sparkles-outline'
                  }
                  size={17}
                  color={
                    roomPolicy.settings.publisherSuggestions !== false
                      ? colors.accent
                      : colors.muted
                  }
                />
              </Pressable>
            ) : null}

            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.slowMode')}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
                <Input
                  value={slowInput}
                  onChangeText={setSlowInput}
                  keyboardType="number-pad"
                  maxLength={4}
                  style={{ flex: 1, height: 42 }}
                />
                <Button
                  label={t('common.save')}
                  variant="secondary"
                  onPress={applySlowMode}
                  style={{ minHeight: 42 }}
                />
              </View>
            </View>

            <View style={{ gap: spacing.xs }}>
              <AppText variant="caption" color={colors.textSecondary}>
                {t('rooms.memberLimit')}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs }}>
                <Input
                  value={limitInput}
                  onChangeText={setLimitInput}
                  keyboardType="number-pad"
                  maxLength={4}
                  style={{ flex: 1, height: 42 }}
                />
                <Button
                  label={t('common.save')}
                  variant="secondary"
                  onPress={applyMemberLimit}
                  style={{ minHeight: 42 }}
                />
              </View>
            </View>
          </View>
        ) : null}
        <SheetAction
          icon="trash-outline"
          label={t('rooms.clearHistory')}
          tone="danger"
          onPress={handleClearHistory}
        />
        <SheetAction icon="exit-outline" label={t('rooms.leaveRoom')} tone="danger" onPress={handleLeave} />
        </ScrollView>
      </BottomSheet>

      <MediaViewerModal
        visible={Boolean(media)}
        attachments={media?.attachments ?? []}
        initialIndex={media?.index ?? 0}
        onClose={() => setMedia(null)}
      />

      <ChatCameraModal
        visible={composer.cameraOpen}
        session={composer.cameraSession}
        initialMode={composer.cameraInitialMode}
        photoEnabled={cameraPhotoOn}
        videoEnabled={cameraVideoOn}
        onClose={composer.closeCamera}
        onDismiss={composer.handleCameraDismiss}
        onCaptured={composer.handleCameraCaptured}
        onFallback={composer.handleCameraFallback}
      />
      <ComposerMediaPreviewModal
        visible={composer.composerPreviewIndex !== null}
        assets={composer.composerAssets}
        initialIndex={composer.composerPreviewIndex ?? 0}
        onClose={composer.closeComposerPreview}
        onToggleViewOnce={composer.toggleComposerViewOnce}
        onSend={handlePreviewMediaSend}
      />

      <PublishersEarningsSheet
        visible={earningsOpen}
        members={publishers.members}
        loading={publishers.loading}
        onClose={() => setEarningsOpen(false)}
        onOpenProfile={(member) => {
          const target: PublisherProfileTarget = {
            userId: member.user_id,
            name: member.name,
            username: member.username,
            avatarUrl: member.avatar_url,
          };
          // Sheet kapanış animasyonu bitmeden ikinci modal açmamak için kısa
          // gecikmeyle kişi kartı açılır (üyeler sheet'indeki akışın aynısı).
          setEarningsOpen(false);
          setTimeout(() => setPublisherProfileTarget(target), 240);
        }}
      />

      <PublisherProfileSheet
        visible={Boolean(publisherProfileTarget)}
        target={publisherProfileTarget}
        adminMe={adminMe}
        member={
          publisherProfileTarget
            ? (publishers.members[publisherProfileTarget.userId] ?? null)
            : null
        }
        onClose={() => setPublisherProfileTarget(null)}
        onOpenAdminActions={(target) => {
          setPublisherProfileTarget(null);
          setAdminActionTarget({
            id: target.userId,
            username: target.username ?? null,
            name: target.name ?? null,
            avatarUrl: target.avatarUrl ?? null,
          });
        }}
      />

      {adminMe && adminActionTarget ? (
        <AdminProfilePanel
          me={adminMe}
          target={adminActionTarget}
          visible
          onClose={() => setAdminActionTarget(null)}
          onChanged={publishers.refresh}
          onDeleted={() => {
            setAdminActionTarget(null);
            publishers.refresh();
          }}
        />
      ) : null}

      <ViewOnceViewer media={viewOnceMedia} onClose={handleCloseViewOnce} />
    </SafeAreaView>
  );
}

/** Balon + oda bağlamı: DM balonu birebir aynı kullanılır (avatar balonun yanında). */
const MessageRow = memo(function MessageRow({
  message,
  own,
  viewerId,
  language,
  replyTo,
  isPublishersRoom,
  memberStats,
  publishersActive,
  onPressPublisher,
  onLongPress,
  onReply,
  onOpenReplyTo,
  highlighted,
  onRetry,
  onOpenMedia,
  onOpenViewOnce,
  onPressAvatar,
  seenCount,
  onOpenReaders,
  tightTop,
  ownBubbleColor,
  audioNextMessageId,
}: {
  message: ChatMessage;
  own: boolean;
  viewerId: string | null;
  language: string;
  replyTo: ChatMessage | null;
  isPublishersRoom: boolean;
  /** Sigo Yayıncılar yönetici özeti; diğer odalarda null. */
  memberStats: PublisherGroupMember | null;
  publishersActive: boolean;
  onPressPublisher: (message: ChatMessage, stats: PublisherGroupMember | null) => void;
  onLongPress: (message: ChatMessage) => void;
  /** Balona çift dokunuş: yanıt şeridini bağlar. */
  onReply: (message: ChatMessage) => void;
  /** Balondaki alıntıya dokunuş: yanıtlanan mesaja gider. */
  onOpenReplyTo: (message: ChatMessage) => void;
  highlighted: boolean;
  onRetry: (message: ChatMessage) => void;
  onOpenMedia: (attachments: MessageAttachment[], index: number) => void;
  /** Tek kullanımlık ek açma isteği (alıcı). */
  onOpenViewOnce: (message: ChatMessage, attachment: MessageAttachment) => void;
  /** Balon yanındaki avatara dokunuş: gönderenin profiline/ajans sayfasına gider. */
  onPressAvatar: (message: ChatMessage) => void;
  /** Grup mesajını okuyan sayısı; yalnız denetleyebilen kişide > 0 gelir. */
  seenCount?: number;
  /** "N kişi gördü" satırına dokunuş: "Görenler" listesini açar. */
  onOpenReaders?: (message: ChatMessage) => void;
  /** Aynı gönderenin ardışık mesajı: üst boşluk kısalır. */
  tightTop?: boolean;
  /** Kullanıcının kendi balonu için seçtiği renk (grup sohbeti). */
  ownBubbleColor?: string | null;
  /** Hemen sonraki ardışık sesli mesajın anahtarı (otomatik geçiş). */
  audioNextMessageId?: string | null;
}) {
  const { t } = useI18n();
  const readers = seenCount ?? 0;
  // Grup balonlarında kendi avatarımız ve kendi gönderen başlığımız çizilmez
  // (WhatsApp düzeni); gelen mesajlarda ad üstte, yöneticide canlı özetle.
  const senderHeader =
    !own && message.kind !== 'system' && message.kind !== 'call' ? (
      isPublishersRoom ? (
        <SenderHeader
          name={memberStats?.name ?? messageSenderName(message)}
          stats={memberStats}
          showStats={publishersActive && Boolean(memberStats)}
          onPress={
            publishersActive && message.senderId
              ? () => onPressPublisher(message, memberStats)
              : undefined
          }
        />
      ) : (
        <SenderHeader
          name={message.asAgency?.name || messageSenderName(message)}
          showStats={false}
          onPress={() => onPressAvatar(message)}
        />
      )
    ) : undefined;
  return (
    <View>
      <MessageBubble
        message={message}
        isOwn={own}
        viewerId={viewerId}
        replyTo={replyTo}
        translation={message.translations[language] ?? null}
        showAvatar
        showOwnAvatar={false}
        animateIn={own && message.id.startsWith('local:')}
        tightTop={tightTop}
        senderHeader={senderHeader}
        highlightMentions
        onLongPress={onLongPress}
        onReply={onReply}
        onOpenReplyTo={onOpenReplyTo}
        highlighted={highlighted}
        onRetry={onRetry}
        onOpenMedia={onOpenMedia}
        onOpenViewOnce={onOpenViewOnce}
        audioNextMessageId={audioNextMessageId}
        onPressAvatar={onPressAvatar}
        onOpenImage={(url) => onOpenMedia(message.attachments, message.attachments.findIndex((entry) => entry.url === url))}
        onOpenVideo={(url) => onOpenMedia(message.attachments, message.attachments.findIndex((entry) => entry.url === url))}
        ownBubbleColor={ownBubbleColor}
      />
      {/* Okuyan bilgisi: mesajı kimlerin gördüğü balonun hemen altında tek
          satırda durur; ad listesi için uzun basma menüsünü aramaya gerek kalmaz. */}
      {readers > 0 && onOpenReaders ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('rooms.viewedBy', { count: readers })}
            accessibilityHint={t('rooms.readersTitle')}
            onPress={() => onOpenReaders(message)}
            hitSlop={8}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 4,
              paddingHorizontal: spacing.xs,
              paddingVertical: 2,
            }}
          >
            <Ionicons name="eye-outline" size={12} color={colors.muted} />
            <AppText variant="small" color={colors.muted}>
              {t('rooms.viewedBy', { count: readers })}
            </AppText>
            <Ionicons name="chevron-forward" size={11} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
});
