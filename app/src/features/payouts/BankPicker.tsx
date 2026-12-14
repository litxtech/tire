import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { OTHER_BANK, searchBanks } from './banks';

interface BankPickerProps {
  visible: boolean;
  banks: string[];
  selected: string | null;
  onSelect: (bank: string) => void;
  onClose: () => void;
}

export function BankPicker({ visible, banks, selected, onSelect, onClose }: BankPickerProps) {
  const { t, isRTL } = useI18n();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchBanks(banks, query), [banks, query]);
  const otherIsBank = Boolean(selected) && !banks.includes(selected as string);

  const options = useMemo(
    () => [...results, OTHER_BANK],
    [results]
  );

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
          <AppText variant="heading">{t('banks.pickerTitle')}</AppText>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <Input
            placeholder={t('banks.search')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <FlatList
          data={options}
          keyExtractor={(item) => item}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={25}
          maxToRenderPerBatch={25}
          windowSize={7}
          renderItem={({ item }) => {
            const other = item === OTHER_BANK;
            const isSelected = other ? otherIsBank : item === selected;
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
                  backgroundColor: isSelected ? colors.accentSoft : 'transparent',
                }}
              >
                <Ionicons
                  name={other ? 'create-outline' : 'business-outline'}
                  size={18}
                  color={other ? colors.textSecondary : colors.muted}
                />
                <AppText variant="body" color={other ? colors.textSecondary : colors.text} style={{ flex: 1 }}>
                  {other ? t('banks.other') : item}
                </AppText>
                {isSelected ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
              </Pressable>
            );
          }}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: colors.border, marginStart: spacing.lg }} />
          )}
          ListEmptyComponent={
            <View style={{ padding: spacing.xl, alignItems: 'center' }}>
              <AppText variant="body" color={colors.muted} style={{ textAlign: 'center' }}>
                {t('banks.empty')}
              </AppText>
            </View>
          }
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
        />
      </SafeAreaView>
    </Modal>
  );
}
