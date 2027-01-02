import { createContext, useContext } from 'react';
import type { ActiveUserRow } from './types';

export interface LiveVisitorsContextValue {
  canView: boolean;
  count: number | null;
  panelOpen: boolean;
  rows: ActiveUserRow[];
  total: number;
  listLoading: boolean;
  listError: string | null;
  generatedAt: string | null;
  activeSeconds: number;
  openPanel: () => void;
  closePanel: () => void;
  refresh: () => void;
}

export const LiveVisitorsContext = createContext<LiveVisitorsContextValue | null>(null);

/** Sağlayıcı dışında sessizce null döner; AdminHeader başka ekranlarda da kullanılabiliyor. */
export function useLiveVisitorsOptional(): LiveVisitorsContextValue | null {
  return useContext(LiveVisitorsContext);
}

export function useLiveVisitors(): LiveVisitorsContextValue {
  const value = useContext(LiveVisitorsContext);
  if (!value) throw new Error('useLiveVisitors must be used inside LiveVisitorsProvider');
  return value;
}
