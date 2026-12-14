import { usePathname, useRouter } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Vibration } from 'react-native';
import { useAuth } from '@/contexts/AuthContext';
import { fetchPublicProfileById } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import {
  callErrorMessage,
  cancelCall,
  closeLivekitRoom,
  closeStaleCalls,
  createCall,
  endCall,
  fetchCall,
  getActiveCall,
  mapCall,
  respondCall,
  timeoutCall,
  type CallRow,
} from './api';
import { isActiveCall, type CallEndReason, type CallPhase, type CallRecord } from './types';
import { useCallPreferences } from './preferences';

interface CallContextValue {
  call: CallRecord | null;
  peer: PublicProfile | null;
  phase: CallPhase;
  failure: TranslationKey | null;
  busy: boolean;
  startCall: (targetUserId: string) => Promise<void>;
  accept: () => Promise<void>;
  reject: () => Promise<void>;
  cancel: () => Promise<void>;
  hangUp: (reason?: 'completed' | 'connection_lost') => Promise<void>;
  markConnected: () => void;
  markReconnecting: () => void;
  markDisconnected: () => Promise<void>;
  ensureCall: (callId: string) => Promise<CallRecord | null>;
  dismiss: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

export function CallProvider({ children }: PropsWithChildren) {
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useAuth();
  const { prefs } = useCallPreferences();
  const userId = user?.id ?? null;

  const [call, setCall] = useState<CallRecord | null>(null);
  const [peer, setPeer] = useState<PublicProfile | null>(null);
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [failure, setFailure] = useState<TranslationKey | null>(null);
  const [busy, setBusy] = useState(false);

  const callRef = useRef<CallRecord | null>(null);
  const pathRef = useRef(pathname);
  const busyRef = useRef(false);
  const endingRef = useRef(false);
  const peerRequestRef = useRef(0);
  const openedCallRef = useRef<string | null>(null);
  const vibratedCallRef = useRef<string | null>(null);
  const processRecoveredRef = useRef(false);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const commitCall = useCallback((next: CallRecord | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const loadPeer = useCallback(
    (next: CallRecord) => {
      if (!userId) return;
      const otherId = next.callerId === userId ? next.calleeId : next.callerId;
      const requestId = ++peerRequestRef.current;
      setPeer(null);
      fetchPublicProfileById(otherId)
        .then((profile) => {
          if (requestId === peerRequestRef.current && callRef.current?.id === next.id) {
            setPeer(profile);
          }
        })
        .catch(() => {
          // Profil okunamazsa çağrı akışı sürer; ekran kullanıcı adı yerine avatar yer tutucusu gösterir.
        });
    },
    [userId]
  );

  const openCallScreen = useCallback(
    (next: CallRecord) => {
      if (pathRef.current === `/call/${next.id}` || openedCallRef.current === next.id) return;
      openedCallRef.current = next.id;
      if (pathRef.current.startsWith('/call/')) {
        router.replace({ pathname: '/call/[id]', params: { id: next.id } });
      } else {
        router.push({ pathname: '/call/[id]', params: { id: next.id } });
      }
    },
    [router]
  );

  const applyServerCall = useCallback(
    (next: CallRecord, navigate = true) => {
      const current = callRef.current;
      if (current && current.id !== next.id && isActiveCall(current)) {
        // İstemci tarafında zaten etkin bir çağrı varken ikinci bir çağrıya geçilmez.
        return;
      }

      const isNew = !current || current.id !== next.id;
      commitCall(next);

      if (isNew) {
        setConnected(false);
        setReconnecting(false);
        setFailure(null);
        loadPeer(next);
      }

      if (next.status === 'accepted') {
        if (isNew && navigate) openCallScreen(next);
        return;
      }

      if (next.status === 'ringing') {
        if (
          next.calleeId === userId &&
          vibratedCallRef.current !== next.id &&
          prefs.vibration &&
          !prefs.dnd
        ) {
          vibratedCallRef.current = next.id;
          Vibration.vibrate([0, 700, 500, 700, 500, 700]);
        }
        if (navigate) openCallScreen(next);
        return;
      }

      if (current?.id === next.id && current.status === 'accepted') {
        // Karşı taraf bitirdiğinde de oda temizlenmeye çalışılır.
        void closeLivekitRoom(next.id);
      }
      Vibration.cancel();
      setConnected(false);
      setReconnecting(false);
    },
    [commitCall, loadPeer, openCallScreen, prefs.dnd, prefs.vibration, userId]
  );

  const refreshCurrent = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      const fresh = await fetchCall(current.id);
      if (fresh) applyServerCall(fresh, false);
    } catch {
      // Sunucuya ulaşılamıyorsa mevcut durum korunur.
    }
  }, [applyServerCall]);

