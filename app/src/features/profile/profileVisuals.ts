import type { ThemeMode } from '@/constants/theme';

/**
 * Profil yüzeyinin temaya bağlı görsel dili: kapak fotoğrafı, kapak geçişi,
 * marka gradyanları ve cam yüzey renkleri. Marka pembesi tüm temalarda aynı
 * kalır; zemin, yüzey ve metinler aktif paletten gelir.
 */
export interface ProfileVisuals {
  cover: number;
  coverScrim: string;
  coverFade: [string, string, string];
  coverFadeLocations: [number, number, number];
  brandGradient: [string, string];
  brandSoft: string;
  brandBorder: string;
  statSurface: string;
  statBorder: string;
  vipGradient: [string, string];
  ringGradient: [string, string];
  levelGradient: [string, string];
  levelBorder: string;
}

const VISUALS: Record<ThemeMode, ProfileVisuals> = {
  light: {
    cover: require('../../../assets/images/profile-cover-light.jpg'),
    coverScrim: 'rgba(9,9,20,0.22)',
    coverFade: ['rgba(255,255,255,0)', 'rgba(255,255,255,0.62)', '#FFFFFF'],
    coverFadeLocations: [0.18, 0.7, 1],
    brandGradient: ['#FF4FA0', '#FF1685'],
    brandSoft: '#FCE8F1',
    brandBorder: '#FFD3E3',
    statSurface: '#FFF3F9',
    statBorder: '#FBE3EE',
    vipGradient: ['#D6006F', '#7A0044'],
    ringGradient: ['#FF6FB3', '#FFFFFF'],
    levelGradient: ['#4A1236', '#26061A'],
    levelBorder: 'rgba(255,23,133,0.28)',
  },
  dark: {
    cover: require('../../../assets/images/profile-cover-dark.jpg'),
    coverScrim: 'rgba(0,0,0,0.34)',
    coverFade: ['rgba(0,0,0,0)', 'rgba(0,0,0,0.6)', '#000000'],
    coverFadeLocations: [0.16, 0.7, 1],
    brandGradient: ['#FF3D9A', '#E6076F'],
    brandSoft: 'rgba(255,22,133,0.16)',
    brandBorder: 'rgba(255,22,133,0.3)',
    statSurface: '#121212',
    statBorder: '#262626',
    vipGradient: ['#B0005C', '#4E052D'],
    ringGradient: ['#FF5EA8', '#2A0A1A'],
    levelGradient: ['#3A0B29', '#12040C'],
    levelBorder: 'rgba(255,23,133,0.24)',
  },
  pink: {
    cover: require('../../../assets/images/profile-cover-pink.jpg'),
    coverScrim: 'rgba(42,10,24,0.2)',
    coverFade: ['rgba(255,247,251,0)', 'rgba(255,247,251,0.6)', '#FFF7FB'],
    coverFadeLocations: [0.18, 0.7, 1],
    brandGradient: ['#FF4FA0', '#FF1685'],
    brandSoft: '#FADCE9',
    brandBorder: '#F2AFCB',
    statSurface: '#FFECF4',
    statBorder: '#FFD3E3',
    vipGradient: ['#D6006F', '#7A0044'],
    ringGradient: ['#FF6FB3', '#FFFFFF'],
    levelGradient: ['#4A1236', '#26061A'],
    levelBorder: 'rgba(255,23,133,0.28)',
  },
};

export function profileVisuals(mode: ThemeMode): ProfileVisuals {
  return VISUALS[mode];
}
