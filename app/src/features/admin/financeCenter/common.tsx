import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { fmtCoins, fmtDateTime, fmtDuration, fmtMoney, fmtNumber } from '@/features/admin/format';
import { buildFilters, hourValue, type FinanceFiltersState } from './filters';

export interface FinanceTabProps {
  state: FinanceFiltersState;
  update: (patch: Partial<FinanceFiltersState>) => void;
  adminName: string;
}

export function rpcRange(state: FinanceFiltersState, extra: Record<string, unknown> = {}) {
  return {
    p_from: state.from,
    p_to: state.to,
    p_timezone: state.timezone,
    p_hour_from: hourValue(state.hourFrom),
    p_hour_to: hourValue(state.hourTo),
    p_filters: buildFilters(state, extra),
  };
}

export function fMin(value: unknown, currency = 'USD'): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return fmtMoney(n, currency);
}

export function fMissingCost(): string {
  return 'Eksik maliyet bilgisi';
}

export function fNum(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? fmtNumber(n) : '—';
}

export function fCoins(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  return Number.isFinite(n) ? fmtCoins(n) : '—';
}

/** Metni sayısal değilse olduğu gibi döndürür; null/undefined için tire. */
export function fText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Evet' : 'Hayır';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function fDate(value: unknown): string {
  if (!value || typeof value !== 'string') return '—';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-');
    return `${d}.${m}.${y}`;
  }
  return fmtDateTime(value);
}

export function fDur(seconds: unknown): string {
  const n = Number(seconds ?? 0);
  if (!Number.isFinite(n)) return '—';
  return fmtDuration(n);
}

export function fChange(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  const n = Number(value);
  if (!Number.isFinite(n)) return '';
  return `${n > 0 ? '+' : ''}${fmtNumber(Math.round(n * 10) / 10)}%`;
}

export function UserLine({ username, userId, country }: { username?: unknown; userId?: unknown; country?: unknown }) {
  const name = username ? `@${String(username)}` : userId ? String(userId).slice(0, 8) : '—';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <AppText variant="caption" numberOfLines={1} style={{ fontWeight: '600' }}>
        {name}
      </AppText>
      {country ? (
        <AppText variant="small" color={colors.muted}>
          {String(country)}
        </AppText>
      ) : null}
    </View>
  );
}

export function ListRow({
  leading,
  title,
  subtitle,
  right,
  rightSub,
  onPress,
}: {
  leading?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  rightSub?: ReactNode;
  onPress?: () => void;
}) {
  const content = (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing.sm,
        paddingVertical: spacing.sm,
        borderTopWidth: 1,
        borderTopColor: colors.border,
      }}
    >
      {leading ? <View style={{ flexShrink: 0 }}>{leading}</View> : null}
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        {typeof title === 'string' ? (
          <AppText variant="caption" style={{ fontWeight: '600' }} numberOfLines={2}>
            {title}
          </AppText>
        ) : (
          title
        )}
        {subtitle ? (
          typeof subtitle === 'string' ? (
            <AppText variant="small" color={colors.textSecondary} numberOfLines={3}>
              {subtitle}
            </AppText>
          ) : (
            subtitle
          )
        ) : null}
      </View>
      {right || rightSub ? (
        <View style={{ alignItems: 'flex-end', maxWidth: 150 }}>
          {typeof right === 'string' ? (
            <AppText variant="caption" style={{ fontWeight: '600', textAlign: 'right' }} numberOfLines={2}>
              {right}
            </AppText>
          ) : (
            right
          )}
          {typeof rightSub === 'string' ? (
            <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'right' }} numberOfLines={2}>
              {rightSub}
            </AppText>
          ) : (
            rightSub
          )}
        </View>
      ) : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={colors.muted} /> : null}
    </View>
  );

  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => (pressed ? { opacity: 0.7 } : null)}>
      {content}
    </Pressable>
  );
}

export function TonePill({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'success' | 'danger' | 'warning' | 'accent' }) {
  const palette =
    tone === 'success'
      ? { bg: colors.successSoft, fg: colors.success }
      : tone === 'danger'
        ? { bg: colors.dangerSoft, fg: colors.danger }
        : tone === 'warning'
          ? { bg: colors.warningSoft, fg: colors.warning }
          : tone === 'accent'
            ? { bg: colors.accentSoft, fg: colors.accent }
            : { bg: colors.surfaceStrong, fg: colors.textSecondary };
  return (
    <View style={{ paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.full, backgroundColor: palette.bg }}>
      <AppText variant="small" color={palette.fg} numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

export function JsonText({ value }: { value: unknown }) {
  let text = '';
  try {
    text = JSON.stringify(value ?? null, null, 2);
  } catch {
    text = String(value);
  }
  if (text.length > 12000) text = `${text.slice(0, 12000)}\n… (kısaltıldı)`;
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md }}>
      <AppText variant="small" style={{ fontFamily: 'Courier', fontSize: 11, lineHeight: 16 }}>
        {text}
      </AppText>
    </View>
  );
}

export function RefreshPill({ onPress, loading }: { onPress: () => void; loading?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: spacing.md,
        minHeight: 32,
        borderRadius: radius.full,
        backgroundColor: colors.surfaceStrong,
      }}
    >
      <Ionicons name="refresh" size={14} color={colors.text} />
      <AppText variant="small">{loading ? 'Yükleniyor…' : 'Yenile'}</AppText>
    </Pressable>
  );
}

export function FieldInput({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'numeric' | 'decimal-pad';
}) {
  return (
    <View style={{ gap: 4 }}>
      <AppText variant="small" color={colors.textSecondary}>
        {label}
      </AppText>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType={keyboardType ?? 'default'}
        style={{
          height: 42,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          fontSize: 14,
          color: colors.text,
        }}
      />
    </View>
  );
}

export type FinanceUpdate = (patch: Partial<FinanceFiltersState>) => void;
export type FinanceSetState = Dispatch<SetStateAction<FinanceFiltersState>>;
