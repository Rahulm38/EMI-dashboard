import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { processCsvData, calculateMetrics, sanitizeCsvForStorage } from './utils/dataProcessor';
import { generateDemoCsv } from './utils/demoData';
import { prepareDataset } from './emi/engine';
import { istDateOf } from './emi/ist';
import { buildDemoJourney } from './emi/journey';
import AppSidebar from './components/AppSidebar';
import TopFilterBar from './components/TopFilterBar';
import MailerPage from './components/MailerPage';
import { WORKSPACE_TABS } from './utils/workspaces';
import { EmptyDatabaseState, ErrorState, LoadingState, NoMatchingRecordsState } from './components/DashboardStates';

const SummaryCards = lazy(() => import('./components/SummaryCards'));
const BookingSizeChart = lazy(() => import('./components/BookingSizeChart'));
const EmiComfortChart = lazy(() => import('./components/EmiComfortChart'));
const TenureBehaviorChart = lazy(() => import('./components/TenureBehaviorChart'));
const ValueConcentrationChart = lazy(() => import('./components/ValueConcentrationChart'));
const RoiMatrix = lazy(() => import('./components/RoiMatrix'));
const SegmentMatrix = lazy(() => import('./components/SegmentMatrix'));
const KeyTakeaways = lazy(() => import('./components/KeyTakeaways'));
const TemporalTrendsChart = lazy(() => import('./components/TemporalTrendsChart'));
const ProcessingFeeAnalysis = lazy(() => import('./components/ProcessingFeeAnalysis'));
const TopBookingsTable = lazy(() => import('./components/TopBookingsTable'));
const UserAveragesCard = lazy(() => import('./components/UserAveragesCard'));
const FeeBurdenChart = lazy(() => import('./components/FeeBurdenChart'));
const ProfitabilityQuadrant = lazy(() => import('./components/ProfitabilityQuadrant'));
const MarketingHeatmap = lazy(() => import('./components/MarketingHeatmap'));
const RevenueYieldCharts = lazy(() => import('./components/RevenueYieldCharts'));
const BookingMapChart = lazy(() => import('./components/BookingMapChart'));
const RepeatUserAnalytics = lazy(() => import('./components/RepeatUserAnalytics'));
const PlatformMix = lazy(() => import('./components/PlatformMix'));
const AskEmi = lazy(() => import('./components/AskEmi'));
const DropOffAnalysis = lazy(() => import('./components/DropOffAnalysis'));

const EXPORT_COLUMNS = [
  'user_id',
  'os_type',
  'card_id',
  'plan_id',
  'converted_amount',
  'interest_rate',
  'tenure',
  'processing_fee',
  'emi_amount_per_month',
  'total_interest_amount',
  'total_payable_amount',
  'timestamp',
];

const EditorialHeading = ({ index, title, subtitle }) => (
  <div className="editorial-section-head">
    <span className="editorial-section-index">{index}</span>
    <div>
      <h2 className="editorial-section-title">{title}</h2>
      <p className="editorial-section-sub">{subtitle}</p>
    </div>
  </div>
);

