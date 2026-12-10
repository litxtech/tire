import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { GeoPoint } from '../types';
import { MapboxView } from './MapboxView';

interface LocationViewModalProps {
  visible: boolean;
  point: GeoPoint | null;
  label: string | null;
  onClose: () => void;
}

export function LocationViewModal({ visible, point, label, onClose }: LocationViewModalProps) {
  const { t } = useI18n();
  if (!visible || !point) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.md,
          }}
        >
          <View style={{ flex: 1 }}>
            <AppText variant="title" numberOfLines={1}>
              {label || t('maps.sharedLocation')}
            </AppText>
            <AppText variant="small" color={colors.muted}>
              {point.latitude.toFixed(4)}, {point.longitude.toFixed(4)}
            </AppText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={10}
            onPress={onClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
        </View>
        <MapboxView
          initialCenter={point}
          initialZoom={14}
          markers={[{ id: 'location', point, title: label || '•' }]}
          style={{ borderRadius: 0 }}
        />
      </SafeAreaView>
    </Modal>
  );
}
