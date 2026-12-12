import { useMemo, useState } from 'react';
import { ChevronRight, Download } from 'lucide-react';
import { Bar } from 'react-chartjs-2';
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from 'chart.js';
import { downloadCsv } from '../emi/csv';
import { FUNNEL_STEPS } from '../emi/funnel-steps';
import { journeyModel, ratio } from '../emi/journey';
import { getChartJsTooltipOptions, useChartTheme } from '../utils/uiTheme';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

const format = value => value.toLocaleString('en-IN');
const percent = value => value == null ? '-' : `${value.toFixed(1)}%`;
const headers = ['From', 'To', 'Entered', 'Continued', 'Drop-off', 'Step conversion (%)'];

export default function DropOffAnalysis({ journey, filters }) {
  const selection = {
    from: filters.startDate || journey[0]?.day,
    to: filters.endDate || journey.at(-1)?.day,
    platform: filters.platform === 'ALL' ? null : filters.platform,
  };
  const { from, to, platform } = selection;
  const data = useMemo(() => journeyModel(journey, { from, to, platform }), [journey, from, to, platform]);
  const [selectedStage, setSelectedStage] = useState(null);
  const theme = useChartTheme();

  if (!journey.length || !data.counts[0]) {
    return (
      <div>
        <h2 className="card-title">EMI Journey Funnel</h2>
        <p className="card-subtitle">
          {journey.length
            ? 'No synthetic attempts match these filters.'
            : 'Journey funnel analysis is available with the synthetic dataset. Uploaded CSVs cover booked loans only.'}
        </p>
      </div>
    );
  }

  const started = data.counts[0];
  const activated = data.counts.at(-1);
  const lastIndex = data.counts.length - 1;
  const activeStageIndex = selectedStage !== null && data.rows[selectedStage]
    ? selectedStage
    : (data.worst?.index ?? 0);
  const activeRow = data.rows[activeStageIndex];
  const stageReasons = data.reasons
    .filter(reason => reason.stage === activeStageIndex)
    .sort((a, b) => b.dropped - a.dropped);

  const primaryBar = theme.isDark ? '#3b82f6' : '#1d4ed8';
  const activeBar = theme.isDark ? '#f43f5e' : '#e11d48';
  const bookedBar = theme.isDark ? '#10b981' : '#047857';

  const chartData = {
    labels: FUNNEL_STEPS.map(step => step.label),
    datasets: [{
      label: 'Simulated attempts',
      data: data.counts,
      backgroundColor: data.counts.map((_, index) => {
        if (index === lastIndex) return bookedBar;
        if (index === activeStageIndex) return activeBar;
        return primaryBar;
      }),
      borderRadius: 5,
      maxBarThickness: 26,
    }],
  };

  const options = {
    indexAxis: 'y',
    maintainAspectRatio: false,
    onClick: (_, elements) => {
      if (!elements.length) return;
      const idx = elements[0].index;
      if (idx < data.rows.length) setSelectedStage(idx);
    },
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
          <h2 className="card-title">EMI Journey Funnel</h2>
          <p className="card-subtitle">Synthetic attempts · {from} to {to} · {platform || 'All platforms'}</p>
        </div>
        <button
          type="button"
          className="btn-secondary"
          aria-label="Download drop-off CSV"
          onClick={() => downloadCsv(
            `emi-drop-offs-${from}-${to}.csv`,
            headers,
            data.rows.map(row => [row.from, row.to, row.entered, row.continued, row.lost, row.conv]),
          )}
        >
          <Download size={14} /> Export CSV
        </button>
      </div>

      <dl className="emi-dropoff-metrics">
        <div><dt>Started</dt><dd>{format(started)}</dd></div>
        <div><dt>Activated</dt><dd className="is-positive">{format(activated)}</dd></div>
        <div><dt>End-to-end conversion</dt><dd className="is-positive">{percent(ratio(activated, started))}</dd></div>
        <div>
          <dt>Largest drop-off</dt>
          <dd className={data.worst.lost > 0 ? 'is-negative' : ''}>{format(data.worst.lost)}</dd>
          {data.worst.lost > 0 && <small>{data.worst.from} → {data.worst.to}</small>}
        </div>
      </dl>

      <div className="emi-funnel-chart">
        <Bar data={chartData} options={options} role="img" aria-label="Simulated attempts at each step of the EMI journey" />
      </div>

      <div className="emi-dropoff-split">
        <div className="emi-dropoff-table" tabIndex={0} role="region" aria-labelledby="emi-stage-caption">
          <table>
            <caption id="emi-stage-caption">Stage transitions (select a row to inspect drop-off causes)</caption>
            <thead>
              <tr>
                <th scope="col">Transition</th>
                <th scope="col">Entered</th>
                <th scope="col">Continued</th>
                <th scope="col">Dropped</th>
                <th scope="col">Conv.</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map(row => {
                const isLargest = row.index === data.worst.index && row.lost > 0;
                const isSelected = row.index === activeStageIndex;
                return (
                  <tr
                    key={row.from}
                    className={`emi-stage-row ${isSelected ? 'is-selected' : ''}`}
                    data-largest={isLargest}
                    onClick={() => setSelectedStage(row.index)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelectedStage(row.index);
                      }
                    }}
                    tabIndex={0}
                    aria-selected={isSelected}
                  >
                    <th scope="row">
                      <span className="emi-stage-name">
                        <ChevronRight size={13} className="emi-stage-chevron" aria-hidden="true" />
                        <span>{row.from} → {row.to}</span>
                      </span>
                      {isLargest && <span className="emi-peak-drop-badge">Peak drop</span>}
                    </th>
                    <td>{format(row.entered)}</td>
                    <td>{format(row.continued)}</td>
                    <td className={isLargest ? 'is-negative' : ''}>{format(row.lost)}</td>
                    <td>{percent(row.conv)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {activeRow && (
          <div className="emi-dropoff-inspector" aria-live="polite">
            <div className="emi-inspector-head">
              <div>
                <span className="emi-inspector-kicker">Why users drop here</span>
                <h3 className="emi-inspector-title">{activeRow.from} → {activeRow.to}</h3>
              </div>
              <div className="emi-inspector-stat">
                <strong>{format(activeRow.lost)} dropped</strong>
                <span>{percent(100 - (activeRow.conv || 0))} exit rate</span>
              </div>
            </div>

            <ul className="emi-reason-list">
              {stageReasons.map(reason => {
                const dropShare = activeRow.lost > 0 ? (reason.dropped / activeRow.lost) * 100 : 0;
                return (
                  <li key={reason.label} className="emi-reason-item">
                    <div className="emi-reason-top">
                      <span className="emi-reason-label">{reason.label}</span>
                      <span className="emi-reason-count">
                        {format(reason.dropped)} ({dropShare.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="emi-reason-bar-track" aria-hidden="true">
                      <div className="emi-reason-bar-fill" style={{ width: `${Math.min(100, dropShare)}%` }} />
                    </div>
                    <div className="emi-reason-meta">
                      <span>{format(reason.events)} events</span>
                      {reason.retryable
                        ? <span className="is-positive">{format(reason.recovered)} recovered on retry</span>
                        : <span>Non-retryable exit</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
