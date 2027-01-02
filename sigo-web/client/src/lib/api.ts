import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import { acquisitionSignupMetadata } from './attribution';
import { env } from './env';
import { supabase } from './supabase';
import type {
  AppLanguage,
  ChatMessage,
  ChatPeer,
  CoinPackage,
  CoinTransaction,
  CoinWallet,
  ConversationSummary,
  DiscoverFilters,
  DiscoverUser,
  Gender,
  MessageKind,
  MyProfile,
  PublicProfile,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string | null;

  constructor(message: string, status = 0, code: string | null = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

function rawMessage(error: unknown): string {
  if (!error) return '';
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (typeof error === 'object' && 'message' in error) {
    return String((error as { message?: unknown }).message ?? '');
  }
  return '';
}

export function friendlyError(error: unknown): string {
  const message = rawMessage(error);
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (lower.includes('email not confirmed')) return 'Confirm your email first. Check your inbox for the 6-digit code.';
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Try signing in.';
  }
  if (lower.includes('username_taken')) return 'That username is already taken.';
  if (lower.includes('underage')) return 'You must be at least 18 to use Sigo.';
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Too many attempts. Wait a minute and try again.';
  }
  if (lower.includes('password should be')) return 'Use at least 8 characters with a letter and a number.';
  if (lower.includes('invalid token') || lower.includes('token has expired')) {
    return 'That code is wrong or expired. Request a new one.';
  }
  if (lower.includes('blocked')) return 'You can’t message this person.';
  if (lower.includes('peer_unavailable')) return 'This person is unavailable right now.';
  if (lower.includes('insufficient_balance')) return 'You need more coins for this action.';
  if (lower.includes('payment_not_configured')) {
    return 'Web checkout is not active yet. Card and wallet payments open once the payment account is approved.';
  }
  if (lower.includes('checkout_unavailable')) {
    return 'Secure checkout could not start. Please try again in a moment.';
  }
  if (lower.includes('platform_not_supported')) {
    return 'Please complete this purchase on the sigochat.com web checkout.';
  }
  if (lower.includes('package_not_found') || lower.includes('product_not_found')) {
    return 'This product is no longer available. Refresh and try again.';
  }
  if (lower.includes('product_price_unavailable')) {
    return 'Pricing for your region is unavailable right now.';
  }
  if (lower.includes('no_web_subscription')) {
    return 'No active web VIP subscription was found for this account.';
  }
  if (lower.includes('portal_unavailable')) {
    return 'Subscription management is unavailable right now. Please try again later.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error. Check your connection and try again.';
  }
  return message || 'Something went wrong. Please try again.';
}

function throwIf(error: unknown, fallback: string): never {
  if (error) throw new ApiError(friendlyError(error), 0, rawMessage(error));
  throw new ApiError(fallback);
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

export interface SignUpInput {
  email: string;
  password: string;
  username: string;
  birthDate: string;
  countryCode: string;
  gender: Gender | null;
  language: AppLanguage;
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('is_username_available', {
    p_username: username.trim().toLowerCase(),
  });
  if (error) throw new ApiError(friendlyError(error));
  return data === true;
}

export async function signUpWithEmail(input: SignUpInput): Promise<{ needsVerification: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email: input.email.trim().toLowerCase(),
    password: input.password,
    options: {
      data: {
        username: input.username.trim().toLowerCase(),
        birth_date: input.birthDate,
        country_code: input.countryCode,
        gender: input.gender ?? undefined,
        language: input.language,
        ...acquisitionSignupMetadata(),
      },
    },
  });
  if (error) throw new ApiError(friendlyError(error), 0, error.code ?? null);
  return { needsVerification: !data.session };
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) throw new ApiError(friendlyError(error), 0, error.code ?? null);
}

export type SocialProvider = 'google' | 'apple' | 'x' | 'twitch';

/**
 * Web sitesindeki sosyal giriş. Kullanıcı sağlayıcı sayfasına yönlendirilir,
 * dönüşte `/app/auth/callback` sayfası oturumu alır. Bu adresin Supabase
 * Auth "Redirect URLs" listesinde bulunması gerekir.
 */
export async function signInWithSocial(provider: SocialProvider): Promise<void> {
  const redirectTo = `${window.location.origin}/app/auth/callback`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo },
  });
  if (error) throw new ApiError(friendlyError(error), 0, error.code ?? null);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw new ApiError(friendlyError(error));
}

export async function sendVerificationCode(email: string): Promise<void> {
  const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim().toLowerCase() });
  if (error) throw new ApiError(friendlyError(error));
}

