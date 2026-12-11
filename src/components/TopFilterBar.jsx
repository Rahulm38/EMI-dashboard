import { useEffect, useState } from 'react';
import { Calendar, RotateCcw } from 'lucide-react';

const PLATFORMS = ['ALL', 'Android', 'iOS'];

const shiftDate = (dateStr, days) => {
  if (!dateStr) return '';
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
};

const ScrollProgressLine = () => {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const doc = document.documentElement;
        const max = doc.scrollHeight - window.innerHeight;
        setPct(max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0);
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="scroll-progress-track" aria-hidden="true">
      <div className="scroll-progress-bar" style={{ width: `${pct}%` }} />
    </div>
  );
};

const TopFilterBar = ({
  sectionBadge,
  title,
  description,
  showSlicers,
  data,
  filters,
  setFilters,
  filteredCount,
  totalCount,
}) => {
  const isFiltered = showSlicers && (
    (filters.startDate && filters.startDate !== data?.minDateStr) ||
    (filters.endDate && filters.endDate !== data?.maxDateStr) ||
    filters.platform !== 'ALL'
  );

  const applyPreset = (days) => {
    if (!data) return;
    if (days === null) {
      setFilters((prev) => ({ ...prev, startDate: data.minDateStr, endDate: data.maxDateStr }));
      return;
    }
    const candidate = shiftDate(data.maxDateStr, days - 1);
    const startDate = candidate < data.minDateStr ? data.minDateStr : candidate;
    setFilters((prev) => ({ ...prev, startDate, endDate: data.maxDateStr }));
  };

  const activePreset = (() => {
    if (!data || filters.endDate !== data.maxDateStr) return null;
    if (filters.startDate === data.minDateStr) return 'all';
    if (filters.startDate === shiftDate(data.maxDateStr, 6)) return '7d';
    if (filters.startDate === shiftDate(data.maxDateStr, 13)) return '14d';
    if (filters.startDate === shiftDate(data.maxDateStr, 29)) return '30d';
    return null;
  })();

  const handleReset = () => {
    if (!data) return;
    setFilters({ startDate: data.minDateStr, endDate: data.maxDateStr, platform: 'ALL' });
  };

  return (
    <header className="workspace-topbar workspace-topbar--sticky">
      <div className="workspace-topbar-title">
        <div className="workspace-topbar-heading-row">
          {sectionBadge && <span className="topbar-chapter-pill">{sectionBadge}</span>}
          <h1>{title}</h1>
        </div>
        <p>{description}</p>
      </div>

      {showSlicers && data && (
        <div className="workspace-topbar-controls">
          <div className="preset-group" role="group" aria-label="Quick date range">
            {[
              { id: 'all', label: 'All', days: null },
              { id: '30d', label: '30d', days: 30 },
              { id: '14d', label: '14d', days: 14 },
              { id: '7d', label: '7d', days: 7 },
            ].map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn ${activePreset === preset.id ? 'active' : ''}`}
                onClick={() => applyPreset(preset.days)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="preset-group" role="group" aria-label="Platform filter">
            {PLATFORMS.map((platform) => (
              <button
                key={platform}
                type="button"
                className={`preset-btn ${filters.platform === platform ? 'active' : ''}`}
                onClick={() => setFilters((prev) => ({ ...prev, platform }))}
              >
                {platform === 'ALL' ? 'All OS' : platform}
              </button>
            ))}
          </div>

          <div className="slicer-dates">
            <Calendar size={13} className="slicers-icon" aria-hidden="true" />
            <input
              aria-label="Start date"
              type="date"
              className="slicer-input"
              min={data.minDateStr}
              max={filters.endDate || data.maxDateStr}
              value={filters.startDate}
              onChange={(event) => setFilters((prev) => ({ ...prev, startDate: event.target.value }))}
            />
            <span className="slicer-sep">–</span>
            <input
              aria-label="End date"
              type="date"
              className="slicer-input"
              min={filters.startDate || data.minDateStr}
              max={data.maxDateStr}
              value={filters.endDate}
              onChange={(event) => setFilters((prev) => ({ ...prev, endDate: event.target.value }))}
            />
          </div>

          <span className="slicer-count" title="Bookings in current filter">
            {isFiltered
              ? `${filteredCount.toLocaleString('en-IN')} / ${totalCount.toLocaleString('en-IN')}`
              : `${totalCount.toLocaleString('en-IN')} rows`}
          </span>

          {isFiltered && (
            <button
              type="button"
              className="slicer-reset-btn"
              onClick={handleReset}
              title="Reset all filters"
            >
              <RotateCcw size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
              Reset
            </button>
          )}
        </div>
      )}

      {showSlicers && <ScrollProgressLine />}
    </header>
  );
};

export default TopFilterBar;
