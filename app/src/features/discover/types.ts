import type { PublicProfile } from '@/features/profile/types';

export interface DiscoverUser extends PublicProfile {
  /** Kullan�c�n�n ke�fet kart� i�in se�ti�i g�nderi foto�raf�; yoksa null. */
  coverUrl: string | null;
  isOnline: boolean;
  lastSeenAt: string | null;
  /** Kullanıcı şu anda başkasıyla kabul edilmiş bir görüşmede. */
  inCall: boolean;
  /**
   * Kullanıcının kendi cihazından ölçüp bildirdiği API gidiş-dönüş süresi (ms).
   * Yalnızca çevrimiçi ve örneği tazeyse sunucudan gelir; aksi halde null.
   */
  pingMs?: number | null;
  /** Sunucu doğrulamalı VIP durumu (yalnızca rozet/gösterim için). */
  isVip: boolean;
}

export interface DiscoverFilters {
  countryCodes: string[];
  onlineOnly: boolean;
  minPrice: number;
  maxPrice: number;
  search: string;
  /** VIP filtresi: konuşulan diller. VIP olmayanlarda sunucu yok sayar. */
  languageCodes: string[];
  /** VIP filtresi: yaş aralığı (18+). */
  minAge: number | null;
  maxAge: number | null;
  /** VIP filtresi: yalnızca görüşmeye hazır kullanıcılar. */
  videoReady: boolean;
}

export interface ProfilePresence {
  isOnline: boolean;
  lastSeenAt: string | null;
  /** Karşı tarafın bildirdiği taze indirme hızı (Mbps); yoksa null. */
  speedMbps: number | null;
}

/** Keşfet sıralamasında son satırın konumu; sonraki sayfa buradan devam eder. */
export interface DiscoverCursor {
  snapshotAt: string;
  hasAvatar: boolean;
  isOnline: boolean;
  sortScore: number;
  createdAt: string;
  id: string;
}

export type DiscoverPaginationMode = 'cursor' | 'offset';
