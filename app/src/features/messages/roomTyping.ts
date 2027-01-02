import { supabase } from '@/services/supabase';

/**
 * Grup/oda sohbeti "yazıyor…" yayını.
 *
 * Mesaj postgres dinleyicileri ekran başına benzersiz konu kullanırken
 * (bkz. realtimeTopic), broadcast yayınının odadaki tüm istemcilere ulaşması
 * için konu deterministik olmalıdır. Kanal oda başına tek tutulur; ekranlar
 * abone oldukça ref sayılır ve son abone ayrıldığında kaldırılır.
 */
type RoomTypingListener = (userId: string) => void;

interface RoomTypingHub {
  channel: ReturnType<typeof supabase.channel>;
  listeners: Set<RoomTypingListener>;
  refs: number;
}

const roomTypingHubs = new Map<string, RoomTypingHub>();

function findJoinedRoomTypingChannel(topic: string): boolean {
  const fullTopic = `realtime:${topic}`;
  return supabase.getChannels().some(
    (channel) =>
      channel.topic === fullTopic &&
      (channel.state === 'joined' || channel.state === 'joining')
  );
}

function createRoomTypingHub(conversationId: string): RoomTypingHub {
  let topic = `room-typing:${conversationId}`;
  // Fast Refresh veya önceki oturumdan 'joined' kalmış bir kanal varsa callback
  // eklenemez; bu nadir durumda ayrı bir konu kullanılır (çökmekten iyidir).
  if (findJoinedRoomTypingChannel(topic)) {
    topic = `room-typing:${conversationId}:r${Date.now().toString(36)}`;
  }

  const listeners = new Set<RoomTypingListener>();
  const hub: RoomTypingHub = {
    channel: null as unknown as ReturnType<typeof supabase.channel>,
    listeners,
    refs: 0,
  };

  const channel = supabase
    .channel(topic, { config: { broadcast: { self: false } } })
    .on(
      'broadcast',
      { event: 'typing' },
      (event: { payload?: { userId?: string } }) => {
        const userId = event.payload?.userId;
        if (!userId) return;
        for (const listener of listeners) listener(userId);
      }
    )
    .subscribe();

  hub.channel = channel;
  roomTypingHubs.set(conversationId, hub);
  return hub;
}

export interface RoomTypingSubscription {
  sendTyping: (userId: string) => void;
  unsubscribe: () => void;
}

export function subscribeRoomTyping(
  conversationId: string,
  listener: RoomTypingListener
): RoomTypingSubscription {
  const hub = roomTypingHubs.get(conversationId) ?? createRoomTypingHub(conversationId);
  hub.listeners.add(listener);
  hub.refs += 1;

  return {
    sendTyping: (userId) => {
      if (!userId) return;
      void hub.channel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { userId },
      });
    },
    unsubscribe: () => {
      hub.listeners.delete(listener);
      hub.refs -= 1;
      if (hub.refs <= 0) {
        roomTypingHubs.delete(conversationId);
        void supabase.removeChannel(hub.channel);
      }
    },
  };
}
