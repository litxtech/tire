import { Image } from 'expo-image';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { APP_STORE_URL, PLAY_STORE_URL } from '@/config/links';
import { useI18n } from '@/i18n';

/**
 * Hikâye mağaza çıkartması: App Store ve Google Play rozetleri tek satırda.
 * Rozetlerin kendi en-boy oranları korunur; satırın toplam genişliği katmanın
 * `s` ölçeğinden gelir, iki parmakla büyütüp küçültmek bu genişliği değiştirir.
 *
 * İzleyicide her rozet kendi mağazasını sistem üzerinden açar; düzenleyicide
 * `onOpen` verilmez, rozetler yalnızca görüntüdür ve dokunuşu katman elçisi
 * yönetir (sürükleme / iki parmak).
 */

const APP_STORE_BADGE = require('../../../../assets/stories/app-store-badge.png');
const PLAY_STORE_BADGE = require('../../../../assets/stories/google-play-badge.png');

// Rozet dosyalarının doğal oranları: 287x96 ve 322x96.
const APP_STORE_RATIO = 96 / 287;
const PLAY_STORE_RATIO = 96 / 322;
/** İki rozet arasındaki boşluk, satır genişliğinin oranı. */
const GAP_RATIO = 0.05;

export interface StoryStoreStickerProps {
  /** Rozet satırının toplam genişliği (piksel). */
  width: number;
  /** İzleyicide mağaza bağlantısını açar; düzenleyicide verilmez. */
  onOpen?: (url: string) => void;
  style?: StyleProp<ViewStyle>;
}

export function StoryStoreSticker({ width, onOpen, style }: StoryStoreStickerProps) {
  const { t } = useI18n();
  const safeWidth = Math.max(32, width);
  const gap = Math.max(2, Math.round(safeWidth * GAP_RATIO));
  const badgesWidth = Math.max(1, safeWidth - gap);
  // İki rozet aynı yükseklikte: h/ratio1 + h/ratio2 = kullanılabilir genişlik.
  const height = Math.max(1, badgesWidth / (1 / APP_STORE_RATIO + 1 / PLAY_STORE_RATIO));
  const appWidth = height / APP_STORE_RATIO;
  const playWidth = height / PLAY_STORE_RATIO;

  if (!onOpen) {
    return (
      <View style={[{ flexDirection: 'row', alignItems: 'center', gap, width: safeWidth }, style]}>
        <Image source={APP_STORE_BADGE} style={{ width: appWidth, height }} contentFit="contain" />
        <Image source={PLAY_STORE_BADGE} style={{ width: playWidth, height }} contentFit="contain" />
      </View>
    );
  }

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap, width: safeWidth }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('story.player.getAppStore')}
        onPress={() => onOpen(APP_STORE_URL)}
        hitSlop={6}
        style={({ pressed }) => (pressed ? { opacity: 0.82 } : null)}
      >
        <Image source={APP_STORE_BADGE} style={{ width: appWidth, height }} contentFit="contain" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('story.player.getGooglePlay')}
        onPress={() => onOpen(PLAY_STORE_URL)}
        hitSlop={6}
        style={({ pressed }) => (pressed ? { opacity: 0.82 } : null)}
      >
        <Image source={PLAY_STORE_BADGE} style={{ width: playWidth, height }} contentFit="contain" />
      </Pressable>
    </View>
  );
}
