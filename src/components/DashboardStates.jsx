import { FileSpreadsheet, RefreshCw } from 'lucide-react';

export const LoadingState = () => (
  <div className="dashboard-state dashboard-state--loading">
    <RefreshCw className="spin" size={28} />
  </div>
);

export const ErrorState = ({ error }) => (
  <div className="dashboard-state dashboard-state--error">
    {error}
  </div>
);

export const EmptyDatabaseState = () => (
  <div className="dashboard-state dashboard-state--empty">
    <FileSpreadsheet size={40} className="dashboard-state-icon" />
    <h2>No Data Available</h2>
    <p>
      Use <strong>Upload CSV</strong> in the top right to analyze your EMI dataset locally in this browser session.
    </p>
  </div>
);

export const NoMatchingRecordsState = () => (
  <div className="dashboard-state dashboard-state--no-results">
    <h2>No matching records</h2>
    <p>Try widening or resetting the date range in the control bar.</p>
  </div>
);
