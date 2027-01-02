import type { TranslationKey } from '@/i18n';
import type { CallEndReason, CallStatus } from '@/features/calls/types';
import type { GiftRarity } from '@/features/gifts/types';
import type { LocationMetadata } from '@/features/maps/types';
import type { StickerSnapshot } from '@/features/stickers/types';
import type { SellerOffer } from '@/features/sellers/types';
import type { SupporterTier } from '@/features/supporter/types';

export type MessageKind =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'file'
  | 'location'
  | 'system'
  | 'gift'
  | 'call';

export type MessageStatus = 'queued' | 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export interface ChatPeer {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  /** Sunucudaki kimlik doğrulaması onaylı mı (sohbet listesi/başlığındaki tik). */
  identityVerified: boolean;
  /** Onaylanan kimlikteki cinsiyet; tik rengini belirler. */
  identityGender: 'male' | 'female' | null;
  /**
   * Karşı tarafın dakika başına coin fiyatı. Sohbet özet RPC'si bu alanı
   * döndürmez; rozet isteğindeki `profiles` satırından doldurulur. null ise
   * henüz bilinmiyordur ve gösterge çizilmez.
   */
  pricePerMinute?: number | null;
  /**
   * Karşı tarafın uygulama dili. Yalnızca sohbet özetinde (list_conversations)
   * doldurulur; mesaj göndericisi JSON'unda null gelir.
   */
  language: string | null;
  /**
   * Son 30 günlük hediye harcamasına göre destekçi seviyesi. Sunucu yalnızca
   * kadın görüntüleyen → erkek hedef yönünde doldurur; diğer her durumda null.
   */
  supporterTier?: SupporterTier | null;
}

