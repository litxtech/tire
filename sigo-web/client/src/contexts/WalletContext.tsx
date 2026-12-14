import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { fetchCoinWallet } from '@/lib/api';
import type { CoinWallet } from '@/lib/types';
import { useAuth } from './AuthContext';

interface WalletValue {
  wallet: CoinWallet | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const WalletContext = createContext<WalletValue | null>(null);

export function WalletProvider({ children }: PropsWithChildren) {
  const { user } = useAuth();
  const [wallet, setWallet] = useState<CoinWallet | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setWallet(null);
      return;
    }
    setLoading(true);
    try {
      setWallet(await fetchCoinWallet(user.id));
    } catch {
      setWallet(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(() => ({ wallet, loading, refresh }), [wallet, loading, refresh]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletValue {
  const value = useContext(WalletContext);
  if (!value) throw new Error('useWallet must be used within WalletProvider');
  return value;
}
