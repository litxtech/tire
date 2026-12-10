import { useId } from 'react';
import type { SeriesPoint } from '../lib/types';

type Metric = keyof Omit<SeriesPoint, 'date'>;

export function TrendChart({
  points,
  metric,
  color = '#5b45e0',
  height = 180,
  formatValue,
}: {
  points: SeriesPoint[];
  metric: Metric;
  color?: string;
  height?: number;
  formatValue?: (value: number) => string;
}) {
  const gradientId = useId().replace(/:/g, '');
  const width = 640;
  const pad = { top: 14, right: 8, bottom: 22, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const values = points.map((p) => Number(p[metric] ?? 0));
  const max = Math.max(1, ...values);
  const step = points.length > 1 ? innerW / (points.length - 1) : innerW;

  const x = (index: number) => pad.left + (points.length > 1 ? index * step : innerW / 2);
  const y = (value: number) => pad.top + innerH - (value / max) * innerH;

  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(values[i]).toFixed(1)}`).join(' ');
  const area = points.length
    ? `${line} L${x(points.length - 1).toFixed(1)},${(pad.top + innerH).toFixed(1)} L${x(0).toFixed(1)},${(pad.top + innerH).toFixed(1)} Z`
    : '';
  const fmt = formatValue ?? ((value: number) => new Intl.NumberFormat('tr-TR').format(value));
  const first = points[0]?.date;
  const last = points[points.length - 1]?.date;
  const gridLines = [0, 0.5, 1];

  if (!points.length) {
    return <div className="chart-empty">Seçilen aralıkta veri yok.</div>;
  }

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Zaman serisi grafiği">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {gridLines.map((ratio) => {
          const gy = pad.top + innerH - ratio * innerH;
          const value = Math.round(max * ratio);
          return (
            <g key={ratio}>
              <line x1={pad.left} x2={width - pad.right} y1={gy} y2={gy} className="chart-grid" />
              <text x={pad.left - 8} y={gy + 4} textAnchor="end" className="chart-axis">
                {fmt(value)}
              </text>
            </g>
          );
        })}
        {area && <path d={area} fill={`url(#${gradientId})`} />}
        <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" />
        {points.map((p, index) => (
          <g key={`${p.date}-${index}`}>
            <circle cx={x(index)} cy={y(values[index])} r="7" fill="transparent">
              <title>{`${p.date}: ${fmt(values[index])}`}</title>
            </circle>
          </g>
        ))}
        <text x={pad.left} y={height - 4} className="chart-axis">
          {first}
        </text>
        <text x={width - pad.right} y={height - 4} textAnchor="end" className="chart-axis">
          {last}
        </text>
      </svg>
    </div>
  );
}
