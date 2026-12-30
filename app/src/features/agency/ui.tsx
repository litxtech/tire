import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { AppText } from './text';
import { Badge } from './shell';
import { AGENCY, colors, radius, spacing } from './palette';
import { useI18n, type TranslationKey } from '@/i18n';
import { AGENCY_ROLE_KEYS, type BadgeTone } from './labels';
import type { AgencyRole } from './types';

/**
 * Ajans panelinin ortak görünüm katmanı. Yirmi ekran bu dosyayı kullanır, bu
 * yüzden burada yapılan bir dokunuş panelin tamamına yansır. Portal, uygulamanın
 * geri kalanından ayrılan koyu royal paletini taşır (palette.ts); yüzeyler dolu
 * renk yerine kılcal çerçeveli cam karolar, ikonlar vurgu kabarcıkları içinde
 * durur. Davranış ve bileşen sözleşmeleri korunur; yalnızca sunum değişir.
 */

/** Ton → (yazı rengi, yumuşak zemin). Rozet ve pill'ler aynı eşlemeyi paylaşır. */
function toneColors(tone: BadgeTone | 'default'): { text: string; soft: string } {
  switch (tone) {
    case 'accent':
      return { text: colors.accent, soft: colors.accentSoft };
    case 'success':
      return { text: colors.success, soft: colors.successSoft };
    case 'warning':
      return { text: colors.warning, soft: colors.warningSoft };
    case 'danger':
      return { text: colors.danger, soft: colors.dangerSoft };
    case 'neutral':
    case 'default':
      return { text: colors.text, soft: colors.surface };
  }
}

export function StatusBadge({
  status,
  keys,
  tones,
  fallback = 'agency.notify.generic',
}: {
  status: string | null | undefined;
  keys: Record<string, TranslationKey>;
  tones?: Record<string, BadgeTone>;
  fallback?: TranslationKey;
}) {
  const { t } = useI18n();
  const value = status ?? '';
  const labelKey = keys[value] ?? fallback;
  const tone = tones?.[value] ?? 'neutral';
  return <Badge label={t(labelKey)} tone={tone} />;
}

export function RoleBadge({ role }: { role: AgencyRole | null | undefined }) {
  const { t } = useI18n();
  if (!role) return null;
  const tone: BadgeTone =
    role === 'owner' ? 'accent' : role === 'admin' || role === 'finance' ? 'success' : 'neutral';
  return <Badge label={t(AGENCY_ROLE_KEYS[role])} tone={tone} />;
}

/**
 * Bölüm başlığı: solda küçük vurgu çubuğu, başlık ve isteğe bağlı alt satır,
 * sağda ince "chevron"lı aksiyon. Buton gibi durmaz, dokunma alanı geniştir.
 */
export function SectionHeader({
  title,
  subtitle,
  icon,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { isRTL } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        marginTop: spacing.md,
        marginBottom: spacing.xs,
      }}
    >
      {icon ? (
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: radius.sm,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={15} color={colors.accent} />
        </View>
      ) : (
        <View style={{ width: 3, height: 16, borderRadius: 2, backgroundColor: colors.accent }} />
      )}
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="heading">{title}</AppText>
        {subtitle ? (
          <AppText variant="small" color={colors.muted}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={onAction}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 2,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <AppText variant="caption" color={colors.accent} style={{ fontWeight: '600' }}>
            {actionLabel}
          </AppText>
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={13} color={colors.accent} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Tek metrik: yumuşak yüzeyli, tek kıl çizgi çerçeveli karo; kart içinde de
 * ekran zemininde de okunur. Küçük ton noktası değerin rengini taşır,
 * rakamlar tabular hizalıdır.
 */
export function Metric({
  label,
  value,
  tone,
  prefix,
  hint,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'accent';
  prefix?: string;
  hint?: string;
}) {
  const tint = toneColors(tone ?? 'default');
  return (
    <View
      style={{
        flexBasis: '46%',
        flexGrow: 1,
        gap: 2,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        backgroundColor: AGENCY.glass,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {tone && tone !== 'default' ? (
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tint.text }} />
        ) : null}
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, fontWeight: '600' }} numberOfLines={2}>
          {label}
        </AppText>
      </View>
      <AppText
        variant="heading"
        color={tone && tone !== 'default' ? tint.text : colors.text}
        numberOfLines={1}
        style={{ fontVariant: ['tabular-nums'], marginTop: 2 }}
      >
        {prefix ? `${prefix}${value}` : value}
      </AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function MetricsGrid({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>
  );
}

export function InfoRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'accent';
}) {
  const tint = toneColors(tone ?? 'default');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
      <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText
        variant="caption"
        color={tone && tone !== 'default' ? tint.text : colors.text}
        style={{ fontVariant: ['tabular-nums'], fontWeight: '600', textAlign: 'right', maxWidth: '58%' }}
        numberOfLines={3}
      >
        {value}
      </AppText>
    </View>
  );
}

