import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TranslationKey } from '@/i18n';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import {
  endLiveCoHost,
  inviteLiveCoHost,
  listLiveCoHostCandidates,
  listLiveCoHostInvites,
  liveErrorMessage,
  parseLiveCoBroadcast,
  respondLiveCoHost,
} from './api';
import type { LiveCoBroadcast, LiveCoHostCandidate } from './types';

/** Davet sayacı sonsuza gitmesin; sunucunun TTL'i zaten 45 saniye. */
const MAX_TICK_SECONDS = 120;
/** Yayıncının davet panelinde gösterilecek izleyici üst sınırı. */
const MAX_CANDIDATES = 12;
/** Odadaki izleyici listesi sık değişir; panel açıkken kendini tazeler. */
const CANDIDATE_REFRESH_MS = 12_000;

interface UseLiveCoHostOptions {
  /** İzlenen yayın; sahne tek odada iki yüzü burada takip eder. */
  liveId: string | null;
  /** İzlenen yayının sahibi; davet yüzeyi yalnızca onda anlamlıdır. */
  hostId: string | null;
  meId: string | null;
  /** Sahne kapalıyken yoklama ve abonelik kurulmaz. */
  enabled?: boolean;
  /**
   * Aday paneli (izleyici listesi) açık mı? Aday yoklaması yalnızca panel
   * açıkken döner; kapalı panel için yayın boyunca 12 saniyelik istek
   * atmanın anlamı yok (pil, bant ve sunucu maliyeti).
   */
  candidatesOpen?: boolean;
}

export interface UseLiveCoHostResult {
  /** İzlenen odanın açık kaydı (davet veya aktif); kapandıysa null. */
  co: LiveCoBroadcast | null;
  /** İki yüzün bastığı an. */
  active: LiveCoBroadcast | null;
  /** Benim izlediğim odadaki bekleyen davetim (yayıncı tarafı). */
  outgoing: LiveCoBroadcast | null;
  /** Bana gelmiş, henüz yanıtsız ortak yayın daveti. */
  incoming: LiveCoBroadcast | null;
  /** İzlenen odanın ikinci yüzü benim mi? */
  iAmGuest: boolean;
  /** Giden davetin bitmesine kalan saniye. */
  secondsLeft: number | null;
  /** Gelen davet kartının geri sayımı. */
  incomingSecondsLeft: number | null;
  candidates: LiveCoHostCandidate[];
  loadingCandidates: boolean;
  errorKey: TranslationKey | null;
  /** Sahne, get_live/heartbeat yanıtındaki eşleşmeyi buradan besler. */
  setCo: (co: LiveCoBroadcast | null) => void;
  /** Kalp atışı açık kaydı bildirir; sunucu null dediyse panel düşer. */
  syncCo: (co: LiveCoBroadcast | null) => void;
  refreshCandidates: () => Promise<void>;
  /** Realtime düştüyse davet kutusunu tek yoklamayla tazeler. */
  refreshInvites: () => Promise<void>;
  invite: (guestId: string) => Promise<boolean>;
  respond: (accept: boolean) => Promise<void>;
  /** Yayıncı bitirir, konuk ekrandan çıkar; gerekçeyi sunucu seçer. */
  end: () => Promise<void>;
  clearError: () => void;
}

function isOpen(co: LiveCoBroadcast | null): boolean {
  return co?.status === 'invited' || co?.status === 'active';
}

function remaining(expiresAt: string | null, tick: number): number | null {
  if (!expiresAt) return null;
  const target = Math.floor(Date.parse(expiresAt) / 1000);
  if (!Number.isFinite(target)) return null;
  return Math.max(0, Math.min(MAX_TICK_SECONDS, target - tick));
}

/**
 * Aynı odada ortak yayın yüzeyi: aday listesi, davet kartı ve iki-pencere
 * durumu. Gerçek veritabanındadır; Realtime yalnızca habercidir, son söz hep
 * RPC ve kalp atışı yanıtında.
 */
