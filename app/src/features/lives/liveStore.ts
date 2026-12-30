import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { fetchLives, fetchLiveToken, getMyLive } from './api';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import type { LiveRoom, LiveToken } from './types';

/**
 * Liste ve kendi yayını için modül düzeyi bellek. Ekran açılırken elimizdeki
 * liste boyanır, arka planda sessizce tazelenir; aboneye girmeden önce token
 * hazır olur. Böylece karta dokunuş ile görüntü arasında tek bir LiveKit
 * el sıkışması kalır.
 */

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface LiveDirectoryState {
  status: LoadStatus;
  items: LiveRoom[];
  loadedAt: number;
  error: string | null;
  /**
   * Kullanıcı "Canlı" sayfasına/yüzeyine bakmadan başlayan yeni yayın sayısı.
   * Düğmedeki uyarı rozeti bu sayıyı gösterir; yüzey görülünce sıfırlanır.
   */
  unseen: number;
}

const DIRECTORY_TTL_MS = 12_000;
/** Olay sellerini tek zamanlayıcıda birleştirmek için bekleme. */
const DIRECTORY_REFRESH_MS = 3_500;
/**
 * Abonelik boyunca listenin kendiliğinden tazeleme aralığı. Realtime koparsa
 * ya da uygulama arka plandayken olay kaçırılırsa kart ancak burada düşer;
 * süreyi uzun tutmak bilinçli: liste istekleri bedava değil.
 */
const DIRECTORY_POLL_MS = 45_000;
/**
 * "Yayınım" kaç saniye güvenilir sayılır. Süre dolduktan sonra ekran yeniden
 * açıldığında sunucuya sorulur; uygulamanın öldüğü ya da sahnenin tuş dışından
 * kapatıldığı durumda kart böylece kendi kendine iyileşir.
 */
const MY_LIVE_TTL_MS = 15_000;
/** Yayın açıkken nefes yoklaması; sunucu süpürgesi çalıştıysa kart hemen düşer. */
const MY_LIVE_POLL_MS = 20_000;

let directory: LiveDirectoryState = {
  status: 'idle',
  items: [],
  loadedAt: 0,
  error: null,
  unseen: 0,
};
/** İlk başarılı yükleme temel çizgidir: o an açık yayınlar "yeni" sayılmaz. */
let directoryBaseline = false;
/** Daha önce listede görülmüş yayın kimlikleri; aynı yayın ikinci kez uyarı vermez. */
const knownLiveIds = new Set<string>();
/** Henüz "Canlı" yüzeyinde görülmemiş yeni yayınların kimlikleri. */
const unseenLiveIds = new Set<string>();
const KNOWN_LIVE_LIMIT = 400;
let directoryInflight: Promise<void> | null = null;
let directoryDirty = false;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let directoryPoll: ReturnType<typeof setInterval> | null = null;

let myLive: LiveRoom | null = null;
let myLiveLoaded = false;
let myLiveLoadedAt = 0;
let myLiveInflight: Promise<void> | null = null;
let myLiveWatch: ReturnType<typeof setInterval> | null = null;

const tokens = new Map<string, LiveToken>();
/**
 * Yolda olan token istekleri. Aynı oda için iki yol (örneğin yayını açar
 * açmaz sahnenin de istemesi) tek gidiş olur; tuşa basış ikinci bir
 * round-trip bekletmez.
 */
const tokenRequests = new Map<string, Promise<LiveToken>>();
/**
 * Oda düştüğünde artan sayaç: yolda gelen token artık ölü bir odaya
 * yazılmaz, yoksa kapanmış yayının anahtarı ekranda kalır.
 */
let tokenEpoch = 0;

const listeners = new Set<() => void>();
let version = 0;

function emit(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): number {
  return version;
}

// ---------------------------------------------------------------------------
// Keşfet listesi
// ---------------------------------------------------------------------------

export function getLiveDirectorySnapshot(): LiveDirectoryState {
  return directory;
}

/** Uyarıya giren yayınlar: listede gösterilen açık, başkasına ait odalar. */
function liveIdsOf(items: LiveRoom[]): string[] {
  return items
    .filter((room) => room.status === 'live' && !room.isHost)
    .map((room) => room.liveId);
}

