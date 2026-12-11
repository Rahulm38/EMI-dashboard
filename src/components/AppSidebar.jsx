import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  FlaskConical,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UploadCloud,
} from 'lucide-react';
import { WORKSPACE_TABS } from '../utils/workspaces';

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
          <BarChart3 size={18} strokeWidth={2.3} />
        </div>
        <div className="sidebar-brand-copy">
          <span className="sidebar-brand-name">EMI Studio</span>
          <span className="sidebar-brand-sub">Portfolio Analytics</span>
        </div>
      </div>

      <div
        className={`sidebar-source-badge ${isDemoData ? 'sidebar-source-badge--demo' : 'sidebar-source-badge--custom'}`}
        title={isDemoData ? 'Simulated demo dataset' : fileName}
      >
        {isDemoData ? <FlaskConical size={13} /> : <ShieldCheck size={13} />}
        <span>{isDemoData ? 'Demo Data · Synthetic' : `Local · ${fileName}`}</span>
      </div>
    </div>

    <div className="sidebar-nav-section">
      <span className="sidebar-section-label">Analytics</span>
      <nav className="sidebar-nav" aria-label="Analytics workspaces">
        {WORKSPACE_TABS.map((tab, idx) => {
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
              <Icon size={16} />
              <span>{tab.label}</span>
              <span className="sidebar-nav-idx">{String(idx + 1).padStart(2, '0')}</span>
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
          <Mail size={16} />
          <span>EMI Mailer</span>
          <span className="mailer-nav-badge" style={{ marginLeft: 'auto' }}>PREVIEW</span>
        </button>

        <label className="sidebar-nav-item sidebar-upload-item">
          <UploadCloud size={16} />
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
            <Download size={16} />
            <span>Export Filtered CSV</span>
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
