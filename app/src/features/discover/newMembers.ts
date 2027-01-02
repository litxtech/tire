import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { DataError, toDataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';

/**
 * "Yeni" yüzeyi: son kayıt olan kişiler, bugünün üye sayacı ve kullanıcının
 * bu listede görünme tercihi. Veri `list_new_members` RPC'sinden gelir;
 * modül belleği sayesinde yüzey açılırken liste anında boyanır, arka planda
 * sessizce tazelenir.
 */

export type NewMemberGender = 'female' | 'male';

export interface NewMemberLevel {
  code: string;
  name: Record<string, string>;
  minTotalCoins: number;
  sortOrder: number;
}

export interface NewMember {
  id: string;
  username: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
  countryCode: string | null;
  /**
   * Profildeki ham cinsiyet (profiles.gender). Rozet ve filtre yalnızca
   * female/male değerlerini çizer; arama düğmesinin aranabilirlik kuralı
   * (aranabilir cinsiyetler ve aynı cinsiyet yasağı) ham değeri olduğu gibi
   * görür.
   */
  gender: string | null;
  pricePerMinute: number;
  createdAt: string;
  isOnline: boolean;
  verified: boolean;
  level: NewMemberLevel | null;
}

export interface NewMembersPayload {
  todayCount: number;
  todayFemale: number;
  todayMale: number;
  totalCount: number;
  selfVisible: boolean;
  /** Kullanıcı içinde bulunulan 35 saatlik "bugün" diliminde kayıt oldu mu. */
  selfNewToday: boolean;
  items: NewMember[];
}

export type NewMembersStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface NewMembersState extends NewMembersPayload {
  status: NewMembersStatus;
  loadedAt: number;
  error: string | null;
  /** Kullanıcı "Yeni" yüzeyine bakmadan biriken yeni üye sayısı. */
  unseen: number;
  /** Son artışın zamanı; uyarı vurgusu için. */
  freshAt: number;
}

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function asBoolean(value: unknown): boolean {
  return value === true;
}

function parseLevel(raw: unknown): NewMemberLevel | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const code = asString(row.code);
  if (!code) return null;
  const name: Record<string, string> = {};
  if (row.name && typeof row.name === 'object') {
    for (const [key, value] of Object.entries(row.name as Record<string, unknown>)) {
      if (typeof value === 'string') name[key] = value;
    }
  }
  return {
    code,
    name,
    minTotalCoins: asNumber(row.min_total_coins),
    sortOrder: asNumber(row.sort_order),
  };
}

export function parseNewMember(raw: unknown): NewMember | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const id = asString(row.user_id);
  const username = asString(row.username);
  const createdAt = asString(row.created_at);
  if (!id || !username || !createdAt) return null;
  const genderRaw = asString(row.gender).trim().toLowerCase();
  const gender: string | null = genderRaw !== '' ? genderRaw : null;
  return {
    id,
    username,
    firstName: asNullableString(row.first_name),
    lastName: asNullableString(row.last_name),
    avatarUrl: asNullableString(row.avatar_url),
    countryCode: asNullableString(row.country_code),
    gender,
    pricePerMinute: Math.max(0, asNumber(row.price_per_minute)),
    createdAt,
    isOnline: asBoolean(row.is_online),
    verified: asBoolean(row.verified),
    level: parseLevel(row.level),
  };
}

function parsePayload(raw: unknown): NewMembersPayload {
  if (!raw || typeof raw !== 'object') throw new DataError('discover.new.failed');
  const row = raw as Record<string, unknown>;
  const items = Array.isArray(row.items)
    ? row.items
        .map(parseNewMember)
        .filter((item): item is NewMember => item !== null)
    : [];
  return {
    todayCount: Math.max(0, asNumber(row.today_count)),
    todayFemale: Math.max(0, asNumber(row.today_female)),
    todayMale: Math.max(0, asNumber(row.today_male)),
    totalCount: Math.max(0, asNumber(row.total_count)),
    selfVisible: row.self_visible !== false,
    selfNewToday: row.self_new_today === true,
    items,
  };
}

/**
 * "Bugün" sayacı 35 saatte bir sıfırlanır. Dilim başlangıcı epoch'a sabit
 * olduğundan tüm istemciler aynı ana denk gelir; sunucu da aynı hesabı yapar.
 */
export const NEW_MEMBERS_CYCLE_MS = 35 * 60 * 60 * 1000;

function cycleStartIso(): string {
  return new Date(Math.floor(Date.now() / NEW_MEMBERS_CYCLE_MS) * NEW_MEMBERS_CYCLE_MS).toISOString();
}

export async function fetchNewMembers(limit = 60): Promise<NewMembersPayload> {
  const { data, error } = await supabase.rpc('list_new_members', {
    p_limit: limit,
    p_day_start: cycleStartIso(),
  });
  if (error) {
    throw toDataError(error, 'discover.new.failed');
  }
  return parsePayload(data);
}

