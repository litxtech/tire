/**
 * Profildeki kazanç sayacı için paylaşılan tek anlık görüntü: "Kazanç"
 * değeri (çekilebilir + bekleyen + işlemdeki kazanç, USD minor). Cüzdan,
 * kazanç panosu ve profil aynı kaynağı besler; profil açılışında önce son
 * bilinen değer anında görünür, odakta sunucudan tazelenir.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface EarningsSummarySnapshot {
  userId: string;
  /** USD minor birimi (100 = $1.00). */
  balanceMinor: number;
  updatedAt: number;
}

let snapshot: EarningsSummarySnapshot | null = null;
let hydrateGeneration = 0;
const listeners = new Set<(snapshot: EarningsSummarySnapshot) => void>();

const EARNINGS_PERSIST_VERSION = 1;
const EARNINGS_PERSIST_PREFIX = 'sigo.earningsSummary.v1.';
const EARNINGS_PERSIST_DEBOUNCE_MS = 300;
const persistTimers = new Map<string, ReturnType<typeof setTimeout>>();
const lastPersisted = new Map<string, string>();
const hydrating = new Map<string, Promise<EarningsSummarySnapshot | null>>();

function persistedKey(userId: string): string {
  return `${EARNINGS_PERSIST_PREFIX}${userId}`;
}

function queueEarningsPersist(next: EarningsSummarySnapshot): void {
  const pending = persistTimers.get(next.userId);
  if (pending) clearTimeout(pending);
  persistTimers.set(
    next.userId,
    setTimeout(() => {
      persistTimers.delete(next.userId);
      const current = snapshot;
      if (!current || current.userId !== next.userId) return;
      let raw: string;
      try {
        raw = JSON.stringify({
          v: EARNINGS_PERSIST_VERSION,
          balanceMinor: current.balanceMinor,
          updatedAt: current.updatedAt,
        });
      } catch {
        return;
      }
      if (lastPersisted.get(next.userId) === raw) return;
      lastPersisted.set(next.userId, raw);
      void AsyncStorage.setItem(persistedKey(next.userId), raw).catch(() => {
        lastPersisted.delete(next.userId);
      });
    }, EARNINGS_PERSIST_DEBOUNCE_MS)
  );
}

function parsePersistedEarnings(
  userId: string,
  raw: string
): EarningsSummarySnapshot | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const record = parsed as Record<string, unknown>;
  if (record.v !== EARNINGS_PERSIST_VERSION) return null;
  const balanceMinor = record.balanceMinor;
  const updatedAt = record.updatedAt;
  if (
    typeof balanceMinor !== 'number' ||
    !Number.isFinite(balanceMinor) ||
    typeof updatedAt !== 'number' ||
    !Number.isFinite(updatedAt)
  ) {
    return null;
  }
  return { userId, balanceMinor, updatedAt };
}

/**
 * Son bilinen kazanç özetini diskten belleğe alır; profil açılışında sayaç
 * boş görünmesin diye oturum açılır açılmaz çağrılır.
 */
export function hydrateEarningsSummary(
  userId?: string | null
): Promise<EarningsSummarySnapshot | null> {
  if (!userId) return Promise.resolve(null);
  const existing = getEarningsSummarySnapshot(userId);
  if (existing) return Promise.resolve(existing);
  const inFlight = hydrating.get(userId);
  if (inFlight) return inFlight;

  const generation = ++hydrateGeneration;
  const request = AsyncStorage.getItem(persistedKey(userId))
    .then((raw) => {
      if (!raw || generation !== hydrateGeneration) return null;
      const current = snapshot;
      if (current?.userId === userId) return current;
      const restored = parsePersistedEarnings(userId, raw);
      if (!restored) return null;
      snapshot = restored;
      for (const listener of [...listeners]) listener(restored);
      return restored;
    })
    .catch(() => null)
    .finally(() => {
      hydrating.delete(userId);
    });
  hydrating.set(userId, request);
  return request;
}

export function getEarningsSummarySnapshot(
  userId?: string | null
): EarningsSummarySnapshot | null {
  if (!snapshot) return null;
  if (userId && snapshot.userId !== userId) return null;
  return snapshot;
}

export function publishEarningsSummary(input: {
  userId: string;
  balanceMinor: number;
  updatedAt?: number;
}): void {
  const next: EarningsSummarySnapshot = {
    userId: input.userId,
    balanceMinor: input.balanceMinor,
    updatedAt: input.updatedAt ?? Date.now(),
  };
  // Aynı kullanıcı ve aynı tutar için dinleyicileri boşuna uyandırmayız.
  if (
    snapshot &&
    snapshot.userId === next.userId &&
    snapshot.balanceMinor === next.balanceMinor
  ) {
    snapshot = { ...next, updatedAt: snapshot.updatedAt };
    return;
  }
  snapshot = next;
  queueEarningsPersist(next);
  for (const listener of [...listeners]) listener(next);
}

export function subscribeEarningsSummary(
  listener: (snapshot: EarningsSummarySnapshot) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
