import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Hikâye "Ara" düğmesi: sıcak degrade kapsül, arama simgesi, "Ara" yazısı ve
 * hikâye sahibinin profilindeki dakika başı coin. Ücret düğmeye elle
 * yazılmaz; aramada da aynı profil değeri geçerlidir. Genişlik medya kutusuna
 * oranla ölçeklenir; yükseklik, yazı ve simge boyutu genişlikten türetildiği
 * için iki parmakla büyütüp küçültmek tüm düğmeyi orantılı biçimde ölçekler.
 *
 * İzleyicide `onCall` verilir ve dokunuş hikâye sahibini arar; düzenleyicide
 * `onCall` verilmez, düğme yalnızca görüntüdür ve dokunuşu katman elçisi
 * yönetir (sürükleme / iki parmak).
 */
export interface StoryCallStickerProps {
  /** Düğmenin toplam genişliği (piksel). */
  width: number;
  /** Hikâye sahibinin profilindeki dakika başı coin; yüklenene kadar null. */
  pricePerMinute: number | null;
  onCall?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function StoryCallSticker({
  width,
  pricePerMinute,
  onCall,
  style,
}: StoryCallStickerProps) {
  const { t, formatNumber } = useI18n();
  const safeWidth = Math.max(76, width);
  const height = Math.max(36, Math.round(safeWidth * 0.22));
  const fontSize = Math.max(11, Math.round(height * 0.38));
  const iconBox = Math.max(22, Math.round(height * 0.6));
  const iconSize = Math.max(11, Math.round(iconBox * 0.5));
  const gap = Math.max(3, Math.round(height * 0.12));
  const padLeft = Math.max(4, Math.round(height * 0.12));
  const padRight = Math.max(8, Math.round(height * 0.24));
  const priceLabel =
    typeof pricePerMinute === 'number' && pricePerMinute > 0
      ? t('discover.pricePerMinute', { price: formatNumber(pricePerMinute) })
      : null;

  const body = (
    <View
      style={[
        {
          width: safeWidth,
          borderRadius: radius.full,
          shadowColor: '#000000',
          shadowOpacity: 0.32,
          shadowRadius: 9,
          shadowOffset: { width: 0, height: 3 },
          elevation: 6,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={['#FF3D7F', '#FF7A45', '#FFA53D']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          height,
          borderRadius: radius.full,
          flexDirection: 'row',
          alignItems: 'center',
          paddingLeft: padLeft,
          paddingRight: padRight,
          gap,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: 'rgba(255,255,255,0.5)',
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            width: iconBox,
            height: iconBox,
            borderRadius: iconBox / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.24)',
          }}
        >
          <Ionicons name="call" size={iconSize} color="#FFFFFF" />
        </View>
        <AppText
          numberOfLines={1}
          style={{
            color: '#FFFFFF',
            fontSize,
            fontWeight: '800',
            letterSpacing: 0.2,
            textShadowColor: 'rgba(0,0,0,0.18)',
            textShadowRadius: 2,
            textShadowOffset: { width: 0, height: 1 },
          }}
        >
          {t('story.player.call')}
        </AppText>
        {priceLabel ? (
          <>
            <View
              style={{
                width: 1,
                height: Math.round(height * 0.42),
                backgroundColor: 'rgba(255,255,255,0.45)',
              }}
            />
            <AppText
              numberOfLines={1}
              style={{
                flexShrink: 1,
                color: '#FFFFFF',
                fontSize: Math.max(10, Math.round(fontSize * 0.84)),
                fontWeight: '700',
                opacity: 0.96,
              }}
            >
              {priceLabel}
            </AppText>
          </>
        ) : null}
      </LinearGradient>
    </View>
  );

  if (!onCall) return body;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        priceLabel ? `${t('story.player.call')} · ${priceLabel}` : t('story.player.call')
      }
      onPress={onCall}
      hitSlop={6}
      style={({ pressed }) => (pressed ? { opacity: 0.84, transform: [{ scale: 0.98 }] } : null)}
    >
      {body}
    </Pressable>
  );
}
