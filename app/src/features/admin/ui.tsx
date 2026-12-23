import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useCallback, useEffect, useRef, type ComponentProps, type ComponentRef, type PropsWithChildren, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import type { Tone } from './labels';

type IconName = ComponentProps<typeof Ionicons>['name'];

export function AdminPage({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={[{ flex: 1, paddingHorizontal: spacing.lg }, style]}>{children}</View>
    </SafeAreaView>
  );
}

interface AdminHeaderProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  fallbackHref?: Href;
}

export function AdminHeader({ title, subtitle, right, fallbackHref = '/admin' }: AdminHeaderProps) {
  const router = useRouter();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        paddingVertical: spacing.md,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Geri"
        hitSlop={10}
        onPress={() => (router.canGoBack() ? router.back() : router.replace(fallbackHref))}
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: colors.surface,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <AppText variant="title" numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right}
    </View>
  );
}

export function SectionTitle({ children, right }: PropsWithChildren<{ right?: ReactNode }>) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: spacing.lg,
        marginBottom: spacing.sm,
      }}
    >
      <AppText variant="heading">{children}</AppText>
      {right}
    </View>
  );
}

interface StatTileProps {
  label: string;
  value: string;
  hint?: string;
  tone?: 'default' | 'accent' | 'success' | 'danger';
}

function statTone(tone: NonNullable<StatTileProps['tone']>): string {
  switch (tone) {
    case 'accent':
      return colors.accent;
    case 'success':
      return colors.success;
    case 'danger':
      return colors.danger;
    default:
      return colors.text;
  }
}

export function StatTile({ label, value, hint, tone = 'default' }: StatTileProps) {
  const longValue = value.length > 13;
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '46%',
        minHeight: 88,
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
        padding: spacing.md,
        justifyContent: 'space-between',
        gap: 4,
      }}
    >
      <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
        {label}
      </AppText>
      <AppText
        variant={longValue ? 'heading' : 'title'}
        color={statTone(tone)}
        numberOfLines={2}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={longValue ? { fontWeight: '700', lineHeight: 21 } : { lineHeight: 28 }}
      >
        {value}
      </AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted} numberOfLines={2}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function StatGrid({ children }: PropsWithChildren) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}

export function SectionCard({
  title,
  subtitle,
  right,
  children,
}: PropsWithChildren<{ title?: string; subtitle?: string; right?: ReactNode }>) {
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            {title ? <AppText variant="heading">{title}</AppText> : null}
            {subtitle ? (
              <AppText variant="small" color={colors.textSecondary}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function KeyValueList({ rows }: { rows: Array<{ label: string; value: ReactNode }> }) {
  return (
    <View>
      {rows.map((row, index) => (
        <View
          key={row.label}
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: spacing.md,
            paddingVertical: spacing.sm,
            borderTopWidth: index === 0 ? 0 : StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
          }}
        >
          <AppText variant="caption" color={colors.textSecondary} style={{ flexShrink: 0 }}>
            {row.label}
          </AppText>
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            {typeof row.value === 'string' ? (
              <AppText variant="caption" style={{ textAlign: 'right' }}>
                {row.value}
              </AppText>
            ) : (
              row.value
            )}
          </View>
        </View>
      ))}
    </View>
  );
}

export function StatusBadge({ label, tone }: { label: string; tone: Tone }) {
  return <Badge label={label} tone={tone} />;
}

interface ChipOption {
  value: string;
  label: string;
}

export function ChipBar({
  options,
  value,
  onChange,
  scroll = true,
  style,
}: {
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Record<string, number>>({});

  const scrollToActive = useCallback(
    (animated: boolean) => {
      const x = positions.current[value];
      if (typeof x !== 'number' || !scrollRef.current) return;
      scrollRef.current.scrollTo({ x: Math.max(0, x - spacing.lg), animated });
    },
    [value],
  );

  useEffect(() => {
    const handle = requestAnimationFrame(() => scrollToActive(true));
    return () => cancelAnimationFrame(handle);
  }, [scrollToActive]);

  const content = (
    <View style={{ flexDirection: 'row', flexWrap: scroll ? 'nowrap' : 'wrap', gap: spacing.sm }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value || 'all'}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onLayout={(event) => {
              positions.current[option.value] = event.nativeEvent.layout.x;
              if (active) requestAnimationFrame(() => scrollToActive(false));
            }}
            onPress={() => onChange(option.value)}
            style={{
              minHeight: 40,
              paddingHorizontal: spacing.lg,
              borderRadius: radius.full,
              backgroundColor: active ? colors.text : colors.surface,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText variant="caption" color={active ? colors.background : colors.text}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );

  if (!scroll) return content;
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[{ flexGrow: 0, flexShrink: 0 }, style]}
      contentContainerStyle={{ alignItems: 'center' }}
    >
      {content}
    </ScrollView>
  );
}

/** İki veya daha fazla alt görünümü tek satırda bölen segment denetimi. */
export function SegmentedControl({
  options,
  value,
  onChange,
}: {
  options: ChipOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        padding: 4,
        borderRadius: radius.full,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
      }}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              flex: 1,
              minHeight: 38,
              paddingHorizontal: spacing.md,
              borderRadius: radius.full,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: active ? colors.text : 'transparent',
            }}
          >
            <AppText
              variant="caption"
              color={active ? colors.background : colors.textSecondary}
              style={{ fontWeight: active ? '700' : '500' }}
              numberOfLines={1}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        height: 46,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
      }}
    >
      <Ionicons name="search" size={18} color={colors.muted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCorrect={false}
        autoCapitalize="none"
        style={{ flex: 1, fontSize: 15, color: colors.text, paddingVertical: 0 }}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Aramayı temizle" onPress={() => onChangeText('')} hitSlop={8}>
          <Ionicons name="close-circle" size={18} color={colors.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Pager({
  total,
  limit,
  offset,
  onChange,
}: {
  total: number;
  limit: number;
  offset: number;
  onChange: (offset: number) => void;
}) {
  if (total <= limit) {
    return (
      <AppText variant="small" color={colors.muted} style={{ textAlign: 'center', paddingVertical: spacing.md }}>
        {total} kayıt
      </AppText>
    );
  }
  const start = Math.min(offset + 1, total);
  const end = Math.min(offset + limit, total);
  const canPrev = offset > 0;
  const canNext = offset + limit < total;
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: spacing.sm,
        gap: spacing.md,
      }}
    >
      <PagerButton label="Önceki" icon="chevron-back" disabled={!canPrev} onPress={() => onChange(Math.max(0, offset - limit))} />
      <AppText variant="small" color={colors.textSecondary}>
        {start}–{end} / {total}
      </AppText>
      <PagerButton label="Sonraki" icon="chevron-forward" disabled={!canNext} onPress={() => onChange(offset + limit)} />
    </View>
  );
}

