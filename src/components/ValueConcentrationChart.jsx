import { useMemo } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, Label } from 'recharts';
import { formatCurrency } from '../utils/dataProcessor';
import DOMPurify from 'dompurify';
import ChartTooltip from './ChartTooltip';

const ValueConcentrationChart = ({ topBookings, totalConverted, insight }) => {
  const chartData = useMemo(() => {
    const data = [];
    let cumulative = 0;
    for (const booking of topBookings) {
      cumulative += booking.converted_amount;
      data.push({
        name: `Top ${data.length + 1}`,
        amount: booking.converted_amount,
        cumulativePct: (cumulative / totalConverted) * 100,
      });
    }
    return data;
  }, [topBookings, totalConverted]);

  if (!chartData.length) return null;

  const maxCumulativePct = chartData[chartData.length - 1]?.cumulativePct || 0;

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }}>
      <div className="card-header">
        <h2 className="card-title">Value Concentration</h2>
        <p className="card-subtitle">Top individual bookings and their cumulative share of converted portfolio value</p>
      </div>

      <div style={{ height: 340, minHeight: 340 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 8, right: 24, left: 16, bottom: 44 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              angle={-35}
              textAnchor="end"
              interval={Math.max(0, Math.ceil(chartData.length / 8) - 1)}
            >
              <Label value="Top Bookings (Ranked)" offset={-4} position="insideBottom" fill="var(--chart-axis-label)" fontSize={11} dy={22} />
            </XAxis>
            <YAxis
              yAxisId="left"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              tickFormatter={(val) => {
                if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
                if (val >= 1000) return `₹${(val / 1000).toFixed(0)}K`;
                return `₹${val}`;
              }}
            >
              <Label value="Loan Amount (₹)" angle={-90} position="insideLeft" fill="var(--chart-axis-label)" fontSize={11} dx={-8} style={{ textAnchor: 'middle' }} />
            </YAxis>
            <YAxis
              yAxisId="right"
              orientation="right"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              domain={[0, 100]}
              tickFormatter={(val) => `${val.toFixed(0)}%`}
            >
              <Label value="Cumulative Share (%)" angle={90} position="insideRight" fill="var(--chart-axis-label)" fontSize={11} dx={8} style={{ textAnchor: 'middle' }} />
            </YAxis>

            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              content={
                <ChartTooltip
                  valueFormatter={(value, name) => {
                    if (name === 'Cumulative Share') return [`${Number(value).toFixed(2)}%`, name];
                    return [formatCurrency(value), name];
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

            <Bar yAxisId="left" dataKey="amount" name="Booking Amount" fill="var(--primary)" fillOpacity={0.82} radius={[3, 3, 0, 0]} maxBarSize={32} isAnimationActive={false} />
            <Line yAxisId="right" type="monotone" dataKey="cumulativePct" name="Cumulative Share" stroke="var(--emerald)" strokeWidth={2.2} dot={false} isAnimationActive={false} />

            {maxCumulativePct >= 40 && (
              <ReferenceLine
                yAxisId="right"
                y={80}
                stroke="var(--chart-annotation-line)"
                strokeDasharray="4 4"
                label={{ position: 'insideTopLeft', value: '80% threshold', fill: 'var(--text-tertiary)', fontSize: 11 }}
              />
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
};

export default ValueConcentrationChart;
