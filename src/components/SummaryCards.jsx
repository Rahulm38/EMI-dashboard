import { IndianRupee, Receipt, TrendingUp, Users } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';

const SummaryCards = ({ metrics }) => {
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

  return (
    <div className="overview-summary">
      <div className="overview-kpi-grid">
        <div className="metric-item overview-kpi-tile">
          <div className="kpi-tile-top">
            <span className="metric-label">Bookings</span>
            <span className="kpi-icon-well kpi-icon-well--primary" aria-hidden="true">
              <Receipt size={15} />
            </span>
          </div>
          <span className="metric-value">{metrics.totalBookings.toLocaleString('en-IN')}</span>
          <span className="metric-sub">{bookingsPerUser} plans per user</span>
        </div>

        <div className="metric-item overview-kpi-tile">
          <div className="kpi-tile-top">
            <span className="metric-label">Unique Users</span>
            <span className="kpi-icon-well kpi-icon-well--purple" aria-hidden="true">
              <Users size={15} />
            </span>
          </div>
          <span className="metric-value">{metrics.uniqueUsers.toLocaleString('en-IN')}</span>
          <span className="metric-sub">Active converted borrowers</span>
        </div>

        <div className="metric-item overview-kpi-tile">
          <div className="kpi-tile-top">
            <span className="metric-label">Converted Amount</span>
            <span className="kpi-icon-well kpi-icon-well--amber" aria-hidden="true">
              <IndianRupee size={15} />
            </span>
          </div>
          <span className="metric-value text-primary">
            {formatCurrency(metrics.totalConverted)}
          </span>
          <span className="metric-sub">Avg {formatCurrency(metrics.avgTicket)} · Med {formatCurrency(metrics.medianTicket)}</span>
        </div>

        <div className="metric-item overview-kpi-tile">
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
};

export default SummaryCards;
