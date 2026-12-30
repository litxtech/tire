import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';
import { useI18n } from '@/i18n';
import { colors, spacing } from './palette';
import { AppText, Badge } from './shell';

/**
 * Komuta merkezi ekranlarının (ekip, başvurular, görevler, devralma) ortak
 * küçük parçaları: potansiyel derecesi, çevrimiçi noktası ve istatistik kutusu.
 * Sunucunun döndürdüğü derece dizesi burada yalnızca renge/etikete çevrilir.
 */

export type Grade = 'good' | 'normal' | 'bad';

export function normalizeGrade(grade: string | null | undefined): Grade {
  if (grade === 'good' || grade === 'normal' || grade === 'bad') return grade;
  return 'bad';
}

export function gradeTone(grade: string | null | undefined): 'success' | 'warning' | 'danger' {
  const g = normalizeGrade(grade);
  return g === 'good' ? 'success' : g === 'normal' ? 'warning' : 'danger';
}

export function GradeBadge({ grade, score }: { grade: string | null | undefined; score?: number | null }) {
  const { t } = useI18n();
  const g = normalizeGrade(grade);
  const label = t(
    g === 'good'
      ? 'agency.command.gradeGood'
      : g === 'normal'
        ? 'agency.command.gradeNormal'
        : 'agency.command.gradeBad'
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs }}>
      <Badge tone={gradeTone(g)} label={label} />
      {score !== undefined && score !== null ? (
        <AppText variant="small" color={colors.textSecondary}>
          {t('agency.command.score', { score: Math.round(score) })}
        </AppText>
      ) : null}
    </View>
  );
}

/** Avatar üzerine binen canlı durum noktası: yeşil = çevrimiçi, gri = değil. */
export function LiveDot({ online, size = 11 }: { online: boolean; size?: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: online ? colors.success : colors.muted,
        borderWidth: 2,
        borderColor: colors.background,
      }}
    />
  );
}

export type StatTone = 'default' | 'success' | 'warning' | 'danger' | 'accent' | 'coin';

const STAT_TONE_COLOR: Record<StatTone, string> = {
  default: colors.text,
  success: colors.success,
  warning: colors.warning,
  danger: colors.danger,
  accent: colors.accent,
  coin: colors.coin,
};

/** Küçük istatistik kutusu: ikon, etiket ve değer tek sütunda. */
export function StatTile({
  icon,
  label,
  value,
  tone = 'default',
  hint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  tone?: StatTone;
  hint?: string;
}) {
  return (
    <View
      style={{
        flexGrow: 1,
        flexBasis: '47%',
        minWidth: 140,
        gap: 4,
        padding: spacing.md,
        borderRadius: 14,
        backgroundColor: colors.surfaceStrong,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.06)',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons
          name={icon}
          size={14}
          color={tone === 'default' ? colors.textSecondary : STAT_TONE_COLOR[tone]}
        />
        <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>
          {label}
        </AppText>
      </View>
      <AppText variant="heading" color={STAT_TONE_COLOR[tone]} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </AppText>
      {hint ? (
        <AppText variant="small" color={colors.muted} numberOfLines={1}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

/** Sunucudaki ad-soyad ikilisinden görünen ad üretir; boşsa @kullanıcı adına düşer. */
export function personName(
  first: string | null | undefined,
  last: string | null | undefined,
  username: string | null | undefined
): string {
  const full = [first, last]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ');
  if (full) return full;
  return username ? `@${username}` : '—';
}
