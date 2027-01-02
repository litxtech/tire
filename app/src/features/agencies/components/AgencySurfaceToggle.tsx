import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { AppText } from '@/components/ui/AppText';
import { colors, radius } from '@/constants/theme';
import { useFeature } from '@/features/featureControls';
import {
  loadLiveDirectory,
  markLiveDirectorySeen,
  subscribeLiveDirectory,
  useLiveDirectory,
} from '@/features/lives/liveStore';
import { markNewMembersSeen, useNewMembersFeed } from '@/features/discover/newMembers';
import { useI18n } from '@/i18n';
import { useEffect, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  getDiscoverSurface,
  setDiscoverSurface,
  subscribeDiscoverSurface,
  type DiscoverSurface,
} from '@/features/agencies/surface';

type IconName = ComponentProps<typeof Ionicons>['name'];

/**
 * Yüzey durumu modülde tutulur (discover/viewMode.ts gibi); böylece Keşfet
 * ekranı yeniden kurulsa bile seçilen sekme korunur.
 */
export function useDiscoverSurface(): DiscoverSurface {
  return useSyncExternalStore(
    subscribeDiscoverSurface,
    getDiscoverSurface,
    getDiscoverSurface
  );
}

interface AgencySurfaceToggleProps {
  /** Yüzey değişince ekranın yapması gerekenleri (örn. aramayı sıfırlamak). */
  onSurfaceChange?: (surface: DiscoverSurface) => void;
  /** Aynı yatay rayın sağına eklenen kısayollar (Zenginler, Dünya saati, Hediyeler). */
  trailing?: ReactNode;
  /** Ajans yüzeyi kapalıyken yalnızca ray ve kısayollar çizilir. */
  showToggle?: boolean;
}

type SurfaceOption = {
  key: DiscoverSurface;
  icon: IconName;
  /** Aktif hapın tatlı gradyanı; mürekkep okunur kalacak şekilde seçildi. */
  gradient: readonly [string, string];
  ink: string;
  /** Pasif hapın yumuşak renkli zemini ve ince çerçevesi. */
  soft: string;
  line: string;
  tint: string;
};

const OPTIONS: SurfaceOption[] = [
  {
    key: 'people',
    icon: 'flame-outline',
    gradient: ['#FF8FC2', '#EC4899'],
    ink: '#FFFFFF',
    soft: 'rgba(236,72,153,0.12)',
    line: 'rgba(236,72,153,0.34)',
    tint: '#EC4899',
  },
  {
    key: 'agencies',
    icon: 'business-outline',
    gradient: ['#B9A4FF', '#7C5CF5'],
    ink: '#FFFFFF',
    soft: 'rgba(124,92,245,0.12)',
    line: 'rgba(124,92,245,0.34)',
    tint: '#7C5CF5',
  },
  {
    key: 'new',
    icon: 'sparkles-outline',
    gradient: ['#FFD37A', '#FF9F1C'],
    ink: '#412200',
    soft: 'rgba(255,159,28,0.14)',
    line: 'rgba(255,159,28,0.4)',
    tint: '#E2830A',
  },
  {
    key: 'live',
    icon: 'radio-outline',
    gradient: ['#FF9AA8', '#E11D48'],
    ink: '#FFFFFF',
    soft: 'rgba(225,29,72,0.12)',
    line: 'rgba(225,29,72,0.34)',
    tint: '#E11D48',
  },
];

/**
 * Keşfet rayı: Kişiler / Ajanslar / Yeni / Canlı Yayınlar ve yanlarında
 * Zenginler, Dünya saati, Hediyeler kısayolları tek yatay kaydırmada durur.
 * Sekmeler yumuşak renkli pasif haplar, aktif olan tatlı bir gradyanla dolar;
 * satır büyümez, yalnızca renklenir.
 */