const DashboardCanvas = memo(({ m, journey, filters }) => (
  <Suspense fallback={<LoadingState />}>
    <div className="workspace-stack">
      <section id="overview" className="story-section section-anchor">
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <div className="overview-card-header">
              <h2 className="overview-card-title">Portfolio Overview</h2>
              <span className="date-pill">{m.summary.dateRange}</span>
            </div>
            <SummaryCards metrics={m.summary} dailySeries={m.timeData?.daily} />
          </div>
        </div>
      </section>

      <section id="activity" className="story-section section-anchor">
        <EditorialHeading index="02" title="Activity & Timing" subtitle="Demand velocity, weekly cadence and peak conversion hours" />
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <TemporalTrendsChart timeData={m.timeData} insight={m.insights.biggestDay} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <MarketingHeatmap data={m.heatmapData} />
          </div>
        </div>
      </section>

      <section id="segments" className="story-section section-anchor">
        <EditorialHeading index="03" title="Segments & Pricing" subtitle="Ticket size, monthly EMI affordability clusters and ROI distribution" />
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <BookingMapChart scatterData={m.scatterData} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <SegmentMatrix matrix={m.matrix} ticketKeys={m.ticketKeys} emiKeys={m.emiKeys} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <RoiMatrix matrix={m.roiMatrix} ticketKeys={m.ticketKeys} roiKeys={m.roiKeys} />
          </div>
        </div>
      </section>

      <section id="revenue" className="story-section section-anchor">
        <EditorialHeading index="04" title="Revenue & Fees" subtitle="Yield by tenure and ROI, profitability quadrants, fee economics and OS mix" />
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <RevenueYieldCharts tenureData={m.revenueByTenureData} roiData={m.revenueByRoiData} summary={m.summary} roiInsight={m.insights.roi} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <ProfitabilityQuadrant data={m.quadrantData} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-6 glass-card flex-col">
            <ProcessingFeeAnalysis feeData={m.feeData} insight={m.insights.fee} />
          </div>
          <div className="col-span-6 glass-card flex-col">
            <FeeBurdenChart data={m.quadrantData} feeBurdenByBracket={m.feeBurdenData} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <PlatformMix data={m.platformData} insight={m.insights.platform} />
          </div>
        </div>
      </section>

      <section id="loyalty" className="story-section section-anchor">
        <EditorialHeading index="05" title="Product & Loyalty" subtitle="Loan averages, tenure mix, value concentration, repeat cohorts and top bookings" />
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <div className="card-header">
              <h2 className="card-title">Loan Averages</h2>
              <p className="card-subtitle">Typical ticket and monthly EMI across the converted portfolio</p>
            </div>
            <UserAveragesCard metrics={m.summary} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-6 glass-card flex-col">
            <BookingSizeChart data={m.ticketData} insight={m.insights.ticket} />
          </div>
          <div className="col-span-6 glass-card flex-col">
            <EmiComfortChart data={m.emiData} insight={m.insights.emi} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <TenureBehaviorChart data={m.tenureData} tenureByTicket={m.tenureByTicket} insight={m.insights.tenure} />
          </div>
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <ValueConcentrationChart topBookings={m.topBookings} totalConverted={m.summary.totalConverted} insight={m.insights.concentration} />
          </div>
        </div>
        <div className="dashboard-grid">
          <RepeatUserAnalytics metrics={m.summary} />
        </div>
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <TopBookingsTable topBookings={m.topBookingsDetailed} />
          </div>
        </div>
      </section>

      <section id="drop-off" className="story-section section-anchor" aria-label="Drop-off Analysis">
        <EditorialHeading index="06" title="Drop-off Analysis" subtitle="EMI journey conversion, stage drop-offs and simulated retry outcomes" />
        <div className="dashboard-grid">
          <div className="col-span-12 glass-card flex-col">
            <DropOffAnalysis journey={journey} filters={filters} />
          </div>
        </div>
        <KeyTakeaways takeaways={m.keyTakeaways} />
      </section>
    </div>
  </Suspense>
));

