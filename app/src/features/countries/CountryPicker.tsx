import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { CountryOption } from './data';
import { countryName, flagEmoji, searchCountries } from './helpers';

interface CountryPickerProps {
  visible: boolean;
  selectedCode: string | null;
  onSelect: (country: CountryOption) => void;
  onClose: () => void;
}

export function CountryPicker({ visible, selectedCode, onSelect, onClose }: CountryPickerProps) {
  const { t, language, isRTL } = useI18n();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchCountries(query, language), [query, language]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.background, direction: isRTL ? 'rtl' : 'ltr' }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
          }}
        >
          <AppText variant="heading">{t('country.pickerTitle')}</AppText>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <Input
            placeholder={t('country.searchPlaceholder')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <FlatList
          data={results}
          keyExtractor={(item) => item.code}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          renderItem={({ item }) => {
            const selected = item.code === selectedCode;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => onSelect(item)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  backgroundColor: selected ? colors.accentSoft : 'transparent',
                }}
              >
                <AppText variant="body" style={{ fontSize: 22 }}>
                  {flagEmoji(item.code)}
                </AppText>
                <AppText variant="body" style={{ flex: 1 }}>
                  {countryName(item, language)}
                </AppText>
                <AppText variant="caption" color={colors.muted}>
                  {item.code}
                </AppText>
                {selected ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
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
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
        />
        <View
          style={{
            padding: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          }}
        >
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>
            {t('country.hint')}
          </AppText>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

