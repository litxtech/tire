import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { BackHeader } from '@/components/ui/BackHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, radius, spacing } from '@/constants/theme';
import { FeatureGuard } from '@/features/featureControls';
import { StickerDiscover } from '@/features/stickers/StickerDiscover';
import { StickerLibrary } from '@/features/stickers/StickerLibrary';
import { useI18n } from '@/i18n';

type StickerTab = 'library' | 'discover';

export default function StickersScreen() {
  return (
    <FeatureGuard feature="settings.caps">
      <StickersInner />
    </FeatureGuard>
  );
}

/**
 * Birleştirilmiş Caps ekranı: "Kitaplığım" (oluştur, düzenle, sil, paylaş) ve
 * "Keşfet" (topluluğun paylaştığı paketler) aynı modern sekme yapısında.
 */
function StickersInner() {
  const { t } = useI18n();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<StickerTab>(
    params.tab === 'discover' ? 'discover' : 'library'
  );

  const tabs: { key: StickerTab; label: string; icon: 'albums-outline' | 'compass-outline' }[] = [
    { key: 'library', label: t('stickers.tabMine'), icon: 'albums-outline' },
    { key: 'discover', label: t('stickers.tabDiscover'), icon: 'compass-outline' },
  ];

  return (
    <Screen scroll>
      <BackHeader title={t('stickers.title')} />

      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderRadius: radius.full,
          padding: 4,
          borderWidth: 1,
          borderColor: colors.border,
          gap: 4,
          shadowColor: colors.text,
          shadowOpacity: 0.05,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 3 },
          elevation: 2,
        }}
      >
        {tabs.map((item) => {
          const active = tab === item.key;
          return (
            <Pressable
              key={item.key}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.key)}
              style={({ pressed }) => ({
                flex: 1,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                paddingVertical: 10,
                borderRadius: radius.full,
                backgroundColor: active ? colors.primary : 'transparent',
                shadowColor: colors.primary,
                shadowOpacity: active ? 0.26 : 0,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 3 },
                elevation: active ? 3 : 0,
                opacity: pressed ? 0.86 : 1,
              })}
            >
              <Ionicons
                name={item.icon}
                size={16}
                color={active ? colors.onPrimary : colors.textSecondary}
              />
              <AppText
                variant="caption"
                color={active ? colors.onPrimary : colors.textSecondary}
                style={{ fontWeight: '700' }}
              >
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: spacing.lg }}>
        {tab === 'library' ? <StickerLibrary /> : <StickerDiscover />}
      </View>
    </Screen>
  );
}
