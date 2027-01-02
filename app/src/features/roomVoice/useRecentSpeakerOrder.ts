import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * Sesli sohbet katılımcılarını "en son konuşan başa" sırasına dizer.
 *
 * Konuşmaya başlayan her katılımcıya artan bir sıra numarası verilir; en son
 * konuşan en başta (solda) yer alır, daha önce konuşanlar son konuşma
 * zamanına göre sıralanır, hiç konuşmayanlar geldikleri sırayla arkada kalır.
 * Sıralama istemci tarafında tutulur; sunucu şeması değişmez.
 */
export function useRecentSpeakerOrder<T extends { user_id: string }>(
  participants: T[],
  speakingUserIds: string[]
): T[] {
  const [ranks, setRanks] = useState<Record<string, number>>({});
  const speakingKey = Array.from(new Set(speakingUserIds)).sort().join('|');
  const prevRef = useRef<Set<string>>(new Set());
  const seqRef = useRef(0);

  useEffect(() => {
    const current = new Set(speakingKey ? speakingKey.split('|') : []);
    const prev = prevRef.current;
    let nextSeq = seqRef.current;
    const fresh: Record<string, number> = {};
    current.forEach((id) => {
      if (!prev.has(id)) {
        nextSeq += 1;
        fresh[id] = nextSeq;
      }
    });
    prevRef.current = current;
    if (nextSeq !== seqRef.current) {
      seqRef.current = nextSeq;
      setRanks((old) => ({ ...old, ...fresh }));
    }
  }, [speakingKey]);

  return useMemo(() => {
    return participants
      .map((participant, index) => ({
        participant,
        index,
        rank: ranks[participant.user_id] ?? -1,
      }))
      .sort((a, b) => b.rank - a.rank || a.index - b.index)
      .map((entry) => entry.participant);
  }, [participants, ranks]);
}
