import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from 'react';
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

export function AdminProvider({ children }: PropsWithChildren) {
  const load = useCallback(() => adminRpc<AdminMe>('admin_me'), []);
  const query = useAdminQuery(load);

  const has = useCallback(
    (permission: string) => {
      const me = query.data;
      if (!me) return false;
      return me.role === 'super_admin' || me.permissions.includes(permission);
    },
    [query.data]
  );

  const value = useMemo<AdminContextValue>(
    () => ({
      me: query.data,
      loading: query.loading,
      error: query.error,
      has,
      isSuper: query.data?.role === 'super_admin',
      reload: query.reload,
    }),
    [query.data, query.loading, query.error, query.reload, has]
  );

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error('useAdmin must be used inside AdminProvider');
  return value;
}