export function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.border }} />;
}

/**
 * Filtre çipi: seçili olmayan yüzey renkli ve çerçevesiz, seçili olan tek
 * çerçeveli. Kalın dolu pill'ler yerine hafif ve okunur bir hiyerarşi.
 */
export function ChoiceChip({
  label,
  active,
  onPress,
  disabled,
  icon,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        {
          paddingHorizontal: spacing.md,
          height: 32,
          borderRadius: radius.full,
          borderWidth: active ? 1 : 0,
          borderColor: active ? colors.accent : 'transparent',
          backgroundColor: active ? colors.accentSoft : AGENCY.glass,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
        },
        pressed ? { opacity: 0.7 } : null,
        disabled ? { opacity: 0.45 } : null,
      ]}
    >
      {icon ? (
        <Ionicons name={icon} size={13} color={active ? colors.accent : colors.muted} />
      ) : null}
      <AppText
        variant="caption"
        color={active ? colors.accent : colors.textSecondary}
        style={{ fontWeight: active ? '700' : '500' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/**
 * Yatay çip rayı. RN'da ScrollView flexGrow değeri 1'dir; dikey akışta
 * rayın tüm ekranı yememesi için sıfırlanır.
 */
export function ChipRail({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { isRTL } = useI18n();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Dikey akışta rayın tüm ekranı yememesi için flexGrow sıfırlanır.
      style={[{ flexGrow: 0 }, style]}
      contentContainerStyle={{
        gap: spacing.xs,
        paddingVertical: 2,
        ...(isRTL ? { paddingLeft: spacing.lg } : { paddingRight: spacing.lg }),
      }}
    >
      {children}
    </ScrollView>
  );
}

/** İnce pill aksiyon: tam genişlik 48 px blok buton yerine içeriğe sarılı 34 px. */
export function PillButton({
  label,
  onPress,
  icon,
  tone = 'accent',
  disabled,
  loading,
  filled,
  style,
}: {
  label: string;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: BadgeTone;
  disabled?: boolean;
  loading?: boolean;
  filled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const tint = toneColors(tone);
  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(inactive) }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [
        {
          height: 34,
          paddingHorizontal: spacing.md,
          borderRadius: radius.full,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 5,
          backgroundColor: filled ? tint.text : tint.soft,
        },
        pressed && !inactive ? { opacity: 0.7 } : null,
        inactive ? { opacity: 0.5 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={filled ? colors.onPrimary : tint.text} />
      ) : icon ? (
        <Ionicons name={icon} size={14} color={filled ? colors.onPrimary : tint.text} />
      ) : null}
      <AppText
        variant="caption"
        color={filled ? colors.onPrimary : tint.text}
        style={{ fontWeight: '700' }}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

/** Durum göstergesi: ikonlu yumuşak pill (bağlantı durumu, canlı akış vb.). */
export function StatusPill({
  label,
  icon,
  tone = 'neutral',
  spinning,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  tone?: BadgeTone;
  spinning?: boolean;
}) {
  const tint = toneColors(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        alignSelf: 'flex-start',
        height: 28,
        paddingHorizontal: spacing.sm,
        borderRadius: radius.full,
        backgroundColor: tint.soft,
      }}
    >
      {spinning ? (
        <ActivityIndicator size="small" color={tint.text} />
      ) : icon ? (
        <Ionicons name={icon} size={13} color={tint.text} />
      ) : null}
      <AppText variant="small" color={tint.text} style={{ fontWeight: '700' }}>
        {label}
      </AppText>
    </View>
  );
}

/** Modern arama alanı: çerçevesiz yumuşak pill, öncül arama ve temizle ikonu. */
export function SearchField({
  value,
  onChangeText,
  placeholder,
  onSubmitEditing,
  inputStyle,
}: {
  value: string;
  onChangeText: (next: string) => void;
  placeholder: string;
  onSubmitEditing?: () => void;
  inputStyle?: StyleProp<TextStyle>;
}) {
  const { isRTL } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        height: 44,
        paddingHorizontal: spacing.md,
        borderRadius: radius.full,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        backgroundColor: AGENCY.glass,
      }}
    >
      <Ionicons name="search" size={16} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmitEditing}
        style={[
          {
            flex: 1,
            fontSize: 15,
            color: colors.text,
            paddingVertical: 0,
            textAlign: isRTL ? 'right' : 'left',
            writingDirection: isRTL ? 'rtl' : 'ltr',
          },
          inputStyle,
        ]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={placeholder}
          hitSlop={10}
          onPress={() => onChangeText('')}
          style={({ pressed }) => ({
            width: 20,
            height: 20,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressed ? colors.borderStrong : colors.surfaceStrong,
          })}
        >
          <Ionicons name="close" size={13} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function EmptyState({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View
      style={{
        alignItems: 'center',
        gap: spacing.xs,
        paddingVertical: spacing.xl,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        backgroundColor: AGENCY.glass,
      }}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: radius.md,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: spacing.xs,
        }}
      >
        <Ionicons name={icon} size={22} color={colors.accent} />
      </View>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <PillButton label={actionLabel} onPress={onAction} tone="accent" style={{ marginTop: spacing.sm }} />
      ) : null}
    </View>
  );
}