export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    type: 'signup',
    email: email.trim().toLowerCase(),
    token: token.trim(),
  });
  if (error) throw new ApiError(friendlyError(error));
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase());
  if (error) throw new ApiError(friendlyError(error));
}

export async function verifyRecoveryCode(email: string, token: string): Promise<void> {
  const { error } = await supabase.auth.verifyOtp({
    type: 'recovery',
    email: email.trim().toLowerCase(),
    token: token.trim(),
  });
  if (error) throw new ApiError(friendlyError(error));
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new ApiError(friendlyError(error));
}

export async function fetchOnboardingCompleted(userId: string): Promise<boolean | null> {
  const { data, error } = await supabase
    .from('profiles_private')
    .select('onboarding_completed')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return null;
  return (data as { onboarding_completed?: boolean } | null)?.onboarding_completed ?? null;
}

export async function completeOnboarding(input: {
  username: string;
  birthDate: string;
  countryCode: string;
  language: AppLanguage;
  gender: Gender | null;
  firstName?: string | null;
  lastName?: string | null;
  userId: string;
}): Promise<void> {
  // Ad, soyad ve cinsiyet `profiles` tablosuna doğrudan yazılır; kayıt
  // RPC'sinden önce yapılır ki yazma başarısız olursa akış yeniden denenebilir.
  const profilePatch: { gender?: Gender; first_name?: string | null; last_name?: string | null } = {
    first_name: (input.firstName ?? '').trim() || null,
    last_name: (input.lastName ?? '').trim() || null,
  };
  if (input.gender) profilePatch.gender = input.gender;
  const { error: profileError } = await supabase
    .from('profiles')
    .update(profilePatch)
    .eq('id', input.userId);
  if (profileError) throw new ApiError(friendlyError(profileError));
  const { error } = await supabase.rpc('complete_onboarding', {
    p_username: input.username.trim().toLowerCase(),
    p_birth_date: input.birthDate,
    p_country_code: input.countryCode,
    p_language: input.language,
  });
  if (error) throw new ApiError(friendlyError(error));
}

/* ------------------------------------------------------------------ */
/* Profiles                                                            */
/* ------------------------------------------------------------------ */

const PUBLIC_COLUMNS =
  'id, public_id, username, first_name, last_name, bio, avatar_url, country_code, gender, identity_verified, identity_gender, price_per_minute, created_at';

interface PublicProfileRow {
  id: string;
  public_id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  gender: Gender | null;
  identity_verified?: boolean | null;
  identity_gender?: string | null;
  price_per_minute: number;
  created_at: string;
}

export function mapPublicProfile(row: PublicProfileRow): PublicProfile {
  return {
    id: row.id,
    publicId: row.public_id,
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    countryCode: row.country_code,
    gender: row.gender,
    identityVerified: row.identity_verified === true,
    identityGender:
      row.identity_gender === 'male' || row.identity_gender === 'female'
        ? row.identity_gender
        : null,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
  };
}

export async function fetchMyProfile(userId: string): Promise<MyProfile> {
  const [profileRes, privateRes, verificationRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(`${PUBLIC_COLUMNS}, avatar_key, discoverable`)
      .eq('id', userId)
      .single(),
    supabase
      .from('profiles_private')
      .select('user_id, birth_date, language, role, status, show_last_seen, updated_at')
      .eq('user_id', userId)
      .single(),
    supabase.from('age_verifications').select('status').eq('user_id', userId).maybeSingle(),
  ]);

  if (profileRes.error) throw new ApiError(friendlyError(profileRes.error));
  if (privateRes.error) throw new ApiError(friendlyError(privateRes.error));

  const profile = profileRes.data as PublicProfileRow & {
    avatar_key: string | null;
    discoverable: boolean;
  };
  const priv = privateRes.data as {
    birth_date: string;
    language: AppLanguage;
    role: MyProfile['role'];
    status: MyProfile['status'];
    show_last_seen: boolean;
    updated_at: string;
  };

  return {
    ...mapPublicProfile(profile),
    avatarKey: profile.avatar_key,
    discoverable: profile.discoverable,
    birthDate: priv.birth_date,
    language: priv.language,
    role: priv.role,
    status: priv.status,
    showLastSeen: priv.show_last_seen,
    verificationStatus:
      (verificationRes.data as { status?: MyProfile['verificationStatus'] } | null)?.status ??
      'declared',
    updatedAt: priv.updated_at,
  };
}

export async function fetchPublicProfileById(userId: string): Promise<PublicProfile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PUBLIC_COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new ApiError(friendlyError(error));
  return data ? mapPublicProfile(data as PublicProfileRow) : null;
}

