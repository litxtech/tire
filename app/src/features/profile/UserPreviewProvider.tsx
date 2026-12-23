import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { UserPreviewCard } from './components/UserPreviewCard';
import type { UserPreviewTarget } from './preview';
import { fetchPublicProfileDeduped, prefetchPublicProfile } from './publicProfileCache';

interface UserPreviewContextValue {
  openUserPreview: (target: UserPreviewTarget) => void;
  closeUserPreview: () => void;
}

const UserPreviewContext = createContext<UserPreviewContextValue | null>(null);

/** Seyrek hedeflerde (gönderi yazarı) profil satırının gelmesi için beklenen
 * üst sınır; ağ yavaşsa kart bu süre sonunda yine de açılır. */
const SPARSE_OPEN_WAIT_MS = 240;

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
  const openTokenRef = useRef(0);
  const waitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearWaitTimer = useCallback(() => {
    if (waitTimerRef.current) {
      clearTimeout(waitTimerRef.current);
      waitTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearWaitTimer, [clearWaitTimer]);

  const openUserPreview = useCallback(
    (next: UserPreviewTarget) => {
      if (!next.id || !next.username) return;
      clearWaitTimer();
      const token = ++openTokenRef.current;
      prefetchPublicProfile({ id: next.id, username: next.username });

      // Keşfet satırı gibi tüm alanları hazır hedefler anında açılır. Gönderi
      // yazarı gibi yalnızca kimlik/avatar taşıyan hedeflerde kartın ilk karesi
      // yarım görünmesin diye profil satırı çok kısa süre beklenir; gecikirse
      // kart yine açılır.
      const sparse = typeof next.pricePerMinute !== 'number';
      if (!sparse) {
        setTarget(next);
        return;
      }

      let opened = false;
      const reveal = () => {
        if (opened || token !== openTokenRef.current) return;
        opened = true;
        clearWaitTimer();
        setTarget(next);
      };
      waitTimerRef.current = setTimeout(reveal, SPARSE_OPEN_WAIT_MS);
      void fetchPublicProfileDeduped({ id: next.id, username: next.username })
        .catch(() => null)
        .finally(reveal);
    },
    [clearWaitTimer]
  );

  const closeUserPreview = useCallback(() => {
    openTokenRef.current += 1;
    clearWaitTimer();
    setTarget(null);
  }, [clearWaitTimer]);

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
