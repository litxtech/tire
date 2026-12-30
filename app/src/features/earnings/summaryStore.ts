/**
 * Profildeki kazanç sayacı için paylaşılan tek anlık görüntü: "Kazanç"
 * değeri (çekilebilir + bekleyen + işlemdeki kazanç, USD minor). Cüzdan,
 * kazanç panosu ve profil aynı kaynağı besler; profil açılışında önce son
 * bilinen değer anında görünür, odakta sunucudan tazelenir.
 */
export interface EarningsSummarySnapshot {
  userId: string;
  /** USD minor birimi (100 = $1.00). */
  balanceMinor: number;
  updatedAt: number;
}

let snapshot: EarningsSummarySnapshot | null = null;
const listeners = new Set<(snapshot: EarningsSummarySnapshot) => void>();

export function getEarningsSummarySnapshot(
  userId?: string | null
): EarningsSummarySnapshot | null {
  if (!snapshot) return null;
  if (userId && snapshot.userId !== userId) return null;
  return snapshot;
}

export function publishEarningsSummary(input: {
  userId: string;
  balanceMinor: number;
  updatedAt?: number;
}): void {
  const next: EarningsSummarySnapshot = {
    userId: input.userId,
    balanceMinor: input.balanceMinor,
    updatedAt: input.updatedAt ?? Date.now(),
  };
  // Aynı kullanıcı ve aynı tutar için dinleyicileri boşuna uyandırmayız.
  if (
    snapshot &&
    snapshot.userId === next.userId &&
    snapshot.balanceMinor === next.balanceMinor
  ) {
    snapshot = { ...next, updatedAt: snapshot.updatedAt };
    return;
  }
  snapshot = next;
  for (const listener of [...listeners]) listener(next);
}

export function subscribeEarningsSummary(
  listener: (snapshot: EarningsSummarySnapshot) => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
