import { useSyncExternalStore } from 'react';
import { supabase } from '@/services/supabase';
import { refreshEquippedFrame } from '@/features/frames/equippedCache';
import { refreshFramesFromServer } from '@/features/frames/live';
import { fetchVipStatus } from './api';
import { setVipFlags } from './flagsCache';
import { EMPTY_VIP_TENURE, setVipTenure } from './tenureCache';
import type { VipStatusSnapshot } from './types';

/**
 * VIP durumu oturum boyunca tek yerden tutulur. Sunucu tek doğruluk
 * kaynağıdır; istemci yalnızca gösterim için önbellekler.
 */
export interface VipStatusState {
  snapshot: VipStatusSnapshot | null;
  loading: boolean;
  loadedAt: number | null;
  error: boolean;
}

let state: VipStatusState = { snapshot: null, loading: false, loadedAt: null, error: false };
const listeners = new Set<() => void>();
let inflight: Promise<VipStatusSnapshot | null> | null = null;

function emit(): void {
  for (const listener of listeners) listener();
}

function setState(patch: Partial<VipStatusState>): void {
  state = { ...state, ...patch };
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getVipSnapshot(): VipStatusSnapshot | null {
  return state.snapshot;
}

export function useVipStatusState(): VipStatusState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => state
  );
}

/**
 * Kullanıcının VIP/çerçeve yetki imzası. Üyelik başlayınca veya bitince
 * çerçeve vitrini, canlı seviye katmanı ve takılı çerçeve önbelleği anında
 * tazelenir; aksi halde yeni VIP çerçeveler kilitli görünmeye devam eder.
 */
const lastFrameEntitlement = new Map<string, string>();

/** Satın alma / tema değişimi sonrası kendi rozet ve tema önbelleğini tazeler. */
function syncOwnVipFlags(snapshot: VipStatusSnapshot): void {
  void supabase.auth
    .getSession()
    .then(({ data }) => {
      const userId = data.session?.user?.id;
      if (!userId) return;
      const hasEntitlement = (code: string) => snapshot.isVip && snapshot.entitlements.includes(code);
      const frameEntitled = hasEntitlement('vip_frames');
      setVipFlags(userId, {
        isVip: snapshot.isVip,
        showBadge: hasEntitlement('vip_badge'),
        profileTheme: hasEntitlement('vip_themes') ? snapshot.profileTheme : null,
        coverUrl: hasEntitlement('vip_themes') ? snapshot.coverUrl : null,
      });
      setVipTenure(
        userId,
        snapshot.isVip && snapshot.memberLevel
          ? {
              memberSince: snapshot.memberSince,
              memberMonths: snapshot.memberMonths,
              memberLevel: snapshot.memberLevel,
            }
          : EMPTY_VIP_TENURE
      );
      const signature = `${snapshot.isVip ? 1 : 0}:${frameEntitled ? 1 : 0}`;
      const previous = lastFrameEntitlement.get(userId);
      lastFrameEntitlement.set(userId, signature);
      if (previous !== undefined && previous !== signature) {
        void refreshFramesFromServer();
        void refreshEquippedFrame(userId);
      }
    })
    .catch(() => undefined);
}

/** Ekranların her odaklanmasında çağırabileceği, tekilleştirilmiş yükleme. */
export function loadVipStatus(options: { force?: boolean } = {}): Promise<VipStatusSnapshot | null> {
  if (inflight) return inflight;
  const fresh = state.loadedAt !== null && Date.now() - state.loadedAt < 15_000;
  if (!options.force && fresh) return Promise.resolve(state.snapshot);

  setState({ loading: true, error: false });
  inflight = fetchVipStatus()
    .then((snapshot) => {
      setState({ snapshot, loading: false, loadedAt: Date.now(), error: false });
      syncOwnVipFlags(snapshot);
      return snapshot;
    })
    .catch(() => {
      setState({ loading: false, error: true });
      return null;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Satın alma/geri yükleme sonrası sunucudaki güncel durumu zorla çeker. */
export function refreshVipStatus(): Promise<VipStatusSnapshot | null> {
  return loadVipStatus({ force: true });
}

export function applyVipSnapshot(snapshot: VipStatusSnapshot): void {
  setState({ snapshot, loading: false, loadedAt: Date.now(), error: false });
  syncOwnVipFlags(snapshot);
}