export async function updateMyProfile(
  userId: string,
  input: {
    username: string;
    firstName: string | null;
    lastName: string | null;
    bio: string | null;
    countryCode: string;
    gender: Gender | null;
    pricePerMinute: number;
    discoverable: boolean;
  },
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      username: input.username.trim().toLowerCase(),
      first_name: input.firstName?.trim() || null,
      last_name: input.lastName?.trim() || null,
      bio: input.bio?.trim() || null,
      country_code: input.countryCode.toUpperCase(),
      gender: input.gender,
      price_per_minute: input.pricePerMinute,
      discoverable: input.discoverable,
    })
    .eq('id', userId);
  if (error) throw new ApiError(friendlyError(error));
}

export async function updatePrivacy(userId: string, showLastSeen: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles_private')
    .update({ show_last_seen: showLastSeen })
    .eq('user_id', userId);
  if (error) throw new ApiError(friendlyError(error));
}

export async function updateDiscoverable(userId: string, discoverable: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ discoverable })
    .eq('id', userId);
  if (error) throw new ApiError(friendlyError(error));
}

export async function updateLanguage(userId: string, language: AppLanguage): Promise<void> {
  const { error } = await supabase
    .from('profiles_private')
    .update({ language })
    .eq('user_id', userId);
  if (error) throw new ApiError(friendlyError(error));
}

export async function updateAvatar(
  userId: string,
  avatarUrl: string | null,
  avatarKey: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ avatar_url: avatarUrl, avatar_key: avatarKey })
    .eq('id', userId);
  if (error) throw new ApiError(friendlyError(error));
}

export interface UploadedFile {
  key: string;
  size: number;
  contentType: string;
  url: string;
}

export async function uploadFile(file: File, folder: string): Promise<UploadedFile> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Your session has expired. Sign in again.', 401);

  const body = new FormData();
  body.append('file', file);
  body.append('folder', folder);

  const res = await fetch(`${env.mediaApiUrl}/upload`, {
    method: 'POST',
    headers: { authorization: `Bearer ${session.access_token}` },
    body,
  });

  if (!res.ok) {
    let message = 'Upload failed.';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) message = payload.error === 'unauthorized' ? 'Sign in again to upload.' : payload.error;
    } catch {
      // keep default
    }
    throw new ApiError(message, res.status);
  }

  return (await res.json()) as UploadedFile;
}

export interface IdentityBadge {
  verified: boolean;
  gender: 'male' | 'female' | null;
}

