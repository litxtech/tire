/**
 * Hikâye halkasının ortak renk ve ölçüleri. Hem şerit/arkadaş listesi gibi
 * belirgin hikâye kartları (StoryRing) hem de uygulamadaki tüm avatarların
 * otomatik halkası (Avatar) aynı görünsün diye tek yerde tutulur.
 */

/** Okunmamış hikâye halkası: pembe–mor–mavi kimlik. */
export const STORY_RING_GRADIENT = ['#FF8FC2', '#CC8AF5', '#7FA9FF'] as const;

/** Okunmamış hikâyede kalın degrade çember (Instagram'daki gibi). */
export function storyRingBorder(size: number): number {
  return Math.max(2, Math.round(size * 0.08));
}

/** Halka ile avatar arasındaki zemin boşluğu: kenar yumuşak, oval okunur. */
export function storyRingGap(size: number): number {
  return Math.max(1, Math.round(size * 0.03));
}

/**
 * İzlenen hikâye halkasının kalınlığı: çember net görünür ama okunmamış
 * hikâyedeki kalın degrade/parlak halkayla karışmaz.
 */
export function storyRingSeenBorder(size: number): number {
  return Math.max(1.5, Math.round(size * 0.045));
}

/** Okunmamış halkanın arka plandan ayrılan yumuşak dış parlaması (iOS gölgesi). */
export const STORY_RING_GLOW = {
  shadowColor: '#C98AF4',
  shadowOpacity: 0.3,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 0 },
} as const;
