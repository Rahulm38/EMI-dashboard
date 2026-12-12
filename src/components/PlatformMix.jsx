import { memo } from 'react';
import { formatCurrency } from '../utils/dataProcessor';

const PLATFORM_COLORS = {
  Android: 'var(--emerald)',
  iOS: 'var(--primary)',
  Unknown: 'var(--text-tertiary)',
};

const PlatformMix = memo(({ data = [], insight }) => {
  const platformData = data.filter((item) => item.amount > 0);
  if (!platformData.length) return null;

  const totalAmount = platformData.reduce((sum, item) => sum + item.amount, 0);
  const totalBookings = platformData.reduce((sum, item) => sum + item.bookings, 0);

  return (
    <div className="flex-col">
      <div className="card-header">
        <h2 className="card-title">Platform Mix</h2>
        <p className="card-subtitle">Android vs iOS contribution across booking volume, loan value, and average ticket size</p>
      </div>

      <div className="platform-bars-stack">
        <div className="platform-bar-row">
          <span className="platform-bar-label">Bookings share</span>
          <div className="platform-bar-track">
            {platformData.map((platform) => {
              const pct = totalBookings > 0 ? (platform.bookings / totalBookings) * 100 : 0;
              return (
                <div
                  key={`${platform.name}-b`}
                  title={`${platform.name}: ${pct.toFixed(1)}% of bookings`}
                  style={{ width: `${pct}%`, background: PLATFORM_COLORS[platform.name] || PLATFORM_COLORS.Unknown }}
                />
              );
            })}
          </div>
        </div>

        <div className="platform-bar-row">
          <span className="platform-bar-label">Value share</span>
          <div className="platform-bar-track">
            {platformData.map((platform) => {
              const pct = totalAmount > 0 ? (platform.amount / totalAmount) * 100 : 0;
              return (
                <div
                  key={`${platform.name}-v`}
                  title={`${platform.name}: ${pct.toFixed(1)}% of value`}
                  style={{ width: `${pct}%`, background: PLATFORM_COLORS[platform.name] || PLATFORM_COLORS.Unknown }}
                />
              );
            })}
          </div>
        </div>
      </div>

      <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        {platformData.map((platform) => {
          const valueSharePct = totalAmount > 0 ? (platform.amount / totalAmount) * 100 : 0;
          const color = PLATFORM_COLORS[platform.name] || PLATFORM_COLORS.Unknown;
          return (
            <div key={platform.name} className="metric-item">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="metric-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ width: 7, height: 7, borderRadius: '50%', background: color }} />
                  {platform.name}
                </span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  {valueSharePct.toFixed(1)}% value
                </span>
              </div>
              <span className="metric-value">
                {platform.bookingShare.toFixed(1)}%
              </span>
              <span className="metric-sub">
                {platform.bookings.toLocaleString('en-IN')} bookings · {platform.users.toLocaleString('en-IN')} users
              </span>
              <span className="metric-sub">
                Book {formatCurrency(platform.amount)} · Avg {formatCurrency(platform.avgTicket)}
              </span>
            </div>
          );
        })}
      </div>

      {insight && (
        <div className="insight-callout">
          <span className="insight-callout-text">{insight}</span>
        </div>
      )}
    </div>
  );
});

PlatformMix.displayName = 'PlatformMix';

export default PlatformMix;
