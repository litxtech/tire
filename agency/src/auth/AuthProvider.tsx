import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { completeAgencyPasswordChange, fetchAgencyMe } from '../lib/api';
import { capabilitiesFor, type AgencyCapabilities } from '../lib/labels';
import { friendlyError } from '../lib/rpc';
import { isConfigured, supabase } from '../lib/supabase';
import type { AgencyMe, AgencyMembership } from '../lib/types';

const ACTIVE_KEY = 'sigo.agency.active';

interface AuthContextValue {
  configured: boolean;
  session: Session | null;
  booting: boolean;
  email: string | null;
  me: AgencyMe | null;
  meLoading: boolean;
  meError: string | null;
  refreshMe: () => Promise<AgencyMe | null>;
  activeMemberships: AgencyMembership[];
  activeMembership: AgencyMembership | null;
  activeAgencyId: string | null;
  setActiveAgencyId: (id: string) => void;
  capabilities: AgencyCapabilities;
  unread: number;
  mustChangePassword: boolean;
  changePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredAgency(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

/**
 * Oturum + ajans bağlamı sağlayıcısı. Kimlik doğrulama Supabase Auth'tur
 * (uygulama ve web paneli aynı hesabı paylaşır); ajans üyelikleri ve rol
 * `agency_me` RPC'sinden gelir. Service role anahtarı istemcide yoktur.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [me, setMe] = useState<AgencyMe | null>(null);
  const [meLoading, setMeLoading] = useState(false);
  const [meError, setMeError] = useState<string | null>(null);
  const [activeId, setActiveIdState] = useState<string | null>(() => readStoredAgency());
  const meSeq = useRef(0);

  useEffect(() => {
    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        setSession(data.session ?? null);
        setBooting(false);
      })
      .catch(() => {
        if (mounted) setBooting(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') {
        setMe(null);
        setMeError(null);
      }
      setSession(next ?? null);
      setBooting(false);
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const userId = session?.user?.id ?? null;
  const email = session?.user?.email ?? null;
  // İlk girişte geçici şifreyle gelen ajans portalı hesabı yeni şifre belirleyene kadar kapı açık kalır.
  const mustChangePassword = session?.user?.app_metadata?.must_change_password === true;

  const changePassword = useCallback(async (password: string) => {
    await completeAgencyPasswordChange(password);
    const { data, error } = await supabase.auth.refreshSession();
    if (error || !data.session) {
      throw new Error('session_refresh_failed');
    }
    setSession(data.session);
  }, []);

  const refreshMe = useCallback(async (): Promise<AgencyMe | null> => {
    if (!userId) {
      setMe(null);
      setMeError(null);
      setMeLoading(false);
      return null;
    }
    const id = ++meSeq.current;
    setMeLoading(true);
    try {
      const data = await fetchAgencyMe();
      if (id === meSeq.current) {
        setMe(data);
        setMeError(null);
      }
      return data;
    } catch (err) {
      if (id === meSeq.current) setMeError(friendlyError(err));
      return null;
    } finally {
      if (id === meSeq.current) setMeLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) {
      meSeq.current += 1;
      setMe(null);
      setMeError(null);
      setMeLoading(false);
      return;
    }
    setMe(null);
    void refreshMe();
  }, [userId, refreshMe]);

  const activeMemberships = useMemo(
    () => (me?.memberships ?? []).filter((m) => m.member_status === 'active'),
    [me]
  );

  const activeAgencyId = useMemo(() => {
    if (activeId && activeMemberships.some((m) => m.agency_id === activeId)) return activeId;
    return activeMemberships[0]?.agency_id ?? null;
  }, [activeId, activeMemberships]);

  useEffect(() => {
    if (!activeAgencyId || activeAgencyId === activeId) return;
    setActiveIdState(activeAgencyId);
    try {
      window.localStorage.setItem(ACTIVE_KEY, activeAgencyId);
    } catch {
      // Depolama kapalıysa oturumluk seçim geçerli kalır.
    }
  }, [activeAgencyId, activeId]);

  const setActiveAgencyId = useCallback((id: string) => {
    setActiveIdState(id);
    try {
      window.localStorage.setItem(ACTIVE_KEY, id);
    } catch {
      // yoksay
    }
  }, []);

  const activeMembership = useMemo(
    () => activeMemberships.find((m) => m.agency_id === activeAgencyId) ?? null,
    [activeMemberships, activeAgencyId]
  );

  const capabilities = useMemo(() => capabilitiesFor(activeMembership?.role ?? null), [activeMembership]);

  const signOut = useCallback(async () => {
    meSeq.current += 1;
    try {
      await supabase.auth.signOut();
    } catch {
      // Yerel oturum yine de temizlenir.
    }
    try {
      window.localStorage.removeItem(ACTIVE_KEY);
    } catch {
      // yoksay
    }
    setActiveIdState(null);
    setMe(null);
    setMeError(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isConfigured,
      session,
      booting,
      email,
      me,
      meLoading,
      meError,
      refreshMe,
      activeMemberships,
      activeMembership,
      activeAgencyId,
      setActiveAgencyId,
      capabilities,
      unread: me?.unread_notifications ?? 0,
      mustChangePassword,
      changePassword,
      signOut,
    }),
    [
      session,
      booting,
      email,
      me,
      meLoading,
      meError,
      refreshMe,
      activeMemberships,
      activeMembership,
      activeAgencyId,
      setActiveAgencyId,
      capabilities,
      mustChangePassword,
      changePassword,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth, AuthProvider içinde kullanılmalıdır.');
  return ctx;
}
