import { useSyncExternalStore } from 'react';
import type { TranslationKey } from '@/i18n';

/**
 * Bağlı sesli sohbet salonunun mikrofon durumunu dışarıya (ana sayfadaki
 * "Genel Sesli Sohbet" çubuğuna) yayan küçük bir mağaza.
 *
 * Sohbeti başlatan çubuk, salon rotası açılmadan da aynı mikrofon/söz
 * mantığını kullanabilsin diye LoungeRoom burada güncel durumu ve mikrofon
 * eylemini yayınlar. Yalnızca etkin oturumun kimliğiyle eşleşen çubuk
 * abone olur; böylece tüm uygulama yeniden çizilmez.
 */
export interface RoomVoiceControlSnapshot {
  conversationId: string | null;
  connected: boolean;
  busy: boolean;
  errorKey: TranslationKey | null;
  micAction: (() => void) | null;
  /** Basılı tut konuş: söz iste (önizleme çubuğu için). */
  holdStart: (() => void) | null;
  /** Parmak kalktı; söz bırakılır ve mikrofon kapanır. */
  holdEnd: (() => void) | null;
  retryAction: (() => void) | null;
}

const EMPTY: RoomVoiceControlSnapshot = {
  conversationId: null,
  connected: false,
  busy: false,
  errorKey: null,
  micAction: null,
  holdStart: null,
  holdEnd: null,
  retryAction: null,
};

let current: RoomVoiceControlSnapshot = EMPTY;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function publishRoomVoiceControl(next: RoomVoiceControlSnapshot) {
  if (
    current.conversationId === next.conversationId &&
    current.connected === next.connected &&
    current.busy === next.busy &&
    current.errorKey === next.errorKey &&
    current.micAction === next.micAction &&
    current.holdStart === next.holdStart &&
    current.holdEnd === next.holdEnd &&
    current.retryAction === next.retryAction
  ) {
    return;
  }
  current = next;
  emit();
}

export function clearRoomVoiceControl(conversationId: string) {
  if (current.conversationId !== conversationId) return;
  current = EMPTY;
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): RoomVoiceControlSnapshot {
  return current;
}

export function useRoomVoiceControl(conversationId: string | null): RoomVoiceControlSnapshot {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  if (!conversationId || snapshot.conversationId !== conversationId) return EMPTY;
  return snapshot;
}