  const startCall = useCallback(
    async (targetUserId: string) => {
      if (!userId) throw new DataError('errors.sessionRequired');
      if (busyRef.current) throw new DataError('calls.error.youBusy');
      if (callRef.current && isActiveCall(callRef.current)) {
        throw new DataError('calls.error.youBusy');
      }

      busyRef.current = true;
      setBusy(true);
      try {
        const created = await createCall(targetUserId);
        // Aranan başka bir görüşmedeyse sunucu çağrıyı rejected açar ve
        // "X seni aradı" bildirimini gönderir; arayan meşgul mesajı görür.
        if (created.status !== 'ringing') {
          throw new DataError(
            created.endReason === 'unavailable' ? 'calls.error.busy' : 'calls.error.failed'
          );
        }
        setFailure(null);
        setConnected(false);
        setReconnecting(false);
        commitCall(created);
        loadPeer(created);
        openCallScreen(created);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [commitCall, loadPeer, openCallScreen, userId]
  );

  const accept = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailure(null);
    try {
      const updated = await respondCall(current.id, true);
      applyServerCall(updated, false);
    } catch (error) {
      setFailure(callErrorMessage(error));
      await refreshCurrent();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [applyServerCall, refreshCurrent]);

  const reject = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const updated = await respondCall(current.id, false);
      applyServerCall(updated, false);
    } catch (error) {
      setFailure(callErrorMessage(error));
      await refreshCurrent();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [applyServerCall, refreshCurrent]);

  const cancel = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      const updated = await cancelCall(current.id);
      applyServerCall(updated, false);
    } catch (error) {
      setFailure(callErrorMessage(error));
      await refreshCurrent();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [applyServerCall, refreshCurrent]);

  const hangUp = useCallback(
    async (reason: Extract<CallEndReason, 'completed' | 'connection_lost'> = 'completed') => {
      const current = callRef.current;
      if (!current || endingRef.current) return;

      endingRef.current = true;
      setFailure(reason === 'connection_lost' ? 'calls.error.connectionLost' : null);
      Vibration.cancel();

      try {
        if (current.status === 'ringing') {
          if (current.callerId === userId) {
            await cancel();
          } else {
            await reject();
          }
          return;
        }

        if (current.status !== 'accepted') {
          setConnected(false);
          setReconnecting(false);
          return;
        }

        setConnected(false);
        setReconnecting(false);
        try {
          const updated = await endCall(current.id, reason);
          applyServerCall(updated, false);
        } catch (error) {
          setFailure(callErrorMessage(error));
          await refreshCurrent();
        } finally {
          void closeLivekitRoom(current.id);
        }
      } finally {
        endingRef.current = false;
      }
    },
    [applyServerCall, cancel, refreshCurrent, reject, userId]
  );

  const markConnected = useCallback(() => {
    if (callRef.current?.status !== 'accepted') return;
    setConnected(true);
    setReconnecting(false);
    setFailure(null);
  }, []);

  const markReconnecting = useCallback(() => {
    if (callRef.current?.status !== 'accepted') return;
    setReconnecting(true);
  }, []);

  const markDisconnected = useCallback(async () => {
    if (callRef.current?.status !== 'accepted') return;
    await hangUp('connection_lost');
  }, [hangUp]);

  const dismiss = useCallback(() => {
    peerRequestRef.current += 1;
    openedCallRef.current = null;
    vibratedCallRef.current = null;
    setPeer(null);
    setFailure(null);
    setConnected(false);
    setReconnecting(false);
    setBusy(false);
    busyRef.current = false;
    commitCall(null);
  }, [commitCall]);

  const ensureCall = useCallback(
    async (callId: string) => {
      if (callRef.current?.id === callId) return callRef.current;
      if (callRef.current && isActiveCall(callRef.current)) return null;
      try {
        const fresh = await fetchCall(callId);
        if (fresh) applyServerCall(fresh, false);
        return fresh;
      } catch {
        return null;
      }
    },
    [applyServerCall]
  );

