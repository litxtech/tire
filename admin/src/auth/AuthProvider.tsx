import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { clearAdminGate, syncAdminGate } from '../lib/gate';
import { friendlyError, rpc } from '../lib/rpc';
import type { AdminMe } from '../lib/types';

const IDLE_MS = 30 * 60 * 1000;

interface AuthContextValue {
  session: Session | null;
  me: AdminMe | null;
  booting: boolean;
  accessError: string | null;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<AdminMe | null>(null);
  const [booting, setBooting] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  const loadMe = useCallback(async (activeSession: Session | null) => {
    if (!activeSession) {
      setMe(null);
      setAccessError(null);
      return;
    }
    try {
      const data = await rpc<AdminMe>('admin_me');
      setMe(data);
      setAccessError(null);
      void syncAdminGate(activeSession);
    } catch (error) {
      setMe(null);
      setAccessError(friendlyError(error));
    }
  }, []);

  useEffect(() => {
    let alive = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!alive) return;
        setSession(data.session);
        void loadMe(data.session).finally(() => {
          if (alive) setBooting(false);
        });
      })
      .catch(() => {
        if (alive) setBooting(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'SIGNED_OUT') {
        setMe(null);
        setAccessError(null);
      } else if (next) {
        void loadMe(next);
      }
    });

    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [loadMe]);

  useEffect(() => {
    if (!session) return;
    let timer = 0;
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void clearAdminGate().finally(() => {
          void supabase.auth.signOut();
        });
      }, IDLE_MS);
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    reset();
    events.forEach((name) => window.addEventListener(name, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((name) => window.removeEventListener(name, reset));
    };
  }, [session]);

  const value: AuthContextValue = {
    session,
    me,
    booting,
    accessError,
    refreshMe: () => loadMe(session),
    signOut: async () => {
      await clearAdminGate();
      await supabase.auth.signOut();
    },
    hasPermission: (permission) =>
      me?.role === 'super_admin' || Boolean(me?.permissions?.includes(permission)),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