export async function loadLiveDirectory(options?: { force?: boolean }): Promise<void> {
  const fresh = Date.now() - directory.loadedAt < DIRECTORY_TTL_MS;
  if (!options?.force && !directoryDirty && fresh && directory.status === 'ready') return;
  if (directoryInflight) return directoryInflight;

  const request = (async () => {
    directory = {
      ...directory,
      status: directory.items.length > 0 ? 'ready' : 'loading',
      error: null,
    };
    emit();
    try {
      const out = await fetchLives(24);
      const liveIds = liveIdsOf(out.items);
      if (directoryBaseline) {
        // İlk yüklemeden sonra beliren her yeni yayın uyarı sayacına eklenir;
        // aynı yayın sonraki tazelemelerde tekrar sayılmaz.
        for (const id of liveIds) {
          if (!knownLiveIds.has(id)) unseenLiveIds.add(id);
        }
        // Kapanan ya da listeden düşen yayının uyarısı kendiliğinden söner.
        const liveSet = new Set(liveIds);
        for (const id of [...unseenLiveIds]) {
          if (!liveSet.has(id)) unseenLiveIds.delete(id);
        }
      } else {
        directoryBaseline = true;
      }
      for (const id of liveIds) knownLiveIds.add(id);
      while (knownLiveIds.size > KNOWN_LIVE_LIMIT) {
        const oldest = knownLiveIds.values().next().value;
        if (oldest === undefined) break;
        knownLiveIds.delete(oldest);
      }
      directory = {
        status: 'ready',
        items: out.items,
        loadedAt: Date.now(),
        error: null,
        unseen: unseenLiveIds.size,
      };
      directoryDirty = false;
      // Liste için toplu anahtar alınmaz: ısınma trafiği yok, token yalnızca
      // bir kart gerçekten önizleme/izleme başlatınca tek tek istenir.
    } catch (caught) {
      directory = {
        ...directory,
        status: directory.items.length > 0 ? 'ready' : 'error',
        error: caught instanceof Error ? caught.message : 'directory_load_failed',
      };
    } finally {
      directoryInflight = null;
      emit();
    }
  })();

  directoryInflight = request;
  return request;
}

/** Bilinen bir yayının sayaçlarını olaydan yerelle günceller; liste bekletmez. */
export function patchLiveLocally(liveId: string, patch: Partial<LiveRoom>): void {
  let changed = false;
  if (patch.status === 'ended' && unseenLiveIds.delete(liveId)) {
    directory = { ...directory, unseen: unseenLiveIds.size };
    changed = true;
  }
  const keys = Object.keys(patch) as (keyof LiveRoom)[];
  const current = directory.items.find((room) => room.liveId === liveId);
  if (current) {
    // Değerler aynıysa yeni liste kurulmaz: her nefes yanıtı tüm dinleyicileri
    // (şerit, liste, sahne) boşuna yeniden çizmesin.
    const nextRoom = { ...current, ...patch };
    if (keys.some((key) => current[key] !== nextRoom[key])) {
      directory = {
        ...directory,
        items: directory.items.map((room) => (room.liveId === liveId ? nextRoom : room)),
      };
      changed = true;
    }
  }
  if (myLive?.liveId === liveId) {
    const previous = myLive;
    const nextMy = activeLive({ ...previous, ...patch });
    if (nextMy) {
      if (keys.some((key) => previous[key] !== nextMy[key])) {
        myLive = nextMy;
        changed = true;
      }
    } else {
      myLive = null;
      tokens.delete(liveId);
      stopMyLiveWatch();
      changed = true;
    }
  }
  if (changed) emit();
}

/**
 * Yayıncı kendi yayınına başladığında akış beklemez. Kendi odası listeye
 * girmez: sunucu listesi zaten kendi yayını dışarıda bırakır, şeritte onu
 * temsil eden kart "Yayınım" kartıdır. İkisi bir arada olsaydı yayın
 * kapandığında silinmesi gereken ikinci bir kart daha olurdu.
 */
