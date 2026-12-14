import { useEffect, useRef, useState } from 'react';
import {
  fetchCallBilling,
  requestBillingHeartbeat,
  type CallBilling,
} from './api';
import type { TranslationKey } from '@/i18n';

const TICK_MS = 10_000;
const MAX_HEARTBEAT_FAILURES = 6;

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

    const tick = async () => {
      try {
        await requestBillingHeartbeat(callId);
        const next = await fetchCallBilling(callId);
        if (!active) return;
        failures = 0;
        setBilling(next);

        if (next.remainingSeconds !== null && next.remainingSeconds > 15) {
          exhaustedRef.current = false;
        }

        if (
          isCaller &&
          next.remainingSeconds !== null &&
          next.remainingSeconds <= 3 &&
          !exhaustedRef.current
        ) {
          exhaustedRef.current = true;
          exhaustedCallbackRef.current();
        }
      } catch {
        if (!active) return;
        failures += 1;
        if (isCaller && failures >= MAX_HEARTBEAT_FAILURES && !fatalRef.current) {
          fatalRef.current = true;
          fatalCallbackRef.current('calls.billingUnavailable');
        }
      }
    };

    void tick();
    const timer = setInterval(() => void tick(), TICK_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [callId, enabled, isCaller]);

  return billing && billing.callId === callId ? billing : null;
}