DashboardCanvas.displayName = 'DashboardCanvas';

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [fileName, setFileName] = useState('Synthetic demo portfolio');
  const [isDemoData, setIsDemoData] = useState(true);
  const [filters, setFilters] = useState({ startDate: '', endDate: '', platform: 'ALL' });
  const [view, setView] = useState('dashboard');
  const [activeSection, setActiveSection] = useState('overview');
  const clickLockUntilRef = useRef(0);

  const processAndSetData = (csvString) => {
    processCsvData(csvString)
      .then((result) => {
        if (!result.rawData || result.rawData.length === 0) {
          setData(null);
          setLoading(false);
          return;
        }

        const validDates = result.rawData
          .filter((d) => d.date && !isNaN(d.date.getTime()))
          .map((d) => d.date);

        let minDateStr = '';
        let maxDateStr = '';
        let minDateTime = '';
        let maxDateTime = '';

        if (validDates.length) {
          const minEpoch = Math.min(...validDates);
          const maxEpoch = Math.max(...validDates);
          minDateStr = istDateOf(minEpoch);
          maxDateStr = istDateOf(maxEpoch);
          minDateTime = new Date(minEpoch).toISOString();
          maxDateTime = new Date(maxEpoch).toISOString();
        }

        setData({ ...result, minDateStr, maxDateStr, minDateTime, maxDateTime });
        setFilters({ startDate: minDateStr, endDate: maxDateStr, platform: 'ALL' });
        setError(null);
        setLoading(false);
      })
      .catch(() => {
        setError('Failed to initialize the dashboard.');
        setLoading(false);
      });
  };

  useEffect(() => {
    try {
      localStorage.removeItem('latest_csv');
    } catch {
      // Ignore storage access errors
    }
    processAndSetData(generateDemoCsv());
  }, []);

  // Live scroll-spy: reads section positions on scroll (immune to Suspense lazy-mount timing)
  useEffect(() => {
    if (view !== 'dashboard' || loading || !data) {
      return undefined;
    }

    const sectionIds = WORKSPACE_TABS.map((t) => t.id);
    let rafId = 0;

    const computeActiveSection = () => {
      rafId = 0;
      if (Date.now() < clickLockUntilRef.current) return;

      const doc = document.documentElement;
      const atBottom = window.innerHeight + window.scrollY >= doc.scrollHeight - 28;
      if (atBottom && document.getElementById(sectionIds.at(-1))) {
        const lastId = sectionIds[sectionIds.length - 1];
        setActiveSection((prev) => (prev === lastId ? prev : lastId));
        return;
      }

      const threshold = 175;
      let currentId = sectionIds[0];
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= threshold) {
          currentId = id;
        }
      }

      setActiveSection((prev) => (prev === currentId ? prev : currentId));
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(computeActiveSection);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    onScroll();

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [view, loading, data]);

  const handleSelectTab = useCallback((tabId) => {
    if (tabId === 'mailer') {
      setView('mailer');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    clickLockUntilRef.current = Date.now() + 650;
    setActiveSection(tabId);
    if (view !== 'dashboard') {
      setView('dashboard');
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const target = document.getElementById(tabId);
          if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      });
    } else {
      const target = document.getElementById(tabId);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [view]);

  const rawRows = data?.rawData;

  const assistantDataset = useMemo(() => {
    const entries = (rawRows || []).filter(row => row.converted_amount > 0 && row.date && Number.isFinite(row.date.getTime()));
    if (!entries.length) return null;
    const sourceLabel = isDemoData ? 'Synthetic EMI bookings' : fileName;
    const dataset = prepareDataset(entries.map(row => ({
      ...row, auth_id: row.user_id, aan_number: row.card_id, loan_number: row.plan_id,
      consent_timestamp: row.date.toISOString(), conversion_status: 'Y',
    })), sourceLabel);
    return dataset.rows.length ? dataset : null;
  }, [rawRows, isDemoData, fileName]);

  const journey = useMemo(() => (
    isDemoData && assistantDataset ? buildDemoJourney(assistantDataset) : []
  ), [isDemoData, assistantDataset]);

  const filteredRows = useMemo(() => {
    if (!rawRows) return [];

    let result = rawRows;
    if (filters.startDate) {
      result = result.filter((row) => row.date && istDateOf(row.date) >= filters.startDate);
    }
    if (filters.endDate) {
      result = result.filter((row) => row.date && istDateOf(row.date) <= filters.endDate);
    }
    if (filters.platform && filters.platform !== 'ALL') {
      result = result.filter((d) => (d.os_type || 'Unknown') === filters.platform);
    }

    return result;
  }, [rawRows, filters.startDate, filters.endDate, filters.platform]);

  const filteredLocalMetrics = useMemo(() => {
    if (!rawRows) return null;
    return calculateMetrics(filteredRows);
  }, [rawRows, filteredRows]);

  const mailerReport = useMemo(() => {
    if (!filteredRows.length) return null;

    const validRows = filteredRows.filter((row) => row.date && !Number.isNaN(row.date.getTime()));
    if (!validRows.length) return null;

    const reportDate = validRows.reduce((latest, row) => {
      const dateKey = istDateOf(row.date);
      return dateKey > latest ? dateKey : latest;
    }, '');

    const reportRows = validRows.filter(
      (row) => istDateOf(row.date) === reportDate
    );
    if (!reportRows.length) return null;

    const sum = (selector) => reportRows.reduce((total, row) => total + selector(row), 0);
    const converted = sum((row) => row.converted_amount || 0);
    const interest = sum((row) => row.total_interest_amount
      || Math.max(0, (row.total_payable_amount || 0) - (row.converted_amount || 0)));
    const fees = sum((row) => row.processing_fee || 0);
    const platformCounts = reportRows.reduce((counts, row) => {
      const platform = row.os_type || 'Unknown';
      counts[platform] = (counts[platform] || 0) + 1;
      return counts;
    }, {});
    const leadingPlatform = Object.entries(platformCounts)
      .sort((left, right) => right[1] - left[1])[0];

    const deliveryDate = new Date(reportDate + 'T00:00:00Z');
    deliveryDate.setUTCDate(deliveryDate.getUTCDate() + 1);

    return {
      reportDate,
      deliveryDate: deliveryDate.toISOString().slice(0, 10),
      bookings: reportRows.length,
      uniqueUsers: new Set(reportRows.map((row) => row.user_id).filter(Boolean)).size,
      converted,
      interest,
      fees,
      revenue: interest + fees,
      averageEmi: sum((row) => row.emi_amount_per_month || 0) / reportRows.length,
      leadingPlatform: leadingPlatform?.[0] || 'Unknown',
      leadingPlatformShare: leadingPlatform ? leadingPlatform[1] / reportRows.length : 0,
    };
  }, [filteredRows]);

  const handleExportCsv = useCallback(() => {
    if (!filteredRows.length) return;
    const csvLines = [
      EXPORT_COLUMNS.join(','),
      ...filteredRows.map((row) =>
        EXPORT_COLUMNS.map((col) => {
          const val = col === 'timestamp' && row.date ? row.date.toISOString() : (row[col] ?? '');
          const str = String(val);
          return str.includes(',') ? `"${str.replace(/"/g, '""')}"` : str;
        }).join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `emi-portfolio-${filters.startDate || 'all'}-to-${filters.endDate || 'all'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [filteredRows, filters.startDate, filters.endDate]);

  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const MAX_FILE_SIZE = 4.5 * 1024 * 1024;
    if (file.size > MAX_FILE_SIZE) {
      alert('Please upload a CSV smaller than 4.5MB.');
      event.target.value = '';
      return;
    }

    setFileName(file.name);
    setIsDemoData(false);
    setLoading(true);
    setError(null);
    setFilters({ startDate: '', endDate: '', platform: 'ALL' });

    const reader = new FileReader();
    reader.onload = (e) => {
      const sanitizedCsv = sanitizeCsvForStorage(e.target.result);

      processCsvData(sanitizedCsv)
        .then((result) => {
          if (!result.rawData || result.rawData.length === 0) {
            throw new Error('No valid data found in CSV');
          }

          const validDates = result.rawData
            .filter((d) => d.date && !isNaN(d.date.getTime()))
            .map((d) => d.date);

          let minDateStr = '';
          let maxDateStr = '';
          let minDateTime = '';
          let maxDateTime = '';

          if (validDates.length) {
            const minEpoch = Math.min(...validDates);
            const maxEpoch = Math.max(...validDates);
            minDateStr = istDateOf(minEpoch);
            maxDateStr = istDateOf(maxEpoch);
            minDateTime = new Date(minEpoch).toISOString();
            maxDateTime = new Date(maxEpoch).toISOString();
          }

          setData({ ...result, minDateStr, maxDateStr, minDateTime, maxDateTime });
          setFilters({ startDate: minDateStr, endDate: maxDateStr, platform: 'ALL' });
          setError(null);
          setLoading(false);
        })
        .catch((err) => {
          setError(
            err.message === 'No valid data found in CSV'
              ? 'The uploaded file contains no valid EMI records.'
              : 'Failed to parse CSV file locally.'
          );
          setLoading(false);
        });
    };
    reader.readAsText(file);
  };

  const m = filteredLocalMetrics || data?.metrics;
  const activeTabIndex = WORKSPACE_TABS.findIndex((t) => t.id === activeSection);
  const activeTabMeta = view === 'mailer'
    ? { label: 'EMI Mailer', description: 'Daily executive email digest preview · next-day delivery' }
    : WORKSPACE_TABS[activeTabIndex] || WORKSPACE_TABS[0];
  const sectionBadge = view === 'mailer'
    ? 'MAILER'
    : `${String((activeTabIndex >= 0 ? activeTabIndex : 0) + 1).padStart(2, '0')} / ${String(WORKSPACE_TABS.length).padStart(2, '0')}`;

  return (
    <div className="app-shell">
      <AppSidebar
        activeTab={view === 'mailer' ? 'mailer' : activeSection}
        onSelectTab={handleSelectTab}
        isDemoData={isDemoData}
        fileName={fileName}
        onFileUpload={handleFileUpload}
        onExportCsv={handleExportCsv}
        canExport={!loading && filteredRows.length > 0}
      />

      <div className="app-main">
        <TopFilterBar
          sectionBadge={sectionBadge}
          title={activeTabMeta.label}
          description={activeTabMeta.description}
          showSlicers={!loading && view === 'dashboard' && Boolean(data)}
          data={data}
          filters={filters}
          setFilters={setFilters}
          filteredCount={filteredRows.length}
          totalCount={rawRows?.length || 0}
        />

        <main className="workspace-canvas">
          {loading && <LoadingState />}
          {error && <ErrorState error={error} />}
          {!loading && !data && !error && <EmptyDatabaseState />}

          {!loading && data && view === 'mailer' && (
            <MailerPage report={mailerReport} fileName={fileName} />
          )}

          {!loading && data && (
            <div className={view === 'dashboard' ? '' : 'view-hidden'}>
              {!m && <NoMatchingRecordsState />}
              {m && <DashboardCanvas m={m} journey={journey} filters={filters} />}
            </div>
          )}
        </main>

        <footer className="legal-footer">
          <span>Demo only. Use synthetic values; do not upload real personal or customer data.</span>
          <nav aria-label="Legal and privacy">
            <a href="https://github.com/Rahulm38/EMI-dashboard/blob/main/LICENSE" target="_blank" rel="noreferrer">MIT license</a>
            <a href="https://github.com/Rahulm38/EMI-dashboard/blob/main/LICENSE_SCOPE.md" target="_blank" rel="noreferrer">License scope</a>
            <a href="https://github.com/Rahulm38/EMI-dashboard/blob/main/PRIVACY.md" target="_blank" rel="noreferrer">Privacy</a>
            <a href="https://github.com/Rahulm38/EMI-dashboard/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer">Third-party notices</a>
            <a href="https://github.com/Rahulm38/EMI-dashboard/blob/main/SECURITY.md" target="_blank" rel="noreferrer">Security</a>
          </nav>
        </footer>
      </div>
      {!loading && !error && assistantDataset && (
        <Suspense fallback={null}>
          <AskEmi dataset={assistantDataset} journey={journey} filters={filters} />
        </Suspense>
      )}
    </div>
  );
}

export default App;
