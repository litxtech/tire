import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import type { ChipGaps, PublishCheck } from '../adminApi';
import { CHECK_LABELS, WARNING_LABELS } from '../adminApi';

/**
 * Yayınlama kontrol listesi. Sunucu 11 kontrolü UYGULAMA tarafında hesaplar;
 * panel yalnızca sonucu çizer. "Yayınla" düğmesinin engellenmesi de dahil hiçbir
 * kural burada YENİDEN yazılmaz — istemci hesabı ile sunucu hesabı ayrışırsa
 * yönetici yanlışlıkla yayınlar ya da boşuna bekler.
 */

export function PublishCheckList({ checks, blocking }: { checks: PublishCheck[]; blocking: number }) {
  if (!checks.length) {
    return (
      <AppText variant="caption" color={colors.muted}>
        Kontrol listesi için kaydı yenile.
      </AppText>
    );
  }
  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing.sm,
          borderRadius: radius.sm,
          padding: spacing.md,
          backgroundColor: blocking ? colors.dangerSoft : colors.accentSoft,
        }}
      >
        <Ionicons
          name={blocking ? 'close-circle' : 'checkmark-circle'}
          size={18}
          color={blocking ? colors.danger : colors.accent}
        />
        <AppText variant="caption" color={blocking ? colors.danger : colors.accent}>
          {blocking
            ? `${blocking} engel var — yayınlanamaz`
            : 'Tüm zorunlu kontroller geçti — yayınlanabilir'}
        </AppText>
      </View>
      {checks.map((check) => {
        const color = check.ok
          ? colors.success
          : check.level === 'block'
            ? colors.danger
            : colors.warning;
        return (
          <View
            key={check.key}
            style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', paddingVertical: 2 }}
          >
            <Ionicons
              name={check.ok ? 'checkmark-circle' : check.level === 'block' ? 'close-circle' : 'alert-circle'}
              size={16}
              color={color}
              style={{ marginTop: 2 }}
            />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" color={check.ok ? colors.textSecondary : color}>
                {CHECK_LABELS[check.key] ?? check.key}
                {check.level === 'warn' && !check.ok ? ' (uyarı)' : ''}
              </AppText>
              {!check.ok ? (
                <AppText variant="small" color={colors.muted}>
                  {check.detail}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

export function GapNotice({ gaps }: { gaps: ChipGaps | null | undefined }) {
  if (!gaps) return null;
  const missing = gaps.missing ?? [];
  const orphaned = gaps.orphaned ?? [];
  if (!missing.length && !orphaned.length) return null;
  return (
    <View style={{ gap: 2 }}>
      {missing.length ? (
        <AppText variant="small" color={colors.danger}>
          Metinde yazılı ama butonu tanımlı değil: {listTokens(missing)}. O dillerde buton düz
          metin olarak kalır.
        </AppText>
      ) : null}
      {orphaned.length ? (
        <AppText variant="small" color={colors.warning}>
          Buton tanımlı ama hiçbir metinde kullanılmıyor: {orphaned.map((item) => item.token).join(', ')}.
        </AppText>
      ) : null}
    </View>
  );
}

export function WarningList({ warnings }: { warnings: { key: string; items?: unknown }[] }) {
  if (!warnings.length) return null;
  return (
    <View style={{ gap: 2 }}>
      {warnings.map((warning) => (
        <AppText key={warning.key} variant="small" color={colors.warning}>
          • {WARNING_LABELS[warning.key] ?? warning.key}
        </AppText>
      ))}
    </View>
  );
}

function listTokens(missing: { locale: string; token: string }[]): string {
  return missing.map((item) => `${item.token}@${item.locale}`).join(', ');
}
