import { useEffect, useRef, useState } from 'react';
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
 */
export function useCallBilling({
  callId,
  enabled,
  isCaller,
  onFatal,
  onExhausted,
}: {
  callId: string | null;
  enabled: boolean;
  isCaller: boolean;
  onFatal: (key: TranslationKey) => void;
  onExhausted: () => void;
}) {
  const [billing, setBilling] = useState<CallBilling | null>(null);
  const fatalRef = useRef(false);
  const exhaustedRef = useRef(false);
  const fatalCallbackRef = useRef(onFatal);
  const exhaustedCallbackRef = useRef(onExhausted);

  useEffect(() => {
    fatalCallbackRef.current = onFatal;
    exhaustedCallbackRef.current = onExhausted;
  }, [onExhausted, onFatal]);

  useEffect(() => {
    fatalRef.current = false;
    exhaustedRef.current = false;
  }, [callId]);

  useEffect(() => {
    if (!enabled || !callId) return;

    let active = true;
    let failures = 0;
    let inFlight = false;

    const tick = async () => {
      if (!active || inFlight) return;
      inFlight = true;
      try {
        try {
          await withTimeout(requestBillingHeartbeat(callId), REQUEST_TIMEOUT_MS);
        } catch {
          if (!active) return;
          failures += 1;
          if (isCaller && failures >= MAX_HEARTBEAT_FAILURES && !fatalRef.current) {
            fatalRef.current = true;
            fatalCallbackRef.current('calls.billingUnavailable');
          }
          return;
        }
        if (!active) return;
        failures = 0;
        if (!isCaller) return;
        try {
          const next = await withTimeout(fetchCallBilling(callId), REQUEST_TIMEOUT_MS);
          if (!active) return;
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
      }
    };

    void tick();
    const timer = setInterval(() => void tick(), isCaller ? CALLER_TICK_MS : CALLEE_TICK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [callId, enabled, isCaller]);

  return billing && billing.callId === callId ? billing : null;
}
