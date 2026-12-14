import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { useI18n } from '@/i18n';
import { STAR_GOLD } from './api';

export function StarRailAction({
  average,
  ratedByMe,
  onPress,
}: {
  average: number | null;
  ratedByMe: boolean;
  onPress: () => void;
}) {
  const { t, formatNumber } = useI18n();
  const label =
    average === null
      ? t('star.railRate')
      : formatNumber(average, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('star.title')} · ${label}`}
      onPress={onPress}
      style={styles.action}
    >
      <View>
        <Ionicons name={ratedByMe ? 'star' : 'star-outline'} size={28} color={STAR_GOLD} />
        {ratedByMe ? <View style={styles.dot} /> : null}
      </View>
      <AppText variant="small" style={styles.label}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  action: {
    alignItems: 'center',
    gap: 3,
  },
  label: {
    color: '#FFFFFF',
    fontSize: 11,
  },
  dot: {
    position: 'absolute',
    end: -1,
    top: -1,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: STAR_GOLD,
  },
});
