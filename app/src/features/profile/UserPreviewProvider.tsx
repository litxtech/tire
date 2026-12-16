import { createContext, useCallback, useContext, useMemo, useState, type PropsWithChildren } from 'react';
import { UserPreviewCard } from './components/UserPreviewCard';
import type { UserPreviewTarget } from './preview';
import { prefetchPublicProfile } from './publicProfileCache';

interface UserPreviewContextValue {
  openUserPreview: (target: UserPreviewTarget) => void;
  closeUserPreview: () => void;
}

const UserPreviewContext = createContext<UserPreviewContextValue | null>(null);

export function useUserPreview(): UserPreviewContextValue {
  const value = useContext(UserPreviewContext);
  if (!value) {
    throw new Error('useUserPreview must be used within UserPreviewProvider');
  }
  return value;
}

/**
 * Uygulama kökünde tek bir önizleme kartı örneği tutar. Keşfet kartına veya
 * gönderi yazarına dokunulduğunda kart açılır; "Profili ziyaret et" tam profil
 * ekranına geçirir. Profil satırı önceden önbelleğe alınır ki ziyaret anında açılsın.
 */
export function UserPreviewProvider({ children }: PropsWithChildren) {
  const [target, setTarget] = useState<UserPreviewTarget | null>(null);

  const openUserPreview = useCallback((next: UserPreviewTarget) => {
    if (!next.id || !next.username) return;
    prefetchPublicProfile({ id: next.id, username: next.username });
    setTarget(next);
  }, []);

  const closeUserPreview = useCallback(() => setTarget(null), []);

  const value = useMemo(
    () => ({ openUserPreview, closeUserPreview }),
    [openUserPreview, closeUserPreview]
  );

  return (
    <UserPreviewContext.Provider value={value}>
      {children}
      {target ? (
        <UserPreviewCard key={target.id} target={target} visible onClose={closeUserPreview} />
      ) : null}
    </UserPreviewContext.Provider>
  );
}
