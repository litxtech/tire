import { supabase } from '@/services/supabase';

/**
 * Yönetim paneli canlı etkinlik sinyali.
 *
 * Sunucu `visitor_sessions` / `visitor_events` değişince `admin-live-activity`
 * konusuna küçük bir `activity_changed` yayını gönderir. Broadcast dinlemek
 * için kanal konusu sunucudakiyle birebir aynı olmak zorundadır; bu yüzden
 * `realtimeTopic()` kullanılamaz. Aynı konulu kanalın birden fazla ekranda
 * yeniden abone edilmesi realtime-js'te hataya yol açabildiği için tek bir
 * paylaşılan kanal açılır ve dinleyiciler küme üzerinden çoğaltılır.
 */
const TOPIC = 'admin-live-activity';
const EVENT = 'activity_changed';

type Listener = () => void;

const listeners = new Set<Listener>();
let activeChannel: ReturnType<typeof supabase.channel> | null = null;
let removeTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCleanup: Promise<void> | null = null;
let generation = 0;

function attachChannel(): void {
  if (activeChannel) return;
  const channel = supabase
    .channel(TOPIC, { config: { broadcast: { self: false } } })
    .on('broadcast', { event: EVENT }, () => {
      for (const listener of Array.from(listeners)) {
        try {
          listener();
        } catch {
          // Bir dinleyicinin hatası diğerlerini etkilemesin.
        }
      }
    });
  activeChannel = channel;
  channel.subscribe();
}

export function subscribeAdminLiveActivity(listener: Listener): () => void {
  listeners.add(listener);
  if (removeTimer) {
    clearTimeout(removeTimer);
    removeTimer = null;
  }
  if (!activeChannel) {
    if (pendingCleanup) {
      const currentGeneration = ++generation;
      void pendingCleanup.then(() => {
        if (currentGeneration !== generation) return;
        if (listeners.size > 0) attachChannel();
      });
    } else {
      attachChannel();
    }
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    listeners.delete(listener);
    if (listeners.size > 0) return;
    generation += 1;
    if (removeTimer) clearTimeout(removeTimer);
    removeTimer = setTimeout(() => {
      removeTimer = null;
      if (listeners.size > 0) return;
      const old = activeChannel;
      activeChannel = null;
      if (!old) return;
      const cleanup = (async () => {
        try {
          await supabase.removeChannel(old);
        } catch {
          // Kanal zaten kapanmışsa yoksay.
        }
      })();
      pendingCleanup = cleanup;
      void cleanup.then(() => {
        if (pendingCleanup === cleanup) pendingCleanup = null;
      });
    }, 350);
  };
}
