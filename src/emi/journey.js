import { FUNNEL_STEPS } from './funnel-steps.js';
import { addDays } from './ist.js';

const PLATFORMS = ['Android', 'iOS'];
const STAGES = FUNNEL_STEPS.map(step => step.label);
export const ratio = (count, total) => total > 0 ? count / total * 100 : null;

export function dateRange(from, to) {
  const days = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

const REASONS = [
  [0, 'Eligibility criteria', 0.72, false],
  [0, 'Eligibility check timeout', 0.18, true],
  [1, 'No eligible transactions', 0.68, false],
  [1, 'Transaction retrieval error', 0.14, true],
  [2, 'Selection not completed', 0.65, false],
  [3, 'No installment plan selected', 0.58, false],
  [4, 'Plan details could not load', 0.22, true],
  [5, 'Review not reached', 0.63, false],
  [6, 'Confirmation not completed', 0.62, false],
  [7, 'Booking declined', 0.42, false],
  [7, 'Booking service timeout', 0.27, true],
];

const TIME_BANDS = ['Under 1 min', '1–2 min', '2–5 min', '5–10 min', 'Over 10 min'];
const BASE_RATES = [0.76, 0.73, 0.84, 0.86, 0.89, 0.95, 0.80, 0.88];

export function buildDemoJourney(dataset) {
  const { firstDate, lastDate } = dataset.meta;
  const totals = new Map();
  for (const row of dataset.rows) {
    const key = row.date + row.os;
    totals.set(key, (totals.get(key) || 0) + 1);
  }
  return dateRange(firstDate, lastDate).flatMap((day, index) => PLATFORMS.map((platform, osIndex) => {
    const counts = [totals.get(day + platform) || 0];
    for (let stage = BASE_RATES.length - 1; stage >= 0; stage--) {
      const base = BASE_RATES[stage];
      const lift = osIndex ? 0.02 : -0.01;
      const noise = Math.sin(index * 1.53 + stage * 2.13 + osIndex) * 0.07;
      const incident = stage === 7 && index % 41 >= 37 ? 0.1 : 0;
      counts.unshift(Math.round(counts[0] / Math.min(0.99, base + lift + noise - incident)));
    }
    const byChannel = splitSteps(counts, [0.73 + Math.sin(index / 7) * 0.12, 0.27], [0.9, 1.3]);
    const adoption = index / 240;
    const byVersion = splitSteps(counts, [0.39 - adoption * 0.6, 0.39 - adoption * 0.4, 0.22 + adoption], [1.18, 1.02, 0.84]);
    return { day, platform, counts, byChannel, byVersion };
  }));
}

function splitSteps(counts, shares, exitWeights) {
  const groups = shares.map(() => Array(counts.length).fill(0));
  for (let stage = counts.length - 1; stage >= 0; stage--) {
    const lost = counts[stage] - (counts[stage + 1] || 0);
    const weights = shares.map((share, i) => share * (stage === counts.length - 1 ? 1 : exitWeights[i]));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let cumulative = 0;
    let distributed = 0;
    groups.forEach((group, i) => {
      cumulative += weights[i];
      const through = i === groups.length - 1 ? lost : Math.round(lost * cumulative / total);
      group[stage] = (group[stage + 1] || 0) + through - distributed;
      distributed = through;
    });
  }
  return groups;
}

export function journeyModel(journey, { from, to, platform }) {
  const scope = journey.filter(row => row.day >= from && row.day <= to && (!platform || platform === row.platform));
  const counts = STAGES.map((_, i) => scope.reduce((sum, row) => sum + row.counts[i], 0));
  const rows = STAGES.slice(1).map((to, index) => {
    const entered = counts[index];
    const continued = counts[index + 1];
    return { index, from: STAGES[index], to, entered, continued, lost: entered - continued, conv: ratio(continued, entered) };
  });
  const reasons = REASONS.map(([stage, label, share, retryable]) => {
    const terminal = Math.round(rows[stage].lost * share);
    const recovered = retryable ? Math.min(rows[stage].continued, Math.round(terminal * 0.52)) : 0;
    const count = terminal + recovered;
    return { stage, label, count, recovered, retryable, events: retryable ? Math.round(count * 1.42) : count };
  });
  return { scope, counts, rows, reasons, worst: [...rows].sort((a, b) => b.lost - a.lost)[0] };
}

const metric = (label, value, format = 'number', detail = '') => ({ label, value, format, detail });
const chart = (type, labels, data, label, options = {}) => ({ type, labels, datasets: [{ label, data }], ...options });
const table = (columns, rows) => ({ columns, rows });
const fmt = value => value.toLocaleString('en-IN');
const p = value => value == null ? '—' : `${value.toFixed(1)}%`;

export function journeyAnalysis(journey, plan) {
  const { from, to, platform, dimension, analysis } = plan;
  const { scope, counts, rows, reasons, worst } = journeyModel(journey, plan);
  const provenance = {
    source: 'Synthetic EMI journey', from, to, grain: 'simulated attempts',
    cached: true, coverage: scope.length ? 'complete' : 'unavailable', filter: platform,
  };
  const result = {
    title: 'EMI journey funnel',
    summary: 'There are no simulated journey observations in this window.',
    metrics: [], chart: null, table: null, provenance: [provenance],
    notes: ['The synthetic journey uses attempts. The final step reconciles to the simulated booking count. Stage loss is the difference between adjacent steps.'],
    suggestions: ['Where do users leave the journey?', 'Do Android and iOS convert differently?', 'Which booking errors hit users?'],
  };
  if (!scope.length || !counts[0]) return result;
  const firstAvailable = journey[0]?.day;
  const lastAvailable = journey.at(-1)?.day;
  if (from < firstAvailable || to > lastAvailable) {
    provenance.coverage = 'partial';
    result.notes.push('Only dates included in the synthetic dataset contribute to this result.');
  }
  const booked = counts.at(-1);
  const conversion = ratio(booked, counts[0]);
  result.metrics = [
    metric('Started', counts[0]), metric('Booked', booked), metric('Booking conversion', conversion, 'percent'),
    metric('Largest drop-off', worst.lost, 'number', worst.from),
  ];
  result.summary = `${fmt(booked)} of ${fmt(counts[0])} simulated attempts booked (${p(conversion)}).`;
  if (worst.lost > 0) result.summary += ` The largest drop was after ${worst.from.toLowerCase()}.`;
  result.chart = chart('bar', STAGES, counts, 'Attempts', { variant: 'funnel' });
  result.table = table(['From', 'To', 'Entered', 'Continued', 'Drop-off', 'Step conversion (%)'],
    rows.map(row => [row.from, row.to, row.entered, row.continued, row.lost, row.conv]));

  if (analysis === 'paths') {
    const nodes = FUNNEL_STEPS.map(({ label, short }, i) => ({ name: label, short, kind: 'step', value: counts[i] }));
    const exits = rows.map(row => ({ name: `Left after ${row.from}`, kind: 'left', value: row.lost }));
    const links = rows.flatMap((row, i) => [
      { source: row.from, target: row.to, value: row.continued, kind: 'continue' },
      { source: row.from, target: exits[i].name, value: row.lost, kind: 'left' },
    ]).filter(link => link.value > 0);
    result.title = 'EMI journey paths';
    result.chart = chart('sankey', [...nodes, ...exits].map(node => node.name), [...counts, ...exits.map(node => node.value)], 'Attempts', { nodes: [...nodes, ...exits].filter(node => node.value > 0), links });
  } else if (dimension === 'errorCode' || dimension === 'recovery') {
    const query = plan.prompt || '';
    const stage = /eligib/i.test(query) ? 0 : /book|swipe|confirm/i.test(query) ? 7 : null;
    const recovery = dimension === 'recovery';
    const observed = reasons.filter(reason => (recovery ? reason.retryable : true) && (stage === null || stage === reason.stage))
      .sort((a, b) => b.events - a.events);
    result.title = recovery ? 'Simulated retry and recovery' : 'Simulated errors and outcomes';
    result.summary = observed.length ? `${observed[0].label} had the most simulated observations in this view.` : 'No outcomes match this selection.';
    const totalEvents = observed.reduce((sum, reason) => sum + reason.events, 0);
    result.metrics = [metric('Event observations', totalEvents)];
    result.chart = chart('bar', observed.map(reason => reason.label), observed.map(reason => recovery ? ratio(reason.recovered, reason.count) : reason.events), recovery ? 'Recovery (%)' : 'Observations');
    result.table = table(['Outcome', 'Stage', 'Attempts with outcome', 'Observations', 'Recoveries'], observed.map(reason => [reason.label, STAGES[reason.stage], reason.count, reason.events, reason.retryable ? reason.recovered : null]));
    result.notes.push('Retry observations are separate from affected attempts. Outcome counts are illustrative and do not attribute every drop-off.');
  } else if (analysis === 'timetoconvert') {
    const seconds = [13, 34, 87, 118, 37, 9, 49, 28];
    const median = rows.map((row, i) => row.continued ? seconds[i] : null);
    result.title = 'Time between EMI journey steps';
    result.summary = 'Median time between consecutive steps in the simulated journey.';
    result.chart = chart('bar', rows.map(row => row.to), median, 'Median (seconds)');
    result.table = table(['From', 'To', 'Continued', 'Median (seconds)', 'P75 (seconds)', 'P90 (seconds)', 'Median band'],
      rows.map((row, i) => [row.from, row.to, row.continued, median[i], median[i] && Math.round(median[i] * 1.6), median[i] && Math.round(median[i] * 2.7), median[i] && TIME_BANDS[median[i] < 60 ? 0 : 1]]));
    result.notes.push('Timing values are illustrative parameters included in the demo scenario.');
  } else if (analysis === 'steptrend' || dimension === 'weekday') {
    const daily = analysis === 'steptrend';
    const weekday = day => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(day).getUTCDay()];
    const labels = daily ? dateRange(from, to) : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const buckets = labels.map(label => scope.filter(row => (daily ? row.day : weekday(row.day)) === label));
    const rates = rows.map((row, i) => ({ label: `${row.to} (%)`, data: buckets.map(bucket => ratio(bucket.reduce((n, r) => n + r.counts[i + 1], 0), bucket.reduce((n, r) => n + r.counts[i], 0))) }));
    result.title = daily ? 'Daily funnel step conversion' : 'Funnel conversion by weekday';
    result.chart = { type: daily ? 'line' : 'bar', labels, datasets: rates };
    result.table = table([daily ? 'Date (IST)' : 'Weekday', ...rates.map(set => set.label)], labels.map((label, i) => [label, ...rates.map(set => set.data[i])]));
  } else if (['platform', 'appVersion', 'entryChannel'].includes(dimension)) {
    const groups = dimension === 'platform' ? PLATFORMS : dimension === 'appVersion' ? ['Version 3.8', 'Version 3.9', 'Version 4.0'] : ['In-app', 'Campaign'];
    const parts = groups.map((name, index) => {
      if (dimension === 'platform') return scope.filter(row => row.platform === name).reduce((totals, row) => totals.map((n, stage) => n + row.counts[stage]), STAGES.map(() => 0));
      const key = dimension === 'appVersion' ? 'byVersion' : 'byChannel';
      return STAGES.map((_, stage) => scope.reduce((sum, row) => sum + row[key][index][stage], 0));
    });
    result.title = `Funnel by ${dimension === 'platform' ? 'platform' : dimension === 'appVersion' ? 'app version' : 'entry channel'}`;
    result.chart = { type: 'bar', labels: STAGES, datasets: parts.map((values, i) => ({ label: `${groups[i]} (% of starts)`, data: values.map(value => ratio(value, values[0])) })) };
    result.table = table(['Group', 'Started', 'Booked', 'Booking conversion (%)'], parts.map((values, i) => [groups[i], values[0], values.at(-1), ratio(values.at(-1), values[0])]));
    if (dimension !== 'platform') result.notes.push('The mock scenario varies channel mix, app-version adoption and exit rates.');
  }
  return result;
}
