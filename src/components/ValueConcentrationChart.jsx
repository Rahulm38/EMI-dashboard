import { useMemo } from 'react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Label } from 'recharts';
import { Sparkles } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';
import DOMPurify from 'dompurify';

const ValueConcentrationChart = ({ topBookings, totalConverted, insight }) => {
  const chartData = useMemo(() => {
    const data = [];
    let cumulative = 0;
    for (const booking of topBookings) {
      cumulative += booking.converted_amount;
      data.push({
        name: `Top ${data.length + 1}`,
        amount: booking.converted_amount,
        cumulativePct: cumulative / totalConverted * 100,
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
            margin={{ top: 16, right: 24, left: 16, bottom: 48 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
            <XAxis dataKey="name" stroke="var(--text-tertiary)" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} angle={-35} textAnchor="end" interval={Math.max(0, Math.ceil(chartData.length / 8) - 1)}>
              <Label value="Top Bookings (Ranked)" offset={-4} position="insideBottom" fill="var(--text-secondary)" fontSize={11} dy={22} />
            </XAxis>
            <YAxis yAxisId="left" stroke="var(--primary-light)" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} tickFormatter={(val) => {
              if (val >= 100000) return `₹${(val / 100000).toFixed(1)}L`;
              if (val >= 1000) return `₹${(val / 1000).toFixed(0)}K`;
              return `₹${val}`;
            }}>
              <Label value="Loan Amount (₹)" angle={-90} position="insideLeft" fill="var(--text-secondary)" fontSize={11} dx={-8} style={{ textAnchor: 'middle' }} />
            </YAxis>
            <YAxis yAxisId="right" orientation="right" stroke="var(--accent-purple)" tick={{ fill: 'var(--text-tertiary)', fontSize: 11 }} domain={[0, 100]} tickFormatter={(val) => `${val.toFixed(1)}%`}>
              <Label value="Cumulative Share (%)" angle={90} position="insideRight" fill="var(--text-secondary)" fontSize={11} dx={8} style={{ textAnchor: 'middle' }} />
            </YAxis>

            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              formatter={(value, name) => {
                if (name === 'Cumulative Share') return [`${value.toFixed(2)}%`, name];
                return [formatCurrency(value), name];
              }}
            />

            <Bar yAxisId="left" dataKey="amount" name="Booking Amount" fill="var(--primary)" radius={[4, 4, 0, 0]} maxBarSize={36} />
            <Line yAxisId="right" type="monotone" dataKey="cumulativePct" name="Cumulative Share" stroke="var(--accent-purple)" strokeWidth={2.5} dot={false} />

            {maxCumulativePct >= 40 && (
              <ReferenceLine yAxisId="right" y={80} stroke="var(--accent-orange)" strokeDasharray="3 3" label={{ position: 'insideTopLeft', value: '80% Value Threshold', fill: 'var(--accent-orange)', fontSize: 11 }} />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      
      {insight && (
        <div className="insight-callout">
          <span className="insight-callout-icon"><Sparkles size={15} /></span>
          <span className="insight-callout-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(insight) }}></span>
        </div>
      )}
    </div>
  );
};

export default ValueConcentrationChart;
