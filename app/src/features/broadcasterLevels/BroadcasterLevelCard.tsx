import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { colors, radius, spacing } from '@/constants/theme';
import { useI18n } from '@/i18n';
import type { BroadcasterLevelInfo, BroadcasterLevelRef } from './types';
import { broadcasterPalette } from './palettes';

function localizedName(level: BroadcasterLevelRef, language: string): string {
  return level.name[language] ?? level.name.en ?? level.name.tr ?? level.code;
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function progress(info: BroadcasterLevelInfo) {
  const next = info.nextLevel;
  const current = info.level;
  if (!next) {
    return { minutesRatio: 1, daysRatio: 1 };
  }
  const baseMinutes = current?.minCallMinutes ?? 0;
  const baseDays = current?.minActiveDays ?? 0;
  return {
    minutesRatio: clampRatio(
      (info.totalMinutes - baseMinutes) / Math.max(1, next.minCallMinutes - baseMinutes)
    ),
    daysRatio: clampRatio(
      (info.activeDays - baseDays) / Math.max(1, next.minActiveDays - baseDays)
    ),
  };
}

/** İnce degrade kenarlı yayıncı seviyesi çipi. */
export function BroadcasterLevelBadge({
  info,
  compact = false,
  tone = 'light',
  showStats = false,
}: {
  info: BroadcasterLevelInfo | null;
  compact?: boolean;
  tone?: 'light' | 'dark';
  showStats?: boolean;
}) {
  const { t, language, formatNumber } = useI18n();
  const level = info?.level ?? null;
  const palette = broadcasterPalette(level?.code ?? info?.nextLevel?.code);
  const name = level
    ? localizedName(level, language) || level.code
    : t('broadcasterLevel.noLevelYet');
  const stats =
    showStats && info
      ? `${formatNumber(info.totalMinutes)} ${t('broadcasterLevel.minUnit')} · ${formatNumber(info.activeDays)} ${t('broadcasterLevel.dayUnit')}`
      : null;
  const textColor = tone === 'dark' ? '#FFFFFF' : colors.text;
  const subColor = tone === 'dark' ? 'rgba(255,255,255,0.78)' : colors.textSecondary;
  const iconSize = compact ? 17 : 21;

  return (
    <LinearGradient
      colors={palette.colors}
      locations={[0, 0.34, 0.68, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: radius.full, padding: 1.4, maxWidth: '100%' }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: compact ? 4 : 6,
          paddingLeft: compact ? 3.5 : 4,
          paddingRight: compact ? 8 : 11,
          paddingVertical: compact ? 2.5 : 4,
          borderRadius: radius.full,
          backgroundColor: tone === 'dark' ? 'rgba(14,12,22,0.88)' : colors.surface,
          maxWidth: '100%',
        }}
      >
        <LinearGradient
          colors={[palette.colors[1], palette.colors[2]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: iconSize,
            height: iconSize,
            borderRadius: radius.full,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={palette.icon} size={compact ? 10 : 12} color="#FFFFFF" />
        </LinearGradient>
        <AppText
          color={textColor}
          numberOfLines={1}
          style={{
            fontWeight: '800',
            fontSize: compact ? 10.5 : 12,
            flexShrink: 1,
          }}
        >
          {name}
        </AppText>
        {stats ? (
          <>
            <View
              style={{
                width: 3,
                height: 3,
                borderRadius: 1.5,
                backgroundColor: subColor,
                opacity: 0.65,
              }}
            />
            <AppText
              color={subColor}
              numberOfLines={1}
              style={{
                fontWeight: '700',
                fontSize: 10.5,
                fontVariant: ['tabular-nums'],
                flexShrink: 1,
              }}
            >
              {stats}
            </AppText>
          </>
        ) : null}
      </View>
    </LinearGradient>
  );
}

/**
 * Ziyaret edilen kadın yayıncı profilindeki seviye çipi: profil rozetleriyle
 * aynı yükseklikte, tema yüzeyli tek satırlık modern kapsül. Seviye adı,
 * sonraki kademeye dakika/gün ilerlemesi veya en yüksek seviye etiketi görünür.
 */
export function BroadcasterLevelBar({ info }: { info: BroadcasterLevelInfo }) {
  const { t, language, formatNumber } = useI18n();
  const current = info.level;
  const next = info.nextLevel;
  const palette = broadcasterPalette(current?.code ?? next?.code);
  const name = current
    ? localizedName(current, language) || current.code
    : t('broadcasterLevel.noLevelYet');
  const detail = next
    ? `${formatNumber(Math.min(info.totalMinutes, next.minCallMinutes))}/${formatNumber(next.minCallMinutes)} ${t('broadcasterLevel.minUnit')} · ${formatNumber(Math.min(info.activeDays, next.minActiveDays))}/${formatNumber(next.minActiveDays)} ${t('broadcasterLevel.dayUnit')}`
    : t('broadcasterLevel.maxShort');
  const nextLabel = next
    ? t('broadcasterLevel.nextGoal', {
        level: localizedName(next, language) || next.code,
        minutes: formatNumber(next.minCallMinutes),
        days: formatNumber(next.minActiveDays),
      })
    : t('broadcasterLevel.highestLevel');

  return (
    <LinearGradient
      colors={palette.colors}
      locations={[0, 0.34, 0.68, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      accessibilityLabel={`${t('broadcasterLevel.title')}: ${name}. ${nextLabel}`}
      style={{ borderRadius: radius.full, padding: 1.5, maxWidth: '100%' }}
    >
      <View
        style={{
          height: 32,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 6,
          paddingLeft: 4.5,
          paddingRight: 11,
          borderRadius: radius.full,
          backgroundColor: colors.surface,
          maxWidth: '100%',
        }}
      >
        <LinearGradient
          colors={[palette.colors[1], palette.colors[2]]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: 23,
            height: 23,
            borderRadius: 11.5,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={palette.icon} size={13} color="#FFFFFF" />
        </LinearGradient>
        <AppText
          color={colors.text}
          numberOfLines={1}
          style={{ fontSize: 12, fontWeight: '800' }}
        >
          {name}
        </AppText>
        <View
          style={{
            width: 3,
            height: 3,
            borderRadius: 1.5,
            backgroundColor: colors.muted,
            opacity: 0.7,
          }}
        />
        <AppText
          color={colors.textSecondary}
          numberOfLines={1}
          style={{
            fontSize: 11,
            fontWeight: '700',
            fontVariant: ['tabular-nums'],
            flexShrink: 1,
          }}
        >
          {detail}
        </AppText>
      </View>
    </LinearGradient>
  );
}

/** Kendi profilindeki yayıncı seviyesi kartı (eski coin seviye kartının yerine). */
export function BroadcasterLevelCard({ info }: { info: BroadcasterLevelInfo }) {
  const { t, language, formatNumber } = useI18n();
  const current = info.level;
  const next = info.nextLevel;
  const palette = broadcasterPalette(current?.code ?? next?.code);
  const name = current
    ? localizedName(current, language) || current.code
    : t('broadcasterLevel.noLevelYet');
  const bars = progress(info);
  const bright = palette.colors[3];
  const brightAlt = palette.colors[2];

  return (
    <LinearGradient
      colors={palette.colors}
      locations={[0, 0.34, 0.68, 1]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{
        marginTop: spacing.md,
        borderRadius: radius.lg,
        padding: 1.8,
      }}
    >
      <View
        style={{
          borderRadius: radius.lg - 1.5,
          backgroundColor: '#14111F',
          paddingHorizontal: 13,
          paddingVertical: 12,
          gap: 10,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            end: -8,
            top: -8,
            opacity: 0.5,
          }}
        >
          <MaterialCommunityIcons name="crown" size={64} color="rgba(255,255,255,0.08)" />
        </View>
        <LinearGradient
          colors={[palette.soft, 'rgba(0,0,0,0)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 80 }}
          pointerEvents="none"
        />

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
          <LinearGradient
            colors={[palette.colors[1], palette.colors[2]]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{
              width: 40,
              height: 40,
              borderRadius: 13,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.45)',
            }}
          >
            <Ionicons name={palette.icon} size={20} color="#FFFFFF" />
          </LinearGradient>
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <AppText
              color={bright}
              numberOfLines={1}
              style={{
                fontSize: 8.5,
                fontWeight: '800',
                letterSpacing: 0.9,
                textTransform: 'uppercase',
              }}
            >
              {t('broadcasterLevel.title')}
            </AppText>
            <AppText
              color="#FFFFFF"
              numberOfLines={1}
              style={{ fontSize: 16, fontWeight: '800' }}
            >
              {name}
            </AppText>
          </View>
          {current ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 5,
                borderRadius: radius.full,
                backgroundColor: 'rgba(255,255,255,0.1)',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.14)',
              }}
            >
              <Ionicons name={palette.icon} size={11} color={bright} />
              <AppText color="#FFFFFF" style={{ fontSize: 10, fontWeight: '800' }}>
                {current.code.toUpperCase()}
              </AppText>
            </View>
          ) : null}
        </View>

        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          <StatPill
            icon="time-outline"
            color={bright}
            label={t('broadcasterLevel.totalMinutes')}
            value={t('broadcasterLevel.minutesValue', {
              minutes: formatNumber(info.totalMinutes),
            })}
          />
          <StatPill
            icon="calendar-outline"
            color={brightAlt}
            label={t('broadcasterLevel.activeDays')}
            value={t('broadcasterLevel.daysValue', {
              days: formatNumber(info.activeDays),
            })}
          />
        </View>

        {next ? (
          <View style={{ gap: 7 }}>
            <AppText
              color="rgba(255,255,255,0.74)"
              numberOfLines={2}
              style={{ fontSize: 11, fontWeight: '600' }}
            >
              {t('broadcasterLevel.nextGoal', {
                level: localizedName(next, language) || next.code,
                minutes: formatNumber(next.minCallMinutes),
                days: formatNumber(next.minActiveDays),
              })}
            </AppText>
            <ProgressRow
              icon="time-outline"
              color={bright}
              ratio={bars.minutesRatio}
              label={t('broadcasterLevel.minuteProgress', {
                current: formatNumber(info.totalMinutes),
                next: formatNumber(next.minCallMinutes),
                unit: t('broadcasterLevel.minUnit'),
              })}
            />
            <ProgressRow
              icon="calendar-outline"
              color={brightAlt}
              ratio={bars.daysRatio}
              label={t('broadcasterLevel.dayProgress', {
                current: formatNumber(info.activeDays),
                next: formatNumber(next.minActiveDays),
                unit: t('broadcasterLevel.dayUnit'),
              })}
            />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="trophy" size={14} color={bright} />
            <AppText
              color="rgba(255,255,255,0.86)"
              style={{ fontSize: 11.5, fontWeight: '700' }}
            >
              {t('broadcasterLevel.highestLevel')}
            </AppText>
          </View>
        )}
      </View>
    </LinearGradient>
  );
}

function StatPill({
  icon,
  color,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  label: string;
  value: string;
}) {
  return (
    <View
      style={{
        flex: 1,
        gap: 2,
        paddingHorizontal: 9,
        paddingVertical: 7,
        borderRadius: radius.md,
        backgroundColor: 'rgba(255,255,255,0.07)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.09)',
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Ionicons name={icon} size={11} color={color} />
        <AppText
          color="rgba(255,255,255,0.62)"
          numberOfLines={1}
          style={{ fontSize: 9.5, fontWeight: '600' }}
        >
          {label}
        </AppText>
      </View>
      <AppText
        color="#FFFFFF"
        numberOfLines={1}
        style={{ fontSize: 12.5, fontWeight: '800', fontVariant: ['tabular-nums'] }}
      >
        {value}
      </AppText>
    </View>
  );
}

function ProgressRow({
  icon,
  color,
  ratio,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  ratio: number;
  label: string;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
      <Ionicons name={icon} size={12} color={color} />
      <View
        style={{
          flex: 1,
          height: 6,
          borderRadius: radius.full,
          backgroundColor: 'rgba(255,255,255,0.14)',
          overflow: 'hidden',
        }}
      >
        <LinearGradient
          colors={[color, '#FFFFFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={{
            height: 6,
            width: `${Math.max(4, Math.round(clampRatio(ratio) * 100))}%`,
            borderRadius: radius.full,
          }}
        />
      </View>
      <AppText
        color="rgba(255,255,255,0.86)"
        numberOfLines={1}
        style={{ fontSize: 10, fontWeight: '700', fontVariant: ['tabular-nums'] }}
      >
        {label}
      </AppText>
    </View>
  );
}

/** Dokunmaya ihtiyaç duyan kartlar için küçük sarmalayıcı (gelecekte detay). */
export function BroadcasterLevelPill({
  info,
  onPress,
}: {
  info: BroadcasterLevelInfo;
  onPress?: () => void;
}) {
  const content = <BroadcasterLevelBadge info={info} compact />;
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={4}>
      {content}
    </Pressable>
  );
}
