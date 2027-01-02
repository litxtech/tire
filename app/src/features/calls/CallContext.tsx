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
import { fetchProfilePresence } from '@/features/discover/api';
import { isMyLiveActive } from '@/features/lives/liveStore';
import { dismissIncomingCallNotifications } from '@/features/notifications/push';
import { fetchPublicProfileById } from '@/features/profile/api';
import type { PublicProfile } from '@/features/profile/types';
import type { TranslationKey } from '@/i18n';
import { DataError } from '@/services/dataErrors';
import { supabase } from '@/services/supabase';
import { realtimeTopic } from '@/services/realtimeTopic';
import {
  callErrorMessage,
  cancelCall,
  closeLivekitRoom,
  closeStaleCalls,
  createCall,
  dispatchCallPush,
  endCall,
  fetchCall,
  getActiveCall,
  mapCall,
  respondCall,
  timeoutCall,
  type CallRow,
} from './api';
import { prewarmCallMedia } from './callMediaPrewarm';
import { ensureCallMediaPermissions } from './callPermissions';
import {
  dismissNativeRingingCall,
  resumeCallTone,
  silenceCallTone,
  stopCallTones,
  stopCallTonesAndWait,
} from './callToneEngine';
import {
  PENDING_CALL_PREFIX,
  isActiveCall,
  isPendingCallId,
  type CallPhase,
  type CallRecord,
  type ClientCallEndReason,
} from './types';
import { useCallPreferences } from './preferences';
import { registerStartCallHandler } from './startCallBridge';
import { invalidateWelcomeCardHolder } from './welcomeCardHolders';

export interface OfflineCallNotice {
  callId: string;
  /** null: bildirim gönderimi henüz sürüyor. */
  notified: boolean | null;
  /** Çağrı yanıtsız/iptal olarak sona erdi. */
  expired: boolean;
}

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
  hangUp: (reason?: ClientCallEndReason) => Promise<void>;
  markConnected: () => void;
  markReconnecting: () => void;
  markDisconnected: () => Promise<void>;
  ensureCall: (callId: string) => Promise<CallRecord | null>;
  dismiss: () => void;
  /** Çevrimdışı kullanıcı arandığında gösterilen kompakt kart. */
  offlineNotice: OfflineCallNotice | null;
  dismissOfflineNotice: () => void;
  /** Çevrimdışı kullanıcı için bildirim yoluyla yanıt bekleniyor mu? */
  waitingOffline: boolean;
}

const CallContext = createContext<CallContextValue | null>(null);

