import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';

export function Forbidden({ message }: { message?: string }) {
  return (
    <div className="forbidden">
      <div className="forbidden-mark">403</div>
      <h1>Bu bölüme erişiminiz yok</h1>
      <p>{message ?? 'Bu sayfayı görüntülemek için gerekli izne sahip değilsiniz.'}</p>
    </div>
  );
}

export function Guard({
  any,
  children,
}: {
  any: string[];
  children: ReactNode;
}) {
  const { hasPermission } = useAuth();
  if (!any.some((permission) => hasPermission(permission))) return <Forbidden />;
  return <>{children}</>;
}
