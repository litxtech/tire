import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useI18n } from '@/i18n';
import { AGENCY, colors, radius, spacing } from './palette';
import { AppText } from './text';

/**
 * Portalın çizgi grafiği.
 *
 * Projede react-native-svg yok ve yeni bir native bağımlılık eklemek mevcut
 * dev client'ı ve yayındaki derlemeyi riske atardı. Bu yüzden çizgi, her
 * doğru parçası kendi sol-orta noktası etrafında döndürülerek basit View'larla
 * çizilir; dolgu ise eğrinin altına dizilen ince dikey gradyan sütunlarından
 * oluşur. Sonuç vektörel değildir ama 6 noktalık seride görünür bir basamak
 * bırakmaz.
 */

export interface TrendPoint {
  /** Alt eksen etiketi (ör. "2026-12"). */
  label: string;
  value: number;
  /** Noktaya basıldığında gösterilecek biçimli değer; yoksa değer yazılır. */
  display?: string;
}

export interface TrendSeries {
  key: string;
  label: string;
  points: TrendPoint[];
}

const PLOT_HEIGHT = 148;
const GUTTER_LEFT = 38;
const GUTTER_RIGHT = 6;
const GUTTER_TOP = 10;
const GUTTER_BOTTOM = 22;
const LINE_WIDTH = 3;
const DOT = 8;

/** Eksen tavanı: 0, 1, 2, 5, 10, 20, 50, 100 ... şeklinde yuvarlanır. */
function niceCeil(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exp = Math.floor(Math.log10(value));
  const base = Math.pow(10, exp);
  const unit = value / base;
  const step = unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10;
  return step * base;
}

function yFor(value: number, max: number, height: number): number {
  const ratio = Math.max(0, Math.min(1, value / max));
  return height - ratio * height;
}

/** İki nokta arasında doğrusal enterpolasyon (dolgu sütunları için). */
function sampleAt(points: TrendPoint[], index: number, count: number, max: number, height: number): number {
  if (points.length === 0) return height;
  if (points.length === 1) return yFor(points[0].value, max, height);
  const pos = (index / (count - 1)) * (points.length - 1);
  const left = Math.floor(pos);
  const right = Math.min(points.length - 1, left + 1);
  const weight = pos - left;
  const value = points[left].value * (1 - weight) + points[right].value * weight;
  return yFor(value, max, height);
}

