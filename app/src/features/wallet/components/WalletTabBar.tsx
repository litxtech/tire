import { Ionicons } from '@expo/vector-icons';
import { useFeatureControls } from '@/features/featureControls';
import { Pressable, ScrollView } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { SIGO_BRAND } from '@/constants/brand';
import { spacing } from '@/constants/theme';
import { useTheme } from '@/features/theme/ThemeProvider';
import { useI18n } from '@/i18n';
import { walletVisuals } from '../walletVisuals';
import {
  WALLET_TABS,
  WALLET_TAB_ICONS,
  WALLET_TAB_LABEL_KEYS,
  type WalletTab,
} from '../ui';

export function WalletTabBar({
  active,
  onChange,
}: {
  active: WalletTab;
  onChange: (tab: WalletTab) => void;
}) {
  const { t } = useI18n();
  const { mode } = useTheme();
  const v = walletVisuals(mode);
  const { isEnabled } = useFeatureControls();
  const visibleTabs = WALLET_TABS.filter((tab) => isEnabled(`wallet.tab_${tab}`));

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, flexShrink: 0 }}
      contentContainerStyle={{
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        paddingEnd: spacing.sm,
      }}
      accessibilityRole="tablist"
    >
      {(visibleTabs.length > 0 ? visibleTabs : WALLET_TABS.slice(0, 1)).map((tab) => {
        const selected = tab === active;
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab)}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              height: 38,
              paddingHorizontal: spacing.md,
              borderRadius: 19,
              backgroundColor: selected ? SIGO_BRAND.primary : v.soft,
              borderWidth: 1,
              borderColor: selected ? SIGO_BRAND.primary : v.border,
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Ionicons
              name={WALLET_TAB_ICONS[tab]}
              size={14}
              color={selected ? SIGO_BRAND.white : v.inkSecondary}
            />
            <AppText
              variant="caption"
              color={selected ? SIGO_BRAND.white : v.inkSecondary}
              style={{ fontWeight: selected ? '700' : '600' }}
            >
              {t(WALLET_TAB_LABEL_KEYS[tab])}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
