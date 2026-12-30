import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { adminRpc, newIdempotencyKey } from '@/features/admin/api';

/**
 * Üstteki "Coin gönder" kartının servis katmanı.
 *
 * Cüzdan düzenlemesi sunucuda `admin_adjust_coin_wallet` ile yapılır: yetki
 * (`finance.adjust`), gerekçe uzunluğu ve ters yönde düzeltme kuralları
 * sunucudadır; işlem önce/sonra bakiyeleriyle denetim kaydına yazılır.
 * Bu dosya ayrıca son gönderilen kişileri telefon belleğinde tutar ki yönetici
 * aynı kişiye tekrar gönderirken aramak zorunda kalmasın.
 */

export type CoinKind = 'bonus' | 'purchased';

export interface CoinWalletResult {
  purchased_coins: number;
  bonus_coins: number;
  total_coins: number;
}

/** Hızlı dokunulabilen standart miktarlar. */
export const COIN_PRESETS: readonly number[] = [500, 1000, 2500, 5000, 10000];

/** Gerekçeyi yazmakla uğraşmayıp tek dokunuşla seçilebilecek hazır nedenler. */
export const COIN_REASON_PRESETS: readonly string[] = [
  'Promosyon',
  'Etkinlik ödülü',
  'Destek telafisi',
  'Hata düzeltmesi',
];

export const MIN_COIN_REASON = 3;

/** "1.250", "-250", "2 500" gibi girdileri tek tam sayıya çevirir. */
export function parseCoinInput(value: string): number {
  const cleaned = value.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '');
  if (!cleaned || cleaned === '-') return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function adjustCoinWallet(input: {
  userId: string;
  amount: number;
  kind: CoinKind;
  reason: string;
}): Promise<CoinWalletResult> {
  return adminRpc<CoinWalletResult>('admin_adjust_coin_wallet', {
    p_user_id: input.userId,
    p_bonus_delta: input.kind === 'bonus' ? input.amount : 0,
    p_purchased_delta: input.kind === 'purchased' ? input.amount : 0,
    p_reason: input.reason.trim(),
    p_idempotency_key: newIdempotencyKey(),
  });
}

/* ------------------------------------------------------------------ recents */

export interface CoinRecipient {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  public_id: string | null;
  amount: number;
  kind: CoinKind;
  at: string;
}

const RECENTS_KEY = 'sigo.admin.coinRecents.v1';
const RECENTS_LIMIT = 6;

let recents: CoinRecipient[] = [];
let hydrated = false;
const recentsListeners = new Set<() => void>();

function emitRecents(): void {
  for (const listener of recentsListeners) listener();
}

function isRecipient(value: unknown): value is CoinRecipient {
  if (!value || typeof value !== 'object') return false;
  const v = value as Partial<CoinRecipient>;
  return typeof v.user_id === 'string' && typeof v.amount === 'number';
}

/** Diskteki son gönderilenleri bir kez okur; ağ beklenmez. */
export async function hydrateCoinRecents(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const stored = await AsyncStorage.getItem(RECENTS_KEY);
    if (!stored) return;
    const parsed: unknown = JSON.parse(stored);
    if (Array.isArray(parsed)) {
      recents = parsed.filter(isRecipient).slice(0, RECENTS_LIMIT);
      emitRecents();
    }
  } catch {
    // Bozuk kayıt yalnızca öneri şeridini boş bırakır.
  }
}

export function subscribeCoinRecents(listener: () => void): () => void {
  recentsListeners.add(listener);
  return () => {
    recentsListeners.delete(listener);
  };
}

export function readCoinRecents(): CoinRecipient[] {
  return recents;
}

export function useCoinRecents(): CoinRecipient[] {
  return useSyncExternalStore(subscribeCoinRecents, readCoinRecents, readCoinRecents);
}

/** Gönderim başarılı olduktan sonra kişiyi öne alaraktan kaydeder. */
export function pushCoinRecent(entry: CoinRecipient): void {
  recents = [entry, ...recents.filter((item) => item.user_id !== entry.user_id)].slice(0, RECENTS_LIMIT);
  emitRecents();
  void AsyncStorage.setItem(RECENTS_KEY, JSON.stringify(recents)).catch(() => undefined);
}

/* ------------------------------------------------------- açık sayfa durumu */

/** Son kullanılan cüzdan türü ve gerekçe: art arda dağıtımda yeniden seçilmesin. */
export interface CoinSendDefaults {
  kind: CoinKind;
  reason: string;
}

let sendDefaults: CoinSendDefaults = { kind: 'bonus', reason: COIN_REASON_PRESETS[0] };

export function readCoinSendDefaults(): CoinSendDefaults {
  return sendDefaults;
}

export function rememberCoinSendDefaults(next: CoinSendDefaults): void {
  sendDefaults = next;
}

/** Arama sonuçları ile komuta raylarından sheet açmak için tek noktadan çağrılır. */
export interface CoinSendTarget {
  user_id: string;
  name: string | null;
  username: string | null;
  avatar: string | null;
  public_id: string | null;
  coins: number | null;
  deleted?: boolean;
}

let openTarget: CoinSendTarget | null = null;
/** Her açılışta artan sayaç: sheet buna göre yeniden kurulur, eski girdi taşınmaz. */
let openSeq = 0;
const openListeners = new Set<() => void>();

function emitOpen(): void {
  for (const listener of openListeners) listener();
}

export function openCoinSend(target?: CoinSendTarget | null): void {
  openSeq += 1;
  openTarget = target ?? { user_id: '', name: null, username: null, avatar: null, public_id: null, coins: null };
  emitOpen();
}

export function closeCoinSend(): void {
  if (openTarget === null) return;
  openTarget = null;
  emitOpen();
}

function subscribeOpen(listener: () => void): () => void {
  openListeners.add(listener);
  return () => {
    openListeners.delete(listener);
  };
}

function readOpen(): CoinSendTarget | null {
  return openTarget;
}

function readOpenSeq(): number {
  return openSeq;
}

/** Sheet'i yönetici paneletin neresinden açıldığından bağımsız tek örnek. */
export function useCoinSendSheet(): {
  target: CoinSendTarget | null;
  /** Sheet'i her açılışta sıfırlayan anahtar; hedef aynı olsa bile değişir. */
  key: number;
  open: (t?: CoinSendTarget | null) => void;
  close: () => void;
} {
  const target = useSyncExternalStore(subscribeOpen, readOpen, readOpen);
  const key = useSyncExternalStore(subscribeOpen, readOpenSeq, readOpenSeq);
  return { target, key, open: openCoinSend, close: closeCoinSend };
}