export async function fetchIdentityBadges(userIds: string[]): Promise<Map<string, IdentityBadge>> {
  const ids = [...new Set(userIds.filter(Boolean))].slice(0, 200);
  const result = new Map<string, IdentityBadge>();
  if (ids.length === 0) return result;
  const { data, error } = await supabase
    .from('profiles')
    .select('id, identity_verified, identity_gender, gender')
    .in('id', ids);
  if (error || !data) return result;
  for (const row of data as {
    id: string;
    identity_verified: boolean | null;
    identity_gender: string | null;
    gender: string | null;
  }[]) {
    const gender =
      row.identity_gender === 'male' || row.identity_gender === 'female'
        ? row.identity_gender
        : row.gender === 'male' || row.gender === 'female'
          ? row.gender
          : null;
    result.set(row.id, { verified: row.identity_verified === true, gender });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Discover                                                            */
/* ------------------------------------------------------------------ */

interface DiscoverRow {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  country_code: string | null;
  price_per_minute: number;
  created_at: string;
  is_online: boolean;
  last_seen_at: string | null;
  is_vip?: boolean | null;
}

export async function fetchDiscoverUsers(
  filters: DiscoverFilters,
  limit: number,
  offset: number,
): Promise<DiscoverUser[]> {
  const args = {
    p_country_codes: filters.countryCodes.length > 0 ? filters.countryCodes : null,
    p_online_only: filters.onlineOnly,
    p_min_price: filters.minPrice,
    p_max_price: filters.maxPrice,
    p_search: filters.search.trim() || null,
    p_limit: limit,
    p_offset: offset,
    p_language_codes: filters.languageCodes.length > 0 ? filters.languageCodes : null,
    p_min_age: filters.minAge,
    p_max_age: filters.maxAge,
    p_video_ready: filters.videoReady,
  };

  let { data, error } = await supabase.rpc('discover_users', args);
  if (error) {
    // Older deployments expose the seven-argument version. Keep the page usable.
    const fallback = await supabase.rpc('discover_users', {
      p_country_codes: args.p_country_codes,
      p_online_only: args.p_online_only,
      p_min_price: args.p_min_price,
      p_max_price: args.p_max_price,
      p_search: args.p_search,
      p_limit: args.p_limit,
      p_offset: args.p_offset,
    });
    data = fallback.data;
    error = fallback.error;
  }
  if (error) throw new ApiError(friendlyError(error));

  const users = ((data ?? []) as DiscoverRow[]).map<DiscoverUser>((row) => ({
    id: row.id,
    publicId: '',
    username: row.username,
    firstName: row.first_name,
    lastName: row.last_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    countryCode: row.country_code,
    gender: null,
    identityVerified: false,
    identityGender: null,
    pricePerMinute: row.price_per_minute,
    createdAt: row.created_at,
    isOnline: Boolean(row.is_online),
    lastSeenAt: row.last_seen_at,
    inCall: false,
    isVip: Boolean(row.is_vip),
  }));

  if (users.length > 0) {
    const ids = users.map((user) => user.id);
    const [badges, busy] = await Promise.all([
      fetchIdentityBadges(ids),
      supabase
        .rpc('get_users_presence', { p_user_ids: ids })
        .then(({ data: presence }) => {
          const set = new Set<string>();
          for (const row of (presence ?? []) as { user_id: string; in_call: boolean }[]) {
            if (row.in_call) set.add(row.user_id);
          }
          return set;
        }, () => new Set<string>()),
    ]);
    for (const user of users) {
      const badge = badges.get(user.id);
      user.identityVerified = badge?.verified ?? false;
      user.identityGender = badge?.gender ?? null;
      user.inCall = busy.has(user.id);
    }
  }

  return users;
}

export async function touchPresence(): Promise<void> {
  await supabase.rpc('touch_presence');
}

export async function markPresenceOffline(): Promise<void> {
  await supabase.rpc('mark_presence_offline');
}

/* ------------------------------------------------------------------ */
/* Messages                                                            */
/* ------------------------------------------------------------------ */

interface RawPeer {
  id: string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  country_code: string | null;
  language?: string | null;
}

interface RawMessage {
  id: string;
  conversation_id: string;
  sender_id: string;
  client_id: string;
  body: string | null;
  kind: MessageKind;
  reply_to_id: string | null;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_for_all: boolean;
  created_at: string;
  sender: RawPeer;
  attachments: {
    id: string;
    kind: MessageAttachmentKind;
    url: string;
    file_name: string | null;
    content_type: string | null;
    size_bytes: number | null;
    duration_ms: number | null;
    width: number | null;
    height: number | null;
  }[];
  reactions: { user_id: string; emoji: string }[];
  receipts: { user_id: string; delivered_at: string | null; read_at: string | null }[];
  translations: Record<string, string> | null;
}

type MessageAttachmentKind = 'image' | 'video' | 'audio' | 'file' | 'location';

interface RawConversation {
  id: string;
  peer: RawPeer;
  online: boolean;
  last_seen_at: string | null;
  unread_count: number;
  pinned: boolean;
  archived: boolean;
  muted: boolean;
  last_read_at: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  last_message_kind: MessageKind | null;
}

function parsePeer(raw: RawPeer): ChatPeer {
  return {
    id: raw.id,
    username: raw.username,
    firstName: raw.first_name,
    lastName: raw.last_name,
    avatarUrl: raw.avatar_url,
    countryCode: raw.country_code,
    identityVerified: false,
    identityGender: null,
    language: raw.language ?? null,
  };
}

export function parseMessage(raw: RawMessage): ChatMessage {
  return {
    id: raw.id,
    conversationId: raw.conversation_id,
    senderId: raw.sender_id,
    clientId: raw.client_id,
    body: raw.body,
    kind: raw.kind,
    replyToId: raw.reply_to_id,
    editedAt: raw.edited_at,
    deletedAt: raw.deleted_at,
    deletedForAll: raw.deleted_for_all,
    createdAt: raw.created_at,
    sender: parsePeer(raw.sender),
    attachments: (raw.attachments ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      url: item.url,
      fileName: item.file_name,
      contentType: item.content_type,
      sizeBytes: item.size_bytes,
      durationMs: item.duration_ms,
      width: item.width,
      height: item.height,
    })),
    reactions: (raw.reactions ?? []).map((item) => ({ userId: item.user_id, emoji: item.emoji })),
    receipts: (raw.receipts ?? []).map((item) => ({
      userId: item.user_id,
      deliveredAt: item.delivered_at,
      readAt: item.read_at,
    })),
    translations: raw.translations ?? {},
    status: 'sent',
  };
}

function parseConversation(raw: RawConversation): ConversationSummary {
  return {
    id: raw.id,
    peer: parsePeer(raw.peer),
    online: Boolean(raw.online),
    lastSeenAt: raw.last_seen_at,
    unreadCount: Number(raw.unread_count ?? 0),
    pinned: Boolean(raw.pinned),
    archived: Boolean(raw.archived),
    muted: Boolean(raw.muted),
    lastReadAt: raw.last_read_at,
    lastMessageAt: raw.last_message_at,
    lastMessagePreview: raw.last_message_preview,
    lastMessageKind: raw.last_message_kind,
  };
}

