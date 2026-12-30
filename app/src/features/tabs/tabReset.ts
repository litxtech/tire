/**
 * Alt sekme menüsüyle başka bir sekmeye geçilirken terk edilen sekmenin
 * filtrelerini sıfırlama olayı.
 *
 * Sekme ekranları gezinme sırasında unmount olmadığı ve Keşfet listesi ile
 * Akış görünümü aynı rotayı paylaştığı için yalnızca gezinme `blur` olayına
 * güvenmek yetmez; sayfa içi arama/filtre durumu sekmeye dönünce taşınır.
 * Terk etme kararı sekme çubuğunun `onPressTab` işleyicisinden yayılır.
 */
export type TabResetTarget = 'discover' | 'feed' | 'messages' | 'profile';

type Listener = () => void;

const listeners: Record<TabResetTarget, Set<Listener>> = {
  discover: new Set(),
  feed: new Set(),
  messages: new Set(),
  profile: new Set(),
};

export function subscribeTabReset(target: TabResetTarget, listener: Listener): () => void {
  listeners[target].add(listener);
  return () => {
    listeners[target].delete(listener);
  };
}

export function requestTabReset(target: TabResetTarget): void {
  for (const listener of [...listeners[target]]) listener();
}
