import Constants from 'expo-constants';
import { Platform } from 'react-native';

/**
 * Ekran görüntüsü denemesi kaydında kullanılan bağlam.
 * Hangi ekranın, hangi kullanıcı/çağrı/sohbet için yakalandığını taşır.
 */
export type CaptureSurface =
  | 'call'
  | 'chat'
  | 'messages_inbox'
  | 'messages_compose'
  | 'notifications'
  | 'private_photo_collection'
  | 'private_photo_detail'
  | 'private_photo_viewer'
  | 'app';

export type CaptureProtectionState =
  | 'protected'
  | 'suspended_ios_call'
  | 'unprotected'
  | 'unknown';

export type CapturePlatform = 'ios' | 'android' | 'web' | 'unknown';

export type CaptureEntityType = 'call' | 'conversation' | 'private_photo';

export interface CaptureContextInput {
  surface: CaptureSurface;
  entityType?: CaptureEntityType | null;
  entityId?: string | null;
  targetUserId?: string | null;
  targetUsername?: string | null;
}

interface ActiveCaptureContext extends CaptureContextInput {
  key: string;
  protection: CaptureProtectionState;
  seq: number;
}

export interface ActiveCallCaptureContext {
  callId: string;
  targetUserId: string | null;
  targetUsername: string | null;
}

export interface ScreenshotAttemptPayload {
  p_surface: CaptureSurface;
  p_platform: CapturePlatform;
  p_protection_state: CaptureProtectionState;
  p_live_call: boolean;
  p_entity_type: CaptureEntityType | null;
  p_entity_id: string | null;
  p_target_user_id: string | null;
  p_app_version: string | null;
}

let sequence = 0;
const activeContexts = new Map<string, ActiveCaptureContext>();
let activeCall: ActiveCallCaptureContext | null = null;

export const CAPTURE_SURFACES: readonly CaptureSurface[] = [
  'call',
  'chat',
  'messages_inbox',
  'messages_compose',
  'notifications',
  'private_photo_collection',
  'private_photo_detail',
  'private_photo_viewer',
  'app',
];

export function registerCaptureContext(
  key: string,
  context: CaptureContextInput,
  protection: CaptureProtectionState
): void {
  sequence += 1;
  activeContexts.set(key, { ...context, key, protection, seq: sequence });
}

export function updateCaptureContext(
  key: string,
  context: CaptureContextInput,
  protection: CaptureProtectionState
): void {
  const existing = activeContexts.get(key);
  if (!existing) return;
  activeContexts.set(key, { ...context, key, protection, seq: existing.seq });
}

export function unregisterCaptureContext(key: string): void {
  activeContexts.delete(key);
}

export function getActiveCaptureContext(): ActiveCaptureContext | null {
  let current: ActiveCaptureContext | null = null;
  for (const entry of activeContexts.values()) {
    if (!current || entry.seq > current.seq) current = entry;
  }
  return current;
}

export function setActiveCallCaptureContext(context: ActiveCallCaptureContext | null): void {
  activeCall = context;
}

export function getActiveCallCaptureContext(): ActiveCallCaptureContext | null {
  return activeCall;
}

function currentPlatform(): CapturePlatform {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  if (Platform.OS === 'web') return 'web';
  return 'unknown';
}

/** Anlık ekran bağlamı + aktif görüşme bilgisinden sunucuya gidecek kaydı üretir. */
export function buildScreenshotAttemptPayload(): ScreenshotAttemptPayload {
  const context = getActiveCaptureContext();
  const call = getActiveCallCaptureContext();
  const liveCall = Boolean(call);
  const platform = currentPlatform();
  const surface: CaptureSurface = context?.surface ?? 'app';

  let protection: CaptureProtectionState =
    context?.protection ??
    (liveCall ? (platform === 'ios' ? 'suspended_ios_call' : 'protected') : 'unprotected');
  // iOS'ta canlı görüşme sırasında SecureWindowCanvas askıya alınır; arama
  // ekranı kilidi iOS'ta zaten kapalıdır. Kayıt gerçeği yansıtsın.
  if (liveCall && platform === 'ios') protection = 'suspended_ios_call';

  const targetUserId = context?.targetUserId ?? call?.targetUserId ?? null;
  const targetUsername = context?.targetUsername ?? call?.targetUsername ?? null;
  const entityType: CaptureEntityType | null =
    context?.entityType ?? (call ? 'call' : null);
  const entityId = context?.entityId ?? call?.callId ?? null;

  return {
    p_surface: surface,
    p_platform: platform,
    p_protection_state: protection,
    p_live_call: liveCall,
    p_entity_type: entityType,
    p_entity_id: entityId ? String(entityId).slice(0, 120) : null,
    p_target_user_id: targetUserId,
    p_app_version: Constants.expoConfig?.version ?? null,
  };
}

/** Testlerde/oturum kapanışında bağlamları temizler. */
export function resetCaptureContexts(): void {
  activeContexts.clear();
  activeCall = null;
}
