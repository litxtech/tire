import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/services/supabase';
import { accountDisplayEmail } from '@/features/identitySwitch/personalAccount';

/**
 * Cihazda daha önce oturum açmış hesaplar. Amaç, giriş lobisinde avatar
 * olarak listelenip tek dokunuşla oturumun geri yüklenmesi. Yenileme
 * belirteçleri cihazda saklanır; kaldırma yalnızca bu cihazdaki kaydı siler.
 */
const STORAGE_KEY = 'sigo.auth.saved-accounts.v1';
const MAX_ACCOUNTS = 5;

export interface SavedAccount {
  userId: string;
  email: string | null;
  username: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  lastUsedAt: string;
}

interface ProfileSnapshot {
  username?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  avatar_url?: string | null;
}

function isSavedAccount(value: unknown): value is SavedAccount {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return typeof record.userId === 'string' && record.userId.length > 0;
}

function parseAccounts(raw: string | null): SavedAccount[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedAccount);
  } catch {
    return [];
  }
}

function sortAccounts(accounts: SavedAccount[]): SavedAccount[] {
  return [...accounts].sort((a, b) => (b.lastUsedAt ?? '').localeCompare(a.lastUsedAt ?? ''));
}

async function writeAccounts(accounts: SavedAccount[]): Promise<void> {
  const trimmed = sortAccounts(accounts).slice(0, MAX_ACCOUNTS);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed)).catch(() => undefined);
}

export async function loadSavedAccounts(): Promise<SavedAccount[]> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  return sortAccounts(parseAccounts(raw));
}

function displayNameFromProfile(profile: ProfileSnapshot | null): string | null {
  if (!profile) return null;
  const name = [profile.first_name, profile.last_name]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
  if (name) return name;
  return profile.username?.trim() || null;
}

/**
 * Oturum açan hesabı cihaz listesine ekler/günceller. `refreshProfile` yalnızca
 * gerçek girişlerde true verilir; belirteç yenilemelerinde ek sorgu yapılmaz.
 */
export async function rememberAccount(session: Session, refreshProfile: boolean): Promise<void> {
  const user = session.user;
  if (!user?.id) return;

  const accounts = await loadSavedAccounts();
  const existing = accounts.find((account) => account.userId === user.id);

  let username = existing?.username ?? null;
  let displayName = existing?.displayName ?? null;
  let avatarUrl = existing?.avatarUrl ?? null;

  if (refreshProfile || !existing || !existing.displayName || !existing.avatarUrl) {
    const { data } = await supabase
      .from('profiles')
      .select('username, first_name, last_name, avatar_url')
      .eq('id', user.id)
      .maybeSingle();
    const profile = (data as ProfileSnapshot | null) ?? null;
    username = profile?.username?.trim() || username;
    displayName = displayNameFromProfile(profile) ?? displayName;
    avatarUrl = profile?.avatar_url ?? avatarUrl;
  }

  const next: SavedAccount = {
    userId: user.id,
    email: accountDisplayEmail(user) ?? existing?.email ?? null,
    username,
    displayName,
    avatarUrl,
    accessToken: session.access_token ?? existing?.accessToken ?? null,
    refreshToken: session.refresh_token ?? existing?.refreshToken ?? null,
    lastUsedAt: new Date().toISOString(),
  };

  await writeAccounts([next, ...accounts.filter((account) => account.userId !== user.id)]);
}

export async function removeSavedAccount(userId: string): Promise<void> {
  const accounts = await loadSavedAccounts();
  await writeAccounts(accounts.filter((account) => account.userId !== userId));
}

/** Süresi geçmiş belirteçleri temizler; avatar ve isim listede kalır. */
export async function clearSavedAccountTokens(userId: string): Promise<void> {
  const accounts = await loadSavedAccounts();
  await writeAccounts(
    accounts.map((account) =>
      account.userId === userId
        ? { ...account, accessToken: null, refreshToken: null }
        : account
    )
  );
}

/**
 * Kayıtlı oturumla giriş yapar. Belirteç yoksa veya sunucu reddederse false
 * döner; çağıran taraf e-posta alanını doldurup şifreli girişe yönlendirir.
 */
export async function restoreSavedAccount(account: SavedAccount): Promise<boolean> {
  if (!account.accessToken || !account.refreshToken) return false;
  const { error } = await supabase.auth.setSession({
    access_token: account.accessToken,
    refresh_token: account.refreshToken,
  });
  if (error) {
    await clearSavedAccountTokens(account.userId);
    return false;
  }
  return true;
}
