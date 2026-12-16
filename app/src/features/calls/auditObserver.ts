import type { Participant } from 'livekit-client';

/** Worker'ın yönetici denetim gözlemcisi için imzaladığı kimlik öneki. */
export const AUDIT_OBSERVER_PREFIX = 'six7_admin_observer_';

export function isAuditObserver(participant: Pick<Participant, 'identity' | 'metadata'>): boolean {
  if (participant.identity.startsWith(AUDIT_OBSERVER_PREFIX)) return true;
  if (!participant.metadata) return false;
  try {
    const meta = JSON.parse(participant.metadata) as { role?: unknown };
    return meta.role === 'admin_observer';
  } catch {
    return false;
  }
}
