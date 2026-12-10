import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { colors, radius, spacing } from '@/constants/theme';
import { countryName, flagEmoji, searchCountries } from '@/features/countries/helpers';
import { useI18n } from '@/i18n';
import { MAX_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE } from '../constants';
import type { DiscoverFilters } from '../types';
import { PriceStepper } from './PriceStepper';

interface DiscoverFiltersModalProps {
  visible: boolean;
  initialFilters: DiscoverFilters;
  onApply: (filters: DiscoverFilters) => void;
  onClose: () => void;
}

function resetFilters(search: string): DiscoverFilters {
  return {
    countryCodes: [],
    onlineOnly: false,
    minPrice: MIN_PRICE_PER_MINUTE,
    maxPrice: MAX_PRICE_PER_MINUTE,
    search,
  };
}

export function DiscoverFiltersModal({ visible, initialFilters, onApply, onClose }: DiscoverFiltersModalProps) {
  const { t, language, isRTL } = useI18n();
  const [draft, setDraft] = useState<DiscoverFilters>(() => resetFilters(initialFilters.search));
  const [countryQuery, setCountryQuery] = useState('');

  useEffect(() => {
    if (visible) {
      setDraft({ ...initialFilters, countryCodes: [...initialFilters.countryCodes] });
      setCountryQuery('');
    }
  }, [visible, initialFilters]);

  const countries = useMemo(() => searchCountries(countryQuery, language), [countryQuery, language]);

  const toggleCountry = (code: string) => {
    setDraft((prev) => ({
      ...prev,
      countryCodes: prev.countryCodes.includes(code)
        ? prev.countryCodes.filter((entry) => entry !== code)
        : [...prev.countryCodes, code],
    }));
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={{ flex: 1, backgroundColor: colors.background, direction: isRTL ? 'rtl' : 'ltr' }}
        edges={['top', 'bottom']}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          }}
        >
          <AppText variant="title">{t('discover.filters')}</AppText>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>

        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: spacing.lg }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: spacing.md,
            }}
          >
            <AppText variant="body">{t('discover.filterOnline')}</AppText>
            <Switch
              value={draft.onlineOnly}
              onValueChange={(value) => setDraft((prev) => ({ ...prev, onlineOnly: value }))}
              trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
              thumbColor={colors.background}
              ios_backgroundColor={colors.surfaceStrong}
            />
          </View>

          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="body">{t('discover.filterPrice')}</AppText>
              <AppText variant="caption" color={colors.muted}>
                {t('discover.priceRange', {
                  min: MIN_PRICE_PER_MINUTE,
                  max: MAX_PRICE_PER_MINUTE,
                })}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: spacing.lg }}>
              <PriceStepper
                label={t('discover.minPrice')}
                value={draft.minPrice}
                min={MIN_PRICE_PER_MINUTE}
                max={draft.maxPrice}
                onChange={(value) =>
                  setDraft((prev) => ({ ...prev, minPrice: Math.min(value, prev.maxPrice) }))
                }
              />
              <PriceStepper
                label={t('discover.maxPrice')}
                value={draft.maxPrice}
                min={draft.minPrice}
                max={MAX_PRICE_PER_MINUTE}
                onChange={(value) =>
                  setDraft((prev) => ({ ...prev, maxPrice: Math.max(value, prev.minPrice) }))
                }
              />
            </View>
          </View>

          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <AppText variant="body">{t('discover.filterCountry')}</AppText>
              <AppText variant="caption" color={colors.muted}>
                {draft.countryCodes.length > 0
                  ? t('discover.countriesSelected', { count: draft.countryCodes.length })
                  : t('discover.allCountries')}
              </AppText>
            </View>
            {draft.countryCodes.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                {draft.countryCodes.map((code) => (
                  <Pressable
                    key={code}
                    accessibilityRole="button"
                    onPress={() => toggleCountry(code)}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 4,
                      paddingHorizontal: spacing.sm,
                      paddingVertical: 4,
                      borderRadius: radius.full,
                      backgroundColor: colors.accentSoft,
                    }}
                  >
                    <AppText style={{ fontSize: 13 }}>{flagEmoji(code)}</AppText>
                    <AppText variant="small" color={colors.accent}>
                      {code}
                    </AppText>
                    <Ionicons name="close" size={12} color={colors.accent} />
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <Input
              placeholder={t('country.searchPlaceholder')}
              value={countryQuery}
              onChangeText={setCountryQuery}
              autoCorrect={false}
              autoCapitalize="none"
            />
          </View>
        </View>

        <FlatList
          data={countries}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          style={{ flex: 1 }}
          renderItem={({ item }) => {
            const selected = draft.countryCodes.includes(item.code);
            return (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected }}
                onPress={() => toggleCountry(item.code)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                }}
              >
                <AppText style={{ fontSize: 20 }}>{flagEmoji(item.code)}</AppText>
                <AppText variant="body" style={{ flex: 1 }} numberOfLines={1}>
                  {countryName(item, language)}
                </AppText>
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: radius.full,
                    borderWidth: 1,
                    borderColor: selected ? colors.accent : colors.borderStrong,
                    backgroundColor: selected ? colors.accent : colors.background,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {selected ? <Ionicons name="checkmark" size={14} color={colors.onPrimary} /> : null}
                </View>
              </Pressable>
            );
          }}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: colors.border, marginStart: spacing.lg }} />
          )}
          ListEmptyComponent={
            <View style={{ padding: spacing.xl, alignItems: 'center' }}>
              <AppText variant="body" color={colors.muted}>
                {t('country.empty')}
              </AppText>
            </View>
          }
          contentContainerStyle={{ paddingBottom: spacing.md }}
        />

        <View
          style={{
            flexDirection: 'row',
            gap: spacing.sm,
            padding: spacing.lg,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          }}
        >
          <Button
            label={t('discover.clear')}
            variant="secondary"
            onPress={() => setDraft(resetFilters(initialFilters.search))}
            style={{ flex: 1 }}
          />
          <Button
            label={t('discover.apply')}
            onPress={() => onApply({ ...draft, search: initialFilters.search })}
            style={{ flex: 1.4 }}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}
