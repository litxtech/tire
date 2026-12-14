import type { PublicProfile } from '@/features/profile/types';

export interface DiscoverUser extends PublicProfile {
  isOnline: boolean;
  lastSeenAt: string | null;
  /** Kullanıcı şu anda başkasıyla kabul edilmiş bir görüşmede. */
  inCall: boolean;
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
}
