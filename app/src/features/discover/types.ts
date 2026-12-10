import type { PublicProfile } from '@/features/profile/types';

export interface DiscoverUser extends PublicProfile {
  isOnline: boolean;
  lastSeenAt: string | null;
}

export interface DiscoverFilters {
  countryCodes: string[];
  onlineOnly: boolean;
  minPrice: number;
  maxPrice: number;
  search: string;
}

export interface ProfilePresence {
  isOnline: boolean;
  lastSeenAt: string | null;
}
