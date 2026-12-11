const METRICS = [
  { key: 'count', label: 'Bookings' },
  { key: 'amount', label: 'Value' },
  { key: 'avgTicket', label: 'Avg ticket' },
  { key: 'income', label: 'Income' }
];

const MatrixFilter = ({ metric, setMetric }) => {
  return (
    <div className="heatmap-toggle" role="group" aria-label="Matrix metric">
      {METRICS.map(item => (
        <button
          key={item.key}
          type="button"
          className={`heatmap-toggle-btn ${metric === item.key ? 'active' : ''}`}
          aria-pressed={metric === item.key}
          onClick={() => setMetric(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};

export default MatrixFilter;
