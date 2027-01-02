import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  fetchCallBilling,
  requestBillingHeartbeat,
  type CallBilling,
} from './api';
import type { TranslationKey } from '@/i18n';

const CALLER_TICK_MS = 10_000;
// Aranan taraf faturalamayı doğrulamaya yedek olarak daha seyrek katılır;
// arayan tarafın kalp atışı kesilirse çağrı 10 dakikalık stale süresinden önce
// kapanmasın. Bu aynı zamanda eşzamanlı çağrılarda yükü belirgin azaltır.
const CALLEE_TICK_MS = 30_000;
const REQUEST_TIMEOUT_MS = 8_000;
// Arayan tarafta üst üste 18 başarısız tur (~3 dakika) çağrıyı kapatır.
// Kısa ağ/Worker/Supabase kesintileri görüşmeyi kesmez.
const MAX_HEARTBEAT_FAILURES = 18;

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

/**
 * Sunucu faturalama kalp atışı + bakiye anlık görüntüsü.
 * Ücret yalnızca Worker LiveKit'te iki katılımcıyı doğruladıktan sonra başlar.
 *
 * `refreshKey` değiştiğinde (görüşme içinde coin satın alındığında) 10 sn'lik
 * periyodik tur beklenmez; kalp atışı ve bakiye anlık görüntüsü hemen
 * tazelenir. Böylece "kalan 1 dakika" düşük bakiye uyarısı coin yüklendiği
 * anda sunucunun güncel bakiyesine göre kalkar. Devam eden eski bir turun
 * yanıtı satın alma sonrası tazelemeyi ezmesin diye her tur epoch ile
 * damgalanır; satır yalnızca hâlâ güncel epoch'a aitse uygulanır.
 */
export function useCallBilling({
  callId,
  enabled,
  isCaller,
  refreshKey = 0,
  onFatal,
  onExhausted,
}: {
  callId: string | null;
  enabled: boolean;
  isCaller: boolean;
  /** Satın alma gibi bakiyeyi değiştiren olaylarda artırılır; anında tazeler. */
  refreshKey?: number;
  onFatal: (key: TranslationKey) => void;
  onExhausted: () => void;
}) {
  const [billing, setBilling] = useState<CallBilling | null>(null);
  const fatalRef = useRef(false);
  const exhaustedRef = useRef(false);
  const epochRef = useRef(0);
  const tickRef = useRef<(() => void) | null>(null);
  const lastRefreshCallRef = useRef(callId);
  const lastRefreshKeyRef = useRef(refreshKey);
  const fatalCallbackRef = useRef(onFatal);
  const exhaustedCallbackRef = useRef(onExhausted);

  useEffect(() => {
    fatalCallbackRef.current = onFatal;
    exhaustedCallbackRef.current = onExhausted;
  }, [onExhausted, onFatal]);

  useEffect(() => {
    fatalRef.current = false;
    exhaustedRef.current = false;
    epochRef.current += 1;
  }, [callId]);

  useEffect(() => {
    if (!enabled || !callId) return;

    let active = true;
    let failures = 0;
    let inFlight = false;
    let queued = false;

    const tick = async () => {
      if (!active) return;
      if (inFlight) {
        // Örneğin periyodik tur sürerken coin yüklendi: bitince hemen yeni tur.
        queued = true;
        return;
      }
      inFlight = true;
      const epoch = epochRef.current;
      try {
        try {
          await withTimeout(requestBillingHeartbeat(callId), REQUEST_TIMEOUT_MS);
        } catch {
          if (!active || epoch !== epochRef.current) return;
          failures += 1;
          if (isCaller && failures >= MAX_HEARTBEAT_FAILURES && !fatalRef.current) {
            fatalRef.current = true;
            fatalCallbackRef.current('calls.billingUnavailable');
          }
          return;
        }
        if (!active || epoch !== epochRef.current) return;
        failures = 0;
        if (!isCaller) return;
        try {
          const next = await withTimeout(fetchCallBilling(callId), REQUEST_TIMEOUT_MS);
          if (!active || epoch !== epochRef.current) return;
          setBilling(next);

          if (next.remainingSeconds !== null && next.remainingSeconds > 15 && next.nextMinutePayable) {
            exhaustedRef.current = false;
          }

          // Peşin dakika modeli: sunucu sıradaki dakikanın ödenemediğini
          // bildirir bildirmez (veya kalan süre 3 saniyenin altına iner inmez)
          // bakiye bitmiş sayılır.
          const minuteUnpayable = next.insufficient || !next.nextMinutePayable;
          if (
            !exhaustedRef.current &&
            (minuteUnpayable || (next.remainingSeconds !== null && next.remainingSeconds <= 3))
          ) {
            exhaustedRef.current = true;
            exhaustedCallbackRef.current();
          }
        } catch {
          // Bakiye anlık görüntüsü okunamadı; önceki değer korunur ve çağrı kesilmez.
        }
      } finally {
        inFlight = false;
        if (queued && active) {
          queued = false;
          void tick();
        }
      }
    };

    tickRef.current = () => void tick();
    void tick();
    const timer = setInterval(() => void tick(), isCaller ? CALLER_TICK_MS : CALLEE_TICK_MS);
    return () => {
      active = false;
      clearInterval(timer);
      tickRef.current = null;
    };
  }, [callId, enabled, isCaller]);

  // Coin satın alma onayı gibi olaylarda periyodik turu beklemeden tazele.
  // `exhaustedRef` sıfırlanır: yüklenen coin hâlâ yetmiyorsa taze sunucu
  // yanıtı bakiye bitişini yeniden başlatır; yetiyorsa uyarı anında kalkar.
  useEffect(() => {
    const callChanged = lastRefreshCallRef.current !== callId;
    const keyChanged = lastRefreshKeyRef.current !== refreshKey;
    lastRefreshCallRef.current = callId;
    lastRefreshKeyRef.current = refreshKey;
    // Yeni çağrıda ana etki zaten taze tur başlatır; yalnız aynı çağrı
    // içindeki satın alma artışında ek tazeleme tetiklenir.
    if (!keyChanged || callChanged) return;
    exhaustedRef.current = false;
    if (!enabled || !callId || refreshKey === 0) return;
    epochRef.current += 1;
    tickRef.current?.();
  }, [callId, enabled, refreshKey]);

  // Harici ödeme sayfasından dönüşte (uygulama ön plana gelince) da anında
  // tazele: satın alma sırasında kaçırılan bakiyeyi 10 sn beklemeden yansıt.
  useEffect(() => {
    if (!enabled || !callId || !isCaller) return;
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      epochRef.current += 1;
      tickRef.current?.();
    });
    return () => subscription.remove();
  }, [callId, enabled, isCaller]);

  return billing && billing.callId === callId ? billing : null;
}
