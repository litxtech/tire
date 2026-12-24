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
import { fetchPublicProfileById } from '@/lib/api';
import {
  cancelCall,
  closeLivekitRoom,
  closeStaleCalls,
  createCall,
  endCall,
  endCallLost,
  fetchCall,
  getActiveCall,
  isActiveCall,
  mapCall,
  respondCall,
  timeoutCall,
  type CallRecord,
  type CallRow,
  type ClientCallEndReason,
} from '@/lib/calls';
import { supabase } from '@/lib/supabase';
import type { PublicProfile } from '@/lib/types';

export type CallPeer = Pick<
  PublicProfile,
  'id' | 'username' | 'firstName' | 'lastName' | 'avatarUrl' | 'pricePerMinute'
>;
import { useAuth } from './AuthContext';

export type CallPhase = 'idle' | 'incoming' | 'outgoing' | 'accepted' | 'ended';

interface CallValue {
  call: CallRecord | null;
  peer: CallPeer | null;
  phase: CallPhase;
  error: string | null;
  busy: boolean;
  startCall: (target: CallPeer) => Promise<void>;
  accept: () => Promise<void>;
  reject: () => Promise<void>;
  hangUp: (reason?: ClientCallEndReason) => Promise<void>;
  dismiss: () => void;
  fail: (message: string) => void;
}

const CallContext = createContext<CallValue | null>(null);

const MISSED_REASONS = new Set(['caller_cancelled', 'timeout', 'unavailable']);

