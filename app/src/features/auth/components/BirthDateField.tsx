import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing, themedStyles } from '@/constants/theme';
import {
  ageOnDate,
  birthDateToISO,
  clampDateParts,
  daysInMonth,
  earliestBirthDate,
  isoToParts,
  latestBirthDate,
  type DateParts,
} from '@/features/auth/validation';
import { formatDateValue, getDateFormatter } from '@/i18n/formatting';
import { useI18n } from '@/i18n';
import { GlassSurface } from './AuthGlass';

/**
 * Kayıt akışında doğum tarihi seçici (alt çekmece).
 *
 * Neden çekmece: eskiden aynı satırda üç serbest sayı alanı (GG / AA / YYYY)
 * vardı ve alan sırası gereği kullanıcı önce günü/ayı yazıyordu. Yıl alanına ilk
 * rakam girildiği anda tarih "1" yılı oluyor, 18 yaş kırpaması üç alanı birden
 * en eski geçerli tarihe (ör. 23 / 12 / 1906) sıfırlıyordu; alan 4 haneye ulaştığı
 * için sonraki her tuş aynı değere dönüyordu ve alan kilitli görünüyordu.
 * Burada yazmak yerine kaydırarak seçilir: yalnızca 18 yaş sınırını geçen yıllar,
 * seçili yıl/ay için geçerli aylar ve geçerli günler listelenir; geçersiz bir
 * kombinasyon üretilemez.
 */

const ITEM_HEIGHT = 46;

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(8,10,20,0.62)',
  } satisfies ViewStyle,
  sheet: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
    overflow: 'hidden',
  } satisfies ViewStyle,
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
  } satisfies ViewStyle,
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  } satisfies ViewStyle,
  iconChip: {
    width: 42,
    height: 42,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: hexAlpha(colors.accent, '40'),
    alignItems: 'center',
    justifyContent: 'center',
  } satisfies ViewStyle,
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  } satisfies ViewStyle,
  /** Seçili tarih okuması: büyük tarih solda, yaş rozeti sağda dolu bir kapsül. */
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: hexAlpha(colors.accent, '33'),
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  } satisfies ViewStyle,
  ageBadge: {
    borderRadius: radius.full,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
  } satisfies ViewStyle,
  columns: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs,
  } satisfies ViewStyle,
  columnLabel: {
    textAlign: 'center',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  } as TextStyle,
  item: {
    height: ITEM_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  } satisfies ViewStyle,
  /** Seçili satır bandı: kaydırma listesinin ALTINDA çizilir. */
  wheelBand: {
    position: 'absolute',
    left: -4,
    right: -4,
    height: ITEM_HEIGHT,
    borderRadius: radius.md,
    backgroundColor: hexAlpha(colors.accent, '14'),
    borderWidth: 1,
    borderColor: hexAlpha(colors.accent, '4D'),
  } satisfies ViewStyle,
  hintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  } satisfies ViewStyle,
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  } satisfies ViewStyle,
  actionButton: {
    height: 50,
    borderRadius: radius.full,
  } satisfies ViewStyle,
  plainField: {
    minHeight: 50,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  } satisfies ViewStyle,
}));

