import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, SafeAreaView, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Input } from '@/components/ui/Input';
import { colors, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import { formatTimeZoneLabel } from '@/i18n/formatting';

const FALLBACK_TIME_ZONES = [
  'UTC',
  'Europe/Istanbul',
  'Europe/London',
  'Europe/Berlin',
  'Europe/Paris',
  'Europe/Madrid',
  'Europe/Rome',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Tehran',
  'Asia/Karachi',
  'Asia/Kolkata',
  'Asia/Dhaka',
  'Asia/Bangkok',
  'Asia/Jakarta',
  'Asia/Kuala_Lumpur',
  'Asia/Manila',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Africa/Cairo',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'Australia/Sydney',
  'Pacific/Auckland',
];

function timeZoneOptions(deviceZone: string | null): string[] {
  let zones: string[] = [];
  try {
    const supported = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
      .supportedValuesOf?.('timeZone');
    if (supported?.length) zones = supported;
  } catch {
    zones = [];
  }
  if (!zones.length) zones = FALLBACK_TIME_ZONES;
  if (deviceZone && !zones.includes(deviceZone)) zones = [deviceZone, ...zones];
  return zones;
}

interface TimeZonePickerProps {
  visible: boolean;
  selected: string | null;
  onSelect: (timeZone: string | null) => void;
  onClose: () => void;
}

export function TimeZonePicker({ visible, selected, onSelect, onClose }: TimeZonePickerProps) {
  const { t, isRTL } = useI18n();
  const [query, setQuery] = useState('');
  const deviceZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? null;
    } catch {
      return null;
    }
  }, []);
  const zones = useMemo(() => timeZoneOptions(deviceZone), [deviceZone]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return zones;
    return zones.filter((zone) => zone.toLowerCase().includes(q));
  }, [query, zones]);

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
          <AppText variant="heading">{t('localization.timezoneTitle')}</AppText>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={onClose}>
            <Ionicons name="close" size={24} color={colors.text} />
          </Pressable>
        </View>
        <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
          <Input
            placeholder={t('common.search')}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            autoCapitalize="none"
          />
        </View>
        <FlatList
          data={results}
          keyExtractor={(item) => item}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={20}
          windowSize={7}
          ListHeaderComponent={
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onSelect(null);
                onClose();
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing.md,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                backgroundColor: selected === null ? colors.accentSoft : 'transparent',
              }}
            >
              <AppText variant="body" style={{ flex: 1 }}>
                {t('localization.timezoneAuto')}
              </AppText>
              {deviceZone ? (
                <AppText variant="small" color={colors.muted}>
                  {deviceZone}
                </AppText>
              ) : null}
              {selected === null ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
            </Pressable>
          }
          renderItem={({ item }) => {
            const isSelected = item === selected;
            return (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onSelect(item);
                  onClose();
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.md,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md,
                  backgroundColor: isSelected ? colors.accentSoft : 'transparent',
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="body">{item.replace(/_/g, ' ')}</AppText>
                  <AppText variant="small" color={colors.muted}>
                    {formatTimeZoneLabel(item)}
                  </AppText>
                </View>
                {isSelected ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
              </Pressable>
            );
          }}
          ItemSeparatorComponent={() => (
            <View style={{ height: 1, backgroundColor: colors.border, marginStart: spacing.lg }} />
          )}
          ListEmptyComponent={
            <View style={{ padding: spacing.xl, alignItems: 'center' }}>
              <AppText variant="body" color={colors.muted}>
                {t('localization.noResults')}
              </AppText>
            </View>
          }
          contentContainerStyle={{ paddingBottom: spacing.xxl }}
        />
      </SafeAreaView>
    </Modal>
  );
}
