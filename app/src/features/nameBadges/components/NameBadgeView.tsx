import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors } from '@/constants/theme';
import { useReducedMotion } from '@/features/nameBadges/useReducedMotion';
import { useDecorativeMotion } from '@/hooks/useDecorativeMotion';
import { useI18n } from '@/i18n';
import { useBadgeInfoOptional } from '../badgeInfoContext';
import type { NameBadgeDef } from '../types';

export type NameBadgeSize = 'xs' | 'sm' | 'md' | 'lg';

/**
 * Yönetici tanımlı ad rozetinin çizimi (tik veya unvan).
 *
 * Tasarım anahtarları sunucudaki `name_badges.design` alanından gelir; burada
 * her anahtar bir görsel şablona karşılık gelir. Renkler yönetimden serbest
 * seçilir; yazı/ikon rengi belirtilmemişse zemin parlaklığına göre okunaklı
 * (koyu/açık) renk otomatik seçilir. Bilinmeyen bir tasarım gelirse güvenli
 * varsayılana düşülür.
 *
 * Kartlarda sıkışmayı önlemek için:
 *  - tikler sabit boyutludur (`flexShrink: 0`), asla ezilmez;
 *  - unvanlar daralabilir (`flexShrink: 2`), uzun metin önce tek satırda
 *    sığdırılmaya çalışılır (yazı tipi küçültme) sonra üç noktayla kısalır;
 *    böylece isim metni ve yerleşik tikler rozet yüzünden sıkışmaz.
 *
 * Rozete dokununca (sağlayıcı varsa) `BadgeInfoProvider` üzerinden ekranı
 * kaplamayan bilgi kartı açılır. Rozetler yumuşak bir "belirme" animasyonuyla
 * gelir; dokunma anında hafifçe küçülür. Hareketi azaltma ayarı açıksa
 * animasyonlar uygulanmaz.
 *
 * Modern/parıltılı şablonlar (shine, gloss, metal, holo, aurora, orbit, prism,
 * halo, plasma, sparkle, sticker ve unvan karşılıkları) kayan ışık şeridi,
 * nabız halkası, yörünge veya pırıltı kullanır. Bu hareketlerin tamamı tek bir
 * ortak saatten (yerel sürücü, UI iş parçacığı) türer; ekranda kaç rozet olursa
 * olsun tek döngü çalışır, son rozet kalkınca durur. En küçük boyutta (xs) ve
 * "hareketi azalt" açıkken döngü hiç başlamaz; tasarımlar sabit parlamayla
 * çizilir (yine de ışıltılı görünür).
 */

const SIZES: Record<
  NameBadgeSize,
  {
    icon: number;
    font: number;
    padH: number;
    padV: number;
    gap: number;
    box: number;
    maxTitle: number;
  }
> = {
  xs: { icon: 12, font: 9, padH: 5, padV: 1, gap: 2, box: 15, maxTitle: 96 },
  sm: { icon: 14, font: 10, padH: 6, padV: 2, gap: 3, box: 18, maxTitle: 116 },
  md: { icon: 17, font: 12, padH: 8, padV: 3, gap: 4, box: 22, maxTitle: 148 },
  lg: { icon: 34, font: 22, padH: 14, padV: 6, gap: 6, box: 44, maxTitle: 250 },
};

const DEFAULT_COLOR = '#7C3AED';
const NEON_BG = '#0B0B12';
const GLYPHS = Ionicons.glyphMap as Record<string, number>;

const TICK_DEFAULT_ICONS: Record<string, string> = {
  plain: 'checkmark-circle',
  glow: 'checkmark-circle',
  circle: 'checkmark',
  square: 'checkmark',
  soft: 'checkmark',
  ring: 'checkmark',
  gradient: 'checkmark',
  outline: 'checkmark',
  double: 'checkmark',
  diamond: 'checkmark',
  neon: 'checkmark',
  glass: 'checkmark',
  shine: 'checkmark',
  gloss: 'checkmark',
  metal: 'checkmark',
  holo: 'checkmark',
  aurora: 'checkmark',
  halo: 'checkmark',
  plasma: 'checkmark',
  orbit: 'checkmark',
  prism: 'checkmark',
  sparkle: 'checkmark',
  sticker: 'checkmark',
};

function safeHex(value: string | null | undefined): string | null {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : null;
}

