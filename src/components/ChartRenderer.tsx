import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartSpec, DataRow } from '../types/data';
import { buildChartData, formatNumberCompact } from '../lib/dataEngine';

interface ChartRendererProps {
  spec: ChartSpec;
  rows: DataRow[];
  isDark: boolean;
  height?: number;
}

const CHART_PALETTE = [
  '#2563EB', // cobalt blue
  '#0F766E', // deep teal
  '#D97706', // amber
  '#4F46E5', // indigo
  '#475569', // slate
  '#DC2626', // crimson
  '#0891B2', // cyan-slate
  '#65A30D', // olive green
];

const DARK_CHART_PALETTE = [
  '#3B82F6',
  '#14B8A6',
  '#F59E0B',
  '#818CF8',
  '#94A3B8',
  '#F87171',
  '#22D3EE',
  '#A3E635',
];

function truncateLabel(value: string, maxLen = 16): string {
  const str = String(value ?? '');
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

export function ChartRenderer({ spec, rows, isDark, height = 270 }: ChartRendererProps) {
  const data = buildChartData(rows, spec);
  const palette = isDark ? DARK_CHART_PALETTE : CHART_PALETTE;
  const gridColor = isDark ? '#1E293B' : '#E2E8F0';
  const axisColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#CBD5E1',
    borderRadius: '8px',
    color: isDark ? '#F1F5F9' : '#0F172A',
    fontSize: '12px',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
  };

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-md bg-slate-50 dark:bg-slate-900/60 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400"
        style={{ height }}
      >
        Not enough valid values to render this chart.
      </div>
    );
  }

  const metricLabel =
    spec.aggregation === 'count' || !spec.yColumn
      ? 'Count'
      : `${spec.aggregation.toUpperCase()} (${spec.yColumn})`;

  return (
    <div style={{ width: '100%', height }}>
      <ResponsiveContainer width="100%" height="100%">
        {spec.chartType === 'bar' || spec.chartType === 'histogram' ? (
          <BarChart data={data} margin={{ top: 10, right: 14, left: 0, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              tickFormatter={(v) => truncateLabel(String(v), spec.chartType === 'histogram' ? 13 : 14)}
              interval={data.length > 8 ? 'preserveStartEnd' : 0}
              angle={data.length > 6 ? -20 : 0}
              textAnchor={data.length > 6 ? 'end' : 'middle'}
              height={46}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => formatNumberCompact(Number(v))}
              width={54}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              cursor={{ fill: isDark ? 'rgba(59,130,246,0.12)' : 'rgba(37,99,235,0.06)' }}
              formatter={(value: unknown) => [formatNumberCompact(Number(value)), metricLabel]}
            />
            <Bar
              dataKey="value"
              fill={spec.chartType === 'histogram' ? palette[1] : palette[0]}
              radius={[4, 4, 0, 0]}
              maxBarSize={46}
            />
          </BarChart>
        ) : spec.chartType === 'line' ? (
          <LineChart data={data} margin={{ top: 10, right: 18, left: 0, bottom: 16 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
            <XAxis
              dataKey="label"
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              tickFormatter={(v) => truncateLabel(String(v), 12)}
              height={36}
            />
            <YAxis
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => formatNumberCompact(Number(v))}
              width={54}
            />
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatNumberCompact(Number(value)), metricLabel]}
            />
            <Line
              type="monotone"
              dataKey="value"
              stroke={palette[0]}
              strokeWidth={2.25}
              dot={{ r: 3.5, fill: palette[0], strokeWidth: 0 }}
              activeDot={{ r: 5.5 }}
            />
          </LineChart>
        ) : spec.chartType === 'pie' ? (
          <PieChart margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              cx="50%"
              cy="48%"
              innerRadius={52}
              outerRadius={88}
              paddingAngle={2}
              stroke="none"
            >
              {data.map((entry, idx) => (
                <Cell key={`cell-${entry.label}-${idx}`} fill={palette[idx % palette.length]} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              formatter={(value: unknown) => [formatNumberCompact(Number(value)), metricLabel]}
            />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: '11px', color: axisColor, paddingTop: '6px' }}
              formatter={(value: string) => truncateLabel(value, 18)}
            />
          </PieChart>
        ) : (
          <ScatterChart margin={{ top: 10, right: 18, left: 0, bottom: 18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
            <XAxis
              type="number"
              dataKey="x"
              name={spec.xColumn}
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={{ stroke: gridColor }}
              tickFormatter={(v) => formatNumberCompact(Number(v))}
            />
            <YAxis
              type="number"
              dataKey="y"
              name={spec.yColumn || ''}
              tick={{ fill: axisColor, fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(v) => formatNumberCompact(Number(v))}
              width={54}
            />
            <Tooltip
              cursor={{ strokeDasharray: '3 3', stroke: axisColor }}
              contentStyle={tooltipStyle}
              formatter={(value: unknown, name: unknown) => [formatNumberCompact(Number(value)), String(name ?? '')]}
            />
            <Scatter data={data} fill={palette[0]} fillOpacity={0.75} />
          </ScatterChart>
        )}
      </ResponsiveContainer>
    </div>
  );
}
