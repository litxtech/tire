type Listener = () => void;

const listeners = new Set<Listener>();

export function subscribeDiscoverScrollToTop(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function requestDiscoverScrollToTop(): void {
  for (const listener of [...listeners]) listener();
}