  // Oturum kapanınca çağrı durumu sıfırlanır.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) dismiss();
    });
    return () => data.subscription.unsubscribe();
  }, [dismiss]);

  // Gelen/giden çağrı güncellemeleri Realtime üzerinden; RLS yalnızca katılımcıya satır gönderir.
  useEffect(() => {
    if (!userId) return;

    let active = true;
    const channel = supabase
      .channel(`calls:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calls' },
        (payload) => {
          if (!active) return;
          const row = payload.new as CallRow | undefined;
          if (!row?.id) return;
          if (row.caller_id !== userId && row.callee_id !== userId) return;
          applyServerCall(mapCall(row));
        }
      )
      .subscribe();

    const recover = async () => {
      try {
        await closeStaleCalls();
        const activeCall = await getActiveCall();
        if (!active) return;
        // Bu JS sürecinde ilk kez çağrı durumu okunuyor: uygulama kapatılıp
        // yeniden açılmış olabilir, bu yüzden LiveKit odası bu cihazda canlı değildir.
        const firstRecovery = !processRecoveredRef.current;
        processRecoveredRef.current = true;
        if (activeCall) {
          if (firstRecovery && activeCall.status === 'accepted') {
            // Uygulama görüşme sırasında kapatıldı: kart açılmaz, görüşme sonlandırılır.
            // Karşı taraf Realtime üzerinden aynı anda bilgilendirilir.
            try {
              const ended = await endCall(activeCall.id, 'connection_lost');
              if (active) applyServerCall(ended, false);
            } catch {
              // Sunucuya ulaşılamıyorsa yarım kalan kayıt close_stale_calls ile temizlenir.
            }
            return;
          }
          applyServerCall(activeCall);
        } else if (callRef.current && isActiveCall(callRef.current)) {
          await refreshCurrent();
        }
      } catch {
        // Şema/geçici ağ hatalarında sessiz kal; kullanıcı işlem başlattığında hata gösterilir.
      }
    };
    void recover();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [applyServerCall, refreshCurrent, userId]);

  // Çağrı 45 saniye içinde yanıtlanmazsa iki tarafın istemcisi de sunucudaki zaman aşımını tetikleyebilir.
  useEffect(() => {
    if (!call || call.status !== 'ringing' || !userId) return;
    const age = Date.now() - new Date(call.createdAt).getTime();
    const delay = Math.max(46_000 - age, 0) + 500;
    const timer = setTimeout(() => {
      timeoutCall(call.id)
        .then((updated) => {
          if (callRef.current?.id === updated.id) applyServerCall(updated, false);
        })
        .catch(() => {
          // Başka istemci zaten sonlandırdıysa hata yok sayılır.
        });
    }, delay);
    return () => clearTimeout(timer);
  }, [applyServerCall, call, userId]);

  // Uygulama öne geldiğinde kaçırılan Realtime olaylarını telafi et.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void (async () => {
        try {
          await closeStaleCalls();
          const activeCall = await getActiveCall();
          if (activeCall) {
            applyServerCall(activeCall);
          } else {
            await refreshCurrent();
          }
        } catch {
          // Sessiz: yeniden bağlanma sırasında geçici hatalar normaldir.
        }
      })();
    });
    return () => subscription.remove();
  }, [applyServerCall, refreshCurrent, userId]);

  const phase = useMemo<CallPhase>(() => {
    if (!call) return 'idle';
    if (call.status === 'ringing') {
      return call.callerId === userId ? 'outgoing' : 'incoming';
    }
    if (call.status === 'accepted') {
      if (reconnecting) return 'reconnecting';
      if (connected) return 'connected';
      return failure ? 'failed' : 'connecting';
    }
    return 'ended';
  }, [call, connected, failure, reconnecting, userId]);

  const value = useMemo<CallContextValue>(
    () => ({
      call,
      peer,
      phase,
      failure,
      busy,
      startCall,
      accept,
      reject,
      cancel,
      hangUp,
      markConnected,
      markReconnecting,
      markDisconnected,
      ensureCall,
      dismiss,
    }),
    [
      accept,
      busy,
      call,
      cancel,
      dismiss,
      ensureCall,
      failure,
      hangUp,
      markConnected,
      markDisconnected,
      markReconnecting,
      peer,
      phase,
      reject,
      startCall,
    ]
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall(): CallContextValue {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCall must be used within CallProvider');
  }
  return context;
}
