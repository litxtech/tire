import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';
import { fetchGiftLeaderboard, fetchWealthLeaderboard } from '@/features/wealth/api';

/**
 * Zenginler / Hediye gönderenler listelerinin "yeni veri" rozeti.
 *
 * Keşfet rayındaki Hediyeler düğmesi ile sıralama sayfasındaki sekmeler aynı
 * paylaşılan depoyu dinler. Son görüntülenen ilk 10 satırın parmak izi cihazda
 * (`AsyncStorage`) kullanıcı başına saklanır; sunucudan gelen güncel parmak izi
 * bundan farklıysa ilgili liste için değişim sayısı döner. Sayfa açıldığında
 * görüntülenen sekmenin parmak izi görülmüş olarak işaretlenir ve rozet söner.
 */

export type LeaderboardBoardKey = 'wealth' | 'gifts';

const SEEN_PREFIX = 'sigo.wealth.seen.v1.';
const TOP_LIMIT = 10;

export interface LeaderboardFingerprint {
  weekStart: string;
  participantCount: number;
  totalCoins: number;
  /** İlk 10 satır: kullanıcı anahtarı → "sıra|coin|hediye". */
  top: Record<string, string>;
}

type SeenState = Partial<Record<LeaderboardBoardKey, LeaderboardFingerprint>>;

export interface LeaderboardNewDataState {
  userId: string | null;
  changes: Record<LeaderboardBoardKey, number>;
  loaded: boolean;
}

const EMPTY_CHANGES: Record<LeaderboardBoardKey, number> = { wealth: 0, gifts: 0 };

const EMPTY_STATE: LeaderboardNewDataState = {
  userId: null,
  changes: EMPTY_CHANGES,
  loaded: false,
};

let snapshot: LeaderboardNewDataState = EMPTY_STATE;
const listeners = new Set<() => void>();
const seenCache = new Map<string, SeenState>();
const pendingWrites = new Map<string, Promise<void>>();
let requestSeq = 0;

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LeaderboardNewDataState {
  return snapshot;
}

interface FingerprintSourceEntry {
  rank: number;
  userId: string | null;
  username: string;
  coins: number;
  giftCount?: number;
}

interface FingerprintSource {
  weekStart: string;
  participantCount: number;
  totalCoins: number;
  settingsEnabled: boolean;
  entries: FingerprintSourceEntry[];
}

/**
 * Bir sıralama tablosunun karşılaştırma parmak izi. Ayar kapalıysa liste boş
 * kabul edilir; açıldığında gerçek veriyle fark oluşur ve rozet yanar.
 */
export function buildLeaderboardFingerprint(source: FingerprintSource): LeaderboardFingerprint {
  const top: Record<string, string> = {};
  if (source.settingsEnabled) {
    for (const entry of source.entries.slice(0, TOP_LIMIT)) {
      const key = entry.userId ?? `name:${entry.username}`;
      top[key] = `${entry.rank}|${entry.coins}|${entry.giftCount ?? 0}`;
    }
  }
  return {
    weekStart: source.settingsEnabled ? source.weekStart : '',
    participantCount: source.settingsEnabled ? source.participantCount : 0,
    totalCoins: source.settingsEnabled ? source.totalCoins : 0,
    top,
  };
}

/** İki parmak izini hızlı karşılaştırmak için kararlı anahtar. */
export function fingerprintKey(fingerprint: LeaderboardFingerprint): string {
  const topKeys = Object.keys(fingerprint.top).sort();
  const parts = topKeys.map((key) => `${key}=${fingerprint.top[key]}`);
  return `${fingerprint.weekStart}|${fingerprint.participantCount}|${fingerprint.totalCoins}|${parts.join(',')}`;
}

function seenKey(userId: string): string {
  return `${SEEN_PREFIX}${userId}`;
}

function normalizeFingerprint(value: unknown): LeaderboardFingerprint | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.weekStart !== 'string') return null;
  const top: Record<string, string> = {};
  if (raw.top && typeof raw.top === 'object') {
    for (const [key, text] of Object.entries(raw.top as Record<string, unknown>)) {
      if (typeof text === 'string') top[key] = text;
    }
  }
  const participantCount = Number(raw.participantCount);
  const totalCoins = Number(raw.totalCoins);
  return {
    weekStart: raw.weekStart,
    participantCount: Number.isFinite(participantCount) ? participantCount : 0,
    totalCoins: Number.isFinite(totalCoins) ? totalCoins : 0,
    top,
  };
}

function normalizeSeenState(raw: unknown): SeenState {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const out: SeenState = {};
  for (const board of ['wealth', 'gifts'] as const) {
    const fp = normalizeFingerprint(source[board]);
    if (fp) out[board] = fp;
  }
  return out;
}

async function readSeen(userId: string): Promise<SeenState> {
  const cached = seenCache.get(userId);
  if (cached) return cached;
  try {
    const raw = await AsyncStorage.getItem(seenKey(userId));
    if (!raw) return {};
    const state = normalizeSeenState(JSON.parse(raw));
    seenCache.set(userId, state);
    return state;
  } catch {
    return {};
  }
}

