import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { TranslationKey } from '@/i18n';
import { realtimeTopic } from '@/services/realtimeTopic';
import { supabase } from '@/services/supabase';
import {
  cancelLivePk,
  endLivePk,
  inviteLivePk,
  listLivePkInvites,
  liveErrorMessage,
  parseLivePkBattle,
  respondLivePk,
} from './api';
import type { LivePkBattle } from './types';

/** Sayaç asla sonsuza gitmesin: sunucu zaten TTL ve süre sınırını uygular. */
const MAX_TICK_SECONDS = 600;
/**
 * Davet kutusu yoklaması. Realtime bağlantısı kopukken, abonelik kurulurken
 * gelen davet kaçabilir ya da uygulama arka plandan döner; davet ömrü kısa
 * (25 sn) olduğundan yedek yol sıkı tutulur. Yayıncı değilken hiç çalışmaz.
 * 6 saniye, 25 saniyelik ömürde en az dört tur bırakır; 4 saniyelik turun
 * yayın boyunca ürettiği fazladan istek yükünü keser.
 */
const PK_INVITES_POLL_MS = 6_000;

interface UseLivePkOptions {
  liveId: string | null;
  /** Yayının sahibi; davet kutusu yalnızca yayıncıda anlamlıdır. */
  hostId: string | null;
  meId: string | null;
  /** Özellik kapalıysa ne abonelik ne de davet yoklaması kurulur. */
  enabled?: boolean;
}

export interface UseLivePkResult {
  battle: LivePkBattle | null;
  incoming: LivePkBattle | null;
  outgoing: LivePkBattle | null;
  secondsLeft: number | null;
  /** Gelen davet kartının geri sayımı; davet `battle`dan bağımsız gelir. */
  incomingSecondsLeft: number | null;
  errorKey: TranslationKey | null;
  /** Sahne, get_live/heartbeat yanıtındaki eşleşmeyi buradan besler. */
  setBattle: (battle: LivePkBattle | null) => void;
  /**
   * Kullanıcının kapattığı maç kartı. Aynı maç için gecikmiş Realtime,
   * kalp atışı ya da tohum paketi kartı kendiliğinden geri açmaz.
   */
  dismiss: (battleId: string) => void;
  /** Kalp atışı eşleşmeyi bildirir; bitmiş maç sonucu kullanıcı kapatana dek kalır. */
  syncBattle: (battle: LivePkBattle | null) => void;
  invite: (targetHostId: string) => Promise<boolean>;
  respond: (accept: boolean) => Promise<void>;
  cancel: () => Promise<void>;
  finish: () => Promise<void>;
  clearError: () => void;
}

function isOpenInvite(battle: LivePkBattle): boolean {
  return battle.status === 'invited';
}

/** Nefes yanıtı her turda yeni nesne üretir; içerik aynıysa eski paket korunur. */
function sameBattle(a: LivePkBattle, b: LivePkBattle): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * PK (yayınlar arası yarış) yüzeyi: davet kutusu, eşleşme skorları ve geri
 * sayım. Eşleşmenin kendisi veritabanındadır; Realtime yalnızca haberci,
 * son söz hep RPC yanıtında.
 */