function withAlpha(hex: string, alpha: number): string {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const r = parseInt(value.slice(1, 3), 16);
  const g = parseInt(value.slice(3, 5), 16);
  const b = parseInt(value.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Zemin rengine göre okunaklı yazı rengi (WCAG parlaklık eşiği). */
function readableOn(hex: string): string {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const channel = (start: number) => {
    const c = parseInt(value.slice(start, start + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  return luminance > 0.5 ? '#0B0B0F' : '#FFFFFF';
}

/** İki #RRGGBB rengi oranla karıştırır (0 = a, 1 = b). */
function mixHex(a: string, b: string, t: number): string {
  const left = safeHex(a) ?? DEFAULT_COLOR;
  const right = safeHex(b) ?? DEFAULT_COLOR;
  const ratio = Math.min(1, Math.max(0, t));
  const channel = (offset: number) => {
    const x = parseInt(left.slice(offset, offset + 2), 16);
    const y = parseInt(right.slice(offset, offset + 2), 16);
    return Math.round(x + (y - x) * ratio)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

function lighten(hex: string, amount: number): string {
  return mixHex(hex, '#FFFFFF', amount);
}

function darken(hex: string, amount: number): string {
  return mixHex(hex, '#000000', amount);
}

function hexToHsl(hex: string): [number, number, number] {
  const value = safeHex(hex) ?? DEFAULT_COLOR;
  const r = parseInt(value.slice(1, 3), 16) / 255;
  const g = parseInt(value.slice(3, 5), 16) / 255;
  const b = parseInt(value.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [(h * 60 + 360) % 360, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(1, Math.max(0, s));
  const lum = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * lum - 1)) * sat;
  const hp = hue / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = lum - c / 2;
  const channel = (value: number) =>
    Math.round(Math.min(1, Math.max(0, value + m)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${channel(rgb[0])}${channel(rgb[1])}${channel(rgb[2])}`;
}

/**
 * Holografik palet: seçilen renk ve ikincil renkten ton kaydırmalı beş durak.
 * Doygunluk ve açıklık sınırlanır ki soluk ya da koyu renklerde bile gökkuşağı
 * parıltısı canlı kalsın.
 */
function iridescentStops(
  color: string,
  secondary: string
): [string, string, string, string, string] {
  const [h1, s1] = hexToHsl(color);
  const [h2, s2] = hexToHsl(secondary);
  const sat1 = Math.max(0.55, s1);
  const sat2 = Math.max(0.55, s2);
  const sameTone = Math.abs(h1 - h2) < 6 && Math.abs(s1 - s2) < 0.05;
  const mid = sameTone ? h1 + 42 : h2;
  return [
    hslToHex(h1 - 38, sat1, 0.56),
    hslToHex(h1, sat1, 0.52),
    hslToHex(mid, sat2, 0.56),
    hslToHex(mid + 38, sat2, 0.6),
    hslToHex(h1 + 74, sat1, 0.56),
  ];
}

/**
 * Parıltılı tasarımların ortak saat değeri (0→1, doğrusal). Ekrandaki tüm
 * rozetler aynı döngüyü paylaşır: listede onlarca rozet olsa bile tek bir
 * yerel sürücülü (UI iş parçacığı) animasyon döner; abone kalmayınca durur.
 * "Hareketi azalt" açıksa hiç başlamaz, tasarımlar sabit ışıltıyla çizilir.
 */
const SHINE_CYCLE_MS = 4200;
const shineClock = new Animated.Value(0);
let shineLoop: Animated.CompositeAnimation | null = null;
let shineSubscribers = 0;

function useShineClock(enabled: boolean): Animated.Value | null {
  const reduceMotion = useReducedMotion();
  // Işık döngüsü yalnızca ekran odaktayken ve uygulama ön plandayken döner;
  // odak dışına çıkınca durur, geri dönünce kaldığı yerden sürer.
  const foreground = useDecorativeMotion();
  const active = enabled && !reduceMotion && foreground;

  useEffect(() => {
    if (!active) return undefined;
    shineSubscribers += 1;
    if (!shineLoop) {
      shineClock.setValue(0);
      shineLoop = Animated.loop(
        Animated.timing(shineClock, {
          toValue: 1,
          duration: SHINE_CYCLE_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      shineLoop.start();
    }
    return () => {
      shineSubscribers = Math.max(0, shineSubscribers - 1);
      if (shineSubscribers === 0 && shineLoop) {
        shineLoop.stop();
        shineLoop = null;
      }
    };
  }, [active]);

  return active ? shineClock : null;
}

const styles = StyleSheet.create({
  shineLayer: {
    position: 'absolute',
    overflow: 'hidden',
  },
  shineBand: {
    position: 'absolute',
    top: -2,
    bottom: -2,
    left: 0,
  },
  shineFill: {
    flex: 1,
  },
});

/**
 * Kayan ışık şeridi: ebeveyninin içine mutlak konumlanır, kendi köşe yarıçapıyla
 * kırpar ve soldan sağa bir kez süzülür; döngünün kalanında kırpılan alanın
 * dışında bekler. Daralırken (hareketi azaltma) sabit bir cam parlaması bırakır.
 */
function ShineSweep({
  radius,
  inset = 0,
  strength = 0.55,
}: {
  radius: number;
  inset?: number;
  strength?: number;
}) {
  const clock = useShineClock(true);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const handleLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);
  const band = Math.max(12, Math.round(size.width * 0.42));
  const shift = useMemo(() => {
    if (!clock || size.width <= 0) return null;
    return clock.interpolate({
      inputRange: [0, 0.56, 1],
      outputRange: [-band * 1.6, size.width + band * 1.6, size.width + band * 1.6],
      extrapolate: 'clamp',
    });
  }, [band, clock, size.width]);
  const peak = Math.min(0.85, Math.max(0.2, strength));

  return (
    <View
      pointerEvents="none"
      onLayout={handleLayout}
      style={[
        styles.shineLayer,
        { top: inset, bottom: inset, left: inset, right: inset, borderRadius: radius },
      ]}
    >
      {shift ? (
        <Animated.View
          style={[
            styles.shineBand,
            { width: band, transform: [{ translateX: shift }, { skewX: '-18deg' }] },
          ]}
        >
          <LinearGradient
            colors={[
              'rgba(255,255,255,0)',
              `rgba(255,255,255,${peak})`,
              'rgba(255,255,255,0)',
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.shineFill}
          />
        </Animated.View>
      ) : !clock && size.width > 0 ? (
        <LinearGradient
          colors={[
            'rgba(255,255,255,0)',
            `rgba(255,255,255,${peak * 0.8})`,
            'rgba(255,255,255,0)',
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={[
            styles.shineBand,
            { width: band, left: Math.round(size.width * 0.24), opacity: 0.75 },
          ]}
        />
      ) : null}
    </View>
  );
}

/** Rozetin çevresinde nabız gibi atan ışık halkası; düzenin dışında kalır. */
function GlowPulse({
  size,
  color,
  secondary,
}: {
  size: number;
  color: string;
  secondary: string;
}) {
  const clock = useShineClock(true);
  const opacity = useMemo(() => {
    if (!clock) return 0.55;
    return clock.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.3, 0.9, 0.3] });
  }, [clock]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: Math.max(1, size * 0.05),
        borderColor: withAlpha(color, 0.6),
        backgroundColor: withAlpha(secondary, 0.14),
        opacity,
      }}
    />
  );
}

/** Unvan kapsülünün çevresindeki nabız halkası; mutlak konumla dışa taşar. */
function TitleGlow({
  color,
  secondary,
  radius,
}: {
  color: string;
  secondary: string;
  radius: number;
}) {
  const clock = useShineClock(true);
  const opacity = useMemo(() => {
    if (!clock) return 0.55;
    return clock.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.25, 0.85, 0.25] });
  }, [clock]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          top: -2,
          bottom: -2,
          left: -2,
          right: -2,
          borderRadius: radius,
          borderWidth: 1.5,
          borderColor: withAlpha(color, 0.6),
          backgroundColor: withAlpha(secondary, 0.12),
          opacity,
        },
      ]}
    />
  );
}

/** Köşelerde sırayla parlayan küçük pırıltılar (parıldayan ikon tasarımı). */
function Twinkle({
  size,
  color,
  phase,
  style,
}: {
  size: number;
  color: string;
  phase: 0 | 1;
  style: ViewStyle;
}) {
  const clock = useShineClock(true);
  const opacity = useMemo(() => {
    if (!clock) return 0.85;
    return clock.interpolate({
      inputRange: [0, 0.25, 0.5, 0.75, 1],
      outputRange: phase === 0 ? [0.2, 1, 0.35, 0.9, 0.2] : [0.9, 0.25, 1, 0.3, 0.9],
    });
  }, [clock, phase]);
  const scale = useMemo(() => {
    if (!clock) return 1;
    return clock.interpolate({
      inputRange: [0, 0.25, 0.5, 0.75, 1],
      outputRange: phase === 0 ? [0.7, 1.15, 0.8, 1.05, 0.7] : [1.05, 0.75, 1.15, 0.8, 1.05],
    });
  }, [clock, phase]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          width: size,
          height: size,
          borderRadius: size * 0.22,
          backgroundColor: color,
          opacity,
          transform: [{ rotate: '45deg' }, { scale }],
        },
        style,
      ]}
    />
  );
}

/** Yörünge tasarımında halkanın üzerinde dönen parlak nokta. */
function OrbitDot({ box, color }: { box: number; color: string }) {
  const clock = useShineClock(true);
  const rotate = useMemo(() => {
    if (!clock) return null;
    return clock.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  }, [clock]);
  const dot = Math.max(3, Math.round(box * 0.18));
  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, { transform: rotate ? [{ rotate }] : undefined }]}
    >
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: box / 2 - dot / 2,
          width: dot,
          height: dot,
          borderRadius: dot / 2,
          backgroundColor: lighten(color, 0.4),
          shadowColor: color,
          shadowOpacity: 0.9,
          shadowRadius: 4,
          shadowOffset: { width: 0, height: 0 },
          elevation: 3,
        }}
      />
    </Animated.View>
  );
}

function tickIconName(badge: NameBadgeDef): keyof typeof Ionicons.glyphMap {
  const fallback = TICK_DEFAULT_ICONS[badge.design] ?? 'checkmark-circle';
  const candidate = badge.icon && badge.icon in GLYPHS ? badge.icon : fallback;
  return (candidate in GLYPHS ? candidate : 'checkmark-circle') as keyof typeof Ionicons.glyphMap;
}

function titleIconName(badge: NameBadgeDef): keyof typeof Ionicons.glyphMap | null {
  if (!badge.icon || !(badge.icon in GLYPHS)) return null;
  return badge.icon as keyof typeof Ionicons.glyphMap;
}

/** Yönetimdeki yerelleştirilmiş metinden kullanıcının diline uygun olanı seçer. */
export function resolveBadgeLabel(record: Record<string, string>, language: string): string {
  const direct = record[language]?.trim();
  if (direct) return direct;
  const en = record.en?.trim();
  if (en) return en;
  const tr = record.tr?.trim();
  if (tr) return tr;
  // Dilin çevirisi yoksa (ya da yalnızca başka diller doldurulmuşsa) ilk dolu
  // değere düş: rozet hiçbir dilde kaybolmaz.
  for (const value of Object.values(record)) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return '';
}

/** Bilgi kartındaki açıklamayı kullanıcının diline göre çözer (etiketle aynı kural). */
export function resolveBadgeDescription(
  description: Record<string, string>,
  language: string
): string {
  return resolveBadgeLabel(description, language);
}

function TickBadge({ badge, size }: { badge: NameBadgeDef; size: NameBadgeSize }) {
  const s = SIZES[size];
  const color = safeHex(badge.color) ?? DEFAULT_COLOR;
  const secondary = safeHex(badge.colorSecondary) ?? color;
  const iconName = tickIconName(badge);
  const design = badge.design;
  const box = s.box;
  const contrast = safeHex(badge.textColor) ?? readableOn(color);
  const tint = safeHex(badge.textColor) ?? color;
  // Koyu zeminli tasarımlarda (aurora, plazma) ikon hep açık tonda kalır.
  const glowTint = safeHex(badge.textColor) ?? mixHex(color, '#FFFFFF', 0.35);
  const glyphInBox = Math.round(box * 0.64);
  // En küçük boyutta (xs) kayan ışık kapalı: listede göze batmaz ve pahalı
  // döngüye katkısı olmaz; tasarımlar sabit parlamalarıyla yine ışıltılıdır.
  const sweep = size !== 'xs';
  const centered = {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  let node: ReactNode;
  if (design === 'circle' || design === 'square' || design === 'gradient') {
    const shape = {
      width: box,
      height: box,
      borderRadius: design === 'square' ? Math.round(box * 0.3) : box / 2,
      ...centered,
    };
    const glyph = <Ionicons name={iconName} size={glyphInBox} color={contrast} />;
    node =
      design === 'gradient' ? (
        <LinearGradient
          colors={[color, secondary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={shape}
        >
          {glyph}
        </LinearGradient>
      ) : (
        <View style={[shape, { backgroundColor: color }]}>{glyph}</View>
      );
  } else if (design === 'soft') {
    node = (
      <View
        style={[
          { width: box, height: box, borderRadius: box / 2, backgroundColor: withAlpha(color, 0.16) },
          centered,
        ]}
      >
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
      </View>
    );
  } else if (design === 'ring') {
    node = (
      <View
        style={[
          { width: box, height: box, borderRadius: box / 2, borderWidth: 1.4, borderColor: color },
          centered,
        ]}
      >
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
      </View>
    );
  } else if (design === 'outline') {
    // Yuvarlatılmış kare çerçeve: halka tasarımının köşeli kardeşi.
    node = (
      <View
        style={[
          {
            width: box,
            height: box,
            borderRadius: Math.round(box * 0.32),
            borderWidth: 1.4,
            borderColor: color,
          },
          centered,
        ]}
      >
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
      </View>
    );
  } else if (design === 'double') {
    // Dış halka + iç dolu disk.
    const inner = Math.round(box * 0.62);
    node = (
      <View
        style={[
          { width: box, height: box, borderRadius: box / 2, borderWidth: 1.5, borderColor: color },
          centered,
        ]}
      >
        <View
          style={[
            { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: color },
            centered,
          ]}
        >
          <Ionicons name={iconName} size={Math.round(box * 0.4)} color={contrast} />
        </View>
      </View>
    );
  } else if (design === 'diamond') {
    // 45° döndürülmüş degrade baklava + üstte düz ikon.
    const side = Math.round(box * 0.76);
    node = (
      <View style={[{ width: box + 2, height: box + 2 }, centered]}>
        <LinearGradient
          colors={[color, secondary]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: 'absolute',
            width: side,
            height: side,
            borderRadius: Math.round(box * 0.16),
            transform: [{ rotate: '45deg' }],
          }}
        />
        <Ionicons name={iconName} size={Math.round(box * 0.44)} color={contrast} />
      </View>
    );
  } else if (design === 'neon') {
    node = (
      <View
        style={[
          {
            width: box,
            height: box,
            borderRadius: Math.round(box * 0.32),
            borderWidth: 1.2,
            borderColor: color,
            backgroundColor: NEON_BG,
            shadowColor: color,
            shadowOpacity: 0.9,
            shadowRadius: 6,
            shadowOffset: { width: 0, height: 0 },
            elevation: 5,
          },
          centered,
        ]}
      >
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
      </View>
    );
  } else if (design === 'glass') {
    node = (
      <View
        style={[
          {
            width: box,
            height: box,
            borderRadius: Math.round(box * 0.32),
            borderWidth: 1,
            borderColor: withAlpha(color, 0.45),
            backgroundColor: withAlpha(color, 0.18),
          },
          centered,
        ]}
      >
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
      </View>
    );
  } else if (design === 'shine') {
    // Parıltılı daire: degrade disk, üstte cam parlaması, kayan beyaz ışık.
    node = (
      <LinearGradient
        colors={[lighten(color, 0.28), color, secondary]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: box, height: box, borderRadius: box / 2, ...centered }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: Math.round(box * 0.52),
            borderTopLeftRadius: box / 2,
            borderTopRightRadius: box / 2,
            backgroundColor: 'rgba(255,255,255,0.22)',
          }}
        />
        <Ionicons name={iconName} size={glyphInBox} color={contrast} />
        {sweep ? <ShineSweep radius={box / 2} strength={0.6} /> : null}
      </LinearGradient>
    );
  } else if (design === 'gloss') {
    // Parlak cam kare: saydam degrade zemin, üstte cam parlaması, kayan ışık.
    const radius = Math.round(box * 0.32);
    node = (
      <LinearGradient
        colors={[withAlpha(color, 0.36), withAlpha(secondary, 0.16)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: box,
          height: box,
          borderRadius: radius,
          borderWidth: 1,
          borderColor: withAlpha(color, 0.6),
          ...centered,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 1,
            right: 1,
            top: 1,
            height: Math.round(box * 0.46),
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
            backgroundColor: 'rgba(255,255,255,0.25)',
          }}
        />
        <Ionicons name={iconName} size={glyphInBox} color={tint} />
        {sweep ? <ShineSweep radius={radius} inset={1} strength={0.5} /> : null}
      </LinearGradient>
    );
  } else if (design === 'metal') {
    // Krom disk: dikey metal bantları, açık kenar ve kayan ışık.
    node = (
      <LinearGradient
        colors={[
          lighten(color, 0.58),
          color,
          darken(color, 0.38),
          lighten(color, 0.28),
          darken(color, 0.18),
        ]}
        locations={[0, 0.26, 0.5, 0.74, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{
          width: box,
          height: box,
          borderRadius: box / 2,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.55)',
          ...centered,
        }}
      >
        <Ionicons name={iconName} size={glyphInBox} color={contrast} />
        {sweep ? <ShineSweep radius={box / 2} inset={1} strength={0.65} /> : null}
      </LinearGradient>
    );
  } else if (design === 'holo') {
    // Hologram: ton kaydırmalı gökkuşağı degrade, ince beyaz halka ve ışık.
    node = (
      <LinearGradient
        colors={iridescentStops(color, secondary)}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        start={{ x: 0, y: 1 }}
        end={{ x: 1, y: 0 }}
        style={{ width: box, height: box, borderRadius: box / 2, ...centered }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 1,
            bottom: 1,
            left: 1,
            right: 1,
            borderRadius: box / 2,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.5)',
          }}
        />
        <Ionicons name={iconName} size={glyphInBox} color={contrast} />
        {sweep ? <ShineSweep radius={box / 2} strength={0.65} /> : null}
      </LinearGradient>
    );
  } else if (design === 'aurora') {
    // Kuzey ışığı: koyu disk, gökkuşağı kenar ve nabız gibi atan dış halka.
    const inner = box - 3;
    node = (
      <View style={[{ width: box, height: box }, centered]}>
        <GlowPulse size={Math.round(box * 1.42)} color={color} secondary={secondary} />
        <LinearGradient
          colors={iridescentStops(color, secondary)}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ width: box, height: box, borderRadius: box / 2, ...centered }}
        >
          <View
            style={[
              { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: NEON_BG },
              centered,
            ]}
          >
            <Ionicons name={iconName} size={Math.round(glyphInBox * 0.82)} color={glowTint} />
            {sweep ? <ShineSweep radius={inner / 2} strength={0.35} /> : null}
          </View>
        </LinearGradient>
      </View>
    );
  } else if (design === 'halo') {
    // Işık halkası: saydam dolgu, ince renkli halka ve dışarıda nabız halkası.
    node = (
      <View style={[{ width: box, height: box }, centered]}>
        <GlowPulse size={Math.round(box * 1.44)} color={color} secondary={secondary} />
        <View
          style={[
            {
              width: box,
              height: box,
              borderRadius: box / 2,
              borderWidth: 1.5,
              borderColor: color,
              backgroundColor: withAlpha(color, 0.14),
            },
            centered,
          ]}
        >
          <Ionicons name={iconName} size={glyphInBox} color={tint} />
        </View>
      </View>
    );
  } else if (design === 'plasma') {
    // Plazma: degrade dış disk, koyu iç disk; içeride açık ikon ve kayan ışık.
    const inner = box - 3;
    node = (
      <LinearGradient
        colors={[lighten(color, 0.25), color, secondary, lighten(secondary, 0.25)]}
        locations={[0, 0.35, 0.68, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ width: box, height: box, borderRadius: box / 2, ...centered }}
      >
        <View
          style={[
            { width: inner, height: inner, borderRadius: inner / 2, backgroundColor: NEON_BG },
            centered,
          ]}
        >
          <Ionicons name={iconName} size={Math.round(glyphInBox * 0.8)} color={glowTint} />
          {sweep ? <ShineSweep radius={inner / 2} strength={0.4} /> : null}
        </View>
      </LinearGradient>
    );
  } else if (design === 'orbit') {
    // Yörünge: ince halka, halkada dönen parlak nokta ve içte ikon diski.
    const inner = Math.round(box * 0.7);
    node = (
      <View style={[{ width: box, height: box }, centered]}>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            borderRadius: box / 2,
            borderWidth: Math.max(1, box * 0.07),
            borderColor: withAlpha(color, 0.32),
          }}
        />
        <OrbitDot box={box} color={color} />
        <View
          style={[
            {
              width: inner,
              height: inner,
              borderRadius: inner / 2,
              backgroundColor: withAlpha(color, 0.16),
              borderWidth: 1,
              borderColor: withAlpha(color, 0.35),
            },
            centered,
          ]}
        >
          <Ionicons name={iconName} size={Math.round(box * 0.42)} color={tint} />
        </View>
      </View>
    );
  } else if (design === 'prism') {
    // Prizma: gökkuşağı degrade baklava, ince beyaz kenar ve çevresinde ışık.
    const side = Math.round(box * 0.78);
    node = (
      <View style={[{ width: box + 2, height: box + 2 }, centered]}>
        <GlowPulse size={Math.round(box * 1.3)} color={color} secondary={secondary} />
        <LinearGradient
          colors={iridescentStops(color, secondary)}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            position: 'absolute',
            width: side,
            height: side,
            borderRadius: Math.round(box * 0.16),
            transform: [{ rotate: '45deg' }],
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: side,
            height: side,
            borderRadius: Math.round(box * 0.16),
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.55)',
            transform: [{ rotate: '45deg' }],
          }}
        />
        <Ionicons name={iconName} size={Math.round(box * 0.44)} color={contrast} />
      </View>
    );
  } else if (design === 'sparkle') {
    // Parıldayan ikon: ışıklı ikon, arkasında nabız halkası, köşelerde pırıltılar.
    const spark = Math.max(3, Math.round(box * 0.22));
    node = (
      <View style={[{ width: box, height: box }, centered]}>
        <GlowPulse size={Math.round(box * 1.28)} color={color} secondary={secondary} />
        <Ionicons name={iconName} size={Math.round(box * 0.8)} color={tint} />
        <Twinkle size={spark} color={lighten(color, 0.45)} phase={0} style={{ top: 0, right: 0 }} />
        <Twinkle
          size={Math.max(2, Math.round(spark * 0.72))}
          color="#FFFFFF"
          phase={1}
          style={{ bottom: 0, left: 0 }}
        />
      </View>
    );
  } else if (design === 'sticker') {
    // Çıkartma: kalın beyaz çerçeve, degrade disk ve kayan ışık.
    const rim = Math.max(2, Math.round(box * 0.1));
    node = (
      <LinearGradient
        colors={[lighten(color, 0.2), color, secondary]}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          width: box,
          height: box,
          borderRadius: box / 2,
          borderWidth: rim,
          borderColor: '#FFFFFF',
          ...centered,
        }}
      >
        <Ionicons name={iconName} size={Math.round(glyphInBox * 0.78)} color={contrast} />
        {sweep ? <ShineSweep radius={box / 2} inset={rim} strength={0.5} /> : null}
      </LinearGradient>
    );
  } else {
    // 'plain', 'glow' ve bilinmeyen tasarımlar: sade ikon.
    node = (
      <Ionicons
        name={iconName}
        size={s.icon}
        color={tint}
        style={
          design === 'glow'
            ? { textShadowColor: withAlpha(color, 0.85), textShadowRadius: 5 }
            : undefined
        }
      />
    );
  }

  return node;
}

/**
 * Kalın çerçeveli, iddialı renkli unvan tasarımları. Bu şablonlar ortak bir
 * "ağır çerçeve" ölçüsü (yazı boyutuna göre 2-5 px kenar) kullanır; dar
 * listelerde bile okunur kalır, büyük boyutta kaliteli bir çerçeve gibi durur.
 */
const HEAVY_TITLE_DESIGNS = new Set([
  'heavy_royal',
  'heavy_comic',
  'heavy_pop',
  'heavy_tech',
  'heavy_blaze',
]);

function TitleBadge({ badge, size }: { badge: NameBadgeDef; size: NameBadgeSize }) {
  const { language } = useI18n();
  const s = SIZES[size];
  const label = resolveBadgeLabel(badge.label, language);
  if (!label) return null;

  const color = safeHex(badge.color) ?? DEFAULT_COLOR;
  const secondary = safeHex(badge.colorSecondary) ?? color;
  const design = badge.design;
  const custom = safeHex(badge.textColor);
  const heavy = HEAVY_TITLE_DESIGNS.has(design);
  const filled =
    design === 'pill' ||
    design === 'solid' ||
    design === 'gradient' ||
    design === 'shine' ||
    design === 'metal' ||
    design === 'holo' ||
    design === 'heavy_comic';
  const darkBacked =
    design === 'neon' ||
    design === 'neon_shine' ||
    design === 'aurora' ||
    design === 'gradient_border' ||
    design === 'prism' ||
    design === 'heavy_royal' ||
    design === 'heavy_tech' ||
    design === 'heavy_blaze';
  const glassy = design === 'glass' || design === 'gloss';
  const neon = design === 'neon' || design === 'neon_shine';
  // Kalın koyu zeminli / neon tasarımlarda yazıya renkli ışıltı uygulanır.
  const glowing = neon || design === 'heavy_tech' || design === 'heavy_blaze';
  const textColor =
    custom ??
    (glassy
      ? colors.text
      : neon
        ? color
        : design === 'heavy_pop'
          ? darken(color, 0.32)
          : darkBacked
            ? mixHex(color, '#FFFFFF', 0.55)
            : filled
              ? readableOn(color)
              : color);
  const iconName = titleIconName(badge);
  const sweep = size !== 'xs';
  const stops = iridescentStops(color, secondary);
  const rim = Math.max(1, Math.round(s.font * 0.14));
  // Ağır çerçeveli tasarımların ortak ölçüleri (yazı boyutuna göre büyür).
  const heavyRim = Math.max(2, Math.round(s.font * 0.2));
  const heavyPadV = Math.max(0, s.padV - 1);
  const heavyPadH = Math.max(3, s.padH - heavyRim + 2);
  const heavyShadow = Math.max(1, Math.round(s.font * 0.2));

  const content = (
    <>
      {iconName ? (
        <Ionicons
          name={iconName}
          size={Math.round(s.icon * 0.72)}
          color={textColor}
          style={{ flexShrink: 0 }}
        />
      ) : null}
      <AppText
        numberOfLines={1}
        ellipsizeMode="tail"
        adjustsFontSizeToFit
        minimumFontScale={0.78}
        color={textColor}
        style={{
          fontSize: s.font,
          fontWeight: heavy ? '900' : '800',
          letterSpacing: 0.2,
          lineHeight: s.font + 3,
          flexShrink: 1,
          minWidth: 0,
          textShadowColor: glowing ? withAlpha(color, design === 'heavy_blaze' ? 0.6 : 0.75) : undefined,
          textShadowRadius: glowing ? 6 : 0,
        }}
      >
        {label}
      </AppText>
    </>
  );

  // Daralan kapsül: yer daralınca önce metin kısalır (üç nokta), isim ezilmez.
  const base = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: s.gap,
    paddingVertical: s.padV,
    paddingHorizontal: s.padH,
    borderRadius: 999,
    flexShrink: 2,
    minWidth: 0,
    maxWidth: s.maxTitle,
  };
  // Yeni parıltılı tasarımların ortak ölçüleri.
  const glossHeight = Math.max(4, Math.round(s.font * 0.68 + s.padV));
  const topRounded = { borderTopLeftRadius: 999, borderTopRightRadius: 999 };

  if (design === 'gradient') {
    return (
      <LinearGradient
        colors={[color, secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={base}
      >
        {content}
      </LinearGradient>
    );
  }
  if (design === 'solid') {
    return <View style={[base, { borderRadius: 6, backgroundColor: color }]}>{content}</View>;
  }
  if (design === 'soft') {
    return (
      <View style={[base, { backgroundColor: withAlpha(color, 0.16) }]}>{content}</View>
    );
  }
  if (design === 'outline') {
    return <View style={[base, { borderWidth: 1.2, borderColor: color }]}>{content}</View>;
  }
  if (design === 'glass') {
    // Buzlu kapsül: saydam degrade zemin + ince renkli çerçeve.
    return (
      <LinearGradient
        colors={[withAlpha(color, 0.24), withAlpha(secondary, 0.12)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[base, { borderWidth: 1, borderColor: withAlpha(color, 0.42) }]}
      >
        {content}
      </LinearGradient>
    );
  }
  if (design === 'neon') {
    // Koyu zemin, parlayan renkli çerçeve ve ışıltılı yazı.
    return (
      <View
        style={[
          base,
          {
            backgroundColor: NEON_BG,
            borderWidth: 1.2,
            borderColor: color,
            shadowColor: color,
            shadowOpacity: 0.85,
            shadowRadius: 8,
            shadowOffset: { width: 0, height: 0 },
            elevation: 5,
          },
        ]}
      >
        {content}
      </View>
    );
  }
  if (design === 'underline') {
    return (
      <View
        style={[
          base,
          {
            paddingHorizontal: 0,
            borderRadius: 0,
            paddingBottom: Math.max(1, s.padV - 1),
            borderBottomWidth: 2,
            borderBottomColor: color,
          },
        ]}
      >
        {content}
      </View>
    );
  }
  if (design === 'plain') {
    return <View style={[base, { paddingHorizontal: 0, borderRadius: 0 }]}>{content}</View>;
  }
  if (design === 'shine') {
    // Parıltılı kapsül: degrade zemin, üstte cam parlaması, kayan beyaz ışık.
    return (
      <LinearGradient
        colors={[lighten(color, 0.18), color, secondary]}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[base, { borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }]}
      >
        <View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 1,
              right: 1,
              top: 1,
              height: glossHeight,
              backgroundColor: 'rgba(255,255,255,0.2)',
            },
            topRounded,
          ]}
        />
        {content}
        {sweep ? <ShineSweep radius={999} inset={1} strength={0.6} /> : null}
      </LinearGradient>
    );
  }
  if (design === 'gloss') {
    // Parlak cam kapsül: saydam degrade zemin, ince renkli çerçeve, cam parlaması.
    return (
      <LinearGradient
        colors={[withAlpha(color, 0.4), withAlpha(secondary, 0.14), withAlpha(color, 0.22)]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[base, { borderWidth: 1, borderColor: withAlpha(color, 0.55) }]}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: Math.max(2, Math.round(s.padH * 0.5)),
            right: Math.max(2, Math.round(s.padH * 0.5)),
            top: 1,
            height: Math.max(3, Math.round(glossHeight * 0.62)),
            borderRadius: 999,
            backgroundColor: 'rgba(255,255,255,0.26)',
          }}
        />
        {content}
        {sweep ? <ShineSweep radius={999} inset={1} strength={0.5} /> : null}
      </LinearGradient>
    );
  }
  if (design === 'metal') {
    // Krom kapsül: dikey metal bantları, açık kenar ve kayan ışık.
    return (
      <LinearGradient
        colors={[
          lighten(color, 0.58),
          color,
          darken(color, 0.38),
          lighten(color, 0.3),
          darken(color, 0.18),
        ]}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[base, { borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }]}
      >
        {content}
        {sweep ? <ShineSweep radius={999} inset={1} strength={0.7} /> : null}
      </LinearGradient>
    );
  }
  if (design === 'holo') {
    // Hologram kapsül: yatay gökkuşağı degrade, ince beyaz kenar, kayan ışık.
    return (
      <LinearGradient
        colors={stops}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={[base, { borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)' }]}
      >
        {content}
        {sweep ? <ShineSweep radius={999} inset={1} strength={0.65} /> : null}
      </LinearGradient>
    );
  }
  if (design === 'prism') {
    // Prizma çerçeve: gökkuşağı kenar, koyu saydam cam zemin, kayan ışık.
    return (
      <LinearGradient
        colors={stops}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[base, { borderWidth: 1, borderColor: 'rgba(255,255,255,0.45)' }]}
      >
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: withAlpha(NEON_BG, 0.55), borderRadius: 999 },
          ]}
        />
        {content}
        {sweep ? <ShineSweep radius={999} inset={1} strength={0.5} /> : null}
      </LinearGradient>
    );
  }
  if (design === 'aurora') {
    // Kuzey ışığı: koyu kapsül, gökkuşağı kenar, çevrede nabız gibi atan halka.
    return (
      <View style={{ flexShrink: 2, minWidth: 0, maxWidth: s.maxTitle }}>
        <TitleGlow color={color} secondary={secondary} radius={999} />
        <LinearGradient
          colors={stops}
          locations={[0, 0.25, 0.5, 0.75, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: 999, padding: rim, maxWidth: '100%' }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: s.gap,
              paddingVertical: s.padV,
              paddingHorizontal: s.padH,
              borderRadius: 999,
              backgroundColor: withAlpha(NEON_BG, 0.94),
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {content}
            {sweep ? <ShineSweep radius={999} strength={0.35} /> : null}
          </View>
        </LinearGradient>
      </View>
    );
  }
  if (design === 'gradient_border') {
    // Degrade çerçeve: renkli degrade kenar, koyu iç zemin.
    return (
      <LinearGradient
        colors={[color, secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 999, padding: rim, flexShrink: 2, minWidth: 0, maxWidth: s.maxTitle }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: s.gap,
            paddingVertical: s.padV,
            paddingHorizontal: Math.max(2, s.padH - rim),
            borderRadius: 999,
            backgroundColor: withAlpha(NEON_BG, 0.95),
            flexShrink: 1,
            minWidth: 0,
          }}
        >
          {content}
        </View>
      </LinearGradient>
    );
  }
  if (design === 'double') {
    // Çift çerçeve: dış ince çizgi + içte ikinci ince çerçeve.
    const inset = Math.max(1, Math.round(s.font * 0.1));
    return (
      <View
        style={[
          base,
          {
            borderWidth: 1.2,
            borderColor: color,
            paddingVertical: inset,
            paddingHorizontal: inset,
            gap: 0,
          },
        ]}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: s.gap,
            paddingVertical: s.padV,
            paddingHorizontal: Math.max(2, s.padH - inset),
            borderRadius: 999,
            borderWidth: 1,
            borderColor: withAlpha(color, 0.55),
            flexShrink: 1,
            minWidth: 0,
          }}
        >
          {content}
        </View>
      </View>
    );
  }
  if (design === 'halo') {
    // Işık halkası: saydam renkli kapsül ve çevrede nabız gibi atan halka.
    return (
      <View
        style={[base, { borderWidth: 1.4, borderColor: color, backgroundColor: withAlpha(color, 0.1) }]}
      >
        <TitleGlow color={color} secondary={secondary} radius={999} />
        {content}
      </View>
    );
  }
  if (design === 'neon_shine') {
    // Neon ışıltı: parlayan neon çerçeve, koyu zemin ve üzerinden geçen ışık.
    return (
      <View
        style={[
          base,
          {
            backgroundColor: NEON_BG,
            borderWidth: 1.4,
            borderColor: color,
            shadowColor: color,
            shadowOpacity: 0.9,
            shadowRadius: 9,
            shadowOffset: { width: 0, height: 0 },
            elevation: 6,
          },
        ]}
      >
        {content}
        {sweep ? <ShineSweep radius={999} inset={2} strength={0.45} /> : null}
      </View>
    );
  }
  if (design === 'heavy_royal') {
    // Kraliyet: kalın metalik degrade çerçeve, koyu iç plaka, yanlarda elmas.
    const radius = Math.max(5, Math.round(s.font * 0.55));
    const gem = Math.max(3, Math.round(s.font * 0.28));
    const gemStyle: ViewStyle = {
      width: gem,
      height: gem,
      borderRadius: Math.max(1, Math.round(gem * 0.2)),
      backgroundColor: secondary,
      transform: [{ rotate: '45deg' }],
      flexShrink: 0,
    };
    return (
      <LinearGradient
        colors={[
          lighten(color, 0.6),
          color,
          darken(color, 0.4),
          lighten(color, 0.3),
          darken(color, 0.15),
        ]}
        locations={[0, 0.25, 0.5, 0.75, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={{
          borderRadius: radius,
          padding: heavyRim,
          flexShrink: 2,
          minWidth: 0,
          maxWidth: s.maxTitle,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: s.gap,
            paddingVertical: heavyPadV,
            paddingHorizontal: heavyPadH,
            borderRadius: Math.max(2, radius - heavyRim),
            backgroundColor: darken(color, 0.86),
            borderWidth: 1,
            borderColor: withAlpha(color, 0.55),
            flexShrink: 1,
            minWidth: 0,
          }}
        >
          {size !== 'xs' ? <View pointerEvents="none" style={gemStyle} /> : null}
          {content}
          {size !== 'xs' ? <View pointerEvents="none" style={gemStyle} /> : null}
        </View>
      </LinearGradient>
    );
  }
  if (design === 'heavy_comic') {
    // Çizgi roman: kalın mürekkep çerçeve, parlak plaka ve sert gölge bloğu.
    const ink = Math.max(1.5, s.font * 0.16);
    const radius = Math.max(4, Math.round(s.font * 0.38));
    return (
      <View
        style={{
          flexShrink: 2,
          minWidth: 0,
          maxWidth: s.maxTitle,
          paddingRight: heavyShadow,
          paddingBottom: heavyShadow,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: heavyShadow,
            top: heavyShadow,
            right: 0,
            bottom: 0,
            borderRadius: radius,
            backgroundColor: secondary,
          }}
        />
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: s.gap,
            paddingVertical: heavyPadV,
            paddingHorizontal: heavyPadH,
            borderRadius: radius,
            backgroundColor: color,
            borderWidth: ink,
            borderColor: '#0B0B0F',
            flexShrink: 1,
            minWidth: 0,
          }}
        >
          {content}
        </View>
      </View>
    );
  }
  if (design === 'heavy_pop') {
    // Şeker: kalın renkli çerçeve, pastel iç plaka ve iki yanda şeker noktaları.
    const dot = Math.max(3, Math.round(s.font * 0.3));
    const dotStyle: ViewStyle = {
      width: dot,
      height: dot,
      borderRadius: dot / 2,
      backgroundColor: color,
      flexShrink: 0,
    };
    return (
      <View
        style={[
          base,
          {
            borderWidth: heavyRim,
            borderColor: color,
            backgroundColor: mixHex(color, '#FFFFFF', 0.84),
            paddingVertical: heavyPadV,
            paddingHorizontal: heavyPadH,
          },
        ]}
      >
        {size !== 'xs' ? <View pointerEvents="none" style={dotStyle} /> : null}
        {content}
        {size !== 'xs' ? <View pointerEvents="none" style={dotStyle} /> : null}
      </View>
    );
  }
  if (design === 'heavy_tech') {
    // Kod: degrade kalın çerçeve, koyu ekran plakası, köşe ayraçları ve ışıltı.
    const radius = Math.max(3, Math.round(s.font * 0.3));
    const innerRadius = Math.max(2, radius - heavyRim);
    const bracket = Math.max(4, Math.round(s.font * 0.42));
    const line = Math.max(1, Math.round(s.font * 0.12));
    const corner = (edge: 'tl' | 'tr' | 'bl' | 'br'): ViewStyle => ({
      position: 'absolute',
      width: bracket,
      height: bracket,
      borderColor: color,
      ...(edge === 'tl'
        ? { top: 2, left: 2, borderTopWidth: line, borderLeftWidth: line, borderTopLeftRadius: 2 }
        : edge === 'tr'
          ? { top: 2, right: 2, borderTopWidth: line, borderRightWidth: line, borderTopRightRadius: 2 }
          : edge === 'bl'
            ? { bottom: 2, left: 2, borderBottomWidth: line, borderLeftWidth: line, borderBottomLeftRadius: 2 }
            : { bottom: 2, right: 2, borderBottomWidth: line, borderRightWidth: line, borderBottomRightRadius: 2 }),
    });
    return (
      <LinearGradient
        colors={[color, secondary]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: radius,
          padding: heavyRim,
          flexShrink: 2,
          minWidth: 0,
          maxWidth: s.maxTitle,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: s.gap,
            paddingVertical: heavyPadV,
            paddingHorizontal: heavyPadH,
            borderRadius: innerRadius,
            backgroundColor: darken(color, 0.86),
            flexShrink: 1,
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          {content}
          {size !== 'xs' ? (
            <>
              <View pointerEvents="none" style={corner('tl')} />
              <View pointerEvents="none" style={corner('tr')} />
              <View pointerEvents="none" style={corner('bl')} />
              <View pointerEvents="none" style={corner('br')} />
            </>
          ) : null}
          {sweep ? <ShineSweep radius={innerRadius} strength={0.35} /> : null}
        </View>
      </LinearGradient>
    );
  }
  if (design === 'heavy_blaze') {
    // Alev: kalın hareketli degrade çerçeve, koyu plaka ve nabız gibi atan ışık.
    const radius = Math.max(6, Math.round(s.font * 0.62));
    const blazeRim = Math.max(2, Math.round(s.font * 0.24));
    const innerRadius = Math.max(3, radius - blazeRim);
    return (
      <View style={{ flexShrink: 2, minWidth: 0, maxWidth: s.maxTitle }}>
        <TitleGlow color={color} secondary={secondary} radius={radius} />
        <LinearGradient
          colors={[lighten(color, 0.25), color, secondary, lighten(secondary, 0.25)]}
          locations={[0, 0.35, 0.68, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: radius, padding: blazeRim, maxWidth: '100%' }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: s.gap,
              paddingVertical: heavyPadV,
              paddingHorizontal: heavyPadH,
              borderRadius: innerRadius,
              backgroundColor: mixHex(color, '#000000', 0.74),
              flexShrink: 1,
              minWidth: 0,
            }}
          >
            {content}
            {sweep ? <ShineSweep radius={innerRadius} strength={0.45} /> : null}
          </View>
        </LinearGradient>
      </View>
    );
  }
  // 'pill', bilinmeyen tasarımlar: dolu kapsül.
  return <View style={[base, { backgroundColor: color }]}>{content}</View>;
}

export function NameBadgeView({
  badge,
  size = 'sm',
  pressable = true,
}: {
  badge: NameBadgeDef;
  size?: NameBadgeSize;
  /** false: dokunma ve bilgi kartı kapalı (bilgi kartının kendi önizlemesi gibi). */
  pressable?: boolean;
}) {
  const { t, language } = useI18n();
  const info = useBadgeInfoOptional();
  const reduceMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(reduceMotion ? 1 : 0.72));
  const [pressScale] = useState(() => new Animated.Value(1));

  // Belirme: hafif büyüyerek ve süzülerek gelir.
  useEffect(() => {
    if (reduceMotion) return;
    const animation = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 160,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(scale, {
        toValue: 1,
        damping: 18,
        stiffness: 380,
        mass: 0.5,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [opacity, reduceMotion, scale]);

  // Hızlı dokunuş: geri çağrı (şişme) kısa sürede ve zıplamadan oturur.
  const handlePressIn = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: 0.86,
      damping: 24,
      stiffness: 520,
      mass: 0.5,
      useNativeDriver: true,
    }).start();
  }, [pressScale, reduceMotion]);

  const handlePressOut = useCallback(() => {
    if (reduceMotion) return;
    Animated.spring(pressScale, {
      toValue: 1,
      damping: 22,
      stiffness: 420,
      mass: 0.5,
      useNativeDriver: true,
    }).start();
  }, [pressScale, reduceMotion]);

  const handlePress = useCallback(() => {
    info?.openBadgeInfo(badge);
  }, [badge, info]);

  const isTitle = badge.kind === 'title';
  const label = resolveBadgeLabel(badge.label, language);
  if (isTitle && !label) return null;

  // Unvanlar daralabilir (isimden daha istekli: flexShrink 2), tikler asla ezilmez.
  const shrinkStyle = isTitle ? { flexShrink: 2, minWidth: 0 } : { flexShrink: 0 };
  const a11yLabel = label || t(isTitle ? 'nameBadge.infoKindTitle' : 'nameBadge.infoKindTick');
  const canPress = pressable && Boolean(info);

  const visual = (
    <Animated.View style={[{ opacity, transform: [{ scale }] }, shrinkStyle]}>
      <Animated.View style={[{ transform: [{ scale: pressScale }] }, shrinkStyle]}>
        {isTitle ? <TitleBadge badge={badge} size={size} /> : <TickBadge badge={badge} size={size} />}
      </Animated.View>
    </Animated.View>
  );

  if (!canPress) {
    return (
      <View
        style={shrinkStyle}
        accessible={Boolean(label)}
        accessibilityRole={label ? 'image' : undefined}
        accessibilityLabel={label || undefined}
        accessibilityElementsHidden={!label}
        importantForAccessibility={label ? 'auto' : 'no'}
      >
        {visual}
      </View>
    );
  }

  return (
    <Pressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={4}
      style={shrinkStyle}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityHint={t('nameBadge.infoHint')}
    >
      {visual}
    </Pressable>
  );
}
