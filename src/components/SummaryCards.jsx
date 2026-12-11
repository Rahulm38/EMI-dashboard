import { memo, useMemo } from 'react';
import { IndianRupee, Receipt, TrendingUp, Users } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';

const Sparkline = ({ values = [], color, id }) => {
  const pathData = useMemo(() => {
    if (!values || values.length < 2) return null;
    const width = 120;
    const height = 28;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const step = width / (values.length - 1);

    const points = values.map((v, i) => {
      const x = Number((i * step).toFixed(1));
      const y = Number((height - 3 - ((v - min) / span) * (height - 6)).toFixed(1));
      return [x, y];
    });

    const line = points.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x},${y}`).join(' ');
    const area = `${line} L${width},${height} L0,${height} Z`;
    return { line, area };
  }, [values]);

  if (!pathData) return null;

  return (
    <svg
      className="kpi-sparkline"
      viewBox="0 0 120 28"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={pathData.area} fill={`url(#${id})`} />
      <path d={pathData.line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

const SummaryCards = memo(({ metrics, dailySeries = [] }) => {
  const bookingsPerUser = metrics.uniqueUsers > 0
    ? (metrics.totalBookings / metrics.uniqueUsers).toFixed(2)
    : '0.00';
  const portfolioYieldPct = metrics.totalConverted > 0
    ? ((metrics.totalRevenue / metrics.totalConverted) * 100).toFixed(1)
    : '0.0';
  const totalRevenue = metrics.totalRevenue || 0;
  const interestSharePct = totalRevenue > 0
    ? Math.round((metrics.totalInterest / totalRevenue) * 100)
    : 0;
  const feeSharePct = totalRevenue > 0 ? 100 - interestSharePct : 0;
  const avgRevenuePerBooking = metrics.totalBookings > 0
    ? totalRevenue / metrics.totalBookings
    : 0;

  const { bookingSpark, amountSpark, bookingDelta, amountDelta } = useMemo(() => {
    const slice = dailySeries.slice(-30);
    const recent7 = slice.slice(-7);
    const prev7 = slice.slice(-14, -7);

    const calcDelta = (key) => {
      if (recent7.length < 3 || prev7.length < 3) return null;
      const rSum = recent7.reduce((s, d) => s + (d[key] || 0), 0);
      const pSum = prev7.reduce((s, d) => s + (d[key] || 0), 0);
      if (pSum <= 0) return null;
      return ((rSum - pSum) / pSum) * 100;
    };

    return {
      bookingSpark: slice.map((d) => d.count || 0),
      amountSpark: slice.map((d) => d.amount || 0),
      bookingDelta: calcDelta('count'),
      amountDelta: calcDelta('amount'),
    };
  }, [dailySeries]);

  const renderDelta = (delta) => {
    if (delta === null || !Number.isFinite(delta)) return null;
    const isUp = delta >= 0;
    return (
      <span className={`kpi-delta-badge ${isUp ? 'kpi-delta-badge--up' : 'kpi-delta-badge--down'}`}>
        {isUp ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}% 7d
      </span>
    );
  };

  return (
    <div className="overview-summary">
      <div className="overview-kpi-grid">
        <div className="metric-item overview-kpi-tile overview-kpi-tile--primary">
          <div className="kpi-tile-top">
            <span className="metric-label">Bookings</span>
            <span className="kpi-icon-well kpi-icon-well--primary" aria-hidden="true">
              <Receipt size={15} />
            </span>
          </div>
          <div className="kpi-value-row">
            <span className="metric-value">{metrics.totalBookings.toLocaleString('en-IN')}</span>
            {renderDelta(bookingDelta)}
          </div>
          <Sparkline values={bookingSpark} color="var(--primary)" id="spark-bookings" />
          <span className="metric-sub">{bookingsPerUser} plans per user</span>
        </div>

        <div className="metric-item overview-kpi-tile overview-kpi-tile--purple">
          <div className="kpi-tile-top">
            <span className="metric-label">Unique Users</span>
            <span className="kpi-icon-well kpi-icon-well--purple" aria-hidden="true">
              <Users size={15} />
            </span>
          </div>
          <span className="metric-value">{metrics.uniqueUsers.toLocaleString('en-IN')}</span>
          <span className="metric-sub">Active converted borrowers</span>
        </div>

        <div className="metric-item overview-kpi-tile overview-kpi-tile--amber">
          <div className="kpi-tile-top">
            <span className="metric-label">Converted Amount</span>
            <span className="kpi-icon-well kpi-icon-well--amber" aria-hidden="true">
              <IndianRupee size={15} />
            </span>
          </div>
          <div className="kpi-value-row">
            <span className="metric-value text-primary">
              {formatCurrency(metrics.totalConverted)}
            </span>
            {renderDelta(amountDelta)}
          </div>
          <Sparkline values={amountSpark} color="var(--amber)" id="spark-amount" />
          <span className="metric-sub">Avg {formatCurrency(metrics.avgTicket)} · Med {formatCurrency(metrics.medianTicket)}</span>
        </div>

        <div className="metric-item overview-kpi-tile overview-kpi-tile--emerald">
          <div className="kpi-tile-top">
            <span className="metric-label">Total Revenue</span>
            <span className="kpi-icon-well kpi-icon-well--emerald" aria-hidden="true">
              <TrendingUp size={15} />
            </span>
          </div>
          <span className="metric-value text-emerald">
            {formatCurrency(totalRevenue)}
          </span>
          <span className="metric-sub">
            {portfolioYieldPct}% gross yield · {formatCurrency(avgRevenuePerBooking)}/booking
          </span>
        </div>
      </div>

      <div className="unit-econ-strip">
        <div className="unit-econ-mix">
          <div className="unit-econ-mix-header">
            <span>Revenue Composition</span>
            <span className="unit-econ-mix-legend">
              <span><i className="dot dot--emerald" />Interest {interestSharePct}% ({formatCurrency(metrics.totalInterest)})</span>
              <span><i className="dot dot--purple" />Fees {feeSharePct}% ({formatCurrency(metrics.totalProcessingFee)})</span>
            </span>
          </div>
          <div className="unit-econ-bar" aria-hidden="true">
            <div className="unit-econ-bar-seg unit-econ-bar-seg--emerald" style={{ width: `${interestSharePct}%` }} />
            <div className="unit-econ-bar-seg unit-econ-bar-seg--purple" style={{ width: `${feeSharePct}%` }} />
          </div>
        </div>

        <div className="unit-econ-pills">
          <div className="unit-econ-stat">
            <span className="unit-econ-label">Avg EMI</span>
            <strong className="unit-econ-val">{formatCurrency(metrics.avgEmi)}/mo</strong>
          </div>
          <div className="unit-econ-stat">
            <span className="unit-econ-label">Median EMI</span>
            <strong className="unit-econ-val">{formatCurrency(metrics.medianEmi)}/mo</strong>
          </div>
          <div className="unit-econ-stat">
            <span className="unit-econ-label">Gross Yield</span>
            <strong className="unit-econ-val text-emerald">{portfolioYieldPct}%</strong>
          </div>
        </div>
      </div>
    </div>
  );
});

SummaryCards.displayName = 'SummaryCards';

export default SummaryCards;
