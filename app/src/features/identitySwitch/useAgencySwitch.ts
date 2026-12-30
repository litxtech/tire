import { loadSavedAccounts } from '@/features/auth/savedAccounts';
import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from '@/services/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchAgencySwitchTargets,
  requestAgencySwitchCode,
  revokeAgencySwitch,
  verifyAgencySwitchCode,
  type AgencySwitchTarget,
} from './api';
import { oneTapToAgency } from './mode';
import { switchAgencyPersonalAccount } from './personalAccount';
import { setSwitchBackMark } from './switchBackStore';
export interface CodeChallenge {
  switchId: string;
  maskedEmail: string | null;
  expiresAt: number | null;
}

/**
 * Profil ekranındaki ajans geçişinin tüm akışı:
 *   1) hedefler çekilir (`agency_switch_targets`),
 *   2) cihazda taze oturumu varsa tek dokunuşla geri yüklenir,
 *   3) yoksa 6 haneli kod adımı açılır, kod doğrulanınca oturum uygulanır.
 *
 * Oturum değişimi `supabase.auth.setSession` ile yapılır; AuthContext SIGNED_IN
 * olayı profili, cüzdanı ve kayıtlı hesaplar listesini zaten yeniler.
 */
export function useAgencySwitch(enabled: boolean) {
  const { user } = useAuth();
  const [targets, setTargets] = useState<AgencySwitchTarget[]>([]);
  const [switchable, setSwitchable] = useState<Record<string, boolean>>({});


  const refresh = useCallback(async () => {
    try {
      const rows = await fetchAgencySwitchTargets();
      const ids = rows.map((row) => row.agency_user_id).filter((id): id is string => Boolean(id));
      const accounts = ids.length ? await loadSavedAccounts() : [];
      const byId: Record<string, boolean> = {};
      accounts.forEach((account) => {
        if (account.refreshToken) byId[account.userId] = true;
      });
      setTargets(rows);
      setSwitchable(byId);
    } catch {
      setTargets([]);
      setSwitchable({});
    }
  }, []);

  // Profil ekranına her dönüşte tazelenir (kimlik sonradan hazır hale
  // gelebilir); özellik kapalıysa hiç sorgu atılmaz.
  useFocusEffect(
    useCallback(() => {
      if (!enabled || !user?.id) return;
      void refresh();
    }, [enabled, refresh, user?.id])
  );

  const applyAgencySession = useCallback(
    async (accessToken: string, refreshToken: string, target: AgencySwitchTarget) => {
      const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
      if (error) throw error;
      await setSwitchBackMark({
        personUserId: user?.id ?? '',
        personLabel: user?.email ?? null,
        agencyUserId: target.agency_user_id ?? '',
        agencyName: target.agency_name ?? target.slug,
        at: new Date().toISOString(),
      });
      return true;
    },
    [user?.email, user?.id]
  );

  /** Cihazdaki kayıtlı oturumla tek dokunuş. Başarısızsa kod adımı gerekir. */
  const oneTapSwitch = useCallback(
    async (target: AgencySwitchTarget): Promise<boolean> => {
      if (target.linked_personal) {
        if (!user?.id || !target.agency_user_id) return false;
        const allowed = await switchAgencyPersonalAccount('agency');
        const { error } = await supabase.auth.setSession({
          access_token: allowed.session.access_token,
          refresh_token: allowed.session.refresh_token,
        });
        if (error) return false;
        await setSwitchBackMark({
          personUserId: user.id,
          personLabel: user.user_metadata?.login_email || user.email || null,
          agencyUserId: target.agency_user_id,
          agencyName: target.agency_name ?? target.slug,
          at: new Date().toISOString(),
        });
        return true;
      }
      return oneTapToAgency(target, { userId: user?.id ?? '', email: user?.email ?? null });
    },
    [user]
  );

  const sendCode = useCallback(
    async (target: AgencySwitchTarget, lang: string): Promise<CodeChallenge> => {
      const res = await requestAgencySwitchCode(target.agency_id, lang);
      const expires = res.expires_at ? Date.parse(res.expires_at) : null;
      return {
        switchId: res.switch_id,
        maskedEmail: res.target_email ?? null,
        expiresAt: Number.isFinite(expires) ? (expires as number) : null,
      };
    },
    []
  );

  const confirmCode = useCallback(
    async (challenge: CodeChallenge, code: string, target: AgencySwitchTarget) => {
      const res = await verifyAgencySwitchCode(challenge.switchId, code);
      await applyAgencySession(res.session.access_token, res.session.refresh_token, target);
      return true;
    },
    [applyAgencySession]
  );

  const available = useMemo(
    () => (enabled ? targets.filter((row) => row.can_switch) : []),
    [enabled, targets]
  );

  // Bağlantı = bu hesabın owner/admin olduğu ajans. Kimlik henüz üretilmemiş
  // olabilir (can_switch false); profil düğmesi yine görünür, panel açıklar.
  const links = useMemo(() => (enabled ? targets : []), [enabled, targets]);

  return {
    available,
    links,

    refresh,
    hasStoredSession: (target: AgencySwitchTarget) =>
      Boolean(target.agency_user_id && switchable[target.agency_user_id]),
    oneTapSwitch,
    sendCode,
    confirmCode,
    abandon: (challenge: CodeChallenge) => void revokeAgencySwitch(challenge.switchId),
  };
}
