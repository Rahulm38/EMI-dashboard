import { formatCurrency } from '../utils/dataProcessor';

const TopBookingsTable = ({ topBookings }) => {
  if (!topBookings || topBookings.length === 0) return null;

  const maxAmount = Math.max(...topBookings.map((b) => b.amount || 0), 1);

  return (
    <div className="w-full">
      <h2 className="card-title">Top Bookings</h2>
      <p className="card-subtitle">Largest individual bookings ranked by converted principal amount.</p>

      <div className="table-scroll-wrap">
        <table className="top-bookings-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Converted Amount</th>
              <th className="num">EMI / Month</th>
              <th className="num">Tenure</th>
              <th className="num">ROI</th>
            </tr>
          </thead>
          <tbody>
            {topBookings.map((booking, index) => {
              const barWidth = Math.max(6, Math.round((booking.amount / maxAmount) * 100));
              return (
                <tr key={index}>
                  <td>
                    <span className="rank-badge">{index + 1}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)', minWidth: '84px' }}>
                        {formatCurrency(booking.amount)}
                      </span>
                      <div
                        aria-hidden="true"
                        style={{
                          flex: 1,
                          maxWidth: '140px',
                          height: '6px',
                          borderRadius: '999px',
                          background: 'var(--bg-surface-alt)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${barWidth}%`,
                            height: '100%',
                            borderRadius: '999px',
                            background: 'var(--primary)',
                            opacity: index < 3 ? 0.9 : 0.55,
                          }}
                        />
                      </div>
                    </div>
                  </td>
                  <td className="num" style={{ fontWeight: 500, color: 'var(--text-primary)' }}>
                    {formatCurrency(booking.emi)}
                  </td>
                  <td className="num">
                    <span className="segment-tag">{booking.tenure}M</span>
                  </td>
                  <td className="num" style={{ fontFamily: 'var(--font-mono)', fontWeight: 500 }}>
                    {booking.roi.toFixed(2)}%
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default TopBookingsTable;
