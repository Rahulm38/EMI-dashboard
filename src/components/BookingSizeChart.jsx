import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Label } from 'recharts';
import DOMPurify from 'dompurify';
import ChartTooltip from './ChartTooltip';

const BookingSizeChart = ({ data, insight }) => {
  return (
    <div className="w-full h-full flex-col">
      <div className="card-header">
        <h2 className="card-title">Booking Size vs Value</h2>
        <p className="card-subtitle">Comparing booking count vs amount share across ticket sizes</p>
      </div>

      <div className="chart-container" style={{ marginTop: 0 }}>
        <ResponsiveContainer width="100%" height={330}>
          <ComposedChart
            data={data}
            margin={{ top: 8, right: 32, left: 20, bottom: 28 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" vertical={false} />
            <XAxis
              dataKey="name"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
            >
              <Label value="Ticket Size Bracket" offset={-6} position="insideBottom" fill="var(--chart-axis-label)" fontSize={11} dy={14} />
            </XAxis>
            <YAxis
              yAxisId="left"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
            >
              <Label value="Bookings" angle={-90} position="insideLeft" fill="var(--chart-axis-label)" fontSize={11} dx={-10} style={{ textAnchor: 'middle' }} />
            </YAxis>
            <YAxis
              yAxisId="right"
              orientation="right"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--chart-axis-tick)', fontSize: 11 }}
              tickFormatter={(val) => `${val.toFixed(0)}%`}
            >
              <Label value="Amount Share (%)" angle={90} position="insideRight" fill="var(--chart-axis-label)" fontSize={11} dx={12} style={{ textAnchor: 'middle' }} />
            </YAxis>

            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              content={
                <ChartTooltip
                  valueFormatter={(value, name) => {
                    if (name === 'Bookings') return [Number(value).toLocaleString('en-IN'), name];
                    return [`${Number(value).toFixed(1)}%`, 'Amount Share'];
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

            <Bar yAxisId="left" dataKey="users" name="Bookings" fill="var(--primary)" fillOpacity={0.82} radius={[3, 3, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="amountShare"
              name="Amount Share (%)"
              stroke="var(--emerald)"
              strokeWidth={2.2}
              dot={{ r: 3, fill: 'var(--emerald)', strokeWidth: 0 }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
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

export default BookingSizeChart;
