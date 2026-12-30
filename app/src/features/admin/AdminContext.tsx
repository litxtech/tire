import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type PropsWithChildren } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { adminRpc, type AdminMe } from './api';
import { useAdminQuery } from './hooks';

interface AdminContextValue {
  me: AdminMe | null;
  loading: boolean;
  error: string | null;
  has: (permission: string) => boolean;
  isSuper: boolean;
  reload: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({
  children,
  me: preloadedMe,
}: PropsWithChildren<{ me?: AdminMe | null }>) {
  const { session } = useAuth();
  const accessToken = session?.access_token ?? null;
  const hasPreloaded = preloadedMe !== undefined;
  const load = useCallback(() => adminRpc<AdminMe>('admin_me'), []);
  const query = useAdminQuery(load, !hasPreloaded);
  const lastToken = useRef(accessToken);
  const noopReload = useCallback(() => {}, []);

  // Oturum belirteci yenilendiğinde yönetici kapısı kendiliğinden tekrar
  // doğrular: süresi dolmuş oturum ağ hatası yüzünden ilk denemede
  // yenilenememişse arka plandaki yenileme başarılı olunca ekran açılır.
  useEffect(() => {
    if (hasPreloaded || lastToken.current === accessToken) return;
    lastToken.current = accessToken;
    if (accessToken) query.reload();
  }, [accessToken, hasPreloaded, query]);

  const effectiveMe = hasPreloaded ? preloadedMe : query.data;

  const has = useCallback(
    (permission: string) => {
      const me = effectiveMe;
      if (!me) return false;
      return me.role === 'super_admin' || me.permissions.includes(permission);
    },
    [effectiveMe]
  );

  const value = useMemo<AdminContextValue>(
    () => ({
      me: effectiveMe ?? null,
      loading: hasPreloaded ? false : query.loading,
      error: hasPreloaded ? null : query.error,
      has,
      isSuper: effectiveMe?.role === 'super_admin',
      reload: hasPreloaded ? noopReload : query.reload,
    }),
    [effectiveMe, hasPreloaded, query.loading, query.error, query.reload, has, noopReload]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error('useAdmin must be used inside AdminProvider');
  return value;
}
