import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { VipBadge } from '@/components/ui/VipBadge';
import { colors, radius, spacing } from '@/constants/theme';
import { countryName, flagEmoji, searchCountries } from '@/features/countries/helpers';
import { VIP_COLORS } from '@/features/vip/vipTheme';
import { useI18n } from '@/i18n';
import { LANGUAGES } from '@/i18n/languages';
import { MAX_PRICE_PER_MINUTE, MIN_PRICE_PER_MINUTE } from '../constants';
import type { DiscoverFilters } from '../types';
import { PriceStepper } from './PriceStepper';

interface DiscoverFiltersModalProps {
  visible: boolean;
  initialFilters: DiscoverFilters;
  /** Gelişmiş filtreler yalnızca VIP üyelere açıktır. */
  isVip?: boolean;
  onApply: (filters: DiscoverFilters) => void;
  onClose: () => void;
}

const MIN_AGE = 18;
const MAX_AGE = 80;

function resetFilters(search: string): DiscoverFilters {
  return {
    countryCodes: [],
    onlineOnly: false,
    minPrice: MIN_PRICE_PER_MINUTE,
    maxPrice: MAX_PRICE_PER_MINUTE,
    search,
    languageCodes: [],
    minAge: null,
    maxAge: null,
    videoReady: false,
  };
}