export function ingestLiveRoom(room: LiveRoom): void {
  if (room.isHost || room.status !== 'live') return;
  // Kendi başlattığımız yayın "yeni yayın" uyarısı üretmez.
  knownLiveIds.add(room.liveId);
  unseenLiveIds.delete(room.liveId);
  const rest = directory.items.filter((entry) => entry.liveId !== room.liveId);
  directory = {
    ...directory,
    status: 'ready',
    items: [room, ...rest],
    unseen: unseenLiveIds.size,
  };
  emit();
}

/** Yayın kapandı: listeden düşür, tokenı at, yoldaki anahtarı geçersiz kıl. */
export function dropLiveRoom(liveId: string): void {
  tokenEpoch += 1;
  tokens.delete(liveId);
  tokenRequests.delete(liveId);
  const unseenRemoved = unseenLiveIds.delete(liveId);
  const present = directory.items.some((room) => room.liveId === liveId);
  if (!present && !unseenRemoved) return;
  directory = {
    ...directory,
    items: present
      ? directory.items.filter((room) => room.liveId !== liveId)
      : directory.items,
    unseen: unseenLiveIds.size,
  };
  emit();
}

/**
 * Kullanıcı "Canlı" sayfasını/yüzeyini gördüğünde biriken uyarıyı sıfırlar.
 * Sonraki yeni yayınlar uyarıyı yeniden yakar.
 */
export function markLiveDirectorySeen(): void {
  if (unseenLiveIds.size === 0 && directory.unseen === 0) return;
  unseenLiveIds.clear();
  directory = { ...directory, unseen: 0 };
  emit();
}

export function markLiveDirectoryDirty(): void {
  directoryDirty = true;
}

/** Olay sellerini tek zamanlayıcıda birleştirir; kaydırma sırasında istek patlamaz. */
export function scheduleLiveDirectoryRefresh(delay = DIRECTORY_REFRESH_MS): void {
  directoryDirty = true;
  if (refreshTimer) return;
  const wait = Math.max(0, delay - (Date.now() - directory.loadedAt));
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void loadLiveDirectory({ force: true });
  }, wait);
}

// ---------------------------------------------------------------------------
// Token belleği
// ---------------------------------------------------------------------------

export function takeLiveToken(liveId: string): LiveToken | null {
  const token = tokens.get(liveId);
  if (!token) return null;
  tokens.delete(liveId);
  return token;
}

/**
 * Token'ı tek istekle getirir. İstek yoldaysa aynı sözü döndürür; başarılı
 * olursa sonuç belleğe de yazılır ki sahne iki kez ağa düşmesin.
 */
export function requestLiveToken(liveId: string): Promise<LiveToken> {
  const running = tokenRequests.get(liveId);
  if (running) return running;

  const epoch = tokenEpoch;
  const request = new Promise<LiveToken>((resolve, reject) => {
    fetchLiveToken(liveId).then(
      (token) => {
        // Aynı odanın isteği hâlâ bizizse kaydı temizle, sonucu sakla.
        if (tokenRequests.get(liveId) === request) tokenRequests.delete(liveId);
        if (epoch === tokenEpoch) tokens.set(liveId, token);
        resolve(token);
      },
      (error) => {
        if (tokenRequests.get(liveId) === request) tokenRequests.delete(liveId);
        reject(error);
      }
    );
  });

  tokenRequests.set(liveId, request);
  return request;
}

/**
 * Tuş dokunduğu anda token'ı yola çıkarır: ekran geçişi sürerken istek
 * tamamlanır, sahne bağlantıyı beklemeden kurar.
 */
export function warmLiveToken(liveId: string): void {
  if (!liveId || tokens.has(liveId)) return;
  requestLiveToken(liveId).catch(() => undefined);
}

/** Önbellekteki bayat tokenları düşürür; yeniden denemede taze anahtar alınır. */
export function evictLiveTokens(liveIds: string[]): void {
  for (const liveId of liveIds) {
    tokens.delete(liveId);
    tokenRequests.delete(liveId);
  }
}

