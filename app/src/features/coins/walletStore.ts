import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CoinWallet } from './types';

/**
 * Cüzdan bakiyesi ekranlar arasında paylaşılan tek bir anlık görüntüde tutulur.
 * Satın alma doğrulandığı anda coinler buraya yazılır; keşif başlığı, cüzdan
 * sayfası ve satın alma sayfası ikinci bir ağ turu beklemeden güncellenir.
 */
let snapshot: CoinWallet | null = null;
let revision = 0;
let creditRevision = 0;
let hydrateGeneration = 0;
const listeners = new Set<(wallet: CoinWallet) => void>();

const WALLET_PERSIST_VERSION = 1;
const WALLET_PERSIST_PREFIX = 'sigo.coinWallet.v1.';
const WALLET_PERSIST_DEBOUNCE_MS = 300;
const persistTimers = new Map<string, ReturnType<typeof setTimeout>>();
const lastPersisted = new Map<string, string>();
const hydrating = new Map<string, Promise<CoinWallet | null>>();

function persistedKey(userId: string): string {
  return `${WALLET_PERSIST_PREFIX}${userId}`;
}

function queueWalletPersist(wallet: CoinWallet): void {
  const pending = persistTimers.get(wallet.userId);
  if (pending) clearTimeout(pending);
  persistTimers.set(
    wallet.userId,
    setTimeout(() => {
      persistTimers.delete(wallet.userId);
      const current = snapshot;
      if (!current || current.userId !== wallet.userId) return;
      let raw: string;
      try {
        raw = JSON.stringify({ v: WALLET_PERSIST_VERSION, ...current });
      } catch {
        return;
      }
      if (lastPersisted.get(wallet.userId) === raw) return;
      lastPersisted.set(wallet.userId, raw);
      void AsyncStorage.setItem(persistedKey(wallet.userId), raw).catch(() => {
        lastPersisted.delete(wallet.userId);
      });
    }, WALLET_PERSIST_DEBOUNCE_MS)
  );
}

function parsePersistedWallet(userId: string, raw: string): CoinWallet | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  if (record.v !== WALLET_PERSIST_VERSION || record.userId !== userId) return null;
  const purchasedCoins = record.purchasedCoins;
  const bonusCoins = record.bonusCoins;
  const spentCoins = record.spentCoins;
  const totalCoins = record.totalCoins;
  const updatedAt = record.updatedAt;
  if (
    typeof purchasedCoins !== 'number' ||
    !Number.isFinite(purchasedCoins) ||
    typeof bonusCoins !== 'number' ||
    !Number.isFinite(bonusCoins) ||
    typeof spentCoins !== 'number' ||
    !Number.isFinite(spentCoins) ||
    typeof totalCoins !== 'number' ||
    !Number.isFinite(totalCoins) ||
    typeof updatedAt !== 'string'
  ) {
    return null;
  }
  return { userId, purchasedCoins, bonusCoins, spentCoins, totalCoins, updatedAt };
}

/**
 * Son bilinen cüzdan bakiyesini diskten belleğe alır. Başlık ve profil
 * açılışta bakiyeyi beklemeden gösterir; sunucu değeri odakta tazelenir.
 */
export function hydrateCoinWalletCache(
  userId?: string | null
): Promise<CoinWallet | null> {
  if (!userId) return Promise.resolve(null);
  const existing = getCoinWalletSnapshot(userId);
  if (existing) return Promise.resolve(existing);
  const inFlight = hydrating.get(userId);
  if (inFlight) return inFlight;

  const generation = ++hydrateGeneration;
  const request = AsyncStorage.getItem(persistedKey(userId))
    .then((raw) => {
      if (!raw || generation !== hydrateGeneration) return null;
      const current = snapshot;
      if (current?.userId === userId) return current;
      const wallet = parsePersistedWallet(userId, raw);
      if (!wallet) return null;
      snapshot = wallet;
      revision += 1;
      for (const listener of [...listeners]) listener(wallet);
      return wallet;
    })
    .catch(() => null)
    .finally(() => {
      hydrating.delete(userId);
    });
  hydrating.set(userId, request);
  return request;
}

export function getCoinWalletSnapshot(userId?: string | null): CoinWallet | null {
  if (!snapshot) return null;
  if (userId && snapshot.userId !== userId) return null;
  return snapshot;
}

/** Her yayında artar; ekranlar önbelleklerinin bayatlayıp bayatlamadığını anlar. */
export function getCoinWalletRevision(): number {
  return revision;
}

/** Satın alma kredisi sayacı; defter listesini tazelemesi gereken ekranlar kullanır. */
export function getCoinWalletCreditRevision(): number {
  return creditRevision;
}

export function publishCoinWallet(wallet: CoinWallet): void {
  snapshot = wallet;
  revision += 1;
  queueWalletPersist(wallet);
  for (const listener of [...listeners]) listener(wallet);
}

export function subscribeCoinWallet(listener: (wallet: CoinWallet) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Sunucu doğrulamasının döndürdüğü coinleri beklemeden bakiyeye ekler.
 * `coins` toplam artıştır; satın alınan/bonus kırılımı paket tanımından gelir.
 * Gerçek değerler arka planda sunucudan tazelenerek uzlaştırılır.
 */
export function creditCoinWallet(input: {
  userId?: string | null;
  coins: number;
  baseCoins?: number;
  bonusCoins?: number;
}): CoinWallet | null {
  const current = getCoinWalletSnapshot(input.userId);
  if (!current || input.coins <= 0) return null;

  const base = input.baseCoins ?? input.coins;
  const bonus = input.bonusCoins ?? 0;
  const next: CoinWallet = {
    ...current,
    purchasedCoins: current.purchasedCoins + base,
    bonusCoins: current.bonusCoins + bonus,
    totalCoins: current.totalCoins + input.coins,
    updatedAt: new Date().toISOString(),
  };
  creditRevision += 1;
  publishCoinWallet(next);
  return next;
}
