import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';

export function FullScreenLoader({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <div className="full-loader">
      <div className="spinner large" />
      <p>{label}</p>
    </div>
  );
}

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { session, me, booting, accessError, signOut, refreshMe } = useAuth();
  const location = useLocation();

  if (booting) return <FullScreenLoader label="Oturum doğrulanıyor…" />;
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (accessError) {
    return (
      <div className="access-denied">
        <div className="access-card">
          <div className="access-mark">Sigo</div>
          <h1>Yönetim paneline erişilemedi</h1>
          <p>{accessError}</p>
          <p className="muted">
            Bu panel yalnızca yetkili yönetici hesapları içindir. Yetkiniz olduğunu düşünüyorsanız
            sistem yöneticinize başvurun.
          </p>
          <div className="row gap">
            <button className="btn" onClick={() => void refreshMe()}>
              Tekrar dene
            </button>
            <button className="btn subtle" onClick={() => void signOut()}>
              Çıkış yap
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!me) return <FullScreenLoader label="Yönetici profili yükleniyor…" />;
  return <>{children}</>;
}