function hexAlpha(hex: string, alpha: string): string {
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}${alpha}` : alpha === '00' ? 'transparent' : hex;
}

function range(from: number, to: number): number[] {
  const out: number[] = [];
  for (let value = from; value <= to; value += 1) out.push(value);
  return out;
}

/** Ay adıIntl ile yerelleştirilir; yeni bir çeviri anahtarı gerekmez. */
function monthName(month: number, locale: string): string {
  try {
    // Gün 15 seçilir: ay sınırında saat dilimi kayması ayı kaydırmasın.
    return getDateFormatter(locale, { month: 'long' }).format(new Date(Date.UTC(2000, month - 1, 15)));
  } catch {
    return String(month).padStart(2, '0');
  }
}

interface WheelColumnProps {
  label: string;
  items: number[];
  value: number;
  visibleRows: number;
  flex: number;
  renderItem: (value: number) => string;
  onSelect: (value: number) => void;
}

/** Tek kaydırmalı seçim sütunu; merkezdeki bant seçili öğeyi gösterir. */
function WheelColumn({ label, items, value, visibleRows, flex, renderItem, onSelect }: WheelColumnProps) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const restingIndex = useRef(Math.max(0, items.indexOf(value)));
  const pad = ((visibleRows - 1) / 2) * ITEM_HEIGHT;

  // Liste uzunluğu değişince (ay değişip gün sayısı azalınca) sütun anahtarla
  // yeniden kurulur ve burada bir kez hizalanır.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: restingIndex.current * ITEM_HEIGHT, animated: false });
  }, []);

  const selectedIndex = items.indexOf(value);
  useEffect(() => {
    if (selectedIndex < 0 || selectedIndex === restingIndex.current) return;
    restingIndex.current = selectedIndex;
    scrollRef.current?.scrollTo({ y: selectedIndex * ITEM_HEIGHT, animated: true });
  }, [selectedIndex]);

  const commit = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const offset = event.nativeEvent.contentOffset.y;
      const index = Math.min(items.length - 1, Math.max(0, Math.round(offset / ITEM_HEIGHT)));
      restingIndex.current = index;
      const next = items[index];
      if (next !== undefined && next !== value) onSelect(next);
    },
    [items, onSelect, value]
  );

  const fadeTop = hexAlpha(colors.background, 'F2');
  const fadeClear = hexAlpha(colors.background, '00');

  return (
    <View style={{ flex, gap: spacing.sm }}>
      <AppText variant="small" color={colors.muted} style={styles.columnLabel}>
        {label}
      </AppText>
      <View style={{ height: visibleRows * ITEM_HEIGHT }}>
        {/* Bant önce çizilir: aksine pembe temada dolu `accentSoft` zemini
            seçili rakamın üstünü kapatıyordu. */}
        <View pointerEvents="none" style={[styles.wheelBand, { top: pad }]} />
        <ScrollView
          ref={scrollRef}
          key={items.length}
          snapToInterval={ITEM_HEIGHT}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          onMomentumScrollEnd={commit}
          onScrollEndDrag={commit}
          contentContainerStyle={{ paddingVertical: pad }}
        >
          {items.map((item) => {
            const active = item === value;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityLabel={renderItem(item)}
                accessibilityState={{ selected: active }}
                onPress={() => onSelect(item)}
                style={styles.item}
              >
                <AppText
                  numberOfLines={1}
                  color={active ? colors.accent : colors.muted}
                  style={{
                    fontSize: active ? 19 : 15,
                    fontWeight: active ? '800' : '500',
                    textAlign: 'center',
                  }}
                >
                  {renderItem(item)}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
        <LinearGradient
          colors={[fadeTop, fadeClear]}
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: pad }}
        />
        <LinearGradient
          colors={[fadeClear, fadeTop]}
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: pad }}
        />
      </View>
    </View>
  );
}

interface BirthDateSheetProps {
  visible: boolean;
  /** Geçici seçim; durum ebeveynde tutulur, böylece açılışta efekt gerekmez. */
  picked: DateParts;
  onPick: (parts: DateParts) => void;
  rangeHint: string;
  onClose: () => void;
  onConfirm: (iso: string) => void;
}

/** Alttan açılan doğum tarihi çekmecesi: Gün / Ay / Yıl sütunları. */
export function BirthDateSheet({ visible, picked, onPick, rangeHint, onClose, onConfirm }: BirthDateSheetProps) {
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const limit = useMemo(() => latestBirthDate(), []);
  const floor = useMemo(() => earliestBirthDate(), []);
  const visibleRows = height < 640 ? 3 : 5;
  const pick = useCallback((parts: DateParts) => onPick(clampDateParts(parts)), [onPick]);

  const years = useMemo(() => range(floor.year, limit.year).reverse(), [floor.year, limit.year]);
  const months = useMemo(() => {
    const from = picked.year === floor.year ? floor.month : 1;
    const to = picked.year === limit.year ? limit.month : 12;
    return range(from, to);
  }, [picked.year, floor, limit]);
  const days = useMemo(() => {
    const max = Math.min(
      daysInMonth(picked.year, picked.month),
      picked.year === limit.year && picked.month === limit.month ? limit.day : 31
    );
    const min = picked.year === floor.year && picked.month === floor.month ? floor.day : 1;
    return range(min, max);
  }, [picked.year, picked.month, floor, limit]);

  const pickedISO = birthDateToISO(String(picked.day), String(picked.month), String(picked.year));
  const age = pickedISO ? ageOnDate(pickedISO) : null;

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={{ flex: 1 }}
        />
        <View
          style={[
            styles.sheet,
            { maxHeight: height * 0.92, paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          <View style={styles.handle} />

          <View style={styles.header}>
            <View style={styles.iconChip}>
              <Ionicons name="calendar" size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="title" numberOfLines={1}>
                {t('auth.register.birthDate')}
              </AppText>
              <AppText variant="small" color={colors.textSecondary}>
                {t('auth.register.birthDatePickerSubtitle')}
              </AppText>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              hitSlop={8}
              onPress={onClose}
              style={styles.closeButton}
            >
              <Ionicons name="close" size={18} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.preview}>
            <AppText
              numberOfLines={1}
              style={{ flex: 1, fontSize: 21, fontWeight: '800', letterSpacing: -0.3 }}
            >
              {pickedISO ? formatDateValue(pickedISO, language) : '—'}
            </AppText>
            {age !== null ? (
              <View style={styles.ageBadge}>
                <AppText variant="small" color={colors.onPrimary} style={{ fontWeight: '800' }}>
                  {t('auth.register.birthDateAge', { age })}
                </AppText>
              </View>
            ) : null}
          </View>

          {/* Sütun sırası her dilde GG / AA / YYYY; etiketler sütunun üstünde. */}
          <View style={[styles.columns, { direction: 'ltr' }]}>
            <WheelColumn
              label={t('auth.register.day')}
              items={days}
              value={picked.day}
              visibleRows={visibleRows}
              flex={0.9}
              renderItem={(day) => String(day)}
              onSelect={(day) => pick({ ...picked, day })}
            />
            <WheelColumn
              label={t('auth.register.month')}
              items={months}
              value={picked.month}
              visibleRows={visibleRows}
              flex={1.7}
              renderItem={(month) => monthName(month, language)}
              onSelect={(month) => pick({ ...picked, month })}
            />
            <WheelColumn
              label={t('auth.register.year')}
              items={years}
              value={picked.year}
              visibleRows={visibleRows}
              flex={1.1}
              renderItem={(year) => String(year)}
              onSelect={(year) => pick({ ...picked, year })}
            />
          </View>

          <View style={styles.hintRow}>
            <Ionicons name="shield-checkmark-outline" size={14} color={colors.muted} />
            <AppText variant="small" color={colors.muted} style={{ flex: 1 }}>
              {rangeHint}
            </AppText>
          </View>

          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <Button
                label={t('common.cancel')}
                variant="secondary"
                style={styles.actionButton}
                onPress={onClose}
              />
            </View>
            <View style={{ flex: 1.3 }}>
              <Button
                label={t('auth.register.birthDateConfirm')}
                style={styles.actionButton}
                onPress={() => {
                  if (pickedISO) onConfirm(pickedISO);
                  else onClose();
                }}
              />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

interface BirthDateFieldProps {
  /** Seçili ISO tarih (YYYY-AA-GG) ya da henüz seçilmemişse null. */
  valueISO: string | null;
  onChange: (iso: string) => void;
  error?: string;
  /** 'glass': koyu lobi alanları (kayıt), 'plain': tema kartı (profili tamamla). */
  variant?: 'glass' | 'plain';
}

/** Salt-okunur doğum tarihi satırı; dokununca çekmece açılır. */
export function BirthDateField({ valueISO, onChange, error, variant = 'glass' }: BirthDateFieldProps) {
  const { t, language, isRTL } = useI18n();
  const [open, setOpen] = useState(false);
  const limit = useMemo(() => latestBirthDate(), []);
  const fallback = useMemo<DateParts>(
    () => clampDateParts({ year: limit.year, month: 1, day: 1 }),
    [limit]
  );
  const [picked, setPicked] = useState<DateParts>(fallback);
  const rangeHint = t('validation.birthDateLatest', { date: formatDateValue(isoOf(limit), language) });

  // Çekmece her açılışta kayıtlı tarihe (yoksa en yeni geçerli tarihe) kurulur;
  // olay işleyicisinde yapıldığı için ekstra efekt gerekmez.
  function startPicking() {
    const parts = isoToParts(valueISO);
    setPicked(
      clampDateParts({
        year: Number(parts.year) || limit.year,
        month: Number(parts.month) || 1,
        day: Number(parts.day) || 1,
      })
    );
    setOpen(true);
  }

  const body = (
    <>
      <Ionicons
        name="calendar-outline"
        size={19}
        color={valueISO ? (variant === 'glass' ? '#67E8F9' : colors.accent) : variant === 'glass' ? 'rgba(255,255,255,0.52)' : colors.muted}
      />
      <AppText
        variant="body"
        color={
          valueISO
            ? variant === 'glass'
              ? '#FFFFFF'
              : colors.text
            : variant === 'glass'
              ? 'rgba(255,255,255,0.4)'
              : colors.muted
        }
        style={{ flex: 1 }}
        numberOfLines={1}
      >
        {valueISO ? formatDateValue(valueISO, language) : t('auth.register.birthDateSelect')}
      </AppText>
      <Ionicons
        name="chevron-down"
        size={18}
        color={variant === 'glass' ? 'rgba(255,255,255,0.55)' : colors.muted}
      />
    </>
  );

  return (
    <View style={{ gap: 6 }}>
      <AppText
        variant="caption"
        color={variant === 'glass' ? 'rgba(255,255,255,0.62)' : colors.textSecondary}
      >
        {t('auth.register.birthDate')}
      </AppText>

      {variant === 'glass' ? (
        <GlassSurface
          onPress={startPicking}
          accessibilityLabel={t('auth.register.birthDate')}
          error={Boolean(error)}
        >
          {body}
        </GlassSurface>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('auth.register.birthDate')}
          onPress={startPicking}
          style={({ pressed }) => [
            styles.plainField,
            {
              borderColor: error ? colors.danger : colors.border,
              backgroundColor: colors.surface,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
            pressed ? { opacity: 0.85 } : null,
          ]}
        >
          {body}
        </Pressable>
      )}

      {error ? (
        <AppText variant="caption" color={variant === 'glass' ? '#FCA5A5' : colors.danger} style={{ marginLeft: 4 }}>
          {error}
        </AppText>
      ) : (
        <AppText
          variant="caption"
          color={variant === 'glass' ? 'rgba(255,255,255,0.55)' : colors.muted}
          style={{ marginLeft: 4 }}
        >
          {rangeHint}
        </AppText>
      )}

      <BirthDateSheet
        visible={open}
        picked={picked}
        onPick={setPicked}
        rangeHint={rangeHint}
        onClose={() => setOpen(false)}
        onConfirm={(iso) => {
          onChange(iso);
          setOpen(false);
        }}
      />
    </View>
  );
}

function isoOf(parts: DateParts): string {
  return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(
    parts.day
  ).padStart(2, '0')}`;
}