/** Kullanıcının kendini "Yeni" listesinden gizleme tercihi. */
export async function setNewMembersVisibility(userId: string, visible: boolean): Promise<void> {
  const { data, error } = await supabase
    .from('profiles_private')
    .update({ show_in_new_members: visible })
    .eq('user_id', userId)
    .select('show_in_new_members');
  if (error) throw toDataError(error, 'errors.saveFailed');
  if (Array.isArray(data) && data.length === 0) {
    throw new DataError('errors.saveFailed');
  }
}

// ---------------------------------------------------------------------------
// Modül belleği
// ---------------------------------------------------------------------------

const POLL_MS = 30_000;
const FRESH_MS = 8_000;

let state: NewMembersState = {
  status: 'idle',
  items: [],
  todayCount: 0,
  todayFemale: 0,
  todayMale: 0,
  totalCount: 0,
  selfVisible: true,
  selfNewToday: false,
  loadedAt: 0,
  error: null,
  unseen: 0,
  freshAt: 0,
};

let hasLoaded = false;
let inflight: Promise<void> | null = null;
let pollTimer: ReturnType<typeof setInterval> | null = null;
let pollAppStateSub: { remove: () => void } | null = null;
let pollers = 0;

const listeners = new Set<() => void>();

function emit(): void {
  state = { ...state };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): NewMembersState {
  return state;
}

export async function loadNewMembers(options?: { force?: boolean }): Promise<void> {
  const fresh = Date.now() - state.loadedAt < FRESH_MS;
  if (!options?.force && hasLoaded && state.status === 'ready' && fresh) return;
  if (inflight) return inflight;

  const request = (async () => {
    if (!hasLoaded) {
      state = { ...state, status: 'loading', error: null };
      emit();
    }
    try {
      const payload = await fetchNewMembers(60);
      // Yeni üye artışı: ilk yüklemede uyarı üretilmez, sonraki tazelemelerde
      // bugünkü sayı arttıysa fark biriktirilir.
      const growth = hasLoaded ? Math.max(0, payload.todayCount - state.todayCount) : 0;
      state = {
        status: 'ready',
        items: payload.items,
        todayCount: payload.todayCount,
        todayFemale: payload.todayFemale,
        todayMale: payload.todayMale,
        totalCount: payload.totalCount,
        selfVisible: payload.selfVisible,
        selfNewToday: payload.selfNewToday,
        loadedAt: Date.now(),
        error: null,
        unseen: state.unseen + growth,
        freshAt: growth > 0 ? Date.now() : state.freshAt,
      };
      hasLoaded = true;
    } catch (caught) {
      const key =
        caught instanceof DataError
          ? caught.message
          : caught instanceof Error && caught.message
            ? caught.message
            : 'discover.new.failed';
      state = {
        ...state,
        status: hasLoaded ? 'ready' : 'error',
        error: key,
      };
    } finally {
      inflight = null;
      emit();
    }
  })();

  inflight = request;
  return request;
}

/** "Yeni" yüzeyi açıldığında biriken uyarı sayacını sıfırlar. */
export function markNewMembersSeen(): void {
  if (state.unseen === 0) return;
  state = { ...state, unseen: 0 };
  emit();
}

/** Yerel görünürlük tercihini sunucuya yazar ve belleği günceller. */
export async function updateNewMembersVisibility(
  userId: string,
  visible: boolean
): Promise<void> {
  await setNewMembersVisibility(userId, visible);
  state = { ...state, selfVisible: visible, freshAt: state.freshAt };
  emit();
}

function startPolling(): () => void {
  pollers += 1;
  if (!pollTimer) {
    // Önceki yüklemenin anlamlı sayılması için küçük bir aralık yeterli.
    // Arka planda yoklama atlanır; öne dönüşte bayat veri hemen tazelenir.
    pollTimer = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      void loadNewMembers({ force: true });
    }, Math.max(FRESH_MS, POLL_MS));
    pollAppStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadNewMembers();
    });
  }
  return () => {
    pollers = Math.max(0, pollers - 1);
    if (pollers === 0 && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
      pollAppStateSub?.remove();
      pollAppStateSub = null;
    }
  };
}

/**
 * "Yeni üyeler" akışı. `polling` false iken yalnızca ilk yükleme yapılır ve
 * periyodik yoklama açılmaz: yüzey/sekme görünür değilken 30 sn'lik istek
 * tekrarları boşuna çalışmaz.
 */
export function useNewMembersFeed(polling = true): NewMembersState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void loadNewMembers();
  }, []);
  useEffect(() => {
    if (!polling) return undefined;
    return startPolling();
  }, [polling]);
  return snapshot;
}

/** Yalnızca bellekteki anlık görüntü; yükleme/tazeleme başlatmaz. */
export function useNewMembersSnapshot(): NewMembersState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