// Sunucu sonlandırma çağrısı yanıt vermezse kullanıcıyı çağrı ekranında
// bırakmamak için makul bir süre sonra yerel kapanış tamamlanır; sunucu
// kaydı arka planda yeniden denenerek kapatılır.
const END_CALL_TIMEOUT_MS = 8_000;
const END_RETRY_DELAYS_MS = [2_000, 5_000, 10_000];
function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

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
  const [offlineNotice, setOfflineNotice] = useState<OfflineCallNotice | null>(null);
  const [offlineWaitCallId, setOfflineWaitCallId] = useState<string | null>(null);

  const callRef = useRef<CallRecord | null>(null);
  const pathRef = useRef(pathname);
  const busyRef = useRef(false);
  const endingRef = useRef(false);
  // Yerel olarak sonlandırılmış çağrıların kimlikleri. Bu çağrılar için
  // sunucudan geç gelen eski etkin satırlar görüşmeyi geri açmaz; ekran
  // kapansa da kayıt korunur.
  const endedCallIdsRef = useRef<Set<string>>(new Set());
  // Sunucuda hâlâ kapatılmayı bekleyen çağrıların istekleri; yeni arama
  // başlamadan önce bunların ilk denemesi beklenir.
  const pendingEndRef = useRef<Map<string, Promise<void>>>(new Map());
  const peerRequestRef = useRef(0);
  const noticeRequestRef = useRef(0);
  const openedCallRef = useRef<string | null>(null);
  const vibratedCallRef = useRef<string | null>(null);
  const startSeqRef = useRef(0);
  // İzin penceresi açıkken ikinci dokunuşun ikinci arama başlatmasını engeller.
  const permissionPendingRef = useRef(false);
  const peerRef = useRef<PublicProfile | null>(null);
  const processRecoveredRef = useRef(false);
  // Açılıştaki ilk kurtarma akışı tamamlanmadan ön plan/rota kontrollerinin
  // eski etkin çağrıyı yeniden açmaması için beklenen promise.
  const startupRecoveryRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  const commitCall = useCallback((next: CallRecord | null) => {
    callRef.current = next;
    setCall(next);
  }, []);

  const rememberEndedCall = useCallback((callId: string) => {
    const ids = endedCallIdsRef.current;
    ids.add(callId);
    if (ids.size > 50) {
      const oldest = ids.values().next().value;
      if (oldest) ids.delete(oldest);
    }
  }, []);

  const commitPeer = useCallback((next: PublicProfile | null) => {
    peerRef.current = next;
    setPeer(next);
  }, []);

  const loadPeer = useCallback(
    (next: CallRecord) => {
      if (!userId) return;
      const otherId = next.callerId === userId ? next.calleeId : next.callerId;
      const requestId = ++peerRequestRef.current;
      if (peerRef.current?.id !== otherId) commitPeer(null);
      fetchPublicProfileById(otherId)
        .then((profile) => {
          const currentCall = callRef.current;
          const sameCall =
            currentCall !== null &&
            (currentCall.id === next.id ||
              (currentCall.callerId === next.callerId && currentCall.calleeId === next.calleeId));
          if (requestId === peerRequestRef.current && sameCall) {
            commitPeer(profile);
          }
        })
        .catch(() => {
          // Profil okunamazsa çağrı akışı sürer; ekran kullanıcı adı yerine avatar yer tutucusu gösterir.
        });
    },
    [commitPeer, userId]
  );

  const openCallScreen = useCallback(
    (next: CallRecord) => {
      const openedId = openedCallRef.current;
      if (pathRef.current === `/call/${next.id}` || openedId === next.id) return;
      const replaceCallRoute =
        pathRef.current.startsWith('/call/') ||
        (openedId !== null && isPendingCallId(openedId));
      openedCallRef.current = next.id;
      if (replaceCallRoute) {
        router.replace({ pathname: '/call/[id]', params: { id: next.id } });
      } else {
        router.push({ pathname: '/call/[id]', params: { id: next.id } });
      }
    },
    [router]
  );

  const applyServerCall = useCallback(
    (next: CallRecord, navigate = true) => {
      if (endedCallIdsRef.current.has(next.id) && isActiveCall(next)) {
        // Çağrı yerel olarak sonlandırıldı; sunucudan gecikmeli gelen eski
        // etkin satırlar (ör. faturalama kalp atışı) görüşmeyi geri açmaz.
        return;
      }
      if (!isActiveCall(next)) rememberEndedCall(next.id);
      if (!isActiveCall(next) && next.status === 'ended' && next.welcomeMinutes > 0) {
        // Hoş geldin kartı harcanan arama sunucuda kapanınca keşfet
        // pencerelerindeki kart rozetinin önbelleği düşürülür.
        invalidateWelcomeCardHolder(next.callerId);
      }
      const current = callRef.current;
      if (current && current.id !== next.id && isActiveCall(current)) {
        const currentIsPending = isPendingCallId(current.id);
        const samePair =
          current.callerId === next.callerId && current.calleeId === next.calleeId;
        // Optimistik açılan çağrı ekranı, sunucudaki gerçek çağrı satırı
        // geldiğinde onunla değiştirilir.
        if (!(currentIsPending && samePair && isActiveCall(next))) {
          return;
        }
      }

      const isNew = !current || current.id !== next.id;
      commitCall(next);

      if (next.status !== 'ringing') {
        void dismissIncomingCallNotifications(next.id);
        setOfflineWaitCallId((prev) => (prev === next.id ? null : prev));
        setOfflineNotice((prev) => {
          if (!prev || prev.callId !== next.id) return prev;
          if (next.status === 'accepted') return null;
          return prev.expired ? prev : { ...prev, expired: true };
        });
      }

      if (isNew) {
        setConnected(false);
        setReconnecting(false);
        setFailure(null);
        loadPeer(next);
      }

      if (next.status === 'accepted') {
        // Çevrimdışı bildirim kartından bekleyen arayan çağrı ekranında değildir;
        // aranan kabul edince çağrı ekranı açılmalıdır. openCallScreen aynı
        // çağrı için ikinci kez yönlendirme yapmaz.
        if (navigate) openCallScreen(next);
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
    [commitCall, loadPeer, openCallScreen, prefs.dnd, prefs.vibration, rememberEndedCall, userId]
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

  const finishCallOnServer = useCallback(
    (callId: string, reason: ClientCallEndReason) => {
      const existing = pendingEndRef.current.get(callId);
      if (existing) return existing;

      const attempt = async () => {
        for (const delay of [0, ...END_RETRY_DELAYS_MS]) {
          if (delay > 0) await new Promise<void>((resolve) => setTimeout(resolve, delay));
          try {
            const updated = await withTimeout(endCall(callId, reason), END_CALL_TIMEOUT_MS);
            if (callRef.current?.id === callId) applyServerCall(updated, false);
            void closeLivekitRoom(callId);
            return;
          } catch (error) {
            const causeMessage =
              error instanceof DataError &&
              error.cause &&
              typeof error.cause === 'object' &&
              'message' in error.cause
                ? String((error.cause as { message?: unknown }).message ?? '')
                : error instanceof Error
                  ? error.message
                  : '';
            if (
              causeMessage.includes('invalid_call_state') ||
              causeMessage.includes('invalid_call')
            ) {
              // Çağrı sunucuda zaten sonlanmış (ör. ilk istek yanıtı gecikti).
              try {
                const fresh = await fetchCall(callId);
                if (fresh && callRef.current?.id === callId) applyServerCall(fresh, false);
              } catch {
                // Taze kayıt okunamazsa yerel kapanış yine de korunur.
              }
              void closeLivekitRoom(callId);
              return;
            }
            // Ağ hatası sürüyorsa bir sonraki denemeye geçilir.
          }
        }
        void closeLivekitRoom(callId);
      };

      const promise = attempt();
      pendingEndRef.current.set(callId, promise);
      void promise.finally(() => {
        if (pendingEndRef.current.get(callId) === promise) {
          pendingEndRef.current.delete(callId);
        }
      });
      return promise;
    },
    [applyServerCall]
  );

  const clearStaleServerCall = useCallback(async (): Promise<boolean> => {
    try {
      const active = await getActiveCall();
      if (!active) return true;
      const local = callRef.current;
      if (local && local.id === active.id && isActiveCall(local)) return false;

      rememberEndedCall(active.id);
      if (active.status === 'accepted') {
        try {
          const ended = await withTimeout(endCall(active.id, 'connection_lost'), END_CALL_TIMEOUT_MS);
          if (callRef.current?.id === active.id) applyServerCall(ended, false);
        } catch {
          // Eşzamanlı kapanış isteği zaten bitirmiş olabilir; aşağıda doğrulanır.
        }
      } else if (active.callerId === userId) {
        await withTimeout(cancelCall(active.id), END_CALL_TIMEOUT_MS);
      } else {
        await withTimeout(respondCall(active.id, false), END_CALL_TIMEOUT_MS);
      }

      const remaining = await getActiveCall();
      return !remaining;
    } catch {
      return false;
    }
  }, [applyServerCall, rememberEndedCall, userId]);

  const startCall = useCallback(
    async (targetUserId: string) => {
      if (!userId) throw new DataError('errors.sessionRequired');
      // Yayındayken arama başlatılmaz: kamera ve ses oturumu yayının odasında.
      if (isMyLiveActive()) throw new DataError('calls.busyLiveStart');
      // Android'de mikrofon (ve kamera) çalışma zamanı izni verilmeden WebRTC
      // ses hattı açılamaz; izin çağrı ekranı açılmadan önce istenir.
      if (permissionPendingRef.current) return;
      permissionPendingRef.current = true;
      let allowed = false;
      try {
        allowed = await ensureCallMediaPermissions();
      } finally {
        permissionPendingRef.current = false;
      }
      if (!allowed) throw new DataError('calls.error.permission');

      const requestSeq = ++startSeqRef.current;
      noticeRequestRef.current += 1;
      setOfflineNotice(null);
      setOfflineWaitCallId(null);
      setFailure(null);
      setConnected(false);
      setReconnecting(false);

      const previous = callRef.current;
      if (previous && isActiveCall(previous) && !isPendingCallId(previous.id)) {
        rememberEndedCall(previous.id);
        if (previous.status === 'accepted') {
          // Kullanıcı yeni birini ararken mevcut görüşme kapatılır.
          void finishCallOnServer(previous.id, 'completed');
        } else if (previous.callerId === userId) {
          void cancelCall(previous.id).catch(() => undefined);
        } else {
          void respondCall(previous.id, false).catch(() => undefined);
        }
      }

      const placeholderId = `${PENDING_CALL_PREFIX}${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 8)}`;
      const placeholder: CallRecord = {
        id: placeholderId,
        roomName: '',
        callerId: userId,
        calleeId: targetUserId,
        status: 'ringing',
        pricePerMinute: 0,
        createdAt: new Date().toISOString(),
        answeredAt: null,
        endedAt: null,
        endReason: null,
        durationSeconds: null,
        billingStatus: 'not_started',
        billingStartedAt: null,
        billingLastVerifiedAt: null,
        billedSeconds: 0,
        chargedCoins: 0,
        callChargeId: null,
        welcomeMinutes: 0,
      };

      // Ekran ağ isteğini beklemeden anında açılır.
      commitCall(placeholder);
      loadPeer(placeholder);
      openCallScreen(placeholder);

      const closeOptimisticRoute = (realId?: string) => {
        const opened = openedCallRef.current;
        if (opened !== placeholderId && (!realId || opened !== realId)) return;
        openedCallRef.current = null;
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/calls');
        }
      };

      const discardPlaceholder = () => {
        if (callRef.current?.id === placeholderId) {
          commitCall(null);
          commitPeer(null);
        }
        closeOptimisticRoute();
      };

      const presencePromise = fetchProfilePresence(targetUserId).catch(() => null);
      let created: CallRecord | null = null;
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        if (requestSeq !== startSeqRef.current) return;
        try {
          created = await createCall(targetUserId);
          lastError = null;
          break;
        } catch (error) {
          if (requestSeq !== startSeqRef.current) return;
          lastError = error;
          if (callErrorMessage(error) !== 'calls.error.youBusy') break;
          // Önceki/yarım kalan etkin çağrıları kapat ve yeniden dene.
          const cleared = await clearStaleServerCall();
          if (requestSeq !== startSeqRef.current) return;
          if (!cleared) {
            await new Promise<void>((resolve) => setTimeout(resolve, 200));
          }
        }
      }

      if (requestSeq !== startSeqRef.current) {
        if (created) {
          rememberEndedCall(created.id);
          if (created.status === 'ringing') {
            void cancelCall(created.id).catch(() => undefined);
          } else if (created.status === 'accepted') {
            void endCall(created.id, 'completed').catch(() => undefined);
          }
        }
        return;
      }
      if (!created) {
        discardPlaceholder();
        throw lastError ?? new DataError('calls.error.youBusy');
      }
      if (created.status !== 'ringing') {
        discardPlaceholder();
        throw new DataError(
          created.endReason === 'unavailable' ? 'calls.error.busy' : 'calls.error.failed'
        );
      }

      const currentAfter = callRef.current;
      // Realtime kabul/red yazdıysa üzerine yazma.
      if (currentAfter?.id === created.id && currentAfter.status !== 'ringing') {
        return;
      }
      if (!currentAfter || currentAfter.id === placeholderId) {
        commitCall(created);
        loadPeer(created);
        openCallScreen(created);
      }
      const pushPromise = dispatchCallPush(created.id);
      const presence = await presencePromise;
      if (requestSeq !== startSeqRef.current) return;
      const latest = callRef.current;
      if (!latest || latest.id !== created.id || latest.status !== 'ringing') return;

      if (presence !== null && !presence.isOnline) {
        // Çevrimdışı aranan için çağrı ekranı açık kalır; kullanıcı iptal
        // edene veya çağrı sonuçlanana kadar bildirim durumu ekranda yazar.
        const requestId = ++noticeRequestRef.current;
        setOfflineWaitCallId(created.id);
        setOfflineNotice({ callId: created.id, notified: null, expired: false });
        void pushPromise.then((notified) => {
          if (requestId !== noticeRequestRef.current) return;
          setOfflineNotice((prev) =>
            prev && prev.callId === created.id ? { ...prev, notified } : prev
          );
        });
      }
    },
    [
      clearStaleServerCall,
      commitCall,
      commitPeer,
      finishCallOnServer,
      loadPeer,
      openCallScreen,
      rememberEndedCall,
      router,
      userId,
    ]
  );

  const reject = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    // Butona basıldığı anda hem JS hem native zil kesilir; sunucu yanıtı
    // beklenmeden sessizlik sağlanır.
    silenceCallTone(current.id);
    void dismissNativeRingingCall(current.id);
    stopCallTones();
    rememberEndedCall(current.id);
    setFailure(null);
    setConnected(false);
    setReconnecting(false);
    const endedAt = new Date().toISOString();
    commitCall({
      ...current,
      status: 'rejected',
      endedAt,
      endReason: 'callee_rejected',
    });
    void respondCall(current.id, false).catch(() => undefined);
  }, [commitCall, rememberEndedCall]);

  const accept = useCallback(async () => {
    const current = callRef.current;
    if (!current || busyRef.current) return;
    // Yayıncı kendi yayınındayken görüşme kabul edilmez: iki LiveKit odası
    // aynı kamerayı ve ortak ses oturumunu paylaşamaz, görüşme sessize veya
    // siyah ekrana düşerdi. Arayan taraf — eski sürüm dahil — standart
    // "reddedildi" akışını görür, bağlantı hatası yaşamaz.
    if (isMyLiveActive()) {
      await reject();
      setFailure('calls.busyLiveAccept');
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setFailure(null);
    // Kullanıcı Cevapla'ya bastığı anda hem JS hem native zil tamamen kesilir.
    // Önce zil oynatıcıları kapanıp süren ses modu ayarı tamamlanır, sonra
    // LiveKit ses oturumu/kamera açılır: böylece zil sesi görüşmenin ses
    // yolunu (hoparlör/kulaklık) bozmaz ve görüntü beklemeden akar.
    silenceCallTone(current.id);
    void dismissNativeRingingCall(current.id);
    await stopCallTonesAndWait();
    const latest = callRef.current;
    if (!latest || latest.id !== current.id || latest.status !== 'ringing') {
      // Zil kesilirken çağrı zaten iptal edilmiş/zaman aşımına uğramış.
      busyRef.current = false;
      setBusy(false);
      return;
    }
    if (!(await ensureCallMediaPermissions())) {
      const afterPermission = callRef.current;
      if (afterPermission?.id === current.id && afterPermission.status === 'ringing') {
        setFailure('calls.error.permission');
        resumeCallTone(current.id);
      }
      busyRef.current = false;
      setBusy(false);
      return;
    }
    const afterPermission = callRef.current;
    if (!afterPermission || afterPermission.id !== current.id || afterPermission.status !== 'ringing') {
      busyRef.current = false;
      setBusy(false);
      return;
    }
    // Kamera/mikrofon, kabul RPC'siyle paralel olarak şimdiden açılır: oda
    // bağlandığında kamera zaten hazır olduğu için görüntü beklemeden akar.
    prewarmCallMedia(current.id);
    try {
      const updated = await respondCall(current.id, true);
      applyServerCall(updated, false);
    } catch (error) {
      setFailure(callErrorMessage(error));
      await refreshCurrent();
      // Kabul sunucuya ulaşamadıysa ve çağrı hâlâ çalıyorsa zil yeniden duyulsun.
      const after = callRef.current;
      if (after?.id === current.id && after.status === 'ringing') {
        resumeCallTone(current.id);
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [applyServerCall, refreshCurrent, reject]);

  const cancel = useCallback(async () => {
    const current = callRef.current;
    if (!current) return;
    // Arayan iptal ettiği anda geri arama sesi de kesilir.
    stopCallTones();
    if (isPendingCallId(current.id)) {
      // Sunucu isteği henüz dönmediyse onu geçersiz kıl.
      startSeqRef.current += 1;
      const endedAt = new Date().toISOString();
      commitCall({
        ...current,
        status: 'cancelled',
        endedAt,
        endReason: 'caller_cancelled',
      });
      return;
    }
    rememberEndedCall(current.id);
    setFailure(null);
    setConnected(false);
    setReconnecting(false);
    const endedAt = new Date().toISOString();
    commitCall({
      ...current,
      status: 'cancelled',
      endedAt,
      endReason: 'caller_cancelled',
    });
    void cancelCall(current.id).catch(() => undefined);
  }, [commitCall, rememberEndedCall]);

  const hangUp = useCallback(
    async (reason: ClientCallEndReason = 'completed') => {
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

        // Kullanıcı Bitir'e bastığı anda canlı katman kapanır: sunucu yanıtı
        // gecikse veya başarısız olsa bile görüşme ekranında kalınmaz.
        rememberEndedCall(current.id);
        // Hoş geldin kartı harcandıysa keşfet pencerelerindeki rozet hemen kalksın.
        if (current.welcomeMinutes > 0) invalidateWelcomeCardHolder(current.callerId);
        setConnected(false);
        setReconnecting(false);
        const endedAt = current.endedAt ?? new Date().toISOString();
        commitCall({
          ...current,
          status: 'ended',
          endedAt,
          endReason: reason,
        });

        // Sunucu kaydı arka planda kapatılır; istek hemen başlar, hata olursa
        // artan aralıklarla yeniden denenir.
        void finishCallOnServer(current.id, reason);
      } finally {
        endingRef.current = false;
      }
    },
    [cancel, commitCall, finishCallOnServer, reject, rememberEndedCall, userId]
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
    stopCallTones();
    startSeqRef.current += 1;
    peerRequestRef.current += 1;
    noticeRequestRef.current += 1;
    openedCallRef.current = null;
    vibratedCallRef.current = null;
    commitPeer(null);
    setFailure(null);
    setConnected(false);
    setReconnecting(false);
    setBusy(false);
    setOfflineNotice(null);
    setOfflineWaitCallId(null);
    busyRef.current = false;
    commitCall(null);
  }, [commitCall, commitPeer]);

  const dismissOfflineNotice = useCallback(() => {
    // Kart kapatılınca bekleme durumu da biter: çağrı hâlâ çalıyorsa geri
    // arama sesi normal şekilde devam eder, cevap gelirse çağrı ekranı açılır.
    noticeRequestRef.current += 1;
    setOfflineNotice(null);
    setOfflineWaitCallId(null);
  }, []);

  const ensureCall = useCallback(
    async (callId: string) => {
      if (callRef.current?.id === callId) return callRef.current;
      if (isPendingCallId(callId)) return null;
      if (!processRecoveredRef.current) {
        // Çağrı ekranı ilk açılışta üst bileşenin kurtarma efektinden önce
        // monte olabilir; kurtarma akışının başlamasını bir tur bekle.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      const startup = startupRecoveryRef.current;
      if (startup) await startup;
      if (callRef.current?.id === callId) return callRef.current;
      if (callRef.current && isActiveCall(callRef.current)) return null;
      try {
        const fresh = await fetchCall(callId);
        // Bildirim/deep link ile açılan eski ve sonlanmış bir çağrı, sonuç
        // kartı olarak geri açılmasın; çağrı ekranı yönlendirmeyi ele alır.
        if (fresh && (isActiveCall(fresh) || callRef.current?.id === callId)) {
          applyServerCall(fresh, false);
        }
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
      if (!session) {
        endedCallIdsRef.current.clear();
        pendingEndRef.current.clear();
        dismiss();
      }
    });
    return () => data.subscription.unsubscribe();
  }, [dismiss]);

  // Gelen/giden çağrı güncellemeleri Realtime üzerinden; abonelik yalnızca
  // kullanıcının taraf olduğu satırları sunucu tarafında filtreler. RLS ayrıca
  // katılımcı ve engel kontrolü yapar.
  useEffect(() => {
    if (!userId) return;

    let active = true;
    const handleCallChange = (row: CallRow | undefined) => {
      if (!active || !row?.id) return;
      if (row.caller_id !== userId && row.callee_id !== userId) return;
      const incoming = mapCall(row);
      // Geçmiş/başka bir çağrının bitiş olayı, o an elde olmayan bir çağrı
      // için sonuç kartı oluşturmasın.
      if (!isActiveCall(incoming) && callRef.current?.id !== incoming.id) return;
      applyServerCall(incoming);
    };
    const channel = supabase
      .channel(realtimeTopic(`calls:${userId}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calls', filter: `caller_id=eq.${userId}` },
        (payload) => handleCallChange(payload.new as CallRow | undefined)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'calls', filter: `callee_id=eq.${userId}` },
        (payload) => handleCallChange(payload.new as CallRow | undefined)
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
          if (firstRecovery) {
            const local = callRef.current;
            if (local && isActiveCall(local)) {
              // Açılış sırasında kullanıcı zaten yeni bir arama başlattıysa ona dokunma.
              return;
            }
            const isIncomingRing = activeCall.callerId !== userId;
            if (activeCall.status === 'accepted' || !isIncomingRing) {
              // Uygulama görüşme sırasında veya giden arama çalarken kapatıldı:
              // sunucudaki çağrı sonlandırılır; istemciye kart/ekran geri açılmaz.
              rememberEndedCall(activeCall.id);
              try {
                if (activeCall.status === 'accepted') {
                  await endCall(activeCall.id, 'connection_lost');
                  void closeLivekitRoom(activeCall.id);
                } else if (activeCall.callerId === userId) {
                  await cancelCall(activeCall.id);
                } else {
                  await respondCall(activeCall.id, false);
                }
              } catch {
                // Sunucuya ulaşılamıyorsa yarım kalan kayıt close_stale_calls ile temizlenir.
              }
              if (!active) return;
              dismiss();
              void dismissIncomingCallNotifications(activeCall.id);
              return;
            }
          }
          applyServerCall(activeCall);
        } else if (callRef.current && isActiveCall(callRef.current)) {
          await refreshCurrent();
        }
      } catch {
        // Şema/geçici ağ hatalarında sessiz kal; kullanıcı işlem başlattığında hata gösterilir.
      }
    };
    const recovery = recover();
    startupRecoveryRef.current = recovery;
    void recovery;

    return () => {
      active = false;
      if (startupRecoveryRef.current === recovery) startupRecoveryRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [applyServerCall, dismiss, refreshCurrent, rememberEndedCall, userId]);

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
  // Burada closeStaleCalls çağrılmaz: aktif görüşmenin kendi durumunu
  // ön plana dönüşte kesmemesi için eski çağrı temizliği yalnızca soğuk
  // açılışta (recover) yapılır.
  useEffect(() => {
    if (!userId) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      void (async () => {
        try {
          const startup = startupRecoveryRef.current;
          if (startup) await startup;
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

  // Bildirimdeki "Ara" eylemi (PushBridge) normal arama akışını kullanabilsin.
  useEffect(() => registerStartCallHandler(startCall), [startCall]);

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

  const waitingOffline =
    offlineWaitCallId !== null &&
    call?.id === offlineWaitCallId &&
    call.status === 'ringing';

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
      offlineNotice,
      dismissOfflineNotice,
      waitingOffline,
    }),
    [
      accept,
      busy,
      call,
      cancel,
      dismiss,
      dismissOfflineNotice,
      ensureCall,
      failure,
      hangUp,
      markConnected,
      markDisconnected,
      markReconnecting,
      offlineNotice,
      peer,
      phase,
      reject,
      startCall,
      waitingOffline,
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
