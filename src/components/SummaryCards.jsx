import { IndianRupee, Receipt, TrendingUp, Users } from 'lucide-react';
import { formatCurrency } from '../utils/dataProcessor';

const SummaryCards = ({ metrics }) => {
  const bookingsPerUser = metrics.uniqueUsers > 0
    ? (metrics.totalBookings / metrics.uniqueUsers).toFixed(2)
    : '0.00';
  const portfolioYieldPct = metrics.totalConverted > 0
    ? ((metrics.totalRevenue / metrics.totalConverted) * 100).toFixed(1)
    : '0.0';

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
          <span className="metric-value">{metrics.totalBookings}</span>
          <span className="metric-sub">{bookingsPerUser} plans per user</span>
        </div>

        <div className="metric-item overview-kpi-tile">
          <div className="kpi-tile-top">
            <span className="metric-label">Unique Users</span>
            <span className="kpi-icon-well kpi-icon-well--purple" aria-hidden="true">
              <Users size={15} />
            </span>
          </div>
          <span className="metric-value">{metrics.uniqueUsers}</span>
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
          <span className="metric-sub">Avg {formatCurrency(metrics.avgTicket)} per booking</span>
        </div>

        <div className="metric-item overview-kpi-tile">
          <div className="kpi-tile-top">
            <span className="metric-label">Total Revenue</span>
            <span className="kpi-icon-well kpi-icon-well--emerald" aria-hidden="true">
              <TrendingUp size={15} />
            </span>
          </div>
          <span className="metric-value text-emerald">
            {formatCurrency(metrics.totalRevenue)}
          </span>
          <span className="metric-sub">
            {portfolioYieldPct}% yield · Int {formatCurrency(metrics.totalInterest)} + Fees {formatCurrency(metrics.totalProcessingFee)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default SummaryCards;
