import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { radius } from '@/constants/theme';

export interface AvatarFrameStyle {
  design: string;
  imageUrl?: string | null;
}

interface Palette {
  colors: [string, string, string];
  weight: number;
  glow: number;
}

const DESIGN_PALETTES: Record<string, Palette> = {
  classic: { colors: ['#D8DEE6', '#F7F9FC', '#C3CBD6'], weight: 0.8, glow: 0 },
  bronze: { colors: ['#A8642A', '#F2C795', '#7A4318'], weight: 1, glow: 1 },
  silver: { colors: ['#8E99A8', '#F5F8FC', '#6C7686'], weight: 1, glow: 1 },
  gold: { colors: ['#C8901A', '#FFE29A', '#9C6E08'], weight: 1, glow: 1.2 },
  platinum: { colors: ['#9FB0C4', '#FFFFFF', '#7B8CA3'], weight: 1.15, glow: 1.4 },
  diamond: { colors: ['#6FD9FF', '#EAFBFF', '#3E7BFF'], weight: 1.2, glow: 1.6 },
  diamond_elite: { colors: ['#4169E8', '#BFD3FF', '#1B2C82'], weight: 1.25, glow: 1.8 },
  royal_vip: { colors: ['#7B3FF2', '#E9D5FF', '#3A1673'], weight: 1.3, glow: 2 },
  legend: { colors: ['#FF7A18', '#FFD36E', '#B33B00'], weight: 1.3, glow: 2 },
  sigo_black: { colors: ['#050508', '#5A5A66', '#000000'], weight: 1.35, glow: 1.6 },
  neon: { colors: ['#00E5FF', '#8A5BFF', '#00FFA3'], weight: 1.1, glow: 1.6 },
  sakura: { colors: ['#FF9DC6', '#FFE7F1', '#F06CA4'], weight: 1.05, glow: 1 },
  ocean: { colors: ['#067A9C', '#7DEBFF', '#0B4E66'], weight: 1.1, glow: 1.2 },
  midnight: { colors: ['#0B1B3A', '#D9B44A', '#050A18'], weight: 1.2, glow: 1.2 },
};

export function frameRingWidth(size: number, design: string | null | undefined): number {
  const palette = DESIGN_PALETTES[design ?? ''] ?? DESIGN_PALETTES.classic;
  return Math.max(2, Math.round(size * 0.05 * palette.weight));
}

interface AvatarFrameProps {
  /** null/undefined ise çerçeve çizilmez ve çocuk tam boyutta kalır. */
  frame: AvatarFrameStyle | null | undefined;
  size: number;
  children: (innerSize: number) => ReactNode;
}

/**
 * Profil fotoğrafının çevresine premium bir halka çizer. Halka, avatarın dış
 * boyutunu büyütmez; iç fotoğrafı küçültür. Yönetici PNG yüklerse halkanın
 * üzerine saydam merkezli görsel bindirilir.
 */
export function AvatarFrame({ frame, size, children }: AvatarFrameProps) {
  if (!frame) return <>{children(size)}</>;

  const palette = DESIGN_PALETTES[frame.design] ?? DESIGN_PALETTES.classic;
  const ring = frameRingWidth(size, frame.design);
  const innerSize = Math.max(size - ring * 2, 8);
  const glow = palette.glow > 0 ? Math.round(ring * palette.glow * 1.6) : 0;

  return (
    <View style={{ width: size, height: size }}>
      {glow > 0 ? (
        <LinearGradient
          colors={[palette.colors[0], palette.colors[1], 'rgba(255,255,255,0)']}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: -glow,
            left: -glow,
            right: -glow,
            bottom: -glow,
            borderRadius: radius.full,
            opacity: 0.24,
          }}
        />
      ) : null}
      <LinearGradient
        colors={palette.colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: size,
          height: size,
          borderRadius: radius.full,
          padding: ring,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: '100%',
            height: '100%',
            borderRadius: radius.full,
            overflow: 'hidden',
          }}
        >
          {children(innerSize)}
        </View>
      </LinearGradient>
      {frame.imageUrl ? (
        <Image
          source={{ uri: frame.imageUrl }}
          contentFit="contain"
          cachePolicy="memory-disk"
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
        />
      ) : null}
    </View>
  );
}
