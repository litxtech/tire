/** Yönetim üst çubuğundaki canlı aktif kullanıcı sayaç/liste tipleri. */

export interface ActivePurchaseRow {
  id: string;
  package_name: string;
  package_code: string | null;
  provider: string | null;
  platform: string | null;
  amount_minor: number;
  currency: string | null;
  total_coins: number;
  paid_at: string | null;
}

export interface ActiveUserRow {
  user_id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
  country_code: string | null;
  country_name: string | null;
  city: string | null;
  platform: string | null;
  platform_label: string | null;
  current_page: string | null;
  page_label: string | null;
  session_started_at: string | null;
  registered_at: string | null;
  last_seen_at: string | null;
  last_action: string | null;
  last_action_label: string | null;
  last_action_at: string | null;
  ago_minutes: number;
  has_paid: boolean;
  paid_count: number;
  total_paid_minor: number;
  total_paid_coins: number;
  currency: string | null;
  last_paid_at: string | null;
  purchases: ActivePurchaseRow[];
}

export interface ActiveUserCountResponse {
  count: number;
  active_seconds: number;
  generated_at: string;
}

export interface ActiveUsersListResponse {
  total: number;
  rows: ActiveUserRow[];
  active_seconds: number;
  generated_at: string;
}
