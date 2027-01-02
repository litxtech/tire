import { useEffect, useRef, useState } from 'react';

/**
 * Katılımcıların en son ne zaman konuşmaya başladığını izler.
 *
 * Konuşma bayrağı yükselen her katılımcı için o anki zaman damgası tutulur;
 * konuşma bitse de son konuşma zamanı korunur. Değerler istemci tarafında
 * tutulur, sunucu şeması değişmez.
 */
export function useLastSpokeAt(speakingUserIds: string[]): Record<string, number> {
  const [lastSpokeAt, setLastSpokeAt] = useState<Record<string, number>>({});
  const speakingKey = Array.from(new Set(speakingUserIds)).sort().join('|');
  const prevRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const current = new Set(speakingKey ? speakingKey.split('|') : []);
    const prev = prevRef.current;
    const fresh: string[] = [];
    current.forEach((id) => {
      if (!prev.has(id)) fresh.push(id);
    });
    prevRef.current = current;
    if (fresh.length === 0) return;
    const now = Date.now();
    setLastSpokeAt((old) => {
      const next = { ...old };
      for (const id of fresh) next[id] = now;
      return next;
    });
  }, [speakingKey]);

  return lastSpokeAt;
}
