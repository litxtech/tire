import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { fmtMoney } from '../format';
import { InfoBanner, Sheet } from '../ui';

export function money(minor: number | null | undefined, currency: string | null | undefined): string {
  return fmtMoney(minor, currency || 'USD');
}

export function RowCard({
  title,
  subtitle,
  leading,
  right,
  footer,
  onPress,
}: {
  title: string;
  subtitle?: string;
  /** Başlığın solundaki slot (örn. ajans/kullanıcı avatarı). */
  leading?: ReactNode;
  right?: ReactNode;
  footer?: ReactNode;
  onPress?: () => void;
}) {
  const body = (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.sm,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
        {leading}
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="heading" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
        {right}
      </View>
      {footer}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>
      {body}
    </Pressable>
  );
}

export function Field({ label, hint, children }: PropsWithChildren<{ label: string; hint?: string }>) {
  return (
    <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.textSecondary}>
        {label}
      </AppText>
      {children}
      {hint ? (
        <AppText variant="small" color={colors.muted}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

export function TextBox({
  value,
  onChangeText,
  placeholder,
  multiline,
  maxLength,
  keyboardType = 'default',
  autoCapitalize = 'none',
  editable = true,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: 'default' | 'number-pad' | 'numeric' | 'url' | 'email-address';
  autoCapitalize?: 'none' | 'characters' | 'sentences';
  editable?: boolean;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      multiline={multiline}
      maxLength={maxLength}
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize}
      editable={editable}
      style={{
        minHeight: multiline ? 84 : 46,
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        paddingHorizontal: spacing.md,
        paddingVertical: multiline ? spacing.md : 0,
        fontSize: 15,
        color: colors.text,
        textAlignVertical: multiline ? 'top' : 'center',
      }}
    />
  );
}

interface ActionSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  description?: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  confirmDisabled?: boolean;
  showReason?: boolean;
  reasonRequired?: boolean;
  reason: string;
  onChangeReason: (value: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  children?: ReactNode;
}

/**
 * Ortak işlem onay sayfası. Gerekçe zorunluysa buton, 3 karakterden kısa
 * gerekçeyle pasif kalır; isteğe bağlı olduğunda çağıran taraf yönetir.
 */
export function ActionSheet({
  visible,
  title,
  subtitle,
  description,
  confirmLabel = 'Onayla',
  danger = false,
  busy = false,
  error,
  confirmDisabled = false,
  showReason = true,
  reasonRequired = true,
  reason,
  onChangeReason,
  onCancel,
  onConfirm,
  children,
}: ActionSheetProps) {
  return (
    <Sheet
      visible={visible}
      title={title}
      subtitle={subtitle}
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
            disabled={
              busy ||
              confirmDisabled ||
              (reasonRequired && reason.trim().length < 3 && showReason)
            }
            onPress={onConfirm}
          />
          <Button label="Vazgeç" variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      }
    >
      {children}
      {description ? (
        <AppText variant="caption" color={colors.textSecondary}>
          {description}
        </AppText>
      ) : null}
      {showReason ? (
        <>
          <AppText variant="caption" color={colors.textSecondary}>
            {reasonRequired ? 'İşlem nedeni (zorunlu)' : 'İşlem nedeni (isteğe bağlı)'}
          </AppText>
          <TextBox
            value={reason}
            onChangeText={onChangeReason}
            placeholder="Nedenini kısaca yazın…"
            multiline
            maxLength={500}
          />
        </>
      ) : null}
      <InfoBanner>Bu işlem yönetici denetim kaydına (kim, ne zaman, gerekçe) yazılır.</InfoBanner>
    </Sheet>
  );
}
