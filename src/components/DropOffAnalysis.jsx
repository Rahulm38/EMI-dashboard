import { useMemo } from 'react';
import { Download } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from 'chart.js';
import { downloadCsv } from '../emi/csv';
import { FUNNEL_STEPS } from '../emi/funnel-steps';
import { journeyModel, ratio } from '../emi/journey';
import { getChartJsTooltipOptions, useChartTheme } from '../utils/uiTheme';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const format = value => value.toLocaleString('en-IN');
const percent = value => value == null ? '—' : `${value.toFixed(1)}%`;
const headers = ['From', 'To', 'Entered', 'Continued', 'Drop-off', 'Step conversion (%)'];

export default function DropOffAnalysis({ journey, filters }) {
  const selection = { from: filters.startDate || journey[0]?.day, to: filters.endDate || journey.at(-1)?.day, platform: filters.platform === 'ALL' ? null : filters.platform };
  const { from, to, platform } = selection;
  const data = useMemo(() => journeyModel(journey, { from, to, platform }), [journey, from, to, platform]);
  const theme = useChartTheme();
  if (!journey.length || !data.counts[0]) {
    return (
      <div>
        <h2 className="card-title">EMI journey funnel</h2>
        <p className="card-subtitle">{journey.length
          ? 'No synthetic attempts match these filters.'
          : 'Journey analysis is available with the synthetic dataset. The uploaded file covers bookings only.'}</p>
      </div>
    );
  }
  const started = data.counts[0];
  const booked = data.counts.at(-1);
  const lastIndex = data.counts.length - 1;
  const primaryBar = theme.isDark ? '#3b82f6' : '#2563eb';
  const bookedBar = theme.isDark ? '#10b981' : '#059669';

  const chartData = {
    labels: FUNNEL_STEPS.map(step => step.label),
    datasets: [{
      label: 'Simulated attempts',
      data: data.counts,
      backgroundColor: data.counts.map((_, index) => (index === lastIndex ? bookedBar : primaryBar)),
      borderRadius: 6,
      maxBarThickness: 28,
    }],
  };
  const options = {
    indexAxis: 'y',
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        ...getChartJsTooltipOptions(theme),
        callbacks: {
          label: (ctx) => {
            const count = ctx.parsed.x || 0;
            const share = started > 0 ? ((count / started) * 100).toFixed(1) : '0.0';
            return ` ${format(count)} attempts (${share}% of started)`;
          },
        },
      },
    },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: theme.grid },
        ticks: {
          color: theme.axisTick,
          callback: (val) => Number(val).toLocaleString('en-IN'),
        },
      },
      y: {
        grid: { display: false },
        ticks: { color: theme.axisTick, font: { weight: 500 } },
      },
    },
  };
  return (
    <div className="emi-dropoff">
      <div className="card-header emi-dropoff-heading">
        <div>
          <h2 className="card-title">EMI journey funnel</h2>
          <p className="card-subtitle">Synthetic attempts · {from} to {to} · {platform || 'All platforms'}</p>
        </div>
        <button type="button" className="btn-secondary" aria-label="Download drop-off CSV" onClick={() => downloadCsv(
          `emi-drop-offs-${from}-${to}.csv`, headers, data.rows.map(row => [row.from, row.to, row.entered, row.continued, row.lost, row.conv]),
        )}><Download size={14} /> Export CSV</button>
      </div>
      <dl className="emi-dropoff-metrics">
        <div><dt>Started</dt><dd>{format(started)}</dd></div>
        <div><dt>Booked</dt><dd className="is-positive">{format(booked)}</dd></div>
        <div><dt>Booking conversion</dt><dd className="is-positive">{percent(ratio(booked, started))}</dd></div>
        <div>
          <dt>Largest drop-off</dt>
          <dd className={data.worst.lost > 0 ? 'is-negative' : ''}>{format(data.worst.lost)}</dd>
          {data.worst.lost > 0 && <small>{data.worst.from} → {data.worst.to}</small>}
        </div>
      </dl>
      <div className="emi-funnel-chart"><Bar data={chartData} options={options} role="img" aria-label="Simulated attempts at each step of the EMI journey" /></div>
      <div className="emi-dropoff-table" tabIndex={0} role="region" aria-labelledby="emi-stage-caption">
        <table>
          <caption id="emi-stage-caption">Stage conversion and drop-off</caption>
          <thead><tr>
            <th scope="col">Stage</th>
            <th scope="col">Entered</th>
            <th scope="col">Continued</th>
            <th scope="col">Drop-off</th>
            <th scope="col">Step conversion</th>
          </tr></thead>
          <tbody>{data.rows.map(row => {
            const isLargest = row.index === data.worst.index && row.lost > 0;
            return (
              <tr key={row.from} data-largest={isLargest}>
                <th scope="row">
                  <span>{row.from} → {row.to}</span>
                  {isLargest && <span className="emi-peak-drop-badge">Peak drop</span>}
                </th>
                <td>{format(row.entered)}</td>
                <td>{format(row.continued)}</td>
                <td className={isLargest ? 'is-negative' : ''}>{format(row.lost)}</td>
                <td>{percent(row.conv)}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
      <details className="emi-dropoff-outcomes">
        <summary>Simulated outcomes and retries</summary>
        <div className="emi-dropoff-table" tabIndex={0} role="region" aria-label="Outcomes and retry counts">
          <table aria-label="Simulated outcomes and retries">
            <thead><tr>
              <th scope="col">Outcome</th>
              <th scope="col">Stage</th>
              <th scope="col">Affected attempts</th>
              <th scope="col">Event observations</th>
              <th scope="col">Recovered</th>
            </tr></thead>
            <tbody>{data.reasons.map(reason => (
              <tr key={reason.label}>
                <th scope="row">{reason.label}</th>
                <td>{FUNNEL_STEPS[reason.stage].label}</td>
                <td>{format(reason.count)}</td>
                <td>{format(reason.events)}</td>
                <td>{reason.retryable ? format(reason.recovered) : '—'}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="card-subtitle emi-outcomes-note">Repeated events can exceed affected attempts. Outcomes illustrate selected parts of the simulated funnel.</p>
      </details>
    </div>
  );
}
