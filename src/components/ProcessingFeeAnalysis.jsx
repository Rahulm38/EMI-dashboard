import { BarChart, Bar, XAxis, YAxis, Cell, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import ChartTooltip from './ChartTooltip';

const ProcessingFeeAnalysis = ({ feeData = [], insight }) => {
  const totalCount = feeData.reduce((sum, item) => sum + (item.count || 0), 0);
  const maxCount = feeData.reduce((max, item) => Math.max(max, item.count || 0), 0);

  return (
    <div className="w-full h-full flex-col">
      <div className="card-header">
        <h2 className="card-title">Processing Fee Analysis</h2>
        <p className="card-subtitle">Distribution of bookings across processing fee brackets</p>
      </div>

      <div style={{ height: '300px', minHeight: '300px' }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={feeData}
            margin={{ top: 10, right: 56, left: 10, bottom: 8 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
            <XAxis type="number" hide />
            <YAxis
              dataKey="name"
              type="category"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              width={96}
            />
            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              content={
                <ChartTooltip
                  valueFormatter={(value) => {
                    const count = Number(value) || 0;
                    const pct = totalCount > 0 ? ((count / totalCount) * 100).toFixed(1) : '0.0';
                    return [`${count.toLocaleString('en-IN')} (${pct}%)`, 'Bookings'];
                  }}
                />
              }
            />
            <Bar
              dataKey="count"
              name="Bookings"
              radius={[0, 3, 3, 0]}
              barSize={22}
              isAnimationActive={false}
              label={{ position: 'right', fill: 'var(--text-primary)', fontSize: 11, fontWeight: 600 }}
            >
              {feeData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill="var(--primary)"
                  fillOpacity={entry.count === maxCount ? 0.95 : 0.62}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {insight && (
        <div className="insight-callout" style={{ marginTop: 'auto' }}>
          <span className="insight-callout-text">{insight}</span>
        </div>
      )}
    </div>
  );
};

export default ProcessingFeeAnalysis;