export function AgencyTrendCard({
  title,
  series,
  activeKey,
  onSelect,
  emptyLabel,
}: {
  title: string;
  series: TrendSeries[];
  activeKey: string;
  onSelect: (key: string) => void;
  emptyLabel: string;
}) {
  const { isRTL } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  // Serideki aktif seçim: prop kimliği değişmedikçe aynı nesne döner, böylece
  // aşağıdaki geometry memoization'ı her render'da yeniden hesaplanmaz.
  const active = useMemo(
    () => series.find((item) => item.key === activeKey) ?? series[0],
    [series, activeKey],
  );
  const points = useMemo(() => active?.points ?? [], [active]);
  const hasData = points.some((point) => point.value > 0);

  const geometry = useMemo(() => {
    const max = niceCeil(Math.max(0, ...points.map((point) => point.value)));
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((step) => ({
      ratio: step,
      value: Math.round(max * step),
    }));
    return { max, ticks };
  }, [points]);

  const columns = 34;

  return (
    <View
      style={{
        backgroundColor: AGENCY.glass,
        borderWidth: 1,
        borderColor: AGENCY.hairline,
        borderRadius: radius.lg,
        padding: spacing.lg,
        gap: spacing.md,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <View
          style={{
            width: 26,
            height: 26,
            borderRadius: radius.sm,
            backgroundColor: colors.accentSoft,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="bar-chart" size={14} color={colors.accent} />
        </View>
        <AppText variant="caption" style={{ flex: 1, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
          {title}
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => setMenuOpen((open) => !open)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            height: 30,
            paddingHorizontal: spacing.md,
            borderRadius: radius.full,
            backgroundColor: pressed ? AGENCY.glassStrong : 'rgba(255,255,255,0.06)',
            borderWidth: 1,
            borderColor: AGENCY.hairline,
          })}
        >
          <AppText variant="small" color={colors.text} style={{ fontWeight: '600' }}>
            {active?.label ?? ''}
          </AppText>
          <Ionicons
            name={menuOpen ? 'chevron-up' : 'chevron-down'}
            size={12}
            color={colors.textSecondary}
          />
        </Pressable>
      </View>

      {menuOpen ? (
        <View
          style={{
            backgroundColor: colors.surfaceStrong,
            borderWidth: 1,
            borderColor: AGENCY.hairlineStrong,
            borderRadius: radius.md,
            padding: spacing.xs,
            gap: 2,
          }}
        >
          {series.map((item) => {
            const focused = item.key === active?.key;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                onPress={() => {
                  onSelect(item.key);
                  setMenuOpen(false);
                }}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing.sm,
                  paddingHorizontal: spacing.sm,
                  paddingVertical: spacing.sm,
                  borderRadius: radius.sm,
                  backgroundColor: focused ? colors.accentSoft : pressed ? AGENCY.glass : 'transparent',
                })}
              >
                <Ionicons
                  name={focused ? 'radio-button-on' : 'radio-button-off'}
                  size={13}
                  color={focused ? colors.accent : colors.muted}
                />
                <AppText variant="caption" color={focused ? colors.text : colors.textSecondary}>
                  {item.label}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {!hasData ? (
        <AppText variant="small" color={colors.muted}>
          {emptyLabel}
        </AppText>
      ) : null}

      <View style={{ height: PLOT_HEIGHT + GUTTER_TOP + GUTTER_BOTTOM }}>
        <Plot points={points} max={geometry.max} ticks={geometry.ticks} columns={columns} rtl={isRTL} />
      </View>
    </View>
  );
}

function Plot({
  points,
  max,
  ticks,
  columns,
  rtl,
}: {
  points: TrendPoint[];
  max: number;
  ticks: { ratio: number; value: number }[];
  columns: number;
  rtl: boolean;
}) {
  const [width, setWidth] = useState(0);

  const plotHeight = PLOT_HEIGHT;
  const plotWidth = Math.max(0, width - GUTTER_LEFT - GUTTER_RIGHT);

  const xFor = (index: number) =>
    points.length <= 1
      ? GUTTER_LEFT + plotWidth / 2
      : GUTTER_LEFT + (index / (points.length - 1)) * plotWidth;

  const yForIndex = (index: number) => yFor(points[index].value, max, plotHeight);

  // Doğru parçaları: sol-orta nokta etrafında döndürme (pivot = başlangıç noktası).
  const segments: {
    key: string;
    left: number;
    top: number;
    length: number;
    angle: number;
  }[] = [];
  if (width > 0 && points.length > 1) {
    for (let i = 0; i < points.length - 1; i += 1) {
      const x1 = xFor(i);
      const y1 = yForIndex(i);
      const x2 = xFor(i + 1);
      const y2 = yForIndex(i + 1);
      const dx = x2 - x1;
      const dy = y2 - y1;
      segments.push({
        key: `seg-${i}`,
        left: x1,
        top: y1 - LINE_WIDTH / 2,
        length: Math.sqrt(dx * dx + dy * dy),
        angle: (Math.atan2(dy, dx) * 180) / Math.PI,
      });
    }
  }

  const fills: { key: string; left: number; top: number; height: number }[] = [];
  if (width > 0 && points.length > 0) {
    const step = plotWidth / (columns - 1);
    for (let i = 0; i < columns; i += 1) {
      const top = sampleAt(points, i, columns, max, plotHeight);
      fills.push({ key: `fill-${i}`, left: GUTTER_LEFT + i * step, top, height: plotHeight - top });
    }
  }

  return (
    <View style={{ flex: 1 }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {/* Izgara çizgileri ve y etiketleri */}
      {ticks.map((tick) => (
        <View
          key={`grid-${tick.ratio}`}
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: GUTTER_TOP + yFor(tick.value, max, plotHeight),
            height: 1,
            backgroundColor: tick.ratio === 0 ? AGENCY.hairlineStrong : AGENCY.grid,
          }}
        />
      ))}
      {ticks.map((tick) => (
        <AppText
          key={`tick-${tick.ratio}`}
          variant="small"
          color={colors.muted}
          style={{
            position: 'absolute',
            left: rtl ? undefined : 0,
            right: rtl ? 0 : undefined,
            width: GUTTER_LEFT - 8,
            top: GUTTER_TOP + yFor(tick.value, max, plotHeight) - 7,
            fontSize: 9.5,
            textAlign: rtl ? 'left' : 'right',
          }}
        >
          {tick.value >= 1000 ? `${Math.round(tick.value / 100) / 10}k` : String(tick.value)}
        </AppText>
      ))}

      {width > 0 ? (
        <View
          style={{
            position: 'absolute',
            left: GUTTER_LEFT,
            top: GUTTER_TOP,
            width: plotWidth,
            height: plotHeight,
          }}
        >
          {/* Eğrinin altındaki dolgu: ince dikey gradyan sütunları. */}
          {fills.map((fill) => (
            <LinearGradient
              key={fill.key}
              colors={[AGENCY.fillFrom, AGENCY.fillTo]}
              style={{
                position: 'absolute',
                left: fill.left - GUTTER_LEFT - 1,
                top: fill.top,
                width: 3,
                height: Math.max(0, fill.height),
              }}
            />
          ))}

          {/* Çizgi parçaları */}
          {segments.map((segment) => (
            <View
              key={segment.key}
              style={{
                position: 'absolute',
                left: segment.left - GUTTER_LEFT,
                top: segment.top,
                width: segment.length,
                height: LINE_WIDTH,
                borderRadius: LINE_WIDTH,
                backgroundColor: AGENCY.line,
                transform: [
                  { translateX: -segment.length / 2 },
                  { rotate: `${segment.angle}deg` },
                  { translateX: segment.length / 2 },
                ],
              }}
            />
          ))}

          {/* Noktalar */}
          {points.map((point, index) => (
            <View
              key={`dot-${index}`}
              style={{
                position: 'absolute',
                left: xFor(index) - GUTTER_LEFT - DOT / 2,
                top: yForIndex(index) - DOT / 2,
                width: DOT,
                height: DOT,
                borderRadius: DOT / 2,
                backgroundColor: AGENCY.canvas,
                borderWidth: 2,
                borderColor: AGENCY.line,
              }}
            />
          ))}
        </View>
      ) : null}

      {/* Ay etiketleri: kenarlardaki etiketler grafik alanına hapsedilir. */}
      {width > 0
        ? points.map((point, index) => {
            const center = Math.max(26, Math.min(width - 26, xFor(index)));
            return (
              <AppText
                key={`x-${index}`}
                variant="small"
                color={colors.muted}
                style={{
                  position: 'absolute',
                  left: center - 26,
                  top: GUTTER_TOP + plotHeight + 6,
                  width: 52,
                  fontSize: 9.5,
                  textAlign: 'center',
                }}
              >
                {point.label.replace(/^(\d{4})-(\d{2}).*$/, '$2.$1')}
              </AppText>
            );
          })
        : null}
    </View>
  );
}
