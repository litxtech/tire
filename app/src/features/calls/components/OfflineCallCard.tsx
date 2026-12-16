import { Ionicons } from '@expo/vector-icons';
import { usePathname } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { useCall } from '../CallContext';

/**
 * Çevrimdışı kullanıcı arandığında gösterilen küçük bilgilendirme kartı.
 * Arayanı büyük çağrı ekranına kilitlemez; kullanıcı "Tamam" ile kapatır.
 * Aranan bildirime dokunup çağrıyı kabul ederse Realtime çağrı ekranını açar.
 */
export function OfflineCallCard() {
  const { t, isRTL } = useI18n();
  const { offlineNotice, dismissOfflineNotice } = useCall();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();

  if (!offlineNotice || pathname.startsWith('/call/')) return null;

  const pending = offlineNotice.notified === null && !offlineNotice.expired;
  const failed = offlineNotice.notified === false;
  const bodyKey = offlineNotice.expired
    ? failed
      ? 'calls.offline.failed'
      : 'calls.offline.missed'
    : pending
      ? 'calls.offline.sending'
      : failed
        ? 'calls.offline.failed'
        : 'calls.offline.sent';

  const tone = offlineNotice.expired
    ? colors.warning
    : failed
      ? colors.danger
      : colors.accent;
  const toneSoft = offlineNotice.expired
    ? colors.warningSoft
    : failed
      ? colors.dangerSoft
      : colors.accentSoft;
  const iconName: keyof typeof Ionicons.glyphMap = offlineNotice.expired
    ? 'time-outline'
    : failed
      ? 'notifications-off-outline'
      : 'notifications-outline';

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.host,
        { paddingBottom: Math.max(insets.bottom, 12) + 12, direction: isRTL ? 'rtl' : 'ltr' },
      ]}
    >
      <View style={styles.card} accessibilityLiveRegion="polite">
        <View style={styles.topRow}>
          <View style={[styles.iconWrap, { backgroundColor: toneSoft }]}>
            <Ionicons name={iconName} size={19} color={tone} />
          </View>
          <View style={styles.copy}>
            <AppText variant="heading" style={styles.title} numberOfLines={2}>
              {t('calls.offline.title')}
            </AppText>
            <View style={styles.bodyRow}>
              {pending ? (
                <ActivityIndicator size="small" color={colors.accent} style={styles.spinner} />
              ) : null}
              <AppText variant="caption" color={colors.textSecondary} style={styles.body}>
                {t(bodyKey)}
              </AppText>
            </View>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={dismissOfflineNotice}
          style={({ pressed }) => [styles.okButton, pressed ? { opacity: 0.85 } : null]}
        >
          <AppText variant="caption" color={colors.onPrimary} style={styles.okLabel}>
            {t('calls.offline.ok')}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  host: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingHorizontal: spacing.md,
    zIndex: 950,
    elevation: 26,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    padding: spacing.md + 2,
    shadowColor: '#000000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontSize: 15,
    lineHeight: 20,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  spinner: {
    marginTop: 1,
  },
  body: {
    flex: 1,
    lineHeight: 18,
  },
  okButton: {
    alignSelf: 'flex-end',
    marginTop: spacing.sm + 2,
    height: 34,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg + 2,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  okLabel: {
    fontWeight: '700',
  },
}));