export function CallProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [call, setCall] = useState<CallRecord | null>(null);
  const [peer, setPeer] = useState<CallPeer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const callRef = useRef<CallRecord | null>(null);
  const busyRef = useRef(false);
  const peerRequestRef = useRef(0);
  const endingRef = useRef(false);

  const commit = useCallback((next: CallRecord | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const loadPeer = useCallback(
    (next: CallRecord) => {
      if (!userId) return;
      const otherId = next.callerId === userId ? next.calleeId : next.callerId;
      const requestId = ++peerRequestRef.current;
      fetchPublicProfileById(otherId)
        .then((profile) => {
          if (requestId === peerRequestRef.current && callRef.current?.id === next.id) {
            setPeer(profile);
          }
        })
        .catch(() => undefined);
    },
    [userId],
  );

  const apply = useCallback(
    (next: CallRecord) => {
      if (!userId) return;
      if (next.callerId !== userId && next.calleeId !== userId) return;
      const current = callRef.current;
      if (current && current.id !== next.id && isActiveCall(current)) {
        // Never replace a live call with a second one.
        return;
      }
      const isNew = !current || current.id !== next.id;
      commit(next);
      if (isNew) {
        setError(null);
        setPeer(null);
        loadPeer(next);
      }
    },
    [commit, loadPeer, userId],
  );

  const refreshCurrent = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    try {
      const fresh = await fetchCall(current.id);
      if (fresh) apply(fresh);
    } catch {
      // Keep the last known state while the network recovers.
    }
  }, [apply]);

  const startCall = useCallback(
    async (target: CallPeer) => {
      if (!userId) throw new Error('Sign in again to make calls.');
      if (busyRef.current) throw new Error('You are already starting a call.');
      if (isActiveCall(callRef.current)) throw new Error('You are already in a call.');

      busyRef.current = true;
      setBusy(true);
      setError(null);
      try {
        const created = await createCall(target.id);
        if (created.status !== 'ringing') {
          throw new Error('This person cannot take a call right now.');
        }
        commit(created);
        setPeer(target);
        loadPeer(created);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [commit, loadPeer, userId],
  );

  const accept = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    try {
      apply(await respondCall(current.id, true));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The call could not be answered.');
      await refreshCurrent();
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [apply, refreshCurrent]);

  const reject = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await respondCall(current.id, false);
    } catch {
      // The caller may have cancelled already.
    } finally {
      busyRef.current = false;
      setBusy(false);
      commit(null);
      setPeer(null);
      setError(null);
    }
  }, [commit]);

  const hangUp = useCallback(
    async (reason: ClientCallEndReason = 'completed') => {
      const current = callRef.current;
      if (!current || endingRef.current) return;
      endingRef.current = true;
      try {
        if (current.status === 'ringing') {
          if (current.callerId === userId) {
            await cancelCall(current.id).catch(() => undefined);
          } else {
            await respondCall(current.id, false).catch(() => undefined);
          }
        } else if (current.status === 'accepted') {
          const updated =
            reason === 'connection_lost'
              ? await endCallLost(current.id).catch(() => null)
              : await endCall(current.id, reason).catch(() => null);
          if (updated) apply(updated);
        }
      } finally {
        endingRef.current = false;
        void closeLivekitRoom(current.id);
        const latest = callRef.current;
        if (latest && latest.status !== 'accepted') {
          // Terminal rows are shown briefly by the overlay and then dismissed.
        } else if (!latest || latest.id === current.id) {
          commit({ ...current, status: 'ended', endReason: reason });
        }
      }
    },
    [apply, commit, userId],
  );

  const dismiss = useCallback(() => {
    if (isActiveCall(callRef.current)) return;
    peerRequestRef.current += 1;
    commit(null);
    setPeer(null);
    setError(null);
    setBusy(false);
    busyRef.current = false;
  }, [commit]);

  const fail = useCallback((message: string) => {
    setError(message);
  }, []);

  // Clear local state when the session ends.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        commit(null);
        setPeer(null);
        setError(null);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [commit]);

  // Realtime call updates, including incoming rings and accept/reject by the peer.
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    const channel = supabase
      .channel(`web-calls:${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calls' },
        (payload) => {
          if (!active) return;
          const row = payload.new as CallRow | undefined;
          if (!row?.id) return;
          if (row.caller_id !== userId && row.callee_id !== userId) return;
          apply(mapCall(row));
        },
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [apply, userId]);

  // Recover an in-flight call after a page reload or a missed realtime event.
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      try {
        await closeStaleCalls();
        const activeCall = await getActiveCall();
        if (active && activeCall) apply(activeCall);
      } catch {
        // Recovery is best effort.
      }
    })();
    return () => {
      active = false;
    };
  }, [apply, userId]);

  // Ringing calls need a poll as a fallback and a local 45-second timeout.
  useEffect(() => {
    if (!call || call.status !== 'ringing') return undefined;
    const callId = call.id;
    const poll = window.setInterval(() => {
      void fetchCall(callId)
        .then((fresh) => {
          if (fresh) apply(fresh);
        })
        .catch(() => undefined);
    }, 2500);

    const age = Date.now() - new Date(call.createdAt).getTime();
    const timeout = window.setTimeout(
      () => {
        void timeoutCall(callId)
          .then((fresh) => apply(fresh))
          .catch(() => undefined);
      },
      Math.max(46_000 - age, 0) + 500,
    );

    return () => {
      window.clearInterval(poll);
      window.clearTimeout(timeout);
    };
  }, [apply, call?.createdAt, call?.id, call?.status]);

  // Terminal calls stay on screen for a few seconds so the reason is readable.
  useEffect(() => {
    if (!call || isActiveCall(call)) return undefined;
    const timer = window.setTimeout(() => {
      if (callRef.current?.id === call.id && !isActiveCall(callRef.current)) {
        dismiss();
      }
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [call, dismiss]);

  const phase = useMemo<CallPhase>(() => {
    if (!call) return 'idle';
    if (call.status === 'ringing') {
      return call.callerId === userId ? 'outgoing' : 'incoming';
    }
    if (call.status === 'accepted') return 'accepted';
    return 'ended';
  }, [call, userId]);

  // A missed incoming ring deserves a clearer label than "call ended".
  const displayError = useMemo(() => {
    if (error) return error;
    if (!call || isActiveCall(call)) return null;
    if (call.status === 'accepted') return null;
    const wasIncoming = call.calleeId === userId;
    if (wasIncoming && call.status === 'timeout') return 'Missed call.';
    if (wasIncoming && call.status === 'rejected') return 'Call declined.';
    if (wasIncoming && call.endReason && MISSED_REASONS.has(call.endReason)) return 'Caller cancelled.';
    return null;
  }, [call, error, userId]);

  const value = useMemo<CallValue>(
    () => ({
      call,
      peer,
      phase,
      error: displayError,
      busy,
      startCall,
      accept,
      reject,
      hangUp,
      dismiss,
      fail,
    }),
    [accept, busy, call, dismiss, displayError, fail, hangUp, peer, phase, reject, startCall],
  );

  return <CallContext.Provider value={value}>{children}</CallContext.Provider>;
}

export function useCall(): CallValue {
  const value = useContext(CallContext);
  if (!value) throw new Error('useCall must be used within CallProvider');
  return value;
}
