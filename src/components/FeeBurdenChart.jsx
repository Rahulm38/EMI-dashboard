import { memo, useMemo } from 'react';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Label } from 'recharts';
import { Sparkles } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';

const MAX_SVG_POINTS = 450;

const FeeBurdenChart = memo(({ data, feeBurdenByBracket }) => {
  const sampledData = useMemo(() => {
    if (!data || data.length <= MAX_SVG_POINTS) return data || [];
    const step = data.length / MAX_SVG_POINTS;
    const result = [];
    for (let i = 0; i < MAX_SVG_POINTS; i += 1) {
      result.push(data[Math.floor(i * step)]);
    }
    return result;
  }, [data]);

  if (!data || data.length === 0 || !feeBurdenByBracket) return null;

  let bestBracket = feeBurdenByBracket[0];
  let worstBracket = feeBurdenByBracket[0];

  feeBurdenByBracket.forEach((b) => {
    if (b.avgBurden > 0 && b.avgBurden < bestBracket.avgBurden) bestBracket = b;
    if (b.avgBurden > worstBracket.avgBurden) worstBracket = b;
  });

  const insight = `${bestBracket.name} loans average only ${bestBracket.avgBurden.toFixed(1)}% fee burden vs ${worstBracket.avgBurden.toFixed(1)}% for ${worstBracket.name}. Fee economics strongly favor larger ticket sizes.`;

  return (
    <div className="w-full h-full flex-col">
      <div className="card-header">
        <h2 className="card-title">Processing Fee vs Ticket Size</h2>
        <p className="card-subtitle">
          Fee burden (%) as a share of loan principal{data.length > MAX_SVG_POINTS ? ` (${MAX_SVG_POINTS} sampled of ${data.length.toLocaleString('en-IN')})` : ''}
        </p>
      </div>

      <div style={{ height: 300, minHeight: 300 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 20, left: 16, bottom: 26 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis
              type="number"
              dataKey="ticketSize"
              name="Ticket Size"
              stroke="var(--chart-axis-line)"
              tick={{ fill: 'var(--chart-axis-tick)' }}
              label={{ value: 'Ticket Size (₹)', position: 'insideBottom', offset: -6, fill: 'var(--chart-axis-label)', fontSize: 11, dy: 14 }}
              tickFormatter={(val) => {
                if (val >= 100000) return `${(val / 100000).toFixed(1)}L`;
                if (val >= 1000) return `${(val / 1000).toFixed(0)}K`;
                return val;
              }}
            />
            <YAxis
              type="number"
              dataKey="feePct"
              name="Fee Burden"
              stroke="var(--chart-axis-line)"
              tick={{ fill: 'var(--chart-axis-tick)' }}
              tickFormatter={(val) => `${val.toFixed(0)}%`}
            >
              <Label value="Fee vs Principal (%)" angle={-90} position="insideLeft" fill="var(--chart-axis-label)" fontSize={11} dx={-8} style={{ textAnchor: 'middle' }} />
            </YAxis>

            <Tooltip
              cursor={{ strokeDasharray: '3 3' }}
              formatter={(value, name) => {
                if (name === 'Ticket Size') return formatCurrency(value);
                if (name === 'Fee Burden') return `${value.toFixed(2)}%`;
                return value;
              }}
            />

            <Scatter name="Bookings" data={sampledData} fill="var(--accent-purple)" fillOpacity={0.55} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="insight-callout" style={{ marginTop: 'auto' }}>
        <span className="insight-callout-icon"><Sparkles size={15} /></span>
        <span className="insight-callout-text">{insight}</span>
      </div>
    </div>
  );
});

FeeBurdenChart.displayName = 'FeeBurdenChart';

export default FeeBurdenChart;
