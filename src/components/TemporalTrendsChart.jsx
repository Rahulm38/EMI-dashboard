import { memo, useMemo, useState } from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Label,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import DOMPurify from 'dompurify';
import { formatCurrency } from '../utils/dataProcessor';
import ChartTooltip from './ChartTooltip';

const MODES = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'cumulative', label: 'Cumulative' },
];

const formatShortDate = (dateString) => {
  if (!dateString) return '';
  const parts = dateString.split('-');
  if (parts.length !== 3) return dateString;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(date.getTime())) return dateString;
  return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short' }).format(date);
};

const TemporalTrendsChart = memo(({ timeData, insight }) => {
  const [mode, setMode] = useState('daily');

  const chartData = useMemo(() => {
    const daily = timeData?.daily || [];
    if (!daily.length) return [];

    if (mode === 'weekly') {
      const buckets = [];
      for (let i = 0; i < daily.length; i += 7) {
        const slice = daily.slice(i, i + 7);
        const count = slice.reduce((sum, item) => sum + (item.count || 0), 0);
        const amount = slice.reduce((sum, item) => sum + (item.amount || 0), 0);
        buckets.push({
          name: `${formatShortDate(slice[0].name)}`,
          count,
          amount,
        });
      }
      return buckets;
    }

    if (mode === 'cumulative') {
      return daily.reduce((acc, item) => {
        const prev = acc[acc.length - 1];
        acc.push({
          name: formatShortDate(item.name),
          count: (prev?.count || 0) + (item.count || 0),
          amount: (prev?.amount || 0) + (item.amount || 0),
        });
        return acc;
      }, []);
    }

    return daily.map((item, idx) => {
      const windowStart = Math.max(0, idx - 6);
      const windowSlice = daily.slice(windowStart, idx + 1);
      const avg7d = windowSlice.reduce((sum, row) => sum + (row.count || 0), 0) / windowSlice.length;
      return {
        name: formatShortDate(item.name),
        count: item.count || 0,
        amount: item.amount || 0,
        avg7d: Number(avg7d.toFixed(1)),
      };
    });
  }, [timeData, mode]);

  if (!timeData || !chartData.length) return null;

  const tickInterval = chartData.length > 18 ? Math.floor(chartData.length / 10) : 0;

  return (
    <div className="w-full h-full flex-col">
      <div className="matrix-card-toolbar card-header">
        <div className="matrix-card-heading">
          <h2 className="card-title">Conversion Velocity</h2>
          <p className="card-subtitle">
            {mode === 'daily' && 'Daily bookings, 7-day moving average, and converted loan book'}
            {mode === 'weekly' && '7-day rolled-up bookings and converted loan book'}
            {mode === 'cumulative' && 'Cumulative bookings and principal built across the period'}
          </p>
        </div>

        <div className="heatmap-toggle" role="group" aria-label="Time series view">
          {MODES.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`heatmap-toggle-btn ${mode === item.key ? 'active' : ''}`}
              aria-pressed={mode === item.key}
              onClick={() => setMode(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ height: 340, minHeight: 340, flex: 1 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={chartData} margin={{ top: 8, right: 20, left: 20, bottom: 20 }}>
            <defs>
              <linearGradient id="emiCumulativeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.14} />
                <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              minTickGap={16}
              interval={tickInterval}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              domain={[0, (dataMax) => Math.ceil(dataMax * 1.22)]}
            >
              <Label
                value={mode === 'cumulative' ? 'Cumulative Bookings' : 'Bookings'}
                angle={-90}
                position="insideLeft"
                fill="var(--chart-axis-label)"
                fontSize={11}
                dx={-10}
                style={{ textAnchor: 'middle' }}
              />
            </YAxis>
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatCurrency}
              domain={[0, (dataMax) => dataMax * 1.15]}
            >
              <Label
                value={mode === 'cumulative' ? 'Cumulative Book (₹)' : 'Converted Value (₹)'}
                angle={90}
                position="insideRight"
                fill="var(--chart-axis-label)"
                fontSize={11}
                dx={12}
                style={{ textAnchor: 'middle' }}
              />
            </YAxis>
            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              content={
                <ChartTooltip
                  valueFormatter={(value, name) => {
                    if (String(name).includes('Value')) {
                      return [formatCurrency(value), name];
                    }
                    return [typeof value === 'number' ? value.toLocaleString('en-IN') : value, name];
                  }}
                />
              }
            />
            <Legend
              verticalAlign="top"
              align="left"
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: '12px', paddingBottom: '14px' }}
            />

            {mode === 'cumulative' ? (
              <>
                <Area
                  yAxisId="left"
                  type="monotone"
                  dataKey="count"
                  name="Cumulative Bookings"
                  stroke="var(--primary)"
                  strokeWidth={2}
                  fill="url(#emiCumulativeFill)"
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="amount"
                  name="Cumulative Value"
                  stroke="var(--emerald)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </>
            ) : (
              <>
                <Bar
                  yAxisId="left"
                  dataKey="count"
                  name="Bookings"
                  fill="var(--primary)"
                  fillOpacity={0.78}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                />
                {mode === 'daily' && (
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="avg7d"
                    name="7d Avg Bookings"
                    stroke="var(--text-primary)"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                )}
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="amount"
                  name="Converted Value"
                  stroke="var(--emerald)"
                  strokeWidth={2}
                  dot={chartData.length <= 16 ? { r: 2.5, strokeWidth: 0, fill: 'var(--emerald)' } : false}
                  activeDot={{ r: 4 }}
                  isAnimationActive={false}
                />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {insight && (
        <div className="insight-callout">
          <span className="insight-callout-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(insight) }} />
        </div>
      )}
    </div>
  );
});

TemporalTrendsChart.displayName = 'TemporalTrendsChart';

export default TemporalTrendsChart;
