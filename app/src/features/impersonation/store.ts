import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { AdminApiError } from '@/features/admin/api';
import { translateActive } from '@/i18n';
import { supabase } from '@/services/supabase';
import { notifyImpersonationEnd, revokeImpersonationSession, startImpersonation } from './api';

/**
 * Yönetici hesap takası (impersonation) kaydı.
 *
 * Yönetici, seçtiği kullanıcı hesabına AYRI bir Supabase oturumuyla girer.
 * Kullanıcının kendi cihazındaki oturumu hiçbir zaman etkilenmez
 * (sessions_single_per_user kapalı; her oturum bağımsız bir oturum ailesidir).
 * Yönetici oturumunun belirteçleri bu cihaz kaydında tutulur; çıkışta yönetici
 * oturumu buradan geri yüklenir ve yalnızca takas oturumu yerel kapsamda
 * kapatılır (global çıkış ASLA yapılmaz).
 */
const STORAGE_KEY = 'sigo.admin.impersonation.v1';

export interface ImpersonationMark {
  adminUserId: string;
  adminEmail: string | null;
  adminAccessToken: string;
  adminRefreshToken: string;
  targetUserId: string;
  targetUsername: string | null;
  at: string;
}

let cached: ImpersonationMark | null = null;
const listeners = new Set<(value: ImpersonationMark | null) => void>();

function publish(value: ImpersonationMark | null) {
  cached = value;
  listeners.forEach((listener) => listener(value));
}

export async function readImpersonationMark(): Promise<ImpersonationMark | null> {
  if (cached) return cached;
  const raw = await AsyncStorage.getItem(STORAGE_KEY).catch(() => null);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ImpersonationMark;
    if (
      parsed?.adminUserId &&
      parsed?.targetUserId &&
      parsed?.adminAccessToken &&
      parsed?.adminRefreshToken
    ) {
      cached = parsed;
      return parsed;
    }
  } catch {
    // bozuk kayıt yok sayılır
  }
  return null;
}

export async function setImpersonationMark(mark: ImpersonationMark): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(mark)).catch(() => undefined);
  publish(mark);
}

export async function clearImpersonationMark(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY).catch(() => undefined);
  publish(null);
}

export function useImpersonationMark(): ImpersonationMark | null {
  const [value, setValue] = useState<ImpersonationMark | null>(cached);
  useEffect(() => {
    listeners.add(setValue);
    let alive = true;
    void readImpersonationMark().then((mark) => {
      if (alive) setValue(mark);
    });
    return () => {
      alive = false;
      listeners.delete(setValue);
    };
  }, []);
  return value;
}

export interface EnterImpersonationInput {
  adminUserId: string;
  adminEmail: string | null;
  targetUserId: string;
  targetUsername: string | null;
}

/**
 * Yönetici oturumunu bekletmeye alıp hedef hesabın ayrı oturumuna geçer.
 * Oturum değişimi `supabase.auth.setSession` ile yapılır; AuthContext SIGNED_IN
 * olayı profili, cüzdanı ve ekranları hedef hesaba göre yeniler. Hedef hesap
 * kayıtlı hesaplar listesine EKLENMEZ (AuthContext takas kaydını görür).
 */
export async function enterImpersonatedAccount(input: EnterImpersonationInput): Promise<void> {
  const { data, error: sessionError } = await supabase.auth.getSession();
  const adminSession = data.session;
  if (sessionError || !adminSession?.access_token || !adminSession.refresh_token) {
    throw new AdminApiError('not_authenticated', translateActive('impersonation.error.adminSessionMissing'));
  }
  if (adminSession.user.id !== input.adminUserId) {
    throw new AdminApiError('not_authenticated', translateActive('impersonation.error.sessionNotAdmin'));
  }
  const existing = await readImpersonationMark();
  if (existing) {
    throw new AdminApiError(
      'impersonation_already_open',
      translateActive('impersonation.error.alreadyOpen')
    );
  }

  const started = await startImpersonation(input.targetUserId);
  const targetUserId = started.target.user_id || input.targetUserId;

  // Kayıt setSession'dan ÖNCE yazılır: SIGNED_IN olayı geldiğinde AuthContext
  // hedefi kayıtlı hesaplara eklemesin.
  await setImpersonationMark({
    adminUserId: input.adminUserId,
    adminEmail: input.adminEmail,
    adminAccessToken: adminSession.access_token,
    adminRefreshToken: adminSession.refresh_token,
    targetUserId,
    targetUsername: started.target.username ?? input.targetUsername,
    at: new Date().toISOString(),
  });

  const { error } = await supabase.auth.setSession({
    access_token: started.session.access_token,
    refresh_token: started.session.refresh_token,
  });
  if (error) {
    await clearImpersonationMark();
    await revokeImpersonationSession(started.session.access_token);
    await notifyImpersonationEnd({
      adminAccessToken: adminSession.access_token,
      targetUserId,
      outcome: 'session_switch_failed',
    });
    throw new AdminApiError('session_switch_failed', translateActive('impersonation.error.switchFailed'));
  }
}

export interface ExitImpersonationResult {
  ok: boolean;
  /** Yönetici oturumu geri yüklenemediyse true: yöneticinin yeniden giriş yapması gerekir. */
  needsLogin: boolean;
}

/**
 * Takas oturumundan çıkar: yalnızca takas oturumu yerel kapsamda kapatılır,
 * yönetici oturumu kayıttaki belirteçlerle geri yüklenir. Kullanıcının kendi
 * cihaz(lar)ındaki oturumu bu işlemden hiç etkilenmez.
 */
export async function exitImpersonation(outcome = 'completed'): Promise<ExitImpersonationResult> {
  const mark = await readImpersonationMark();
  if (!mark) return { ok: true, needsLogin: false };

  const { data } = await supabase.auth.getSession();
  const targetSession = data.session;
  if (targetSession && targetSession.user.id === mark.targetUserId) {
    await revokeImpersonationSession(targetSession.access_token);
  }

  const { data: restored, error } = await supabase.auth.setSession({
    access_token: mark.adminAccessToken,
    refresh_token: mark.adminRefreshToken,
  });

  if (error || !restored.session) {
    await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
    await clearImpersonationMark();
    await notifyImpersonationEnd({
      adminAccessToken: mark.adminAccessToken,
      targetUserId: mark.targetUserId,
      outcome: 'admin_restore_failed',
    });
    return { ok: false, needsLogin: true };
  }

  await clearImpersonationMark();
  await notifyImpersonationEnd({
    adminAccessToken: restored.session.access_token,
    targetUserId: mark.targetUserId,
    outcome,
  });
  return { ok: true, needsLogin: false };
}