export async function listConversations(conversationId?: string): Promise<ConversationSummary[]> {
  const { data, error } = await supabase.rpc('list_conversations', {
    p_conversation_id: conversationId ?? null,
  });
  if (error) throw new ApiError(friendlyError(error));
  const conversations = ((data ?? []) as RawConversation[]).map(parseConversation);
  if (conversations.length > 0) {
    const badges = await fetchIdentityBadges(conversations.map((item) => item.peer.id));
    for (const conversation of conversations) {
      const badge = badges.get(conversation.peer.id);
      if (badge) {
        conversation.peer.identityVerified = badge.verified;
        conversation.peer.identityGender = badge.gender;
      }
    }
  }
  return conversations;
}

export async function fetchConversation(conversationId: string): Promise<ConversationSummary | null> {
  const rows = await listConversations(conversationId);
  return rows[0] ?? null;
}

export async function startDirectConversation(peerId: string): Promise<string> {
  const { data, error } = await supabase.rpc('start_direct_conversation', { p_peer: peerId });
  if (error) throw new ApiError(friendlyError(error));
  const id = (data as { conversation_id?: string } | null)?.conversation_id;
  if (!id) throw new ApiError('Could not start the conversation.');
  return id;
}

export async function fetchMessages(
  conversationId: string,
  before: string | null,
  limit = 40,
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const { data, error } = await supabase.rpc('get_messages', {
    p_conversation_id: conversationId,
    p_before: before,
    p_limit: limit,
  });
  if (error) throw new ApiError(friendlyError(error));
  const payload = data as { messages?: RawMessage[]; has_more?: boolean } | null;
  return {
    messages: (payload?.messages ?? []).map(parseMessage),
    hasMore: Boolean(payload?.has_more),
  };
}

export async function fetchMessage(messageId: string): Promise<ChatMessage> {
  const { data, error } = await supabase.rpc('get_message', { p_message_id: messageId });
  if (error) throw new ApiError(friendlyError(error));
  return parseMessage(data as RawMessage);
}

export interface OutgoingAttachment {
  kind: 'image' | 'video' | 'audio' | 'file' | 'location';
  url: string;
  storageKey?: string | null;
  fileName?: string | null;
  contentType?: string | null;
  sizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
}

export async function sendMessage(input: {
  conversationId: string;
  clientId: string;
  body: string | null;
  kind: MessageKind;
  attachments?: OutgoingAttachment[];
}): Promise<ChatMessage> {
  const attachments = input.attachments ?? [];
  if (attachments.length > 1) {
    const { data, error } = await supabase.rpc('send_media_message', {
      p_conversation_id: input.conversationId,
      p_client_id: input.clientId,
      p_body: input.body,
      p_kind: input.kind,
      p_reply_to: null,
      p_attachments: attachments.map((item) => ({
        kind: item.kind,
        url: item.url,
        storage_key: item.storageKey ?? null,
        file_name: item.fileName ?? null,
        content_type: item.contentType ?? null,
        size_bytes: item.sizeBytes == null ? null : Math.round(item.sizeBytes),
        duration_ms: null,
        width: item.width == null ? null : Math.round(item.width),
        height: item.height == null ? null : Math.round(item.height),
      })),
    });
    if (error) throw new ApiError(friendlyError(error));
    return parseMessage(data as RawMessage);
  }

  const attachment = attachments[0] ?? null;
  const { data, error } = await supabase.rpc('send_message', {
    p_conversation_id: input.conversationId,
    p_client_id: input.clientId,
    p_body: input.body,
    p_kind: input.kind,
    p_reply_to: null,
    p_attachment: attachment
      ? {
          kind: attachment.kind,
          url: attachment.url,
          storage_key: attachment.storageKey ?? null,
          file_name: attachment.fileName ?? null,
          content_type: attachment.contentType ?? null,
          size_bytes: attachment.sizeBytes == null ? null : Math.round(attachment.sizeBytes),
          duration_ms: null,
          width: attachment.width == null ? null : Math.round(attachment.width),
          height: attachment.height == null ? null : Math.round(attachment.height),
        }
      : null,
  });
  if (error) throw new ApiError(friendlyError(error));
  return parseMessage(data as RawMessage);
}

export async function markMessagesDelivered(conversationId: string): Promise<void> {
  await supabase.rpc('mark_messages_delivered', { p_conversation_id: conversationId });
}