export function AgencySurfaceToggle({
  onSurfaceChange,
  trailing,
  showToggle = true,
}: AgencySurfaceToggleProps) {
  const { t } = useI18n();
  const surface = useDiscoverSurface();
  // Ray Keşfet başlığında yaşar; sekme odakta değilken yoklama ve realtime
  // aboneliği durur, başka sekmede boşuna istek atılmaz.
  const focused = useIsFocused();
  const newTabOn = useFeature('discover.new_tab');
  const newState = useNewMembersFeed(focused && newTabOn);
  const directoryOn = useFeature('live.directory');
  const options = OPTIONS.filter((option) => (option.key === 'new' ? newTabOn : true));
  const { items: liveItems, unseen: liveUnseen } = useLiveDirectory();

  useEffect(() => {
    if (!directoryOn || !focused) return undefined;
    void loadLiveDirectory();
    return subscribeLiveDirectory();
  }, [directoryOn, focused]);

  const liveCount = directoryOn
    ? liveItems.filter((room) => room.status === 'live' && !room.isHost).length
    : 0;
  const todayCount = newState.todayCount;
  const newUnseen = newState.unseen;

  // Rozet toplam sayıyı değil, son ziyaretten beri gelen yeni veriyi gösterir.
  const alertOf = (key: DiscoverSurface): number => {
    if (key === 'new') return newUnseen;
    if (key === 'live') return liveUnseen;
    return 0;
  };

  const labelOf = (key: DiscoverSurface): string => {
    if (key === 'new' && newUnseen > 0) {
      return t('discover.new.badgeA11y', { count: todayCount });
    }
    if (key === 'live' && liveUnseen > 0) {
      return t('discover.live.alert', { delta: liveUnseen, count: liveCount });
    }
    return t(`discover.surface.${key}`);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      alwaysBounceVertical={false}
      contentInsetAdjustmentBehavior="never"
      style={styles.scroll}
      contentContainerStyle={styles.scrollContent}
    >
      {showToggle ? (
        <View style={styles.track} accessibilityRole="tablist">
          {options.map((option) => {
            const active = surface === option.key;
            const badge = alertOf(option.key);
            const label = t(`discover.surface.${option.key}`);
            return (
              <Pressable
                key={option.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={labelOf(option.key)}
                onPress={() => {
                  // Yüzeye gitmek uyarıyı susturur: rozet tıklama anında söner,
                  // yeni veri gelince yeniden yanar.
                  if (option.key === 'new') markNewMembersSeen();
                  else if (option.key === 'live') markLiveDirectorySeen();
                  if (surface === option.key) return;
                  setDiscoverSurface(option.key);
                  onSurfaceChange?.(option.key);
                }}
                style={({ pressed }) => [
                  styles.segment,
                  active
                    ? { backgroundColor: 'transparent', borderColor: 'rgba(255,255,255,0.42)' }
                    : { backgroundColor: option.soft, borderColor: option.line },
                  pressed ? { opacity: 0.86 } : null,
                ]}
              >
                {active ? (
                  <LinearGradient
                    colors={[option.gradient[0], option.gradient[1]]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={StyleSheet.absoluteFill}
                    pointerEvents="none"
                  />
                ) : null}
                <Ionicons
                  name={option.icon}
                  size={12}
                  color={active ? option.ink : option.tint}
                />
                <AppText
                  variant="small"
                  numberOfLines={1}
                  style={[
                    styles.label,
                    active ? { color: option.ink, fontWeight: '800' } : { color: colors.text },
                  ]}
                >
                  {label}
                </AppText>
                {badge > 0 ? (
                  <View
                    style={[
                      styles.badge,
                      { backgroundColor: active ? '#FFFFFF' : '#F43F5E' },
                    ]}
                  >
                    <AppText
                      color={active ? option.tint : '#FFFFFF'}
                      style={styles.badgeText}
                      numberOfLines={1}
                    >
                      {badge > 99 ? '99+' : badge}
                    </AppText>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {trailing ?? null}
    </ScrollView>
  );
}

/** Yatay rayın hem çerçeve hem içerik kutusu yüksekliği. */
const TOGGLE_HEIGHT = 34;

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 0,
    // Android'de yatay ScrollView kolon içinde yüksekliğini içerikten
    // alamıyor; sabit yükseklik rayın her platformda görünmesini sağlar.
    height: TOGGLE_HEIGHT,
    maxWidth: '100%',
  },
  // iOS'ta (Fabric) yatay ScrollView'ın içerik kutusu çerçevesinden birkaç dp
  // yüksek ölçülürse görünüm düşeyde kaydırılabilir hâle geliyor; parmağın
  // düşey hareketi hapları yukarı itiyor, içerik çerçevenin üst kenarında düz
  // kesilip orada takılı kalıyor. Çerçeve ve içerik kutusu aynı sabit
  // yükseklikte olunca düşey kaydırma aralığı sıfırdır (bkz. StoryTray).
  scrollContent: {
    height: TOGGLE_HEIGHT,
    alignItems: 'center',
    gap: 6,
    paddingRight: 2,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  segment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3.5,
    paddingHorizontal: 9.5,
    paddingVertical: 5.5,
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  label: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
  },
  badge: {
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '800',
  },
});
