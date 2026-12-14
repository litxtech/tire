import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

type IconName = keyof typeof Ionicons.glyphMap;

const placeholderColor = 'rgba(255,255,255,0.4)';
const borderIdle = 'rgba(255,255,255,0.16)';
const borderFocus = 'rgba(103,232,249,0.85)';
const borderError = 'rgba(248,113,113,0.85)';

interface GlassFieldProps extends TextInputProps {
  icon?: IconName;
  error?: string;
  secureToggle?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  fieldStyle?: StyleProp<ViewStyle>;
  right?: ReactNode;
}

/** Koyu lobi kartı üzerinde kullanılan cam görünümlü metin alanı. */
export function GlassField({
  icon,
  error,
  secureToggle,
  containerStyle,
  fieldStyle,
  right,
  style,
  onFocus,
  onBlur,
  ...rest
}: GlassFieldProps) {
  const { t, isRTL } = useI18n();
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);

  return (
    <View style={[{ gap: 5 }, containerStyle]}>
      <View
        style={[
          styles.field,
          {
            borderColor: error ? borderError : focused ? borderFocus : borderIdle,
            backgroundColor: focused ? 'rgba(10,14,30,0.72)' : 'rgba(10,12,24,0.5)',
          },
          fieldStyle,
        ]}
      >
        {icon ? (
          <Ionicons name={icon} size={18} color={focused ? '#67E8F9' : 'rgba(255,255,255,0.52)'} />
        ) : null}
        <TextInput
          placeholderTextColor={placeholderColor}
          {...rest}
          secureTextEntry={secureToggle ? hidden : rest.secureTextEntry}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            styles.fieldInput,
            isRTL ? { textAlign: 'right', writingDirection: 'rtl' } : null,
            style,
          ]}
        />
        {secureToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('auth.login.showPassword')}
            hitSlop={8}
            onPress={() => setHidden((value) => !value)}
          >
            <Ionicons
              name={hidden ? 'eye-off-outline' : 'eye-outline'}
              size={19}
              color="rgba(255,255,255,0.6)"
            />
          </Pressable>
        ) : null}
        {right}
      </View>
      {error ? (
        <AppText variant="caption" color="#FCA5A5" style={{ marginLeft: 4 }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

interface GlassSurfaceProps {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  error?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}

/** Metin alanı olmayan özel satırlar (ülke seçici vb.) için cam yüzey. */
export function GlassSurface({
  children,
  style,
  error,
  onPress,
  accessibilityLabel,
}: GlassSurfaceProps) {
  const shell = [
    styles.field,
    {
      borderColor: error ? borderError : borderIdle,
      backgroundColor: 'rgba(10,12,24,0.5)',
    },
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={({ pressed }) => [...shell, pressed ? { opacity: 0.85 } : null]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={shell}>{children}</View>;
}

interface AuthSubmitButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName | null;
}

export function AuthSubmitButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon = 'arrow-forward',
}: AuthSubmitButtonProps) {
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        { opacity: inactive ? 0.7 : 1 },
        pressed && !inactive ? { transform: [{ scale: 0.99 }] } : null,
      ]}
    >
      <LinearGradient
        colors={['#3B82F6', '#8B5CF6', '#D946EF']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={styles.submit}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <AppText color="#FFFFFF" style={{ fontSize: 16, fontWeight: '800' }}>
              {label}
            </AppText>
            {icon ? <Ionicons name={icon} size={20} color="#FFFFFF" /> : null}
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

interface AuthSecondaryButtonProps {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  icon?: IconName | null;
}

/** Koyu cam kart üzerinde ikincil (çerçeveli) eylem butonu. */
export function AuthSecondaryButton({
  label,
  onPress,
  loading = false,
  disabled = false,
  icon = null,
}: AuthSecondaryButtonProps) {
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.secondary,
        { opacity: inactive ? 0.6 : pressed ? 0.85 : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#FFFFFF" />
      ) : (
        <>
          {icon ? <Ionicons name={icon} size={18} color="rgba(255,255,255,0.85)" /> : null}
          <AppText color="rgba(255,255,255,0.88)" style={{ fontSize: 14.5, fontWeight: '700' }}>
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

export function AuthGlassLink({
  label,
  onPress,
  align = 'center',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  align?: 'center' | 'flex-start' | 'flex-end';
  disabled?: boolean;
}) {
  return (
    <View style={{ alignItems: align }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        hitSlop={8}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [{ opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
      >
        <AppText variant="caption" color="#67E8F9" style={{ fontWeight: '600' }}>
          {label}
        </AppText>
      </Pressable>
    </View>
  );
}

type NoticeTone = 'error' | 'success' | 'info';

function noticeTone(tone: NoticeTone) {
  switch (tone) {
    case 'error':
      return { icon: 'alert-circle' as const, color: '#FCA5A5', background: 'rgba(248,113,113,0.12)' };
    case 'success':
      return { icon: 'checkmark-circle' as const, color: '#4ADE80', background: 'rgba(74,222,128,0.12)' };
    case 'info':
      return { icon: 'information-circle' as const, color: '#67E8F9', background: 'rgba(103,232,249,0.1)' };
  }
}

export function AuthGlassNotice({ tone, message }: { tone: NoticeTone; message: string }) {
  const config = noticeTone(tone);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing.sm,
        backgroundColor: config.background,
        borderRadius: radius.md,
        padding: spacing.md,
      }}
    >
      <Ionicons name={config.icon} size={18} color={config.color} style={{ marginTop: 1 }} />
      <AppText variant="caption" color={config.color} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

export function AuthSectionLabel({ label }: { label: string }) {
  return (
    <AppText
      variant="small"
      color="rgba(255,255,255,0.5)"
      style={{ letterSpacing: 1.2, textTransform: 'uppercase', marginTop: 2 }}
    >
      {label}
    </AppText>
  );
}

export function AuthGlassCheckbox({
  checked,
  onToggle,
  label,
  error,
}: {
  checked: boolean;
  onToggle: () => void;
  label: ReactNode;
  error?: string;
}) {
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        onPress={onToggle}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 6,
            borderWidth: 1.5,
            borderColor: checked ? '#8B5CF6' : 'rgba(255,255,255,0.3)',
            backgroundColor: checked ? '#8B5CF6' : 'rgba(10,12,24,0.5)',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 1,
          }}
        >
          {checked ? <Ionicons name="checkmark" size={15} color="#FFFFFF" /> : null}
        </View>
        <View style={{ flex: 1 }}>
          {typeof label === 'string' ? (
            <AppText variant="caption" color="rgba(255,255,255,0.72)">
              {label}
            </AppText>
          ) : (
            label
          )}
        </View>
      </Pressable>
      {error ? (
        <AppText variant="caption" color="#FCA5A5" style={{ marginLeft: 30 }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

interface AuthChoiceOption<T extends string> {
  value: T;
  label: string;
}

export function AuthChoiceChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: AuthChoiceOption<T>[];
  value: T | null;
  onChange: (value: T | null) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(selected ? null : option.value)}
            style={{
              flex: 1,
              height: 44,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: selected ? '#A78BFA' : borderIdle,
              backgroundColor: selected ? 'rgba(139,92,246,0.22)' : 'rgba(255,255,255,0.05)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppText
              variant="body"
              color={selected ? '#EDE9FE' : 'rgba(255,255,255,0.75)'}
              style={{ fontWeight: selected ? '700' : '400' }}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function AuthGlassDivider({ label }: { label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />
      <AppText variant="caption" color="rgba(255,255,255,0.6)">
        {label}
      </AppText>
      <View style={{ flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.16)' }} />
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 50,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  } satisfies ViewStyle,
  fieldInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    paddingVertical: 0,
  } satisfies TextStyle,
  secondary: {
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    backgroundColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
  } satisfies ViewStyle,
  submit: {
    height: 52,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: spacing.sm,
    shadowColor: '#8B5CF6',
    shadowOpacity: 0.5,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
});