export async function markMessagesRead(conversationId: string): Promise<void> {
  await supabase.rpc('mark_messages_read', { p_conversation_id: conversationId });
}

export async function translateText(text: string, target: string): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Sign in again to translate.');
  const res = await fetch(`${env.mediaApiUrl}/messages/translate`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ text, target }),
  });
  if (!res.ok) throw new ApiError(friendlyError(await res.text()));
  const payload = (await res.json()) as { translation?: string };
  if (!payload.translation) throw new ApiError('Translation is unavailable right now.');
  return payload.translation;
}

export type ChatRealtimeEvent = {
  table: 'messages' | 'message_receipts';
  event: string;
  payload: RealtimePostgresChangesPayload<Record<string, unknown>>;
};

/* ------------------------------------------------------------------ */
/* Coins                                                               */
/* ------------------------------------------------------------------ */

export async function fetchCoinPackages(): Promise<CoinPackage[]> {
  const { data, error } = await supabase
    .from('coin_packages')
    .select(
      'id, code, name, price_minor, web_price_minor, currency, base_coins, bonus_coins, web_base_coins, web_bonus_coins, total_coins, active, web_visible, web_only, sort_order, highlighted',
    )
    .eq('web_visible', true)
    .or('active.eq.true,web_only.eq.true')
    .order('sort_order', { ascending: true });
  if (error) throw new ApiError(friendlyError(error));
  return ((data ?? []) as {
    id: string;
    code: string;
    name: string;
    price_minor: number;
    web_price_minor: number | null;
    currency: 'USD';
    base_coins: number;
    bonus_coins: number;
    web_base_coins: number | null;
    web_bonus_coins: number | null;
    total_coins: number;
    active: boolean;
    sort_order: number;
    highlighted: boolean;
  }[]).map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    priceMinor: row.web_price_minor ?? row.price_minor,
    currency: row.currency,
    baseCoins: row.web_base_coins ?? row.base_coins,
    bonusCoins: row.web_bonus_coins ?? row.bonus_coins,
    totalCoins: (row.web_base_coins ?? row.base_coins) + (row.web_bonus_coins ?? row.bonus_coins),
    active: row.active,
    sortOrder: row.sort_order,
    highlighted: row.highlighted,
  }));
}

export async function fetchCoinWallet(userId: string): Promise<CoinWallet> {
  const { data, error } = await supabase
    .from('coin_wallets')
    .select('user_id, purchased_coins, bonus_coins, spent_coins, total_coins, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new ApiError(friendlyError(error));
  if (!data) throw new ApiError('Coin wallet not found.');
  const row = data as {
    user_id: string;
    purchased_coins: number;
    bonus_coins: number;
    spent_coins: number;
    total_coins: number;
    updated_at: string;
  };
  return {
    userId: row.user_id,
    purchasedCoins: row.purchased_coins,
    bonusCoins: row.bonus_coins,
    spentCoins: row.spent_coins,
    totalCoins: row.total_coins,
    updatedAt: row.updated_at,
  };
}

export async function fetchCoinTransactions(
  userId: string,
  limit = 20,
): Promise<CoinTransaction[]> {
  const { data, error } = await supabase
    .from('coin_ledger')
    .select('id, entry_type, coin_kind, delta, balance_before, balance_after, status, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw new ApiError(friendlyError(error));
  return ((data ?? []) as {
    id: string;
    entry_type: string;
    coin_kind: 'purchased' | 'bonus';
    delta: number;
    balance_before: number;
    balance_after: number;
    status: string;
    created_at: string;
  }[]).map((row) => ({
    id: row.id,
    entryType: row.entry_type,
    coinKind: row.coin_kind,
    delta: row.delta,
    balanceBefore: row.balance_before,
    balanceAfter: row.balance_after,
    status: row.status,
    createdAt: row.created_at,
  }));
}

export interface PaymentConfig {
  configured: boolean;
  provider: string | null;
  reason: string | null;
  mode?: 'live' | 'test' | null;
  methods?: string[] | 'automatic';
}

export async function fetchPaymentConfig(): Promise<PaymentConfig> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Sign in again.');
  const res = await fetch(`${env.mediaApiUrl}/payments/status`, {
    headers: { authorization: `Bearer ${session.access_token}` },
  });
  if (!res.ok) {
    return { configured: false, provider: null, reason: 'unavailable', mode: null, methods: 'automatic' };
  }
  return (await res.json()) as PaymentConfig;
}

function checkoutTimeout(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === 'function') return AbortSignal.timeout(ms);
  const controller = new AbortController();
  window.setTimeout(() => controller.abort(), ms);
  return controller.signal;
}

