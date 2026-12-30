import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n, type TranslationKey } from '@/i18n';
import { AGENCY, colors, radius, spacing } from './palette';
import { AppText } from './text';

/**
 * Portalın alt gezinme çubuğu. Ekran görüntüsündeki beş durak: Genel Bakış,
 * Performans, ortada kabaran Davet Et, Ekip, Cüzdan.
 *
 * Portal bir Stack olduğu için çubuk gerçek bir Tabs yerine geçmez: hedef
 * ekran `router.replace` ile değişir, yığın derinliği birikmez ve geri işareti
 * her zaman ajans merkezine döner. Mevcut `agencyId` parametresi taşınır.
 */
export type AgencyTabKey = 'overview' | 'performance' | 'invite' | 'team' | 'wallet';

interface TabSpec {
  key: AgencyTabKey;
  route: '/agency/dashboard' | '/agency/performance' | '/agency/codes' | '/agency/team' | '/agency/wallet';
  labelKey: TranslationKey;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
  center?: boolean;
}

const TABS: TabSpec[] = [
  { key: 'overview', route: '/agency/dashboard', labelKey: 'agency.tabs.overview', icon: 'home-outline', activeIcon: 'home' },
  { key: 'performance', route: '/agency/performance', labelKey: 'agency.dashboard.performance', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { key: 'invite', route: '/agency/codes', labelKey: 'agency.tabs.invite', icon: 'add', activeIcon: 'add', center: true },
  { key: 'team', route: '/agency/team', labelKey: 'agency.dashboard.team', icon: 'people-outline', activeIcon: 'people' },
  { key: 'wallet', route: '/agency/wallet', labelKey: 'agency.tabs.wallet', icon: 'wallet-outline', activeIcon: 'wallet' },
];

const BAR_HEIGHT = 62;
const KNOB = 46;

/** Çubuğun içeriden ittiği boşluk: kabartılı orta düğme de hesaba katılır. */
export const AGENCY_TAB_RESERVE = BAR_HEIGHT + KNOB / 2 + spacing.md;

export function AgencyTabBar({ active }: { active: AgencyTabKey }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, isRTL } = useI18n();
  const params = useLocalSearchParams<{ agencyId?: string }>();
  const agencyId = typeof params.agencyId === 'string' ? params.agencyId : undefined;

  const go = (route: TabSpec['route']) => {
    if (route === `/agency/${active === 'overview' ? 'dashboard' : active}`) return;
    router.replace(agencyId ? { pathname: route, params: { agencyId } } : route);
  };

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        paddingBottom: Math.max(insets.bottom, spacing.sm),
        backgroundColor: AGENCY.barBg,
        borderTopWidth: 1,
        borderTopColor: AGENCY.barBorder,
        direction: isRTL ? 'rtl' : 'ltr',
      }}
    >
      <View style={{ height: BAR_HEIGHT, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm }}>
        {TABS.map((item) => {
          const focused = item.key === active;
          if (item.center) {
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={t(item.labelKey)}
                onPress={() => go(item.route)}
                style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}
              >
                {({ pressed }) => (
                  <View style={{ alignItems: 'center', gap: 2 }}>
                    <LinearGradient
                      colors={['#FF3DA6', '#B3106A']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={{
                        width: KNOB,
                        height: KNOB,
                        borderRadius: KNOB / 2,
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderWidth: 3,
                        borderColor: AGENCY.canvas,
                        transform: [{ translateY: -KNOB / 2 + 6 }],
                        opacity: pressed ? 0.9 : 1,
                      }}
                    >
                      <Ionicons name="add" size={26} color="#FFFFFF" />
                    </LinearGradient>
                    <AppText variant="small" color={colors.text} style={{ fontWeight: '600', marginTop: -6 }}>
                      {t(item.labelKey)}
                    </AppText>
                  </View>
                )}
              </Pressable>
            );
          }

          const tint = focused ? colors.accent : colors.muted;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              onPress={() => go(item.route)}
              style={({ pressed }) => ({
                flex: 1,
                height: '100%',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 3,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Ionicons name={focused ? item.activeIcon : item.icon} size={21} color={tint} />
              <AppText
                variant="small"
                color={tint}
                style={{ fontWeight: focused ? '700' : '500' }}
                numberOfLines={1}
              >
                {t(item.labelKey)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {/* Android gezinme çubuğu ile üst üste binme riskine karşı ince bir emniyet. */}
      <View style={{ height: 0, borderRadius: radius.full }} />
    </View>
  );
}
