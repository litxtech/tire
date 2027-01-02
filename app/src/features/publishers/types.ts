/**
 * Sigo Yayıncılar · yönetici canlı özet ve kişi sosyal özet tipleri.
 *
 * Sunucu sözleşmesi: 20270613000000_publishers_group_telegram_admin.sql
 * `admin_publishers_group_members`, `admin_person_social` ve
 * `admin_chat_send_message` RPC'lerinin döndürdüğü jsonb anahtarlarıyla
 * birebir aynıdır.
 */

export interface PublisherMemberEarnings {
  available_usd: number;
  pending_usd: number;
  in_transaction_usd: number;
  withdrawn_usd: number;
  lifetime_coins: number;
}

export interface PublisherMemberWithdrawal {
  at: string;
  amount_minor: number;
  currency: string;
  status: string;
  resolved_at: string | null;
}

export interface PublisherMemberReputation {
  ratings_count: number;
  respectful: number;
  neutral: number;
  disrespectful: number;
  score: number | null;
}

export interface PublisherMemberPartner {
  user_id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
  calls: number;
  minutes: number;
}

export interface PublisherMemberActiveCall {
  call_id: string;
  status: string;
  started_at: string;
  answered_at: string | null;
  incoming: boolean;
  peer_id: string;
  peer_name: string;
  peer_username: string | null;
  peer_avatar_url: string | null;
}

export interface PublisherMemberDevice {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  last_seen_at: string | null;
}

export interface PublisherGroupMember {
  user_id: string;
  username: string | null;
  name: string;
  avatar_url: string | null;
  role: string | null;
  joined_at: string | null;
  banned_at: string | null;
  is_publisher: boolean;
  publisher_granted_at: string | null;
  identity_verified: boolean;
  account_status: string;
  vip: boolean;
  price_per_minute: number;
  online: boolean;
  last_seen_at: string | null;
  today_minor: number;
  today_coins: number;
  today_calls: number;
  today_minutes: number;
  calls_30d: number;
  minutes_30d: number;
  answer_rate_30d: number;
  total_minutes: number;
  last_call_at: string | null;
  earnings: PublisherMemberEarnings;
  wallet_coins: number;
  last_withdrawal: PublisherMemberWithdrawal | null;
  reputation: PublisherMemberReputation;
  friends_count: number;
  blocked_count: number;
  blocked_by_count: number;
  top_partner: PublisherMemberPartner | null;
  active_call: PublisherMemberActiveCall | null;
  device: PublisherMemberDevice | null;
}

export interface PublisherGroupMembersResponse {
  conversation_id: string;
  generated_at: string;
  total: number;
  members: PublisherGroupMember[];
}

/** Kişi sosyal özeti (`admin_person_social`). */
export interface SocialPersonRef {
  user_id: string;
  name: string;
  username: string | null;
  avatar_url: string | null;
}

export interface SocialBlockRow extends SocialPersonRef {
  created_at: string;
}

export interface SocialFriendRow extends SocialPersonRef {
  friendship_id: string;
  since: string | null;
  online: boolean;
}

export interface SocialRatingRow extends SocialPersonRef {
  rater_id: string;
  respect: number;
  tags: string[] | null;
  created_at: string;
}

export interface SocialClientRow {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  browser: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
}

export interface SocialDeviceRow {
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  device_brand: string | null;
  is_emulator: boolean | null;
  app_version: string | null;
  first_seen_at: string | null;
  last_seen_at: string | null;
}

export interface SocialReputation {
  ratings_count: number;
  respectful: number;
  neutral: number;
  disrespectful: number;
  score: number | null;
  tags: Record<string, number> | null;
  updated_at: string | null;
}

export interface SocialUsage {
  minutes_today: number;
  minutes_7d: number;
  minutes_30d: number;
  minutes_total: number;
  session_count: number;
  first_started_at: string | null;
  last_started_at: string | null;
}

export interface SocialSession {
  id: string;
  started_at: string;
  last_seen_at: string | null;
  ended_at: string | null;
  minutes: number;
  platform: string | null;
  os_name: string | null;
  os_version: string | null;
  device_model: string | null;
  app_version: string | null;
  city: string | null;
  source: string | null;
}

export interface SocialGiftSummary {
  received_coins: number;
  sent_coins: number;
  received_count: number;
  sent_count: number;
  received: { gift_id: string; qty: number; coins: number }[];
  sent: { gift_id: string; qty: number; coins: number }[];
}

export interface SocialWithdrawal {
  id: string;
  amount_minor: number;
  currency: string;
  status: string;
  requested_at: string;
  resolved_at: string | null;
  provider: string | null;
  failure_reason: string | null;
}

export interface PersonSocialResponse {
  user_id: string;
  client: SocialClientRow[];
  devices: SocialDeviceRow[];
  blocks: {
    blocked: SocialBlockRow[];
    blocked_by: SocialBlockRow[];
    blocked_count: number;
    blocked_by_count: number;
  };
  friends: {
    accepted: SocialFriendRow[];
    accepted_count: number;
    pending_incoming: number;
    pending_outgoing: number;
  };
  reputation: SocialReputation;
  ratings: SocialRatingRow[];
  login: {
    login_count: number;
    first_login_at: string | null;
    last_login_at: string | null;
  };
  presence: {
    last_seen_at: string | null;
    online: boolean;
  };
  settings: {
    show_last_seen: boolean;
    show_read_receipts: boolean;
    language: string | null;
  };
  usage: SocialUsage;
  sessions: SocialSession[];
  gifts: SocialGiftSummary;
  withdrawals: SocialWithdrawal[];
}

export interface AdminChatSendResult {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  kind: string;
  created_at: string;
}