export function useLivePk({
  liveId,
  hostId,
  meId,
  enabled = true,
}: UseLivePkOptions): UseLivePkResult {
  const [battle, setBattleState] = useState<LivePkBattle | null>(null);
  const [invites, setInvites] = useState<LivePkBattle[]>([]);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [tick, setTick] = useState(() => Math.floor(Date.now() / 1000));

  const liveIdRef = useRef(liveId);
  const battleRef = useRef(battle);
  const refreshingRef = useRef<Promise<void> | null>(null);
  const refreshQueuedRef = useRef(false);
  // Davet yüzeyleri yalnızca bu yayının sahibinde anlam taşır; izleyici kendi
  // yayınlarının davet kartını görmez ve davet kutusunu yoklamaz.
  const broadcaster = !!hostId && hostId === meId;

  useEffect(() => {
    liveIdRef.current = liveId;
  }, [liveId]);

  useEffect(() => {
    battleRef.current = battle;
  }, [battle]);

  // Geri sayım yalnızca ekranda sayaç varken (açık davet ya da süren maç)
  // işler. Boşta saniyelik durum güncellemesi tüm sahneyi yeniden çizip
  // cihazı boşuna ısıtıyordu.
  const needsTick = (battle !== null && battle.status !== 'ended') || invites.length > 0;
  useEffect(() => {
    if (!needsTick) return undefined;
    const sync = () => setTick(Math.floor(Date.now() / 1000));
    // Açılışta sayaç bayat kalmasın; durum yazımı efekt gövdesinde değil,
    // zamanlayıcı geri çağrısında yapılır.
    const kickoff = setTimeout(sync, 0);
    const timer = setInterval(sync, 1000);
    return () => {
      clearTimeout(kickoff);
      clearInterval(timer);
    };
  }, [needsTick]);

  /**
   * Kullanıcının kapatıp bir daha görmek istemediği maç kimlikleri. Yalnızca
   * aynı maçın gecikmiş paketleri elenir; yeni bir maç kartı yine açılır.
   */
  const dismissedRef = useRef<Set<string>>(new Set());

  const setBattle = useCallback((next: LivePkBattle | null) => {
    if (next && dismissedRef.current.has(next.battleId)) return;
    setBattleState(next);
  }, []);

  const dismiss = useCallback((battleId: string) => {
    dismissedRef.current.add(battleId);
    setBattleState((prev) => (prev?.battleId === battleId ? null : prev));
  }, []);

  const syncBattle = useCallback((next: LivePkBattle | null) => {
    setBattleState((prev) => {
      if (next) {
        // Kapatılmış maçın gecikmiş paketi kartı geri açmaz.
        if (dismissedRef.current.has(next.battleId)) return prev;
        // İçerik değişmediyse yeni paket sahneyi yeniden çizdirmez.
        if (prev && prev.battleId === next.battleId && sameBattle(prev, next)) return prev;
        return next;
      }
      if (!prev) return null;
      // Maç sonucu ekranda kullanıcı kapatana kadar kalır; davet
      // iptali/ret/expiry sunucu null dediyse silinir.
      if (prev.status === 'ended') return prev;
      if (prev.status === 'active') {
        // Sunucu odanın PK kaydını düşürdü ama kapanış satırı (Realtime)
        // henüz gelmediyse kart kaybolmaz: sonuç skordan türetilir, kapanış
        // satırı gelince sunucunun değerleriyle tazelenir.
        const winnerHostId =
          prev.scoreA > prev.scoreB
            ? prev.hostA
            : prev.scoreB > prev.scoreA
              ? prev.hostB
              : null;
        return {
          ...prev,
          status: 'ended',
          endReason: 'completed',
          winnerHostId,
          endedAt: new Date().toISOString(),
          endsAt: null,
        };
      }
      return null;
    });
  }, []);

  /** Yalnızca izlenen yayının eşleşmeleri ve benim davetlerim ilgilendirir. */
  const belongs = useCallback(
    (item: LivePkBattle) =>
      item.roomA === liveIdRef.current ||
      item.roomB === liveIdRef.current ||
      item.hostA === meId ||
      item.hostB === meId,
    [meId]
  );

  /**
   * Realtime satırı sütun düzenindedir: ad, avatar ve izleyici sayısı taşımaz.
   * Davet kartı bunları göstereceği için tam paket `list_live_pk_invites`
   * RPC'sinden tazelenir; aynı anda tek istek uçar.
   */
  const refreshInvites = useCallback(() => {
    if (!meId) return Promise.resolve();
    if (refreshingRef.current) {
      // Uçuş sırasında gelen istek (ör. Realtime olayı) bitince bir kez daha
      // çekilir; ilk istek olaydan önce başlamış olabilir.
      refreshQueuedRef.current = true;
      return refreshingRef.current;
    }
    const task = (async () => {
      try {
        do {
          refreshQueuedRef.current = false;
          const rows = await listLivePkInvites();
          const open = rows.filter(isOpenInvite);
          const fetchedIds = new Set(open.map((item) => item.battleId));
          setInvites((prev) => {
            // Bekleyen giden davetler yerel listede kalır; gelen kutusu sunucudan gelir.
            const outgoing = prev.filter(
              (item) => item.hostA === meId && isOpenInvite(item) && !fetchedIds.has(item.battleId)
            );
            return [...outgoing, ...open];
          });
        } while (refreshQueuedRef.current);
      } catch {
        // Yoklama en iyi çabadır; bir sonraki tur ya da Realtime olayı devralır.
      } finally {
        refreshingRef.current = null;
      }
    })();
    refreshingRef.current = task;
    return task;
  }, [meId]);

  useEffect(() => {
    if (!enabled || !meId || !broadcaster) return undefined;
    void refreshInvites();
    const timer = setInterval(() => {
      void refreshInvites();
    }, PK_INVITES_POLL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshInvites();
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [broadcaster, enabled, meId, refreshInvites]);

  useEffect(() => {
    if (!enabled || (!liveId && !meId)) return undefined;
    const handle = (payload: { new?: unknown; old?: unknown }) => {
      const raw = (payload.new ?? payload.old) as Record<string, unknown> | null;
      const row = parseLivePkBattle(raw);
      if (!row || !belongs(row)) return;
      // Ham Realtime satırında ad/avatar, doğrulama ve izleyici sayısı yoktur;
      // bilinen değerler önceki paketten korunur.
      const hasNames = typeof raw?.host_a_name === 'string';
      const hasVerified = typeof raw?.host_a_verified === 'boolean';
      const hasCounts = typeof raw?.viewer_count_a === 'number';
      const merged = (prev: LivePkBattle | null): LivePkBattle => {
        if (!prev || prev.battleId !== row.battleId) return row;
        return {
          ...row,
          hostAName: hasNames ? row.hostAName : prev.hostAName,
          hostAAvatar: hasNames ? row.hostAAvatar : prev.hostAAvatar,
          hostAVerified: hasVerified ? row.hostAVerified : prev.hostAVerified,
          hostBName: hasNames ? row.hostBName : prev.hostBName,
          hostBAvatar: hasNames ? row.hostBAvatar : prev.hostBAvatar,
          hostBVerified: hasVerified ? row.hostBVerified : prev.hostBVerified,
          viewerCountA: hasCounts ? row.viewerCountA : prev.viewerCountA,
          viewerCountB: hasCounts ? row.viewerCountB : prev.viewerCountB,
        };
      };

      if (isOpenInvite(row)) {
        if (row.hostB === meId) {
          // Karşı tarafın ekranına düşen davet: görünürlüğü garanti etmek
          // için ham satır hemen eklenir, ardından ad/avatar/izleyici
          // sayısıyla tam paket tazelenir.
          setInvites((prev) => {
            const existing = prev.find((item) => item.battleId === row.battleId) ?? null;
            return [
              ...prev.filter((item) => item.battleId !== row.battleId),
              merged(existing),
            ];
          });
          void refreshInvites();
          return;
        }
        setInvites((prev) => {
          const existing = prev.find((item) => item.battleId === row.battleId) ?? null;
          return [
            ...prev.filter((item) => item.battleId !== row.battleId),
            merged(existing),
          ];
        });
        return;
      }

      // Davet karara bağlandı (kabul/ret/iptal/expiry) ya da maç başladı/bitti:
      // bekleyenler listesinden düşür.
      setInvites((prev) => prev.filter((item) => item.battleId !== row.battleId));

      const onScreen = row.roomA === liveIdRef.current || row.roomB === liveIdRef.current;
      if (!onScreen) return;
      if (row.status === 'active' || row.status === 'ended') {
        // Kullanıcının kapattığı maçın gecikmiş olayı kartı geri açmaz.
        if (dismissedRef.current.has(row.battleId)) return;
        setBattleState((prev) => merged(prev));
        return;
      }
      // declined / cancelled / expired: bekleyen davet şeridi kalmasın.
      setBattleState((prev) => (prev?.battleId === row.battleId ? null : prev));
    };

    // Abonelik yalnızca bu odanın satırlarıyla süzülür: filtresiz kanal her
    // izleyiciye platformdaki tüm PK değişikliklerini yolluyordu (gereksiz
    // trafik, pil ve Realtime maliyeti).
    let channel = supabase.channel(realtimeTopic('live-pk'));
    if (liveId) {
      channel = channel
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'live_pk_battles', filter: `room_a=eq.${liveId}` },
          handle
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'live_pk_battles', filter: `room_b=eq.${liveId}` },
          handle
        );
    } else {
      channel = channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'live_pk_battles' },
        handle
      );
    }
    channel.subscribe((status) => {
      // Abonelik kurulurken kaçmış olabilecek davetleri hemen yakala.
      if (status === 'SUBSCRIBED' && broadcaster) void refreshInvites();
    });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [belongs, broadcaster, enabled, liveId, meId, refreshInvites]);

  const incoming = useMemo(() => {
    const nowMs = tick * 1000;
    return (
      invites.find(
        (item) =>
          item.hostB === meId &&
          isOpenInvite(item) &&
          (item.roomA === liveId || item.roomB === liveId) &&
          (!item.expiresAt || Date.parse(item.expiresAt) > nowMs)
      ) ?? null
    );
  }, [invites, liveId, meId, tick]);
  const outgoing = useMemo(
    () =>
      invites.find(
        (item) =>
          item.hostA === meId &&
          isOpenInvite(item) &&
          (item.roomA === liveId || item.roomB === liveId)
      ) ?? null,
    [invites, liveId, meId]
  );

  const secondsLeft = useMemo(() => {
    if (!battle) return null;
    const until =
      battle.status === 'active'
        ? battle.endsAt
        : battle.status === 'invited'
          ? battle.expiresAt
          : null;
    if (!until) return null;
    const target = Math.floor(Date.parse(until) / 1000);
    if (!Number.isFinite(target)) return null;
    return Math.max(0, Math.min(MAX_TICK_SECONDS, target - tick));
  }, [battle, tick]);

  const incomingSecondsLeft = useMemo(() => {
    if (!incoming?.expiresAt) return null;
    const target = Math.floor(Date.parse(incoming.expiresAt) / 1000);
    if (!Number.isFinite(target)) return null;
    return Math.max(0, Math.min(MAX_TICK_SECONDS, target - tick));
  }, [incoming, tick]);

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

  const invite = useCallback(
    async (targetHostId: string) => {
      if (!liveId) return false;
      const created = await run(() => inviteLivePk(liveId, targetHostId));
      if (!created) return false;
      setBattleState(created);
      setInvites((prev) => [
        ...prev.filter((item) => item.battleId !== created.battleId),
        created,
      ]);
      return true;
    },
    [liveId, run]
  );

  const respond = useCallback(
    async (accept: boolean) => {
      if (!incoming) return;
      const battleId = incoming.battleId;
      const updated = await run(() => respondLivePk(battleId, accept));
      setInvites((prev) => prev.filter((item) => item.battleId !== battleId));
      if (!updated) return;
      if (isOpenInvite(updated)) setInvites((prev) => [...prev, updated]);
      if (accept) setBattleState(updated);
    },
    [incoming, run]
  );

  const cancel = useCallback(async () => {
    if (!outgoing) return;
    const battleId = outgoing.battleId;
    const updated = await run(() => cancelLivePk(battleId));
    setInvites((prev) => prev.filter((item) => item.battleId !== battleId));
    if (updated && battleRef.current?.battleId === battleId) setBattleState(null);
  }, [outgoing, run]);

  const finish = useCallback(async () => {
    if (!battle) return;
    const updated = await run(() => endLivePk(battle.battleId));
    if (updated) setBattleState(updated);
  }, [battle, run]);

  const clearError = useCallback(() => setErrorKey(null), []);

  return {
    // Eşleşme izlenen yayına ait olmalı; yabancı oda skoru göstermeyiz.
    battle: battle && (battle.roomA === liveId || battle.roomB === liveId) ? battle : null,
    incoming: broadcaster ? incoming : null,
    outgoing: broadcaster ? outgoing : null,
    secondsLeft: battle?.status === 'active' || battle?.status === 'invited' ? secondsLeft : null,
    incomingSecondsLeft,
    errorKey,
    setBattle,
    dismiss,
    syncBattle,
    invite,
    respond,
    cancel,
    finish,
    clearError,
  };
}