/** Bölge ve paket tutarına göre ön kontrol; ağ hatası kart reddi sayılmaz. */
export async function checkCardAvailability(amountMinor: number): Promise<boolean | null> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const res = await fetch(`${env.mediaApiUrl}/payments/card-availability?amountMinor=${amountMinor}`, {
    headers: { authorization: `Bearer ${session.access_token}` },
    signal: checkoutTimeout(5000),
    cache: 'no-store',
  });
  if (!res.ok) return null;
  const data = await res.json() as { available?: boolean | null };
  return typeof data.available === 'boolean' ? data.available : null;
}

export interface PurchaseStart {
  paymentId: string;
  status: 'pending' | 'requires_action';
  redirectUrl: string | null;
}

async function postCheckout(
  body: Record<string, unknown>,
  fallback: string,
): Promise<PurchaseStart> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Sign in again.', 401);
  const res = await fetch(`${env.mediaApiUrl}/payments/checkout`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ ...body, platform: 'web' }),
  });
  if (!res.ok) {
    let code = '';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) code = payload.error;
    } catch {
      // keep fallback
    }
    if (code) throw new ApiError(code, res.status, code);
    throw new ApiError(fallback, res.status);
  }
  return (await res.json()) as PurchaseStart;
}

export async function startCoinPurchase(packageId: string): Promise<PurchaseStart> {
  return await postCheckout({ packageId }, 'Checkout is unavailable right now.');
}

/**
 * Merkezi sağlayıcı akışı (UTOPAY test). Paket fiyatı sunucuda okunur;
 * tarayıcı tutar veya coin göndermez.
 *
 * `rail`, kullanıcının Coins/VIP ekranında seçtiği kanaldır ve rotayı belirleyen
 * `method`'tan ayrı gönderilir: kayıt hâlâ "card" olarak durur, sunucu yalnızca
 * sağlayıcının ödeme sayfasındaki yöntem listesini daraltır.
 */
export async function startCoinCharge(
  packageId: string,
  rail: 'card' | 'crypto' = 'card',
): Promise<PurchaseStart> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Sign in again.', 401);
  const locale = typeof navigator !== 'undefined' ? navigator.language : undefined;
  const res = await fetch(`${env.mediaApiUrl}/payments/charge`, {
    method: 'POST',
    signal: checkoutTimeout(45000),
    headers: {
      authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ packageId, method: 'card', rail, ...(locale ? { locale } : {}) }),
  });
  if (!res.ok) {
    let code = '';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) code = payload.error;
    } catch {
      // keep fallback
    }
    throw new ApiError(code || 'Checkout is unavailable right now.', res.status, code || undefined);
  }
  return (await res.json()) as PurchaseStart;
}

export async function startVipCheckout(productCode: string): Promise<PurchaseStart> {
  return await postCheckout({ productCode }, 'VIP checkout is unavailable right now.');
}

export async function openVipPortal(): Promise<void> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) throw new ApiError('Sign in again.', 401);
  const res = await fetch(`${env.mediaApiUrl}/payments/portal`, {
    method: 'POST',
    headers: { authorization: `Bearer ${session.access_token}` },
  });
  if (!res.ok) {
    let code = '';
    try {
      const payload = (await res.json()) as { error?: string };
      if (payload?.error) code = payload.error;
    } catch {
      // keep fallback
    }
    throw new ApiError(code || 'portal_unavailable', res.status, code || 'portal_unavailable');
  }
  const payload = (await res.json()) as { url?: string };
  if (!payload?.url) throw new ApiError('portal_unavailable', 502, 'portal_unavailable');
  window.location.assign(payload.url);
}

export interface CoinPaymentState {
  id: string;
  status: 'pending' | 'requires_action' | 'paid' | 'failed' | 'cancelled' | 'refunded';
  totalCoins: number;
  amountMinor: number;
  currency: string;
  provider: string | null;
  mode: 'test' | 'live' | null;
  test: boolean;
  testCreditedCoins: number;
}

/**
 * Sunucudaki ödeme kaydını okur. `refresh` yalnızca aralıklı olarak açılır;
 * sağlayıcıya her saniye istek atılmaz.
 */
export async function fetchCoinPaymentState(
  paymentId: string,
  refresh = false,
): Promise<CoinPaymentState | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) return null;
  const suffix = refresh ? '&refresh=1' : '';
  const res = await fetch(
    `${env.mediaApiUrl}/payments/order-status?id=${encodeURIComponent(paymentId)}${suffix}`,
    {
      headers: { authorization: `Bearer ${session.access_token}` },
      cache: 'no-store',
      signal: checkoutTimeout(20000),
    },
  );
  if (!res.ok) return null;
  const payload = (await res.json()) as {
    paymentId: string;
    status: CoinPaymentState['status'];
    provider?: string | null;
    mode?: 'test' | 'live' | null;
    test?: boolean;
    amountMinor: number;
    currency: string;
    coins: number;
    testCreditedCoins?: number;
  };
  return {
    id: payload.paymentId,
    status: payload.status,
    totalCoins: Number(payload.coins ?? 0),
    amountMinor: payload.amountMinor,
    currency: payload.currency,
    provider: payload.provider ?? null,
    mode: payload.mode ?? null,
    test: payload.test === true || payload.mode === 'test',
    testCreditedCoins: Number(payload.testCreditedCoins ?? 0),
  };
}