async function writeSeen(userId: string, state: SeenState): Promise<void> {
  seenCache.set(userId, state);
  try {
    await AsyncStorage.setItem(seenKey(userId), JSON.stringify(state));
  } catch {
    // Bellekteki değer bu oturum için yeterlidir.
  }
}

/** Aynı kullanıcının görülmüş kayıtları sırayla yazılır; eşzamanlı çağrı ezmez. */
function updateSeen(
  userId: string,
  updater: (stored: SeenState) => SeenState
): Promise<void> {
  const previous = pendingWrites.get(userId) ?? Promise.resolve();
  const next = previous
    .catch(() => {})
    .then(async () => {
      const stored = await readSeen(userId);
      await writeSeen(userId, updater(stored));
    });
  pendingWrites.set(userId, next);
  return next;
}

/** Görülmüş kayda göre kaç satır/istatistiğin değiştiğini sayar. */
function diffFingerprints(
  seen: LeaderboardFingerprint | undefined,
  current: LeaderboardFingerprint
): number {
  if (!seen) return 0;
  if (seen.weekStart !== current.weekStart) {
    return Math.max(Object.keys(current.top).length, 1);
  }
  let changed = 0;
  const keys = new Set([...Object.keys(seen.top), ...Object.keys(current.top)]);
  for (const key of keys) {
    if (seen.top[key] !== current.top[key]) changed += 1;
  }
  if (
    changed === 0 &&
    (seen.totalCoins !== current.totalCoins ||
      seen.participantCount !== current.participantCount)
  ) {
    changed = 1;
  }
  return changed;
}

async function fetchCurrentFingerprints(): Promise<
  Partial<Record<LeaderboardBoardKey, LeaderboardFingerprint>>
> {
  const [wealthResult, giftsResult] = await Promise.allSettled([
    fetchWealthLeaderboard(null),
    fetchGiftLeaderboard(null),
  ]);
  const out: Partial<Record<LeaderboardBoardKey, LeaderboardFingerprint>> = {};
  if (wealthResult.status === 'fulfilled') {
    out.wealth = buildLeaderboardFingerprint(wealthResult.value);
  }
  if (giftsResult.status === 'fulfilled') {
    out.gifts = buildLeaderboardFingerprint(giftsResult.value);
  }
  return out;
}

async function refreshLeaderboardNewData(userId: string): Promise<void> {
  const request = ++requestSeq;
  if (snapshot.userId !== userId) {
    snapshot = { userId, changes: { ...EMPTY_CHANGES }, loaded: false };
    emit();
  }
  try {
    const current = await fetchCurrentFingerprints();
    if (request !== requestSeq) return;
    // İlk açılışta görülmüş kayıt yoksa gelen veri taban çizgisi olur; rozet
    // hemen yanmaz. Eksik olan sekme varsa yalnızca o doldurulur.
    const stored = await readSeen(userId);
    if (request !== requestSeq) return;
    const needsBaseline =
      (current.wealth !== undefined && !stored.wealth) ||
      (current.gifts !== undefined && !stored.gifts);
    if (needsBaseline) {
      await updateSeen(userId, (seen) => {
        const next: SeenState = { ...seen };
        if (current.wealth && !next.wealth) next.wealth = current.wealth;
        if (current.gifts && !next.gifts) next.gifts = current.gifts;
        return next;
      });
      if (request !== requestSeq) return;
    }
    const seenAfter = await readSeen(userId);
    if (request !== requestSeq) return;
    snapshot = {
      userId,
      changes: {
        wealth: current.wealth ? diffFingerprints(seenAfter.wealth, current.wealth) : 0,
        gifts: current.gifts ? diffFingerprints(seenAfter.gifts, current.gifts) : 0,
      },
      loaded: true,
    };
    emit();
  } catch {
    // Ağ hatasında mevcut rozetler korunur; bir sonraki odaklanmada tekrar denenilir.
  }
}

function markBoardSeen(
  userId: string,
  board: LeaderboardBoardKey,
  fingerprint: LeaderboardFingerprint
): void {
  requestSeq += 1;
  const changes =
    snapshot.userId === userId
      ? { ...snapshot.changes, [board]: 0 }
      : { ...EMPTY_CHANGES, [board]: 0 };
  snapshot = {
    userId,
    changes,
    loaded: snapshot.userId === userId ? snapshot.loaded : false,
  };
  emit();
  void updateSeen(userId, (seen) => ({ ...seen, [board]: fingerprint }));
}

/**
 * Zenginler / hediye gönderenler listelerinin değişim sayıları ve işaretleme
 * işlevleri. `userId` yoksa giriş yapılmamış demektir; hiçbir ağ isteği atılmaz.
 */
export function useLeaderboardNewData(userId: string | null) {
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const active = userId && state.userId === userId ? state : EMPTY_STATE;

  const refresh = useCallback(() => {
    if (!userId) return Promise.resolve();
    return refreshLeaderboardNewData(userId);
  }, [userId]);

  const markSeen = useCallback(
    (board: LeaderboardBoardKey, fingerprint: LeaderboardFingerprint) => {
      if (!userId) return;
      markBoardSeen(userId, board, fingerprint);
    },
    [userId]
  );

  return {
    changes: active.changes,
    total: active.changes.wealth + active.changes.gifts,
    loaded: active.loaded,
    refresh,
    markSeen,
  };
}
