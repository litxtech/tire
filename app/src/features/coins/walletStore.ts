import type { CoinWallet } from './types';

/**
 * Cüzdan bakiyesi ekranlar arasında paylaşılan tek bir anlık görüntüde tutulur.
 * Satın alma doğrulandığı anda coinler buraya yazılır; keşif başlığı, cüzdan
 * sayfası ve satın alma sayfası ikinci bir ağ turu beklemeden güncellenir.
 */
let snapshot: CoinWallet | null = null;
let revision = 0;
let creditRevision = 0;
const listeners = new Set<(wallet: CoinWallet) => void>();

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
