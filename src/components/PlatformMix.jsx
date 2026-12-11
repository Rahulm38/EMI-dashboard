import { memo } from 'react';
import { Smartphone } from 'lucide-react';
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
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
        <Smartphone size={16} color="var(--primary)" />
        <h2 className="card-title" style={{ marginBottom: 0 }}>Platform Mix</h2>
      </div>
      <p className="card-subtitle">Android vs iOS contribution across booking volume, loan value, and average ticket size.</p>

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
          return (
            <div key={platform.name} className="metric-item">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="metric-label">{platform.name}</span>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', fontFamily: 'var(--font-mono)' }}>
                  {valueSharePct.toFixed(1)}% value
                </span>
              </div>
              <span className="metric-value" style={{ color: PLATFORM_COLORS[platform.name] || PLATFORM_COLORS.Unknown }}>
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
          <span className="insight-callout-icon"><Smartphone size={15} /></span>
          <span className="insight-callout-text">{insight}</span>
        </div>
      )}
    </div>
  );
});

PlatformMix.displayName = 'PlatformMix';

export default PlatformMix;