export interface VipPrice {
  countryCode: string;
  currency: string;
  priceMinor: number;
}

export interface VipProduct {
  code: string;
  displayName: string;
  billingPeriod: 'month' | 'year';
  sortOrder: number;
  prices: VipPrice[];
}

export interface VipSubscriptionInfo {
  id: string;
  productCode: string | null;
  productName: string | null;
  billingPeriod: 'month' | 'year' | null;
  platform: string;
  status: string;
  startedAt: string | null;
  expiresAt: string | null;
  graceUntil: string | null;
  autoRenew: boolean;
  cancelledAt: string | null;
  priceMinor: number | null;
  currency: string | null;
  countryCode: string | null;
}

export interface VipHistoryEntry {
  eventType: string;
  createdAt: string;
  productCode: string | null;
  platform: string | null;
}

export interface VipStatus {
  isVip: boolean;
  status: string;
  graceUntil: string | null;
  subscription: VipSubscriptionInfo | null;
  entitlements: string[];
  products: VipProduct[];
  history: VipHistoryEntry[];
}

export async function fetchVipStatus(): Promise<VipStatus> {
  const { data, error } = await supabase.rpc('get_my_vip_status');
  if (error) throw new ApiError(friendlyError(error));
  const raw = (data ?? {}) as Record<string, unknown>;
  const subscriptionRaw = raw.subscription as Record<string, unknown> | null | undefined;
  const productsRaw = Array.isArray(raw.products) ? (raw.products as Record<string, unknown>[]) : [];
  const historyRaw = Array.isArray(raw.history) ? (raw.history as Record<string, unknown>[]) : [];
  const subscription: VipSubscriptionInfo | null = subscriptionRaw
    ? {
        id: String(subscriptionRaw.id ?? ''),
        productCode: (subscriptionRaw.product_code as string | null) ?? null,
        productName: (subscriptionRaw.product_name as string | null) ?? null,
        billingPeriod:
          subscriptionRaw.billing_period === 'month' || subscriptionRaw.billing_period === 'year'
            ? subscriptionRaw.billing_period
            : null,
        platform: String(subscriptionRaw.platform ?? ''),
        status: String(subscriptionRaw.status ?? ''),
        startedAt: (subscriptionRaw.started_at as string | null) ?? null,
        expiresAt: (subscriptionRaw.expires_at as string | null) ?? null,
        graceUntil: (subscriptionRaw.grace_until as string | null) ?? null,
        autoRenew: subscriptionRaw.auto_renew === true,
        cancelledAt: (subscriptionRaw.cancelled_at as string | null) ?? null,
        priceMinor:
          typeof subscriptionRaw.price_minor === 'number' ? subscriptionRaw.price_minor : null,
        currency: (subscriptionRaw.currency as string | null) ?? null,
        countryCode: (subscriptionRaw.country_code as string | null) ?? null,
      }
    : null;
  return {
    isVip: raw.is_vip === true,
    status: String(raw.status ?? 'none'),
    graceUntil: (raw.grace_until as string | null) ?? null,
    subscription,
    entitlements: Array.isArray(raw.entitlements) ? raw.entitlements.map(String) : [],
    products: productsRaw.map((product) => ({
      code: String(product.code ?? ''),
      displayName: String(product.display_name ?? product.code ?? 'VIP'),
      billingPeriod: product.billing_period === 'year' ? 'year' : 'month',
      sortOrder: typeof product.sort_order === 'number' ? product.sort_order : 0,
      prices: (Array.isArray(product.prices) ? (product.prices as Record<string, unknown>[]) : []).map(
        (price) => ({
          countryCode: String(price.country_code ?? '*'),
          currency: String(price.currency ?? 'USD'),
          priceMinor: Number(price.price_minor ?? 0),
        }),
      ),
    })),
    history: historyRaw.map((entry) => ({
      eventType: String(entry.event_type ?? ''),
      createdAt: String(entry.created_at ?? ''),
      productCode: (entry.product_code as string | null) ?? null,
      platform: (entry.platform as string | null) ?? null,
    })),
  };
}
