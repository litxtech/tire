import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, type ComponentProps } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { colors } from '@/constants/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Sigo Yayıncılar sohbet zemini: Telegram duvar kâğıdı gibi tema renklerinde
 * belirgin geçişli zemin üzerine serpiştirilmiş sohbet ikonları. Mesajlar bu
 * zeminin üstünde yüzer; boş sohbet alanı düz beyaz kalmak yerine sohbet
 * dokusu kazanır.
 *
 * Renk geçişi (pembe accentSoft → surface → background → accentSoft) ve ikon
 * opaklığı (0.10–0.17) arka planın açıkça fark edilmesi için güçlendirildi;
 * balonlar zeminin üzerinde yükselir. Yerleşim deterministik hesaplanır
 * (rastgelelik yok): aynı ekran ölçüsünde her karede aynı desen çizilir.
 * Dokunma olaylarını engellemez (`pointerEvents="none"`).
 */
const DOODLES: readonly IconName[] = [
  'chatbubble-ellipses-outline',
  'heart-outline',
  'star-outline',
  'paper-plane-outline',
  'videocam-outline',
  'call-outline',
  'gift-outline',
  'camera-outline',
  'musical-notes-outline',
  'happy-outline',
  'wallet-outline',
  'megaphone-outline',
];

const CELL_W = 112;
const CELL_H = 104;

export function PublisherWallpaper() {
  const { width, height } = useWindowDimensions();
  const items = useMemo(() => {
    const cols = Math.ceil(width / CELL_W) + 1;
    const rows = Math.ceil(height / CELL_H) + 1;
    const list: {
      key: string;
      name: IconName;
      left: number;
      top: number;
      rotate: string;
      size: number;
      opacity: number;
      tint: string;
    }[] = [];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const index = row * cols + col;
        list.push({
          key: `${row}-${col}`,
          name: DOODLES[index % DOODLES.length],
          left: col * CELL_W + (row % 2 === 0 ? 10 : 50),
          top: row * CELL_H + (col % 2 === 0 ? 6 : 44),
          rotate: `${((index * 37) % 54) - 27}deg`,
          size: 32 + ((index * 13) % 3) * 6,
          opacity: 0.055 + ((index * 7) % 3) * 0.022,
          tint: index % 4 === 0 ? colors.coin : colors.accent,
        });
      }
    }
    return list;
  }, [width, height]);

  return (
    <View
      pointerEvents="none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}
    >
      <LinearGradient
        colors={[colors.accentSoft, colors.surface, colors.background, colors.accentSoft]}
        locations={[0, 0.32, 0.72, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ flex: 1, opacity: 0.72 }}
      />
      {items.map((item) => (
        <View
          key={item.key}
          style={{
            position: 'absolute',
            left: item.left,
            top: item.top,
            transform: [{ rotate: item.rotate }],
            opacity: item.opacity,
          }}
        >
          <Ionicons name={item.name} size={item.size} color={item.tint} />
        </View>
      ))}
    </View>
  );
}