function FiltersSheet({
  initialFilters,
  isVip = false,
  onApply,
  onClose,
}: Omit<DiscoverFiltersModalProps, 'visible'>) {
  const { t, language, isRTL } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [draft, setDraft] = useState<DiscoverFilters>(() => ({
    ...initialFilters,
    countryCodes: [...initialFilters.countryCodes],
  }));
  const [countryQuery, setCountryQuery] = useState('');
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const countries = useMemo(() => searchCountries(countryQuery, language), [countryQuery, language]);

  const toggleCountry = (code: string) => {
    setDraft((prev) => ({
      ...prev,
      countryCodes: prev.countryCodes.includes(code)
        ? prev.countryCodes.filter((entry) => entry !== code)
        : [...prev.countryCodes, code],
    }));
  };

  const toggleLanguage = (code: string) => {
    setDraft((prev) => ({
      ...prev,
      languageCodes: prev.languageCodes.includes(code)
        ? prev.languageCodes.filter((entry) => entry !== code)
        : [...prev.languageCodes, code],
    }));
  };

  const stepAge = (which: 'min' | 'max', direction: 1 | -1) => {
    setDraft((prev) => {
      if (which === 'min') {
        const next =
          prev.minAge === null
            ? direction > 0
              ? MIN_AGE
              : null
            : Math.min(
                Math.max(MIN_AGE, prev.minAge + direction),
                prev.maxAge ?? MAX_AGE
              );
        return { ...prev, minAge: next };
      }
      const next =
        prev.maxAge === null
          ? direction > 0
            ? Math.max(prev.minAge ?? MIN_AGE, MIN_AGE + 1)
            : null
          : Math.max(
              Math.min(MAX_AGE, prev.maxAge + direction),
              prev.minAge ?? MIN_AGE
            );
      return { ...prev, maxAge: next };
    });
  };

  const ageStepper = (which: 'min' | 'max') => {
    const value = which === 'min' ? draft.minAge : draft.maxAge;
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('vip.filters.age')} -`}
          hitSlop={8}
          onPress={() => stepAge(which, -1)}
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="remove" size={16} color={colors.text} />
        </Pressable>
        <AppText variant="body" style={{ minWidth: 26, textAlign: 'center' }}>
          {value ?? '—'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${t('vip.filters.age')} +`}
          hitSlop={8}
          onPress={() => stepAge(which, 1)}
          style={{
            width: 30,
            height: 30,
            borderRadius: radius.full,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="add" size={16} color={colors.text} />
        </Pressable>
      </View>
    );
  };

  // Klavye açıkken sayfa küçülür ve klavyenin üstünde kalır; sekme çubuğunun
  // arkasına düşmemesi için Modal tüm pencereyi kaplar. Android'de pencere
  // kendisi yeniden boyutlandığı için ek offset uygulanmaz.
  const keyboardOffset = Platform.OS === 'ios' ? keyboardHeight : 0;
  const sheetHeight = Math.max(
    Math.min(windowHeight * 0.88, windowHeight - keyboardOffset - insets.top - spacing.lg),
    340
  );

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(8,10,20,0.5)' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          style={{
            height: sheetHeight,
            marginBottom: keyboardOffset,
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            direction: isRTL ? 'rtl' : 'ltr',
            overflow: 'hidden',
          }}
        >
          <View
            style={{
              alignSelf: 'center',
              width: 40,
              height: 4,
              borderRadius: radius.full,
              backgroundColor: colors.borderStrong,
              marginTop: spacing.sm,
            }}
          />
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
              paddingBottom: spacing.sm,
            }}
          >
            <AppText variant="title">{t('discover.filters')}</AppText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={10}
              onPress={onClose}
              style={{
                width: 34,
                height: 34,
                borderRadius: radius.full,
                backgroundColor: colors.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <FlatList
            data={countries}
            keyExtractor={(item) => item.code}
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={{ paddingBottom: spacing.sm }}
            ListHeaderComponent={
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

                <View
                  style={{
                    gap: spacing.sm,
                    borderRadius: radius.lg,
                    borderWidth: 1,
                    borderColor: isVip ? VIP_COLORS.gold : colors.border,
                    backgroundColor: isVip ? VIP_COLORS.goldSoft : colors.surface,
                    padding: spacing.md,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                    <VipBadge size="xs" />
                    <AppText variant="body" style={{ flex: 1 }}>
                      {isVip ? t('vip.filters.title') : t('vip.filters.lockedTitle')}
                    </AppText>
                  </View>

                  {isVip ? (
                    <View style={{ gap: spacing.md }}>
                      <View style={{ gap: spacing.xs }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                          <AppText variant="caption">{t('vip.filters.language')}</AppText>
                          <AppText variant="small" color={colors.muted}>
                            {t('vip.filters.languageHint')}
                          </AppText>
                        </View>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {LANGUAGES.map((item) => {
                            const selected = draft.languageCodes.includes(item.code);
                            return (
                              <Pressable
                                key={item.code}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: selected }}
                                onPress={() => toggleLanguage(item.code)}
                                style={{
                                  paddingHorizontal: spacing.sm,
                                  paddingVertical: 4,
                                  borderRadius: radius.full,
                                  borderWidth: 1,
                                  borderColor: selected ? colors.accent : colors.border,
                                  backgroundColor: selected ? colors.accentSoft : colors.background,
                                }}
                              >
                                <AppText
                                  variant="small"
                                  color={selected ? colors.accent : colors.textSecondary}
                                >
                                  {item.nativeName}
                                </AppText>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <AppText variant="caption">{t('vip.filters.age')}</AppText>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                          {ageStepper('min')}
                          <AppText variant="small" color={colors.muted}>
                            –
                          </AppText>
                          {ageStepper('max')}
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
                        <View style={{ flex: 1 }}>
                          <AppText variant="caption">{t('vip.filters.videoReady')}</AppText>
                          <AppText variant="small" color={colors.muted}>
                            {t('vip.filters.videoReadyHint')}
                          </AppText>
                        </View>
                        <Switch
                          value={draft.videoReady}
                          onValueChange={(value) => setDraft((prev) => ({ ...prev, videoReady: value }))}
                          trackColor={{ false: colors.surfaceStrong, true: colors.accent }}
                          thumbColor={colors.background}
                          ios_backgroundColor={colors.surfaceStrong}
                        />
                      </View>
                    </View>
                  ) : (
                    <View style={{ gap: spacing.sm }}>
                      <AppText variant="caption" color={colors.textSecondary}>
                        {t('vip.filters.lockedBody')}
                      </AppText>
                      <Button
                        label={t('vip.filters.unlock')}
                        onPress={() => {
                          onClose();
                          router.push('/vip');
                        }}
                      />
                    </View>
                  )}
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
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: spacing.sm }}
                    >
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
            }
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
          />

          <View
            style={{
              borderTopWidth: 1,
              borderTopColor: colors.border,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                gap: spacing.sm,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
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
                onPress={() =>
                  onApply({
                    ...draft,
                    search: initialFilters.search,
                    languageCodes: isVip ? draft.languageCodes : [],
                    minAge: isVip ? draft.minAge : null,
                    maxAge: isVip ? draft.maxAge : null,
                    videoReady: isVip ? draft.videoReady : false,
                  })
                }
                style={{ flex: 1.4 }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function DiscoverFiltersModal({ visible, ...rest }: DiscoverFiltersModalProps) {
  if (!visible) return null;
  return <FiltersSheet {...rest} />;
}