export function LoadingBlock() {
  return (
    <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}

/** Hata satırı: ikon + mesaj + sağda ince "tekrar dene". Ekranı blok buton kaplamaz. */
export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        backgroundColor: colors.dangerSoft,
        borderRadius: radius.md,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.md,
      }}
    >
      <Ionicons name="alert-circle" size={17} color={colors.danger} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
        {message}
      </AppText>
      {onRetry ? (
        <PillButton
          label={t('common.retry')}
          icon="refresh"
          tone="danger"
          onPress={onRetry}
          style={{ alignSelf: 'center' }}
        />
      ) : null}
    </View>
  );
}

export function InlineActions({ children }: { children: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' }}>
      {children}
    </View>
  );
}

/**
 * Hızlı işlem kutosu: çerçevesiz yumuşak karo, ikon kabarcığı ve sağda
 * chevron. Kartın kendisi dokunulabilir; rozet varsa chevron'un yerini alır.
 */
export function QuickLink({
  icon,
  label,
  onPress,
  badge,
  hint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  badge?: number;
  hint?: string;
}) {
  const { isRTL } = useI18n();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexBasis: '46%',
          flexGrow: 1,
          minHeight: 64,
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: AGENCY.hairline,
          backgroundColor: pressed ? AGENCY.glassStrong : AGENCY.glass,
        },
      ]}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: radius.sm,
          backgroundColor: colors.accentSoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={17} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <AppText variant="caption" style={{ fontWeight: '700', fontSize: 14 }} numberOfLines={2}>
          {label}
        </AppText>
        {hint ? (
          <AppText variant="small" color={colors.muted} numberOfLines={1}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {badge && badge > 0 ? (
        <Badge label={String(badge)} tone="danger" />
      ) : (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={colors.muted} />
      )}
    </Pressable>
  );
}

/** Bilgi kartı: ikonlu yumuşak band; Notice'tan farkı başlık desteklemesidir. */
export function InfoCard({
  icon,
  title,
  body,
  tone = 'accent',
  actionLabel,
  onAction,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  tone?: BadgeTone;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const tint = toneColors(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        backgroundColor: tint.soft,
      }}
    >
      <View
        style={{
          width: 34,
          height: 34,
          borderRadius: radius.sm,
          backgroundColor: colors.background,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={17} color={tint.text} />
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <AppText variant="caption" color={tint.text} style={{ fontWeight: '700' }}>
          {title}
        </AppText>
        {body ? <AppText variant="small" color={colors.textSecondary}>{body}</AppText> : null}
        {actionLabel && onAction ? (
          <PillButton
            label={actionLabel}
            onPress={onAction}
            tone={tone}
            icon="arrow-forward"
            style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Kart başlığı: küçük ikon + başlık + sağda rozet/pill. */
export function CardTitle({
  icon,
  title,
  right,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  right?: ReactNode;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      {icon ? <Ionicons name={icon} size={16} color={colors.accent} /> : null}
      <AppText variant="caption" style={{ flex: 1, fontWeight: '700' }}>
        {title}
      </AppText>
      {right}
    </View>
  );
}