// ---------------------------------------------------------------------------
// Kendi yayını
// ---------------------------------------------------------------------------

export function getMyLiveSnapshot(): LiveRoom | null {
  return myLive;
}

/**
 * Sona ermiş kayıt bellekte de "yayınım" olarak durmaz: sahneye giden her yol
 * yalnızca gerçekten açık odaya gider. Sunucu zaten status='live' olmayanı
 * getirmez; bu kaplama, yayını düğme dışından (geri tuşu, süreç ölümü, sunucu
 * süpürgesi) kapanan yayınların izini siler.
 */
function activeLive(room: LiveRoom | null): LiveRoom | null {
  return room && room.status === 'live' ? room : null;
}

/**
 * Kullanıcının yayını gerçekten açık mı? Yalnızca bellekte kayıt olması yetmez:
 * sunucu süpürgesi yayını kapatmış olabilir, o yüzden duruma bakılır. Görüşme
 * tarafı bu soruya göre karar verir ki eski/askıda bir kayıt aramayı engellemesin.
 */
export function isMyLiveActive(): boolean {
  return activeLive(myLive) !== null;
}

/** Yayın açıkken nefes yoklaması: kartın kendiliğinden düşmesini sağlar. */
function startMyLiveWatch(): void {
  if (myLiveWatch) return;
  myLiveWatch = setInterval(() => {
    if (activeLive(myLive) === null) {
      stopMyLiveWatch();
      return;
    }
    // Arka planda nefes yoklaması atlanır; öne dönünce ilk tur yakalar.
    if (AppState.currentState !== 'active') return;
    void loadMyLive({ force: true });
  }, MY_LIVE_POLL_MS);
}

function stopMyLiveWatch(): void {
  if (!myLiveWatch) return;
  clearInterval(myLiveWatch);
  myLiveWatch = null;
}

export async function loadMyLive(options?: { force?: boolean }): Promise<LiveRoom | null> {
  if (myLiveInflight) return myLiveInflight.then(() => myLive);
  const fresh = Date.now() - myLiveLoadedAt < MY_LIVE_TTL_MS;
  if (myLiveLoaded && fresh && !options?.force) return myLive;

  const request = (async () => {
    try {
      setMyLive(activeLive(await getMyLive()));
    } catch {
      myLiveLoaded = false;
      return;
    } finally {
      myLiveInflight = null;
      emit();
    }
  })();

  myLiveInflight = request;
  await request;
  return myLive;
}

export function setMyLive(room: LiveRoom | null): void {
  const next = activeLive(room);
  const previous = myLive?.liveId;
  myLive = next;
  myLiveLoaded = true;
  myLiveLoadedAt = Date.now();
  if (!next) {
    stopMyLiveWatch();
    if (previous) {
      tokens.delete(previous);
      dropLiveRoom(previous);
    }
  } else {
    startMyLiveWatch();
  }
  emit();
}

// ---------------------------------------------------------------------------
// Realtime
// ---------------------------------------------------------------------------

let realtimeSubscribers = 0;
let realtimeUnsubscribe: (() => void) | null = null;

/**
 * live_rooms üzerindeki INSERT/UPDATE/DELETE yayının kendisi kadar hızlı
 * değişen tek şeydir: liste bu üçünden tazelenir, hediye ve skor
 * güncellemeleri de aynı kanaldan gelir.
 */