export function useLiveCoHost({
  liveId,
  hostId,
  meId,
  enabled = true,
  candidatesOpen = false,
}: UseLiveCoHostOptions): UseLiveCoHostResult {
  const [co, setCoState] = useState<LiveCoBroadcast | null>(null);
  const [invites, setInvites] = useState<LiveCoBroadcast[]>([]);
  /** Adaylar odaya etiketlenir: oda değişince eski listenin gösterilecek yeri kalmaz. */
  const [candidateList, setCandidateList] = useState<{
    liveId: string;
    rows: LiveCoHostCandidate[];
  } | null>(null);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000));

  const liveIdRef = useRef(liveId);
  const coRef = useRef(co);
  const refreshingRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    liveIdRef.current = liveId;
  }, [liveId]);

  useEffect(() => {
    coRef.current = co;
  }, [co]);

  // Oda değişince panel kendini taşımaz: `co` okuyucuda liveId ile süzülür,
  // aday listesi etiketiyle elenir. Efekt gövdesinde durum yazmaya gerek yok.
  // Geri sayım yalnızca açık bir davet varken (giden ya da gelen) işler.
  // Boşta saniyelik durum güncellemesi tüm sahneyi yeniden çizip cihazı
  // boşuna ısıtıyordu; izleyicilerde davet hiç yoksa sayaç hiç dönmez.
  const needsTick =
    enabled &&
    (co?.status === 'invited' ||
      invites.some((item) => item.guestId === meId && item.status === 'invited'));
  useEffect(() => {
    if (!needsTick) return undefined;
    const sync = () => setTick(Math.floor(Date.now() / 1000));
    // Açılışta sayaç bayat kalmasın; durum yazımı zamanlayıcı geri çağrısında.
    const kickoff = setTimeout(sync, 0);
    const timer = setInterval(sync, 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [needsTick]);

  /**
   * Realtime satırı sütun düzenindedir: ad ve avatar taşımaz. Kart bunları
   * göstereceği için tam paket `list_live_cohost_invites` RPC'sinden gelir;
   * aynı anda tek istek uçar.
   */
  const refreshInvites = useCallback(() => {
    if (!meId) return Promise.resolve();
    if (refreshingRef.current) return refreshingRef.current;
    const task = listLiveCoHostInvites()
      .then((rows) => {
        const open = rows.filter(isOpen);
        const fetched = new Set(open.map((item) => item.cobroadcastId));
        setInvites((prev) => {
          const mine = prev.filter(
            (item) =>
              item.status === 'invited' &&
              item.guestId === meId &&
              !fetched.has(item.cobroadcastId)
          );
          return [...mine, ...open];
        });
      })
      .catch(() => undefined)
      .finally(() => {
        refreshingRef.current = null;
      });
    refreshingRef.current = task;
    return task;
  }, [meId]);

  useEffect(() => {
    if (!enabled || !meId) return undefined;
    let cancelled = false;
    void listLiveCoHostInvites()
      .then((rows) => {
        if (!cancelled) setInvites(rows.filter(isOpen));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [enabled, meId]);

  useEffect(() => {
    if (!enabled || (!liveId && !meId)) return undefined;
    const absorb = (raw: Record<string, unknown> | null) => {
      const row = parseLiveCoBroadcast(raw);
      if (!row) return;
      // Ham satırda ad/avatar yok; bilinen değerler önceki paketten korunur.
      const hasNames = typeof raw?.host_name === 'string';
      const carry = (prev: LiveCoBroadcast | null): LiveCoBroadcast => {
        if (!prev || prev.cobroadcastId !== row.cobroadcastId || hasNames) return row;
        return {
          ...row,
          hostName: prev.hostName,
          hostAvatar: prev.hostAvatar,
          guestName: prev.guestName,
          guestAvatar: prev.guestAvatar,
          roomName: row.roomName || prev.roomName,
        };
      };
      // Konuk tarafı: bekleyen davet kutusu.
      if (row.guestId === meId) {
        if (row.status === 'invited') {
          setInvites((prev) => [
            ...prev.filter((item) => item.cobroadcastId !== row.cobroadcastId),
            carry(prev.find((item) => item.cobroadcastId === row.cobroadcastId) ?? null),
          ]);
          void refreshInvites();
        } else {
          setInvites((prev) => prev.filter((item) => item.cobroadcastId !== row.cobroadcastId));
        }
      }
      // Yayıncı tarafı: izlenen odanın açık kaydı.
      if (row.liveId !== liveIdRef.current) return;
      if (isOpen(row)) {
        setCoState((prev) => carry(prev));
        return;
      }
      if (coRef.current?.cobroadcastId === row.cobroadcastId) setCoState(null);
    };

    const channel = supabase
      .channel(realtimeTopic('live-cohost'))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_cobroadcasts',
          filter: `live_room_id=eq.${liveId}`,
        },
        (payload) => absorb((payload.new ?? payload.old) as Record<string, unknown> | null)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'live_cobroadcasts',
          filter: `guest_id=eq.${meId}`,
        },
        (payload) => absorb((payload.new ?? payload.old) as Record<string, unknown> | null)
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [enabled, liveId, meId, refreshInvites]);

  const broadcaster = !!hostId && hostId === meId;

  const refreshCandidates = useCallback(async () => {
    if (!liveId || !broadcaster) return;
    const room = liveId;
    setLoadingCandidates(true);
    try {
      const rows = await listLiveCoHostCandidates(room);
      setCandidateList({ liveId: room, rows: rows.slice(0, MAX_CANDIDATES) });
      setErrorKey(null);
    } catch (caught) {
      setErrorKey(liveErrorMessage(caught));
    } finally {
      setLoadingCandidates(false);
    }
  }, [broadcaster, liveId]);

  // Adaylar yalnızca yayıncıda ve panel açıkken yoklanır; panel ilk açılışta
  // zaten `refreshCandidates` ile tazelenir (bkz. LiveStage.openViewerList).
  useEffect(() => {
    if (!enabled || !broadcaster || !candidatesOpen || isOpen(co)) return undefined;
    const timer = setInterval(() => void refreshCandidates(), CANDIDATE_REFRESH_MS);
    return () => {
      clearInterval(timer);
    };
  }, [broadcaster, candidatesOpen, co, enabled, refreshCandidates]);

  const incoming = useMemo(() => {
    const open = invites.filter((item) => item.guestId === meId && item.status === 'invited');
    // Davet, izlenen odadan gelir; başka bir sekmeden gelmişse kart orada durur.
    return open.find((item) => item.liveId === liveId) ?? null;
  }, [invites, liveId, meId]);

  const secondsLeft = useMemo(
    () => (co && co.status === 'invited' ? remaining(co.expiresAt, tick) : null),
    [co, tick]
  );
  const incomingSecondsLeft = useMemo(
    () => (incoming ? remaining(incoming.expiresAt, tick) : null),
    [incoming, tick]
  );

  const run = useCallback(async <T,>(action: () => Promise<T>): Promise<T | null> => {
    try {
      const value = await action();
      setErrorKey(null);
      return value;
    } catch (caught) {
      setErrorKey(liveErrorMessage(caught));
      return null;
    }
  }, []);

  const setCo = useCallback((next: LiveCoBroadcast | null) => {
    setCoState(next && next.liveId === liveIdRef.current && isOpen(next) ? next : null);
  }, []);

  const syncCo = useCallback((next: LiveCoBroadcast | null) => {
    if (!next || !isOpen(next)) {
      setCoState((prev) => (prev === null ? prev : null));
      return;
    }
    setCoState((prev) =>
      prev &&
      prev.cobroadcastId === next.cobroadcastId &&
      JSON.stringify(prev) === JSON.stringify(next)
        ? prev
        : next
    );
  }, []);

  const invite = useCallback(
    async (guestId: string) => {
      if (!liveId) return false;
      const created = await run(() => inviteLiveCoHost(liveId, guestId));
      if (!created) return false;
      setCoState(created);
      setCandidateList((prev) =>
        prev && prev.liveId === liveId
          ? { ...prev, rows: prev.rows.filter((item) => item.userId !== guestId) }
          : prev
      );
      return true;
    },
    [liveId, run]
  );

  const respond = useCallback(
    async (accept: boolean) => {
      const target = incoming;
      if (!target) return;
      const cobroadcastId = target.cobroadcastId;
      const updated = await run(() => respondLiveCoHost(cobroadcastId, accept));
      setInvites((prev) => prev.filter((item) => item.cobroadcastId !== cobroadcastId));
      if (!updated) return;
      if (updated.status === 'invited') {
        setInvites((prev) => [
          ...prev.filter((item) => item.cobroadcastId !== updated.cobroadcastId),
          updated,
        ]);
        return;
      }
      if (updated.liveId === liveIdRef.current) setCoState(isOpen(updated) ? updated : null);
    },
    [incoming, run]
  );

  const end = useCallback(async () => {
    if (!liveId) return;
    const closing =
      coRef.current && coRef.current.liveId === liveId ? coRef.current.cobroadcastId : null;
    const updated = await run(() => endLiveCoHost(liveId));
    setCoState(updated && isOpen(updated) ? updated : null);
    if (closing) {
      setInvites((prev) => prev.filter((item) => item.cobroadcastId !== closing));
    }
    if (broadcaster) void refreshCandidates();
  }, [broadcaster, liveId, refreshCandidates, run]);

  const clearError = useCallback(() => setErrorKey(null), []);

  return {
    co: co && co.liveId === liveId ? co : null,
    active: co && co.status === 'active' && co.liveId === liveId ? co : null,
    outgoing: broadcaster && co && co.status === 'invited' && co.liveId === liveId ? co : null,
    incoming,
    iAmGuest: !!co && co.guestId === meId && co.status === 'active',
    secondsLeft,
    incomingSecondsLeft,
    candidates: broadcaster && candidateList?.liveId === liveId ? candidateList.rows : [],
    loadingCandidates,
    errorKey,
    setCo,
    syncCo,
    refreshCandidates,
    refreshInvites,
    invite,
    respond,
    end,
    clearError,
  };
}
