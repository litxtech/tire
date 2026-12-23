import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';

const borderIdle = 'rgba(255,255,255,0.16)';
const borderFilled = 'rgba(167,139,250,0.65)';
const borderFocus = 'rgba(103,232,249,0.85)';

interface OtpCodeFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** Kod uzunluğu (Supabase e-posta kodu 6 hanelidir). */
  length?: number;
  editable?: boolean;
  autoFocus?: boolean;
}

/**
 * Ayrı kutucuklarla 6 haneli doğrulama kodu girişi.
 * Görünmez tek bir `TextInput` klavye, yapıştırma ve tek seferlik kod
 * otomatik doldurmayı yönetir; kutucuklar yalnızca görsel katmandır.
 */
export function OtpCodeField({
  value,
  onChange,
  length = 6,
  editable = true,
  autoFocus = true,
}: OtpCodeFieldProps) {
  const { t } = useI18n();
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!autoFocus) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 400);
    return () => clearTimeout(timer);
  }, [autoFocus]);

  const digits = Array.from({ length }, (_, index) => value[index] ?? '');

  function handleChangeText(text: string) {
    onChange(text.replace(/\D/g, '').slice(0, length));
  }

  function handlePress() {
    if (editable) {
      inputRef.current?.focus();
    }
  }

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={handlePress}
        style={[styles.row, { direction: 'ltr' }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {digits.map((digit, index) => {
          const active = editable && focused && index === value.length;
          return (
            <View
              key={index}
              style={[
                styles.cell,
                {
                  borderColor: active
                    ? borderFocus
                    : digit
                      ? borderFilled
                      : borderIdle,
                  backgroundColor: active
                    ? 'rgba(10,14,30,0.72)'
                    : 'rgba(10,12,24,0.5)',
                  opacity: editable ? 1 : 0.5,
                },
              ]}
            >
              <AppText style={styles.digit}>{digit}</AppText>
              {active ? <View style={styles.caret} /> : null}
            </View>
          );
        })}
      </Pressable>

      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={handleChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        editable={editable}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        caretHidden
        accessibilityLabel={t('auth.verify.codeLabel')}
        style={styles.hiddenInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cell: {
    flex: 1,
    height: 58,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  digit: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 30,
  },
  caret: {
    position: 'absolute',
    bottom: 12,
    width: 16,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#67E8F9',
  },
  hiddenInput: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
    color: 'transparent',
  },
});
