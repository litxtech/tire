import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

/**
 * Bildirim görselinin tam ekran görüntüleyicisi. Görsele veya arka plana
 * dokunmak ya da sağ üstteki kapat düğmesi pencereyi kapatır.
 */
export function ImageLightbox({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={Boolean(uri)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={{ flex: 1 }}
        >
          {uri ? (
            <Image
              source={{ uri }}
              style={{ flex: 1, width: '100%' }}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={150}
            />
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={12}
          onPress={onClose}
          style={{
            position: 'absolute',
            top: insets.top + spacing.md,
            right: spacing.lg,
            width: 40,
            height: 40,
            borderRadius: radius.full,
            backgroundColor: 'rgba(255,255,255,0.18)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="close" size={22} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}
