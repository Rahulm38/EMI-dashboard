import { formatCurrency } from '../utils/dataProcessor';

const KeyTakeaways = ({ takeaways }) => {
  if (!takeaways) return null;

  const { valueConcentration, affordability, roiTolerance, bestSegment } = takeaways;

  return (
    <div className="dashboard-grid">
      <div className="col-span-12 glass-card flex-col">
        <div className="card-header">
          <h2 className="card-title">Executive Summary</h2>
        </div>

        <div className="takeaway-grid">
          <div className="takeaway-card">
            <span className="takeaway-label">Value concentration</span>
            <div className="takeaway-metric">
              {valueConcentration.users} users = {valueConcentration.percentage}%
            </div>
            <p className="takeaway-body">{valueConcentration.text}</p>
          </div>

          <div className="takeaway-card">
            <span className="takeaway-label">Affordability</span>
            <div className="takeaway-metric">
              {affordability.usersUnderThreshold}/{affordability.totalUsers} under {affordability.thresholdFormatted} EMI
            </div>
            <p className="takeaway-body">{affordability.text}</p>
          </div>

          <div className="takeaway-card">
            <span className="takeaway-label">ROI tolerance</span>
            <div className="takeaway-metric">
              {roiTolerance.usersAt18}/{roiTolerance.totalUsers} at 18%+ ROI
            </div>
            <p className="takeaway-body">{roiTolerance.text}</p>
          </div>

          {bestSegment && (
            <div className="takeaway-card">
              <span className="takeaway-label">Core segment</span>
              <div className="takeaway-metric">
                {bestSegment.bookings} bookings = {formatCurrency(bestSegment.amount)}
              </div>
              <p className="takeaway-body">
                Ticket <strong>₹25K–₹1L</strong>, EMI under <strong>₹7K/month</strong>, tenure up to <strong>24M</strong>. Represents <strong>{bestSegment.percentage}%</strong> of converted value.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default KeyTakeaways;
