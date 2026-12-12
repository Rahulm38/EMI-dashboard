import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, Label, LabelList } from 'recharts';
import DOMPurify from 'dompurify';
import ChartTooltip from './ChartTooltip';

const EmiComfortChart = ({ data = [], insight }) => {
  const totalUsers = data.reduce((sum, item) => sum + (item.users || 0), 0);
  const maxUsers = data.reduce((max, item) => Math.max(max, item.users || 0), 0);

  return (
    <div className="w-full h-full flex-col">
      <div className="card-header">
        <h2 className="card-title">EMI Affordability</h2>
        <p className="card-subtitle">Distribution of bookings across monthly EMI bands</p>
      </div>

      <div className="chart-container" style={{ marginTop: 0 }}>
        <ResponsiveContainer width="100%" height={330}>
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 8, right: 44, left: 20, bottom: 28 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
            <XAxis
              type="number"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
            >
              <Label value="Number of Bookings" offset={-6} position="insideBottom" fill="var(--chart-axis-label)" fontSize={11} dy={14} />
            </XAxis>
            <YAxis
              dataKey="name"
              type="category"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              width={80}
            >
              <Label value="Monthly EMI (₹)" angle={-90} position="insideLeft" fill="var(--chart-axis-label)" fontSize={11} dx={-10} style={{ textAnchor: 'middle' }} />
            </YAxis>
            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              content={
                <ChartTooltip
                  valueFormatter={(value) => {
                    const count = Number(value) || 0;
                    const pct = totalUsers > 0 ? ((count / totalUsers) * 100).toFixed(1) : '0.0';
                    return [`${count.toLocaleString('en-IN')} (${pct}%)`, 'Bookings'];
                  }}
                />
              }
            />
            <Bar dataKey="users" name="Bookings" radius={[0, 3, 3, 0]} maxBarSize={24} isAnimationActive={false}>
              <LabelList dataKey="users" position="right" fill="var(--text-primary)" fontSize={11} offset={8} />
              {data.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill="var(--primary)"
                  fillOpacity={entry.users === maxUsers ? 0.95 : 0.65}
                />
              ))}
            </Bar>
          </BarChart>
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

export default EmiComfortChart;
