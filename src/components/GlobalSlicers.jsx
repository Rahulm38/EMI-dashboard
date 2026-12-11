import { Calendar, RotateCcw } from 'lucide-react';

const SECTIONS = [
  { id: 'overview', label: 'Overview' },
  { id: 'activity', label: 'Activity' },
  { id: 'segments', label: 'Segments' },
  { id: 'revenue', label: 'Revenue' },
  { id: 'product', label: 'Product' },
  { id: 'loyalty', label: 'Loyalty' },
];

const GlobalSlicers = ({ data, filters, setFilters }) => {
  const isFiltered =
    (filters.startDate && filters.startDate !== data.minDateStr) ||
    (filters.endDate && filters.endDate !== data.maxDateStr);

  const handleReset = () => {
    setFilters({ startDate: data.minDateStr, endDate: data.maxDateStr });
  };

  return (
    <div className="control-bar">
      <nav className="section-nav" aria-label="Dashboard sections">
        {SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className="section-nav-link">
            {section.label}
          </a>
        ))}
      </nav>

      <div className="slicers-inline">
        <div className="slicers-header" aria-hidden="true">
          <Calendar size={14} className="slicers-icon" />
        </div>

        <div className="slicer-group">
          <label className="slicer-label" htmlFor="slicer-start-date">From</label>
          <input
            id="slicer-start-date"
            type="date"
            className="slicer-input"
            min={data.minDateStr}
            max={filters.endDate || data.maxDateStr}
            value={filters.startDate}
            onChange={(event) => setFilters(previous => ({ ...previous, startDate: event.target.value }))}
          />
        </div>

        <div className="slicer-group">
          <label className="slicer-label" htmlFor="slicer-end-date">To</label>
          <input
            id="slicer-end-date"
            type="date"
            className="slicer-input"
            min={filters.startDate || data.minDateStr}
            max={data.maxDateStr}
            value={filters.endDate}
            onChange={(event) => setFilters(previous => ({ ...previous, endDate: event.target.value }))}
          />
        </div>

        {isFiltered && (
          <button
            type="button"
            className="slicer-reset-btn"
            onClick={handleReset}
            title="Reset to full date range"
          >
            <RotateCcw size={12} style={{ marginRight: 4, verticalAlign: '-1px' }} />
            Reset
          </button>
        )}
      </div>
    </div>
  );
};

export default GlobalSlicers;
