import { Sparkles } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';
import DOMPurify from 'dompurify';

const TENURE_COLORS = {
  '6M': 'var(--accent-purple)',
  '12M': 'var(--emerald)',
  '24M': 'var(--accent-orange)',
  '36M': 'var(--accent-teal)',
  '48M': 'var(--primary)',
};

const TenureBehaviorChart = ({ data, tenureByTicket, insight }) => {
  const maxRowTotal = tenureByTicket && tenureByTicket.length > 0
    ? Math.max(...tenureByTicket.map((r) => r.total), 1)
    : 1;

  return (
    <div className="w-full h-full flex-col">
      <h2 className="card-title">Tenure Behavior</h2>
      <p className="card-subtitle">6M and 12M dominate count; longer tenures carry larger tickets.</p>

      {tenureByTicket && tenureByTicket.length > 0 && (
        <div className="chart-container">
          <div style={{ display: 'flex' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '28px' }}>
              <div style={{ transform: 'rotate(-90deg)', whiteSpace: 'nowrap', color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Ticket Size (₹)
              </div>
            </div>
            <div style={{ flex: 1 }}>
              {tenureByTicket.map((row) => (
                <div className="tenure-stacked-row" key={row.name}>
                  <span className="tenure-label">{row.name}</span>
                  <div className="tenure-bar-container">
                    {['6M', '12M', '24M', '36M', '48M'].map((tenure) => {
                      const count = row[tenure] || 0;
                      if (count === 0) return null;
                      const widthPct = (count / maxRowTotal) * 100;
                      const rowSharePct = row.total > 0 ? Math.round((count / row.total) * 100) : 0;
                      return (
                        <div
                          key={tenure}
                          className="tenure-bar-segment"
                          style={{
                            width: `${widthPct}%`,
                            backgroundColor: TENURE_COLORS[tenure],
                          }}
                          title={`${row.name} · ${tenure}: ${count} bookings (${rowSharePct}%)`}
                        >
                          {widthPct >= 6 ? count : ''}
                        </div>
                      );
                    })}
                  </div>
                  <span className="tenure-total">{row.total}</span>
                </div>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginTop: '1.25rem', paddingLeft: '104px' }}>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              {Object.entries(TENURE_COLORS).map(([label, color]) => (
                <div key={label} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <div style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 500 }}>{label}</span>
                </div>
              ))}
            </div>
            <span style={{ color: 'var(--text-tertiary)', fontSize: '0.72rem', fontWeight: 500 }}>
              Bar length = number of bookings
            </span>
          </div>
        </div>
      )}

      {(!tenureByTicket || tenureByTicket.length === 0) && data && (
        <div style={{ marginTop: '1rem' }}>
          {data.map((item) => (
            <div key={item.name} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0', borderBottom: '1px solid var(--border-subtle)' }}>
              <span style={{ fontWeight: 600 }}>{item.name}</span>
              <span style={{ color: 'var(--text-tertiary)' }}>{item.users} users · {formatCurrency(item.amount)}</span>
            </div>
          ))}
        </div>
      )}

      {insight && (
        <div className="insight-callout">
          <span className="insight-callout-icon"><Sparkles size={15} /></span>
          <span className="insight-callout-text" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(insight) }}></span>
        </div>
      )}
    </div>
  );
};

export default TenureBehaviorChart;
