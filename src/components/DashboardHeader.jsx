import { ArrowLeft, BarChart3, Mail, Moon, Sun, UploadCloud } from 'lucide-react';

const formatDataRange = (data, fileName) => {
  if (!data?.minDateTime || !data?.maxDateTime) return fileName;

  const format = value => new Date(value).toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  return `${format(data.minDateTime)} – ${format(data.maxDateTime)}`;
};

const formatDay = (value) => {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value + 'T00:00:00Z'));
};

const DashboardHeader = ({
  data,
  fileName,
  theme,
  isUploadHovered,
  onFileUpload,
  onUploadHoverChange,
  onThemeToggle,
  view,
  onViewChange,
  mailerReport,
}) => (
  <header className="header">
    <div className="header-brand">
      <div className="header-brand-mark" aria-hidden="true">
        <BarChart3 size={20} strokeWidth={2.2} />
      </div>
      <div>
        <h1 className="header-title">{view === 'mailer' ? 'EMI Mailer' : 'EMI Portfolio Analytics'}</h1>
        <p className="header-subtitle">
          <span className="header-data-range">
            {view === 'mailer'
              ? mailerReport
                ? 'Daily preview · ' + formatDay(mailerReport.reportDate) + ' data · delivery ' + formatDay(mailerReport.deliveryDate)
                : 'Daily email preview · next-day delivery'
              : formatDataRange(data, fileName)}
          </span>
        </p>
      </div>
    </div>

    <div className="header-actions">
      {view === 'mailer' ? (
        <button
          type="button"
          onClick={() => onViewChange('dashboard')}
          className="btn-secondary mailer-nav-button"
          title="Return to the dashboard"
        >
          <ArrowLeft size={15} />
          <span>Dashboard</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onViewChange('mailer')}
          className="btn-secondary mailer-nav-button"
          title="Preview the daily EMI email digest"
        >
          <Mail size={15} />
          <span>EMI Mailer</span>
          <span className="mailer-nav-badge">PREVIEW</span>
        </button>
      )}
      <div
        className="upload-control"
        onMouseEnter={() => onUploadHoverChange(true)}
        onMouseLeave={() => onUploadHoverChange(false)}
      >
        <label className="btn-secondary">
          <UploadCloud size={15} color="var(--primary)" />
          <span>Upload CSV</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFileUpload}
            className="visually-hidden-input"
          />
        </label>
        {isUploadHovered && (
          <div className="upload-help">
            <strong className="upload-help-title">Private browser session</strong>
            Uploaded CSVs stay in memory for this session only and are never saved or synced.
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={onThemeToggle}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="theme-toggle"
        title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </div>
  </header>
);

export default DashboardHeader;
