import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { useFeature } from '@/features/featureControls';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { ComponentRef } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Notice } from '@/components/ui/Notice';
import { colors, radius, spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/AuthContext';
import {
  deleteMessage,
  markMessagesDelivered,
  markMessagesRead,
  resolveStatus,
  sendMessage,
} from '@/features/messages/api';
import { buildLocalMessage } from '@/features/messages/useChat';
import { BottomSheet } from '@/features/messages/components/BottomSheet';
import { MediaComposerModal } from '@/features/messages/components/MediaComposerModal';
import { MediaSendTray } from '@/features/messages/components/MediaSendTray';
import { MediaViewerModal } from '@/features/messages/components/MediaViewerModal';
import { MessageBubble } from '@/features/messages/components/MessageBubble';
import { ReplyQuoteBar } from '@/features/messages/components/ReplyQuoteBar';
import { SheetAction } from '@/features/messages/components/SheetAction';
import { replyTick } from '@/features/messages/haptics';
import { useAutoTranslate } from '@/features/messages/useAutoTranslate';
import { useChatMediaComposer } from '@/features/messages/useChatMediaComposer';
import type { ChatMediaGroupDestination } from '@/features/messages/useChatMediaSend';
import { useKeyboardLift } from '@/features/messages/useKeyboardLift';
import {
  addRoomMembers,
  clearRoomHistory,
  fetchAsAgencyStatus,
  fetchMessageReaders,
  fetchRoomInfo,
  fetchRoomMembers,
  fetchRoomMessages,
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
import { PublisherSuggestionsStrip } from '@/features/suggestions/components/PublisherSuggestionsStrip';
import { uploadMedia } from '@/features/media/upload';
import { AvatarPickError, pickAvatar } from '@/features/profile/avatar';
import { enqueueMessage, queuedForConversation, removeQueuedMessage } from '@/features/messages/queue';
import { canAuditReaders, readerIds, type MessageReader } from '@/features/messages/readers';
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
import type { TranslationKey } from '@/i18n';
import { useI18n } from '@/i18n';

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

/** Liste satırı: mesaj ya da gün ayıracı. DM ekranındaki iki türle aynı. */
type Row =
  | { type: 'message'; id: string; message: ChatMessage }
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
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = params.id ?? '';
  const router = useRouter();
  const { t, language, formatTime, formatDate, isRTL } = useI18n();
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  // DM ekranıyla aynı klavye davranışı: Android 15+ edge-to-edge nedeniyle pencere
  // klavye için küçülmüyor, giriş kutusu elle kaldırılıyor.
  const androidManualLift = Platform.OS === 'android' && Number(Platform.Version) >= 35;
  const { lift: keyboardLift, height: keyboardHeight } = useKeyboardLift({
    enabled: androidManualLift,
  });
  const viewerId = user?.id ?? null;
  // DM ekranıyla aynı özellik anahtarları: medya kapalıysa “+” hiç çizilmez.
  const mediaOn = useFeature('chat.media');
  const cameraPhotoOn = useFeature('chat.camera_photo');
  const cameraVideoOn = useFeature('chat.camera_video');

  const [room, setRoom] = useState<RoomInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  // Alıntının hedefi olan balon: kaydırma sonrası kısa süre vurgulanır.
  const [flashMessageId, setFlashMessageId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sheet, setSheet] = useState<Sheet>('none');
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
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
  // DM ekranındaki "en alta dön" düğmesi: ters listede offset 0 alt kenardır.
  const listRef = useRef<FlatList<Row>>(null);
  const [atBottom, setAtBottom] = useState(true);

  const mountedRef = useRef(true);
  const messagesRef = useRef<ChatMessage[]>([]);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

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

  // Oda mesajları görüntüleyenin diline otomatik çevrilir. Balon, çeviri hazır
  // olduğunda tek adımda büyür; "Çevriliyor…" bekleme satırı çizilmez (balonu
  // iki kez büyütüp sohbeti oynatıyordu).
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
      try {
        const [info, page] = await Promise.all([
          fetchRoomInfo(conversationId),
          fetchRoomMessages(conversationId, { limit: PAGE }),
        ]);
        if (!mountedRef.current) return;
        if (!info) {
          setError('rooms.noAccessTitle');
          setMessages([]);
        } else {
          setRoom(info);
          setError(null);
          setMessages((prev) => mergeMessages(prev, page.messages));
          setHasMore(page.hasMore);
        }
      } catch (loadError) {
        if (!mountedRef.current) return;
        setError(keyOfError(loadError, 'rooms.loadFailed'));
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [conversationId]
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
  }, [conversationId, markRead, viewerId]);

  useEffect(() => {
    if (!loading && !error) markRead();
  }, [error, loading, markRead, messages.length]);

  const roomPolicy = room?.room;
  const canModerate = roomPolicy?.role === 'owner' || roomPolicy?.role === 'admin';
  const addSearch = useRoomUserSearch(conversationId, addQuery, sheet === 'add' && canModerate);

  const closed = Boolean(
    roomPolicy && (roomPolicy.banned || roomPolicy.left || roomPolicy.archived || !roomPolicy.canSend)
  );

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
    setSending(true);
    setMessages((prev) =>
      mergeMessages(prev, [buildLocalMessage(item, viewerId ?? '', asAgency ? agencyStamp : null)])
    );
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
    } finally {
      if (mountedRef.current) setSending(false);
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

  // Fotoğraf/video seçimi DM ile aynı paylaşılan akıştır (`useChatMediaComposer`).
  const composer = useChatMediaComposer(async (group) => {
    await deliverMediaGroup(group);
  });
  const mediaComposerOn = mediaOn && roomPolicy?.settings.allowMedia !== false;

  async function submit(options: { asSelf?: boolean } = {}) {
    const body = text.trim();
    if (!body || sending || !viewerId || closed) return;
    const clientId = newClientId();
    setText('');
    // Liderin varsayılanı ajans kimliğidir; uzun basma “kendi hesabımla” derse
    // aynı metin kişisel yoldan gider. Üyelere anahtar zaten kapalıdır.
    const asAgency = !options.asSelf && Boolean(agencyStamp);
    await deliverText(body, clientId, asAgency);
  }

  /** Gönderme düğmesine uzun basma: kimliği seçtirten kaçış yolu. */
  function askIdentity() {
    if (!text.trim() || sending || closed) return;
    if (!agencyStamp) {
      // Tek kimlik var: sorulacak bir şey yok, kural yine de gösterilir.
      Alert.alert(t('rooms.asAgency'), t('rooms.asAgencyHint'));
      return;
    }
    setSheet('identity');
  }

  async function retry(message: ChatMessage) {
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
  }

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

  async function commitInvite() {
    const code = roomPolicy?.inviteCode;
    if (code) {
      await Clipboard.setStringAsync(code);
      Alert.alert(t('rooms.inviteCodeLabel'), t('rooms.inviteCopied'));
      return;
    }
    try {
      const fresh = await resetRoomInvite(conversationId);
      setRoom((prev) => (prev ? { ...prev, room: { ...prev.room, inviteCode: fresh.code } } : prev));
      await Clipboard.setStringAsync(fresh.code);
      Alert.alert(t('rooms.inviteCodeLabel'), t('rooms.inviteCopied'));
    } catch (inviteError) {
      Alert.alert(t('messages.errorTitle'), t(keyOfError(inviteError, 'rooms.inviteFailed')));
    }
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
        // Sigo Yayıncılar: erkek hesaplar gruba eklenemez (sunucu kuralı).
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

  async function handleDelete(message: ChatMessage) {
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
      result.push({ type: 'message', id: message.id, message });
      const older = messages[index + 1];
      if (!older || !sameDay(message.createdAt, older.createdAt)) {
        result.push({ type: 'date', id: `date-${message.id}`, date: message.createdAt });
      }
    });
    return result;
  }, [messages]);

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
  function startRoomReply(message: ChatMessage) {
    setReplyTo(message);
    setSheet('none');
    setActionMessage(null);
    inputRef.current?.focus();
  }

  // Alıntı bloğuna dokunmak yanıtlanan mesaja gider; ters listede indeks en
  // yeniden başladığı için bulunan satır doğrudan kaydırma hedefidir.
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
      openProfile(message.senderId, message.sender.username);
    },
    [openProfile, router, viewerId]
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
            paddingVertical: spacing.sm,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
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
              size={38}
              userId={agencyOwner?.id}
            />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <AppText variant="body" style={{ fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>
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
                  <Badge label={t('rooms.badgePublishers')} tone="success" />
                ) : null}
              </View>
              {subtitleParts.length ? (
                <AppText variant="small" color={colors.muted} numberOfLines={1}>
                  {subtitleParts.join(' · ')}
                </AppText>
              ) : null}
            </View>
          </Pressable>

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
          <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
            <Notice tone={banner.tone} message={banner.message} />
          </View>
        ) : null}

        {roomPolicy?.settings.systemRoom === 'publishers' &&
        roomPolicy.settings.publisherSuggestions !== false &&
        viewerId ? (
          /* Sigo Yayıncılar: yükleme yapan erkek önerileri her zaman ilk sırada,
             sohbet listesinin (ters FlatList) dışında sabit durur. Sunucu yalnız
             bu gruptaki kadın yayıncılara öneri döner; diğer herkese boş gelir. */
          <View style={{ paddingHorizontal: spacing.lg }}>
            <PublisherSuggestionsStrip viewerId={viewerId} />
          </View>
        ) : null}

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
            keyExtractor={(row) => row.id}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
              flexGrow: 1,
            }}
            keyboardShouldPersistTaps="handled"
            onScroll={(event) => setAtBottom(event.nativeEvent.contentOffset.y < 120)}
            scrollEventThrottle={120}
            onEndReached={() => void loadMore()}
            onEndReachedThreshold={0.6}
            initialNumToRender={14}
            maxToRenderPerBatch={14}
            windowSize={7}
            renderItem={({ item }) => {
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
              return (
                <MessageRow
                  message={item.message}
                  own={own}
                  viewerId={viewerId}
                  language={language}
                  replyTo={
                    item.message.replyToId ? (messageById.get(item.message.replyToId) ?? null) : null
                  }
                  onLongPress={(target) => {
                    setActionMessage(target);
                    setSheet('message');
                  }}
                  onReply={startRoomReply}
                  onOpenReplyTo={handleOpenReplyTo}
                  highlighted={flashMessageId === item.message.id}
                  onRetry={(target) => void retry(target)}
                  onOpenMedia={(attachments, index) => setMedia({ attachments, index })}
                  onPressAvatar={handlePressAvatar}
                  seenCount={canSeeReaders ? seenCount : 0}
                  onOpenReaders={openReaders}
                />
              );
            }}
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
                  /* Sigo Yayıncılar tanıtım kartı: oda Sigo tarafından yönetilir,
                     üyelik yayıncı onayıyla gelir, bildirimler sessiz kanaldan
                     çalar. Ters listede alt bileşen sohbetin en üstünde durur. */
                  <View
                    style={{
                      borderRadius: radius.lg,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: 'rgba(129,140,248,0.45)',
                      marginVertical: spacing.sm,
                    }}
                  >
                    <LinearGradient
                      colors={['#0F172A', '#1E3A8A', '#4338CA']}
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
                            backgroundColor: 'rgba(165,180,252,0.2)',
                            borderWidth: 1,
                            borderColor: 'rgba(165,180,252,0.55)',
                          }}
                        >
                          <Ionicons name="megaphone" size={16} color="#C7D2FE" />
                        </View>
                        <AppText
                          variant="body"
                          color="#FFFFFF"
                          style={{ fontWeight: '800', flex: 1 }}
                          numberOfLines={2}
                        >
                          {t('rooms.publishersCardTitle')}
                        </AppText>
                      </View>
                      <AppText variant="small" color="rgba(255,255,255,0.88)" style={{ lineHeight: 18 }}>
                        {t('rooms.publishersCardBody')}
                      </AppText>
                    </View>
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
                  gap: spacing.sm,
                }}
              >
                <Ionicons name="people-outline" size={34} color={colors.muted} />
                <AppText variant="body" color={colors.muted}>
                  {t('messages.chatEmpty')}
                </AppText>
              </View>
            }
          />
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

        {/* Yazma alanı: DM ekranındaki blokla birebir aynı — solda “+”, ortada
            yüzey renkli giriş, sağda dairesel gönderme düğmesi; medya şeridi ve
            yanıt önizlemesi girişin hemen üstünde aynı bloğun içinde durur. */}
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingHorizontal: spacing.md,
            paddingBottom: keyboardHeight > 0 ? 0 : insets.bottom > 0 ? insets.bottom : 0,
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

          {!closed ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-end',
                gap: spacing.sm,
                paddingTop: spacing.xs,
                paddingBottom: spacing.sm,
              }}
            >
              {mediaComposerOn ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('messages.addMedia')}
                  onPress={composer.openMediaSheet}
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

              <TextInput
                ref={inputRef}
                value={text}
                onChangeText={setText}
                placeholder={t('rooms.sendPlaceholder')}
                placeholderTextColor={colors.muted}
                multiline
                maxLength={4000}
                submitBehavior="newline"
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
              {/* Uzun basma: lider için kimlik kaçış yolu ("kendi hesabımla"). */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('messages.send')}
                accessibilityHint={agencyStamp ? t('rooms.identityAskTitle') : undefined}
                disabled={!text.trim() || sending}
                onPress={() => void submit()}
                onLongPress={askIdentity}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: text.trim() && !sending ? colors.accent : colors.surfaceStrong,
                }}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Ionicons
                    name="send"
                    size={19}
                    color={text.trim() ? colors.onPrimary : colors.muted}
                  />
                )}
              </Pressable>
            </View>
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
      >
        {actionMessage ? (
          <>
            <SheetAction
              icon="chatbox-outline"
              label={t('messages.reply')}
              onPress={() => {
                replyTick();
                startRoomReply(actionMessage);
              }}
            />
            {actionMessage.senderId === viewerId ? (
              <SheetAction
                icon="trash-outline"
                label={t('messages.delete')}
                tone="danger"
                onPress={() => void handleDelete(actionMessage)}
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
            {actionSeenCount > 0 &&
            canAuditReaders(actionMessage, { viewerId, myRank: roomPolicy?.myRank ?? 0 }) ? (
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
      </BottomSheet>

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
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => {
              const active = !item.bannedAt;
              const busy = memberBusyId === item.userId;
              const manageable =
                canModerate && active && item.userId !== viewerId && item.role !== 'owner';
              const muted = isMemberMuted(item);
              return (
                <View style={{ paddingVertical: 8, gap: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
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
                    </View>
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
        {readerRows.length === 0 ? (
          <AppText variant="caption" color={colors.textSecondary} style={{ paddingVertical: spacing.md }}>
            {t('rooms.readersEmpty')}
          </AppText>
        ) : (
          <FlatList
            data={readerRows}
            keyExtractor={(item) => item.id}
            style={{ maxHeight: 380 }}
            renderItem={({ item }) => {
              const seenAt = item.readAt
                ? `${sameDay(item.readAt, new Date().toISOString()) ? '' : `${formatDate(item.readAt)} `}${formatTime(item.readAt)}`
                : null;
              return (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 7 }}>
                  <Avatar
                    uri={item.avatarUrl}
                    name={item.name}
                    size={34}
                    frame={null}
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
            }}
            ListFooterComponent={
              readersTotal > readerRows.length ? (
                <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.sm }}>
                  {t('rooms.readersMore', { count: readersTotal - readerRows.length })}
                </AppText>
              ) : readersRemote?.restricted ? (
                <AppText variant="small" color={colors.muted} style={{ paddingVertical: spacing.sm }}>
                  {t('rooms.readersRestricted')}
                </AppText>
              ) : undefined
            }
          />
        )}
      </BottomSheet>

      <BottomSheet visible={sheet === 'settings'} title={t('rooms.settingsTitle')} onClose={() => setSheet('none')}>
        <ScrollView style={{ maxHeight: 460 }} keyboardShouldPersistTaps="handled">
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
          <SheetAction
            icon="link-outline"
            label={
              roomPolicy?.inviteCode
                ? `${t('rooms.inviteCodeLabel')}: ${roomPolicy.inviteCode}`
                : t('rooms.resetInvite')
            }
            onPress={() => void commitInvite()}
          />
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

      <MediaComposerModal
        visible={composer.composerOpen}
        assets={composer.composerAssets}
        onClose={composer.closeComposer}
        onSend={composer.handleComposerSend}
        onPickMore={() => void composer.openMediaLibrary()}
        onRemove={composer.removeComposerAsset}
        onMove={composer.moveComposerAsset}
      />
    </SafeAreaView>
  );
}

/** Balon + oda bağlamı: DM balonu birebir aynı kullanılır (avatar balonun yanında). */
function MessageRow({
  message,
  own,
  viewerId,
  language,
  replyTo,
  onLongPress,
  onReply,
  onOpenReplyTo,
  highlighted,
  onRetry,
  onOpenMedia,
  onPressAvatar,
  seenCount,
  onOpenReaders,
}: {
  message: ChatMessage;
  own: boolean;
  viewerId: string | null;
  language: string;
  replyTo: ChatMessage | null;
  onLongPress: (message: ChatMessage) => void;
  /** Balona çift dokunuş: yanıt şeridini bağlar. */
  onReply: (message: ChatMessage) => void;
  /** Balondaki alıntıya dokunuş: yanıtlanan mesaja gider. */
  onOpenReplyTo: (message: ChatMessage) => void;
  highlighted: boolean;
  onRetry: (message: ChatMessage) => void;
  onOpenMedia: (attachments: MessageAttachment[], index: number) => void;
  /** Balon yanındaki avatara dokunuş: gönderenin profiline/ajans sayfasına gider. */
  onPressAvatar: (message: ChatMessage) => void;
  /** Grup mesajını okuyan sayısı; yalnız denetleyebilen kişide > 0 gelir. */
  seenCount?: number;
  /** "N kişi gördü" satırına dokunuş: "Görenler" listesini açar. */
  onOpenReaders?: (message: ChatMessage) => void;
}) {
  const { t } = useI18n();
  const readers = seenCount ?? 0;
  return (
    <View>
      <MessageBubble
        message={message}
        isOwn={own}
        viewerId={viewerId}
        replyTo={replyTo}
        translation={message.translations[language] ?? null}
        showAvatar
        onLongPress={onLongPress}
        onReply={onReply}
        onOpenReplyTo={onOpenReplyTo}
        highlighted={highlighted}
        onRetry={onRetry}
        onOpenMedia={onOpenMedia}
        onPressAvatar={onPressAvatar}
        onOpenImage={(url) => onOpenMedia(message.attachments, message.attachments.findIndex((entry) => entry.url === url))}
        onOpenVideo={(url) => onOpenMedia(message.attachments, message.attachments.findIndex((entry) => entry.url === url))}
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
}