export interface MessageAttachment {
  id: string;
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  fileName: string | null;
  contentType: string | null;
  sizeBytes: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  metadata: LocationMetadata | null;
  /** Caps (çıkartma) mesajıysa üretici + paket anlık görüntüsü. */
  sticker?: StickerSnapshot | null;
  /** Tek kullanımlık (view once) fotoğraf/video: sunucu URL'yi hiç yayınlamaz. */
  viewOnce?: boolean;
  /** Tek kullanımlık ek için 24 px bulanık JPEG önizleme (data URI); URL değildir. */
  preview?: string | null;
  /**
   * view_once ek: görüntüleyen açtı mı? Gönderen için herhangi bir alıcı açtı mı?
   * Normal eklerde null.
   */
  viewed?: boolean | null;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface MessageReceipt {
  userId: string;
  deliveredAt: string | null;
  readAt: string | null;
}

/** Sohbet akışına yazılan görüşme/işlem hediyesinin doğrulanmış özeti. */
export interface GiftMessageInfo {
  giftId: string;
  quantity: number;
  totalCoins: number;
  rarity: GiftRarity | null;
}

/** Sohbete düşen arama kaydının sunucudaki özeti (kind === 'call'). */
export interface CallMessageInfo {
  callId: string;
  callerId: string;
  calleeId: string;
  status: CallStatus;
  endReason: CallEndReason | null;
  durationSeconds: number | null;
  answeredAt: string | null;
  endedAt: string | null;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  replyToId: string | null;
  editedAt: string | null;
  deletedAt: string | null;
  deletedForAll: boolean;
  /** Tek kullanımlık ek tüketildi ve mesaj iki taraftan da silindi (istemci gizler). */
  viewOnceConsumed?: boolean;
  createdAt: string;
  sender: ChatPeer;
  /** Yalnızca `kind === 'gift'` mesajlarında dolu. */
  gift: GiftMessageInfo | null;
  /** Yalnızca `kind === 'call'` mesajlarında dolu. */
  call: CallMessageInfo | null;
  /**
   * Yetkili satıcı (Fastcoin) mesajı: teklif kartı (`offer`) veya sipariş
   * özeti (`order`). Sunucu silinen mesajlarda null gönderir.
   */
  sellerOffer: SellerOffer | null;
  attachments: MessageAttachment[];
  reactions: MessageReaction[];
  receipts: MessageReceipt[];
  translations: Record<string, string>;
  /** Yalnızca yerel iyimser mesajlarda dolu. */
  status: MessageStatus;
  errorKey?: TranslationKey;
  /**
   * Oda mesajlarında dolu: mesaj ajans kimliğiyle yazıldıysa ajansın damgası.
   * null = kişinin kendi mesajı. Sunucu `sent_as_agency` alanından türetilir,
   * istemci tek başına karar vermez.
   */
  asAgency?: AgencyAuthorStamp | null;
  /** Anahtarı çeviren kişinin id'si (denetim gösterimi). */
  sentByPerson?: string | null;
  /**
   * Resmî @sigo hesabından yazan mesajlarda destek personelinin görünen adı;
   * sunucu `messages.support_name` sütunundan gelir (yanıt anında donar).
   */
  supportName?: string | null;
  /** Odada bahsedilenler; `all` = @tüm ekip. */
  mentions?: MessageMentions | null;
  /** Oda mesajını kaç kişi okudu (yalnız odada anlam taşır). */
  readCount?: number | null;
  pinnedAt?: string | null;
}

export interface ConversationSummary {
  id: string;
  /**
   * DM'de gerçek karşı kişi; odada (grup/ajans) odanın kendisiyle eşlenmiş
   * gösterim nesnesidir (id = conversation_id). Odada `room` dolu, `kind`
   * 'direct' dışıdır; DM'e özgü hiçbir akış (arama, fiyat, profil) oda için
   * bu alana güvenmez.
   */
  peer: ChatPeer;
  /** Oda türü; eski satırlar 'direct' olarak okunur. */
  kind: ConversationKind;
  /** Yalnız odalarda dolu: rol, kapasite, bildirim tercihi, ajans etiketi. */
  room: ChatRoom | null;
  /** Odada okunmamış ilk mesajın zamanı (ayraç için). */
  firstUnreadAt?: string | null;
  notifMode?: RoomNotifMode;
  muteUntil?: string | null;
  online: boolean;
  lastSeenAt: string | null;
  unreadCount: number;
  pinned: boolean;
  /**
   * Sigo'nun kurduğu sistem odası anahtarı (`room.settings.system_room`).
   * Mesajlar listesi bu satırı diğerlerinden önce, en üste sabitler.
   */
  systemRoom?: 'publishers' | null;
  archived: boolean;
  muted: boolean;
  lastReadAt: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageKind: MessageKind | null;
  /** Son mesaj kullanıcının kendisine aitse makbuz durumu (gitti/okundu tiki). */
  lastMessageStatus?: MessageStatus | null;
}

export type ConversationKind = 'direct' | 'group' | 'agency';

/** Kadınlara ilk mesaj açılış ücreti (sunucu `get_direct_message_fee` ile aynı). */
export const DIRECT_MESSAGE_FEE_COINS = 12;

export interface DirectMessageFee {
  enabled: boolean;
  eligible: boolean;
  required: boolean;
  unlocked: boolean;
  priceCoins: number;
  balanceTotal: number;
}

export type RoomNotifMode = 'all' | 'mentions' | 'mute';

export type RoomRole = 'owner' | 'admin' | 'member' | 'guest';

/** Oda kartının sunucu tarafında çözülen politikası (§11.4 sözleşmesi). */
export interface ChatRoom {
  conversationId: string;
  kind: Exclude<ConversationKind, 'direct'>;
  title: string;
  avatarUrl: string | null;
  ownerUserId: string | null;
  agencyId: string | null;
  isPrimary: boolean;
  isPlatform: boolean;
  archived: boolean;
  role: RoomRole | null;
  myRank: number;
  banned: boolean;
  left: boolean;
  notifMode: RoomNotifMode;
  muteUntil: string | null;
  muted: boolean;
  memberCount: number;
  memberLimit: number;
  overflow: boolean;
  canSend: boolean;
  slowModeSeconds: number;
  /** Yalnız yönetici satırlarında dolar (istemci davet kodunu üretemez). */
  inviteCode: string | null;
  settings: {
    canSend: 'all' | 'members' | 'admins';
    allowMedia: boolean;
    allowMemberList: boolean;
    announcementOnly: boolean;
    slowModeSeconds: number;
    /**
     * Ajans damgalı balonların rengi (oda ayarı). `ROOM_BUBBLE_COLORS` anahtarı;
     * sunucu beyaz listede olmayan bir değeri hiç saklamaz. Yoksa yerleşik vurgu
     * rengi kullanılır.
     */
    bubbleColor?: string;
    /**
     * "Sigo Yayıncılar" grubundaki erkek yükleme önerileri şeridi
     * (`settings.publisher_suggestions`). Yönetici/oda sahibi oda ayarlarından
     * kapatabilir; alan yoksa açık kabul edilir.
     */
    publisherSuggestions?: boolean;
    /** Platform sahibi denetim odası (`settings.oversight`); başlıkta rozet ve tanıtım kartı çizer. */
    oversight?: boolean;
    /** Şikayet mahkemesi odası (`settings.court`); başlıkta rozet ve tanıtım kartı çizer. */
    court?: boolean;
    /**
     * Sigo'nun kendi kurduğu sistem odası (`settings.system_room`). Şu an tek
     * değer `publishers` ("Sigo Yayıncılar"): kullanıcı yayıncı onayıyla otomatik
     * girer, oda listenin başına sabitlenir ve bildirimleri sessiz kanaldan gelir.
     */
    systemRoom?: string | null;
    /** Odanın Android bildirim kanalı (`settings.notify_channel`); yoksa varsayılan. */
    notifyChannel?: string | null;
    /** Odanın iOS/Android push ses dosyası (`settings.notify_sound`). */
    notifySound?: string | null;
  };
  agencyName: string | null;
  agencySlug: string | null;
  agencyUsername: string | null;
  agencyLogoUrl: string | null;
  agencyCoverUrl: string | null;
  createdAt: string | null;
  lastMessageAt: string | null;
}

/** Ajans kimliğiyle yazılmış mesajın doğrulanmış damgası. */
export interface AgencyAuthorStamp {
  id: string;
  name: string | null;
  slug: string | null;
  logoUrl: string | null;
  username: string | null;
  /** Anahtarı çeviren kişi; panel/audit gösterimi için. */
  byPerson: { id: string; username: string | null; firstName: string | null } | null;
}

/** Mesajdaki bahsetme bilgisi (@tüm ekip ve @kullanıcı). */
export interface MessageMentions {
  all: boolean;
  users: string[];
}

export interface OutgoingAttachment {
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  storageKey?: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
  durationMs?: number;
  width?: number;
  height?: number;
  metadata?: LocationMetadata | null;
  /** Caps çıkartması gönderimi: sunucu `send_sticker_message` yolunu seçer. */
  stickerId?: string;
  /** İyimser balonda hemen çıkartma çizmek için üretici özeti. */
  sticker?: StickerSnapshot | null;
  /** Tek kullanımlık (view once) fotoğraf/video olarak gönder. */
  viewOnce?: boolean;
  /** Tek kullanımlık kartta gösterilecek küçük bulanık önizleme (data URI). */
  preview?: string;
}

export interface QueuedMessage {
  conversationId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  replyToId: string | null;
  /** Tek ek (eski kuyruk kayıtları ve konum/hediye mesajları). */
  attachment?: OutgoingAttachment;
  /** Aynı mesajda gönderilen fotoğraf/video grubu (en fazla 20). */
  attachments?: OutgoingAttachment[];
  /**
   * Oda mesajı ajans kimliğiyle mi yazıldı? Yalnızca metinde kullanılır:
   * ajans sahibi/yöneticisinin yazıları odada otomatik olarak ajans adına
   * gider, fotoğraf/video ise kişinin kendi hesabından paylaşılır.
   */
  asAgency?: boolean;
  createdAt: string;
  attempts: number;
}
