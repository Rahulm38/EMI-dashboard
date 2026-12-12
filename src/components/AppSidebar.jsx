import { useEffect, useState } from 'react';
import {
  Download,
  Mail,
  Moon,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { WORKSPACE_TABS } from '../utils/workspaces';

const BrandMark = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="3" rx="1.5" fill="currentColor" />
    <rect x="3" y="10.5" width="13.5" height="3" rx="1.5" fill="currentColor" fillOpacity="0.8" />
    <rect x="3" y="16.5" width="8.5" height="3" rx="1.5" fill="#3b82f6" />
    <circle cx="19" cy="18" r="2" fill="currentColor" />
  </svg>
);

const ThemeSwitch = () => {
  const [theme, setTheme] = useState(() => localStorage.getItem('emi_dashboard_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('emi_dashboard_theme', theme);
  }, [theme]);

  return (
    <div className="sidebar-theme-switch" role="group" aria-label="Color theme">
      <button
        type="button"
        className={`sidebar-theme-btn ${theme === 'light' ? 'active' : ''}`}
        onClick={() => setTheme('light')}
      >
        <Sun size={13} />
        Light
      </button>
      <button
        type="button"
        className={`sidebar-theme-btn ${theme === 'dark' ? 'active' : ''}`}
        onClick={() => setTheme('dark')}
      >
        <Moon size={13} />
        Dark
      </button>
    </div>
  );
};

const AppSidebar = ({
  activeTab,
  onSelectTab,
  isDemoData,
  fileName,
  onFileUpload,
  onExportCsv,
  canExport,
}) => (
  <aside className="app-sidebar">
    <div className="sidebar-top">
      <div className="sidebar-brand">
        <div className="header-brand-mark" aria-hidden="true">
          <BrandMark />
        </div>
        <span className="sidebar-brand-name">EMI Studio</span>
      </div>

      <div
        className={`sidebar-source-badge ${isDemoData ? 'sidebar-source-badge--demo' : 'sidebar-source-badge--custom'}`}
        title={isDemoData ? 'Simulated demo dataset' : fileName}
      >
        <span className="sidebar-source-dot" aria-hidden="true" />
        <span>{isDemoData ? 'Synthetic dataset' : fileName}</span>
      </div>
    </div>

    <div className="sidebar-nav-section">
      <span className="sidebar-section-label">Analytics</span>
      <nav className="sidebar-nav" aria-label="Analytics workspaces">
        {WORKSPACE_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`sidebar-nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(tab.id)}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>

    <div className="sidebar-nav-section">
      <span className="sidebar-section-label">Digest &amp; Data</span>
      <div className="sidebar-nav">
        <button
          type="button"
          className={`sidebar-nav-item ${activeTab === 'mailer' ? 'active' : ''}`}
          aria-current={activeTab === 'mailer' ? 'page' : undefined}
          onClick={() => onSelectTab('mailer')}
        >
          <Mail size={15} />
          <span>EMI Mailer</span>
        </button>

        <label className="sidebar-nav-item sidebar-upload-item">
          <UploadCloud size={15} />
          <span>Upload CSV</span>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={onFileUpload}
            className="visually-hidden-input"
          />
        </label>

        {canExport && (
          <button
            type="button"
            className="sidebar-nav-item"
            onClick={onExportCsv}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>
        )}
      </div>
    </div>

    <div className="sidebar-footer">
      <ThemeSwitch />
    </div>
  </aside>
);

export default AppSidebar;
