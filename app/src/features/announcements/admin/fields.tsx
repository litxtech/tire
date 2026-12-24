import { Ionicons } from '@expo/vector-icons';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useWizardReveal } from './WizardScroll';

/**
 * Duyuru yönetimi panelinin küçük alan bileşenleri. Mevcut admin ekranlarında
 * her ekran kendi Field'ını tanımlıyor; duyuru sihirbazı yedi adımda aynı
 * alanları tekrar tekrar kullandığı için tek yerde toplandı.
 */

export function Field({
  label,
  hint,
  children,
  right,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <AppText variant="caption" color={colors.textSecondary} style={{ flex: 1 }}>
          {label}
        </AppText>
        {right}
      </View>
      {children}
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const inputStyle = {
  borderRadius: radius.sm,
  borderWidth: 1,
  borderColor: colors.border,
  backgroundColor: colors.surface,
  paddingHorizontal: spacing.md,
  paddingVertical: spacing.sm,
  fontSize: 15,
  color: colors.text,
  minHeight: 44,
  textAlignVertical: 'top' as const,
};

export function TextRow({
  label,
  value,
  onChange,
  placeholder,
  hint,
  multiline = false,
  maxLength,
  autoCapitalize = 'sentences',
  right,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  maxLength?: number;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  right?: ReactNode;
}) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const reveal = useWizardReveal();
  return (
    <Field label={label} hint={hint} right={right}>
      <TextInput
        ref={ref}
        onFocus={() => reveal(ref)}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline={multiline}
        maxLength={maxLength}
        autoCapitalize={autoCapitalize}
        autoCorrect
        style={[inputStyle, multiline ? { minHeight: 92 } : null]}
      />
      {typeof maxLength === 'number' ? (
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'right' }}>
          {value.length}/{maxLength}
        </AppText>
      ) : null}
    </Field>
  );
}

/**
 * Metin alanı + imleç konumunu da bildiren sürüm: çip token'ı "istediği yere"
 * eklenmeli, bu yüzden imlecin nerede olduğu istemcide tutulur.
 */
export function CaretTextRow({
  label,
  value,
  onChange,
  onCaret,
  placeholder,
  hint,
  minHeight = 110,
  maxLength,
  trailing,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onCaret: (position: number) => void;
  placeholder?: string;
  hint?: string;
  minHeight?: number;
  maxLength?: number;
  trailing?: ReactNode;
}) {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const reveal = useWizardReveal();
  return (
    <Field label={label} hint={hint} right={trailing}>
      <TextInput
        ref={ref}
        onFocus={() => reveal(ref)}
        value={value}
        onChangeText={onChange}
        onSelectionChange={(event) => onCaret(event.nativeEvent.selection.start ?? 0)}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        multiline
        maxLength={maxLength}
        autoCorrect
        style={[inputStyle, { minHeight }]}
      />
      {typeof maxLength === 'number' ? (
        <AppText variant="small" color={colors.muted} style={{ textAlign: 'right' }}>
          {value.length}/{maxLength}
        </AppText>
      ) : null}
    </Field>
  );
}

export function NumberRow({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  hint,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  hint?: string;
  suffix?: string;
}) {
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)));
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const reveal = useWizardReveal();
  return (
    <Field label={label} hint={hint}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <StepButton icon="remove" onPress={() => onChange(clamp(value - step))} />
        <TextInput
          ref={ref}
          onFocus={() => reveal(ref)}
          value={String(value)}
          keyboardType="number-pad"
          onChangeText={(raw) => {
            const parsed = Number(raw.replace(/\D/g, ''));
            if (Number.isFinite(parsed) && raw !== '') onChange(clamp(parsed));
          }}
          style={[inputStyle, { flex: 1, textAlign: 'center', minHeight: 44 }]}
        />
        {suffix ? (
          <AppText variant="caption" color={colors.textSecondary}>
            {suffix}
          </AppText>
        ) : null}
        <StepButton icon="add" onPress={() => onChange(clamp(value + step))} />
      </View>
    </Field>
  );
}

function StepButton({ icon, onPress }: { icon: 'add' | 'remove'; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Artır' : 'Azalt'}
      onPress={onPress}
      hitSlop={6}
      style={{
        width: 40,
        height: 44,
        borderRadius: radius.sm,
        backgroundColor: colors.surfaceStrong,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

export function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.md,
        borderRadius: radius.sm,
        backgroundColor: colors.surface,
        padding: spacing.md,
      }}
    >
      <View style={{ flex: 1 }}>
        <AppText variant="caption">{label}</AppText>
        {hint ? (
          <AppText variant="small" color={colors.muted}>
            {hint}
          </AppText>
        ) : null}
      </View>
      {/* Dokunma satırın kendisinde: Switch'i devre dışı bırakmak erişilebilirliği bozmaz. */}
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.accent }}
        accessibilityLabel={label}
      />
    </Pressable>
  );
}

export interface PickOption {
  value: string;
  label: string;
  hint?: string;
}

/** Tek seçim listesi; uzun seçeneklerde Sheet içinde kullanılır. */
export function OptionList({
  options,
  value,
  onChange,
}: {
  options: PickOption[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <View style={{ gap: spacing.xs }}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              borderRadius: radius.sm,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: active ? colors.accent : colors.border,
              backgroundColor: active ? colors.accentSoft : colors.surface,
              padding: spacing.md,
              minHeight: 48,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="caption" style={{ fontWeight: active ? '700' : '500' }}>
                {option.label}
              </AppText>
              {option.hint ? (
                <AppText variant="small" color={colors.textSecondary}>
                  {option.hint}
                </AppText>
              ) : null}
            </View>
            <Ionicons
              name={active ? 'radio-button-on' : 'radio-button-off'}
              size={18}
              color={active ? colors.accent : colors.muted}
            />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Çoklu seçim satırı (ülke, dil, segment). */
export function MultiOptionRow({
  label,
  hint,
  selected,
  onToggle,
  icon,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onToggle: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      onPress={onToggle}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        borderRadius: radius.sm,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: selected ? colors.accent : colors.border,
        backgroundColor: selected ? colors.accentSoft : colors.surface,
        padding: spacing.md,
        minHeight: 48,
      }}
    >
      {icon ? <Ionicons name={icon} size={17} color={selected ? colors.accent : colors.muted} /> : null}
      <View style={{ flex: 1 }}>
        <AppText variant="caption">{label}</AppText>
        {hint ? (
          <AppText variant="small" color={colors.muted}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Ionicons
        name={selected ? 'checkbox' : 'square-outline'}
        size={19}
        color={selected ? colors.accent : colors.muted}
      />
    </Pressable>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{children}</View>;
}
