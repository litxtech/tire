import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type IconName = ComponentProps<typeof Ionicons>['name'];

export interface BroadcasterPalette {
  /** Çerçeve degrade renkleri: canlı ve kontrastlı dört durak. */
  colors: [string, string, string, string];
  glow: string;
  gem: string;
  /** Açık zeminlerde okunur koyu vurgu rengi. */
  accent: string;
  soft: string;
  icon: IconName;
}

/**
 * Yayıncı seviyesi paletleri: her kademe kendi canlı renk ailesini taşır.
 * İlk kademe sıcak pembe, orta kademeler menekşe/mavi, üst kademeler altın,
 * ateş ve gökkuşağı tonlarıyla ayrışır. Bilinmeyen kademeler menekşeye düşer.
 */
export const BROADCASTER_PALETTES: Record<string, BroadcasterPalette> = {
  first_light: {
    colors: ['#FF8FA3', '#FB7185', '#E879F9', '#FBBF24'],
    glow: '#FB7185',
    gem: '#FFFFFF',
    accent: '#E11D48',
    soft: 'rgba(251,113,133,0.14)',
    icon: 'sparkles-outline',
  },
  rising: {
    colors: ['#A78BFA', '#818CF8', '#38BDF8', '#67E8F9'],
    glow: '#818CF8',
    gem: '#FFFFFF',
    accent: '#4F46E5',
    soft: 'rgba(99,102,241,0.14)',
    icon: 'trending-up',
  },
  starlight: {
    colors: ['#22D3EE', '#38BDF8', '#818CF8', '#C084FC'],
    glow: '#0EA5E9',
    gem: '#FFFFFF',
    accent: '#0284C7',
    soft: 'rgba(14,165,233,0.14)',
    icon: 'star',
  },
  radiant: {
    colors: ['#FBBF24', '#F59E0B', '#FB7185', '#F472B6'],
    glow: '#F59E0B',
    gem: '#FFFFFF',
    accent: '#D97706',
    soft: 'rgba(245,158,11,0.16)',
    icon: 'sunny',
  },
  elite: {
    colors: ['#E879F9', '#C084FC', '#A855F7', '#F472B6'],
    glow: '#A855F7',
    gem: '#FFFFFF',
    accent: '#9333EA',
    soft: 'rgba(168,85,247,0.16)',
    icon: 'diamond',
  },
  legend: {
    colors: ['#FDE047', '#F59E0B', '#FB7185', '#EF4444'],
    glow: '#F59E0B',
    gem: '#FFFFFF',
    accent: '#EA580C',
    soft: 'rgba(251,146,60,0.18)',
    icon: 'flame',
  },
  icon: {
    colors: ['#FDE68A', '#F472B6', '#A78BFA', '#67E8F9'],
    glow: '#E879F9',
    gem: '#FFFFFF',
    accent: '#C026D3',
    soft: 'rgba(232,121,249,0.2)',
    icon: 'ribbon',
  },
};

export const BROADCASTER_FALLBACK_PALETTE: BroadcasterPalette = {
  colors: ['#A78BFA', '#8B5CF6', '#C084FC', '#F0ABFC'],
  glow: '#8B5CF6',
  gem: '#FFFFFF',
  accent: '#7C3AED',
  soft: 'rgba(139,92,246,0.16)',
  icon: 'ribbon-outline',
};

export function broadcasterPalette(code: string | null | undefined): BroadcasterPalette {
  return (code ? BROADCASTER_PALETTES[code] : undefined) ?? BROADCASTER_FALLBACK_PALETTE;
}