function PagerButton({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: IconName;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 40,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        paddingHorizontal: spacing.md,
        borderRadius: radius.md,
        backgroundColor: colors.surface,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Ionicons name={icon} size={16} color={colors.text} />
      <AppText variant="caption">{label}</AppText>
    </Pressable>
  );
}

export function LoadingBlock({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.xxl, gap: spacing.sm }}>
      <ActivityIndicator color={colors.accent} />
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
    </View>
  );
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View
      style={{
        backgroundColor: colors.dangerSoft,
        borderRadius: radius.md,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' }}>
        <Ionicons name="alert-circle" size={18} color={colors.danger} style={{ marginTop: 1 }} />
        <AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>
          {message}
        </AppText>
      </View>
      <Button label="Tekrar dene" variant="secondary" onPress={onRetry} />
    </View>
  );
}

export function EmptyBlock({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.xs }}>
      <Ionicons name="file-tray-outline" size={28} color={colors.muted} />
      <AppText variant="body">{title}</AppText>
      {hint ? (
        <AppText variant="caption" color={colors.textSecondary} style={{ textAlign: 'center' }}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function InfoBanner({ tone = 'info', children }: PropsWithChildren<{ tone?: 'info' | 'warning' | 'danger' }>) {
  const palette =
    tone === 'warning'
      ? { bg: colors.warningSoft, fg: colors.warning, icon: 'warning' as IconName }
      : tone === 'danger'
        ? { bg: colors.dangerSoft, fg: colors.danger, icon: 'alert-circle' as IconName }
        : { bg: colors.accentSoft, fg: colors.accent, icon: 'information-circle' as IconName };
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: palette.bg,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={palette.icon} size={18} color={palette.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" color={palette.fg}>
          {children}
        </AppText>
      </View>
    </View>
  );
}

export function ActionPill({
  label,
  icon,
  tone = 'accent',
  disabled,
  onPress,
}: {
  label: string;
  icon?: IconName;
  tone?: 'accent' | 'danger' | 'neutral';
  disabled?: boolean;
  onPress: () => void;
}) {
  const palette =
    tone === 'danger'
      ? { bg: colors.dangerSoft, fg: colors.danger }
      : tone === 'neutral'
        ? { bg: colors.surfaceStrong, fg: colors.text }
        : { bg: colors.accentSoft, fg: colors.accent };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.xs,
        paddingHorizontal: spacing.lg,
        borderRadius: radius.full,
        backgroundColor: palette.bg,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {icon ? <Ionicons name={icon} size={16} color={palette.fg} /> : null}
      <AppText variant="caption" color={palette.fg}>
        {label}
      </AppText>
    </Pressable>
  );
}

interface SheetProps extends PropsWithChildren {
  visible: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  footer?: ReactNode;
  scroll?: boolean;
}

export function Sheet({ visible, title, subtitle, onClose, footer, scroll = true, children }: SheetProps) {
  const { height } = useWindowDimensions();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={{
            maxHeight: height * 0.9,
            backgroundColor: colors.background,
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            paddingTop: spacing.sm,
          }}
        >
          <View style={{ alignItems: 'center', paddingVertical: spacing.sm }}>
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
          </View>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: spacing.md,
              paddingHorizontal: spacing.xl,
              paddingBottom: spacing.md,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="title">{title}</AppText>
              {subtitle ? (
                <AppText variant="caption" color={colors.textSecondary}>
                  {subtitle}
                </AppText>
              ) : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Kapat" hitSlop={10} onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.muted} />
            </Pressable>
          </View>
          {scroll ? (
            <ScrollView
              contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingBottom: spacing.lg, gap: spacing.md }}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>
          ) : (
            <View style={{ paddingHorizontal: spacing.xl, gap: spacing.md }}>{children}</View>
          )}
          {footer ? (
            <View
              style={{
                padding: spacing.xl,
                paddingTop: spacing.md,
                borderTopWidth: StyleSheet.hairlineWidth,
                borderTopColor: colors.border,
              }}
            >
              {footer}
            </View>
          ) : (
            <View style={{ height: spacing.xl }} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface ReasonSheetProps {
  visible: boolean;
  title: string;
  description?: string;
  reason: string;
  onChangeReason: (value: string) => void;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  confirmDisabled?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  maxReasonLength?: number;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}

export function ReasonSheet({
  visible,
  title,
  description,
  reason,
  onChangeReason,
  confirmLabel = 'Onayla',
  danger = false,
  busy = false,
  error,
  confirmDisabled = false,
  reasonLabel = 'İşlem nedeni (zorunlu)',
  reasonPlaceholder = 'Nedenini kısaca yazın…',
  maxReasonLength = 500,
  onCancel,
  onConfirm,
  children,
}: ReasonSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={title}
      subtitle={description}
      onClose={() => {
        if (!busy) onCancel();
      }}
      footer={
        <View style={{ gap: spacing.sm }}>
          {error ? (
            <AppText variant="caption" color={colors.danger}>
              {error}
            </AppText>
          ) : null}
          <Button
            label={busy ? 'İşleniyor…' : confirmLabel}
            variant={danger ? 'danger' : 'primary'}
            loading={busy}
            disabled={confirmDisabled}
            onPress={onConfirm}
          />
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      }
    >
      {children}
      <AppText variant="caption" color={colors.textSecondary}>
        {reasonLabel}
      </AppText>
      <TextInput
        value={reason}
        onChangeText={onChangeReason}
        placeholder={reasonPlaceholder}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={maxReasonLength}
        style={{
          minHeight: 84,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          padding: spacing.md,
          fontSize: 15,
          color: colors.text,
          textAlignVertical: 'top',
        }}
      />
      <InfoBanner>Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.</InfoBanner>
    </Sheet>
  );
}

export function TabsBar({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ key: string; label: string }>;
  value: string;
  onChange: (key: string) => void;
}) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const positions = useRef<Record<string, number>>({});

  const scrollToActive = useCallback(
    (animated: boolean) => {
      const x = positions.current[value];
      if (typeof x !== 'number' || !scrollRef.current) return;
      scrollRef.current.scrollTo({ x: Math.max(0, x - spacing.lg), animated });
    },
    [value],
  );

  useEffect(() => {
    const handle = requestAnimationFrame(() => scrollToActive(true));
    return () => cancelAnimationFrame(handle);
  }, [scrollToActive]);

  return (
    <View style={{ marginBottom: spacing.sm }}>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0 }}
        contentContainerStyle={{ alignItems: 'center', paddingRight: spacing.lg }}
      >
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {tabs.map((tab) => {
            const active = tab.key === value;
            return (
              <Pressable
                key={tab.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onLayout={(event) => {
                  positions.current[tab.key] = event.nativeEvent.layout.x;
                  if (active) requestAnimationFrame(() => scrollToActive(false));
                }}
                onPress={() => onChange(tab.key)}
                style={{
                  minHeight: 40,
                  paddingHorizontal: spacing.lg,
                  borderRadius: radius.full,
                  backgroundColor: active ? colors.accent : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText
                  variant="caption"
                  color={active ? colors.onPrimary : colors.textSecondary}
                  style={{ fontWeight: active ? '700' : '500' }}
                >
                  {tab.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
