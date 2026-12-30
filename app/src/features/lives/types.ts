import type { GiftDisplayEvent } from '@/features/gifts/types';

export type LiveStatus = 'live' | 'ended';
export type LiveEndReason = 'host_ended' | 'moderator_ended' | 'connection_lost';
export type LivePkStatus =
  | 'invited'
  | 'active'
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'ended';
/** Ortak yayın daveti, kabul edilmiş oturum ve kapanış hâlleri. */
export type LiveCoBroadcastStatus = LivePkStatus;
export type LiveCoBroadcastEndReason =
  | 'declined'
  | 'expired'
  | 'cancelled'
  | 'host_ended'
  | 'guest_left'
  | 'room_closed';

/** Yayın kartı: keşfet şeridi, liste ve sahne aynı biçimi kullanır. */
export interface LiveRoom {
  liveId: string;
  roomName: string;
  hostId: string;
  host: LiveHost | null;
  title: string;
  /** Yayıncının yazdığı uzun tanıtım metni; boşsa null. */
  description: string | null;
  status: LiveStatus;
  startedAt: string;
  endedAt: string | null;
  endReason: LiveEndReason | null;
  /** Yayıncının sunucuya ulaştığı son an; uygulama kapanınca donar. */
  hostSeenAt: string | null;
  viewerCount: number;
  peakViewers: number;
  giftCoins: number;
  giftCount: number;
  pkBattleId: string | null;
  /** Açık ortak yayın kaydının kimliği (davet veya aktif); yoksa null. */
  cobroadcastId: string | null;
  /** Şu an ekranda ikinci yüz olan izleyici; tek kişilik yayında null. */
  cohostId: string | null;
  /** İkinci yüzün kart verisi; yalnızca aktif ortak yayında dolar. */
  cohost: LiveHost | null;
  /** Ekranda kaç yüz var: 1 tek, 2 ortak yayın. */
  onCamera: number;
  isHost: boolean;
}

export interface LiveHost {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  countryCode: string | null;
  verified: boolean;
}

export type LivePkSide = 'a' | 'b';

/** PK (yayınlar arası yarış) durumu; skorlar hediyelerden beslenir. */
export interface LivePkBattle {
  battleId: string;
  status: LivePkStatus;
  initiatedBy: string;
  roomA: string;
  roomB: string;
  hostA: string;
  hostAName: string;
  hostAAvatar: string | null;
  hostAVerified: boolean;
  hostB: string;
  hostBName: string;
  hostBAvatar: string | null;
  hostBVerified: boolean;
  /** İki odanın paket üretildiği andaki izleyici sayıları (davet kartı için). */
  viewerCountA: number;
  viewerCountB: number;
  scoreA: number;
  scoreB: number;
  winnerHostId: string | null;
  endReason: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  startedAt: string | null;
  endsAt: string | null;
  endedAt: string | null;
}

/** PK galibiyet sıralamasındaki tek yayıncı satırı. */
export interface LivePkLeaderEntry {
  rank: number;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  verified: boolean;
  wins: number;
  coins: number;
  lastWinAt: string | null;
}

export interface LivePkLeaderboard {
  totalHosts: number;
  totalBattles: number;
  entries: LivePkLeaderEntry[];
  /** İstek sahibi ilk N dışında kaldıysa kendi sırası yine burada gelir. */
  me: LivePkLeaderEntry | null;
}

/** Yayındaki bir izleyici; izleyici listesi RPC'sinden gelir. */
export interface LiveViewer {
  userId: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  verified: boolean;
  joinedAt: string | null;
}

/**
 * Aynı odada iki yüz (TikTok "iki pencere"). PK'den farkı: PK iki ayrı odanın
 * yarışmasıdır, ortak yayın tek odada ikinci bir yayıncıdır. Ödül bölüşümünün
 * parasal gerçeği kazanç defterindedir; coins_host/coins_guest yalnızca panel
 * etiketidir.
 */
export interface LiveCoBroadcast {
  cobroadcastId: string;
  liveId: string;
  roomName: string;
  status: LiveCoBroadcastStatus;
  initiatedBy: string;
  hostId: string;
  hostName: string;
  hostAvatar: string | null;
  guestId: string;
  guestName: string;
  guestAvatar: string | null;
  coinsHost: number;
  coinsGuest: number;
  endReason: LiveCoBroadcastEndReason | null;
  createdAt: string | null;
  /** Yalnızca davet aşamasında dolu; kabul edilince sonsuza kadar açık. */
  expiresAt: string | null;
  decidedAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
}

/** Yayıncının davet edebileceği, odada şu an görünen izleyici. */
export interface LiveCoHostCandidate {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  seenAt: string | null;
}

/** Bölüşen ödüalde ekrandaki her yüzün payı; sunucu kazanç defterinden yazar. */
export interface LiveGiftEarner {
  userId: string;
  displayName: string;
  coins: number;
}

/** Canlı yayın hediyesi: hedef oda, animasyon kuyruğu için oda kimliğiyle gelir. */
export interface LiveGiftEvent extends GiftDisplayEvent {
  giftAssetKey: string;
  liveId: string;
  roomId: string;
  /** Ortak yayında iki yüz, tekil hedefte bir yüz. */
  earners: LiveGiftEarner[];
  /** Ödül ekrandaki yayıncılar arasında paylandı mı? */
  split: boolean;
}

/** Sahneye ait birleşik durum; Realtime ve RPC aynı nesneyi doldurur. */
export interface LiveState {
  live: LiveRoom | null;
  pk: LivePkBattle | null;
  /** Odanın açık ortak yayını; get_live ve heartbeat_live taşır. */
  co: LiveCoBroadcast | null;
}

/**
 * Worker'ın oda başına verdiği rol. Kamera hakkı kullanıcının iddiasından
 * değil, veritabanındaki davetten gelir: 'cohost' kabul edilmiş ortaktır.
 */
export type LiveTokenRole = 'host' | 'cohost' | 'viewer';

export interface LiveToken {
  token: string;
  url: string;
  identity: string;
  room: string;
  liveId: string;
  /** Toplu uçta dönmez; yalnız tek oda ucu yayar. */
  hostId?: string;
  role: LiveTokenRole;
}

/** /live/tokens cevabı: url ve identity ortak, token oda başına. */
export interface LiveTokenBatch {
  url: string;
  identity: string;
  items?: Record<string, { token: string; room: string; role: LiveTokenRole }>;
  server_time?: string;
}
