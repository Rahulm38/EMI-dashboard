import { BarChart, Bar, XAxis, YAxis, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { Sparkles } from 'lucide-react';
import DOMPurify from 'dompurify';

const COLORS = ['var(--primary)', 'var(--accent-teal)', 'var(--accent-orange)', 'var(--accent-purple)', 'var(--secondary)'];

const ProcessingFeeAnalysis = ({ feeData, insight }) => {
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
            <XAxis type="number" hide />
            <YAxis
              dataKey="name"
              type="category"
              axisLine={false}
              tickLine={false}
              tick={{ fill: 'var(--text-secondary)', fontSize: 12 }}
              width={64}
            />
            <Tooltip
              cursor={{ fill: 'var(--chart-cursor-fill)' }}
              formatter={(value) => [`${value.toLocaleString('en-IN')} bookings`, 'Count']}
            />
            <Bar
              dataKey="count"
              radius={[0, 5, 5, 0]}
              barSize={24}
              label={{ position: 'right', fill: 'var(--text-primary)', fontSize: 12, fontWeight: 600 }}
            >
              {feeData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {insight && (
        <div className="insight-callout" style={{ marginTop: 'auto' }}>
          <span className="insight-callout-icon"><Sparkles size={15} /></span>
          <span className="insight-callout-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(insight) }}></span>
        </div>
      )}
    </div>
  );
};

export default ProcessingFeeAnalysis;