export function subscribeLiveDirectory(): () => void {
  realtimeSubscribers += 1;
  if (!realtimeUnsubscribe) {
    const channel = supabase
      .channel(realtimeTopic('live-directory'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_rooms' },
        (payload) => {
          const row = (payload.new ?? payload.old) as Record<string, unknown> | null;
          const liveId = typeof row?.id === 'string' ? row.id : '';
          if (!liveId) return;
          if (payload.eventType === 'DELETE') {
            dropLiveRoom(liveId);
            if (myLive?.liveId === liveId) setMyLive(null);
            return;
          }
          const status = typeof row?.status === 'string' ? row.status : 'live';
          if (status === 'ended') {
            dropLiveRoom(liveId);
            if (myLive?.liveId === liveId) setMyLive(null);
            return;
          }
          const known = directory.items.some((room) => room.liveId === liveId);
          const isMine = myLive?.liveId === liveId;
          if (known || isMine) {
            // Yalnızca sayaçlar değiştiyse yayın; saf `host_seen_at` tazelemesi
            // (her yayıncının 20 sn'lik nefesi) listeyi boşuna çizdirmesin.
            patchLiveLocally(liveId, {
              viewerCount: Number(row?.viewer_count ?? 0) || 0,
              giftCoins: Number(row?.gift_coins ?? 0) || 0,
              giftCount: Number(row?.gift_count ?? 0) || 0,
            });
          } else if (payload.eventType === 'INSERT') {
            // Bilinmeyen satırın güncellemesi (ör. yalnızca nefes alanı) listeyi
            // gereksiz yere baştan çekmesin; yeni yayın ise listeye girsin.
            scheduleLiveDirectoryRefresh();
          }
        }
      )
      .subscribe();

    // Abonelik yaşadığı sürece liste arada bir kendiliğinden tazelenir:
    // uygulama arka planda iken kaçan Realtime olayları olsa bile kapanmış
    // bir yayının kartı ekranda sonsuza kadar asılı kalmaz.
    if (!directoryPoll) {
      directoryPoll = setInterval(() => {
        // Arka planda liste tazelenmez: ekran kapalıyken gereksiz istek/trafik
        // olmaz; öne dönüşte aboneler tazelemeyi kendisi tetikler.
        if (AppState.currentState !== 'active') return;
        void loadLiveDirectory({ force: true });
      }, DIRECTORY_POLL_MS);
    }

    realtimeUnsubscribe = () => {
      void supabase.removeChannel(channel);
      realtimeUnsubscribe = null;
    };
  }

  return () => {
    realtimeSubscribers = Math.max(0, realtimeSubscribers - 1);
    if (realtimeSubscribers === 0) {
      realtimeUnsubscribe?.();
      realtimeUnsubscribe = null;
      if (refreshTimer) {
        clearTimeout(refreshTimer);
        refreshTimer = null;
      }
      if (directoryPoll) {
        clearInterval(directoryPoll);
        directoryPoll = null;
      }
    }
  };
}

export function resetLiveStores(): void {
  directory = { status: 'idle', items: [], loadedAt: 0, error: null, unseen: 0 };
  directoryBaseline = false;
  knownLiveIds.clear();
  unseenLiveIds.clear();
  directoryInflight = null;
  directoryDirty = false;
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (directoryPoll) {
    clearInterval(directoryPoll);
    directoryPoll = null;
  }
  myLive = null;
  myLiveLoaded = false;
  myLiveLoadedAt = 0;
  myLiveInflight = null;
  stopMyLiveWatch();
  tokenEpoch += 1;
  tokens.clear();
  tokenRequests.clear();
  emit();
}

// ---------------------------------------------------------------------------
// Bağlantılar
// ---------------------------------------------------------------------------

export function useLiveDirectory(): LiveDirectoryState & {
  reload: (force?: boolean) => Promise<void>;
} {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return { ...directory, reload: (force = true) => loadLiveDirectory({ force }) };
}

/**
 * Yalnızca açık yayın. Sona ermiş ya da süpürgenin kapattığı kayıt null döner,
 * bu yüzden yüzeyler "yayın var mı?" sorusunu bu değerin doluluğundan sorabilir.
 */
export function useMyLive(): LiveRoom | null {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  return myLive;
}

/**
 * Ekranlar yayına girmek için hazır olduğunda çağrılır: bayat "yayınım" kartı
 * böylece kendini düzeltir, kapalı yayında "Yayın aç" görünür.
 */
export function useEnsureMyLiveLoaded(): void {
  useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    void loadMyLive();
  }, []);
}

/** Sahneye girildiğinde kullanılan yardımcı: önbellek veya yoldaki istek yeter. */
export async function resolveLiveToken(liveId: string): Promise<LiveToken> {
  const cached = takeLiveToken(liveId);
  if (cached) return cached;
  return requestLiveToken(liveId);
}
