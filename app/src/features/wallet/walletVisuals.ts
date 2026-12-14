import type { ThemeMode } from '@/constants/theme';

/**
 * Cüzdan yüzeyinin temaya bağlı görsel dili. Marka pembesi ve altın rengi tüm
 * temalarda aynı kalır; kart zemini, yumuşak zemin, çerçeve ve metinler aktif
 * temadan gelir. Açık ve pembe modlar mevcut pembe-beyaz cüzdan tasarımını
 * korur; koyu modda kartlar koyu zemine iner, böylece beyaz kartların siyah
 * arka planla çakışması giderilir.
 */
export interface WalletVisuals {
  /** Liste/kart zeminleri (beyaz kartların yerine geçer). */
  card: string;
  /** Pembe tonlu yumuşak zemin (rozar, ikincil düğmeler, ikon daireleri). */
  soft: string;
  softStrong: string;
  border: string;
  ink: string;
  inkSecondary: string;
  muted: string;
  goldSoft: string;
  successSoft: string;
  success: string;
  warning: string;
}

const LIGHT: WalletVisuals = {
  card: '#FFFFFF',
  soft: '#FCE8F1',
  softStrong: '#FAD3E4',
  border: '#FFD3E3',
  ink: '#2A0A18',
  inkSecondary: '#7D4159',
  muted: '#B47A90',
  goldSoft: '#FFF4D6',
  successSoft: '#EAF7EF',
  success: '#15803D',
  warning: '#B45309',
};

const DARK: WalletVisuals = {
  card: '#121212',
  soft: 'rgba(255,22,133,0.16)',
  softStrong: 'rgba(255,22,133,0.24)',
  border: '#262626',
  ink: '#F5F5F5',
  inkSecondary: '#A8A8A8',
  muted: '#737373',
  goldSoft: 'rgba(201,151,43,0.16)',
  successSoft: 'rgba(46,204,113,0.14)',
  success: '#2ECC71',
  warning: '#F5A623',
};

export function walletVisuals(mode: ThemeMode): WalletVisuals {
  return mode === 'dark' ? DARK : LIGHT;
}
