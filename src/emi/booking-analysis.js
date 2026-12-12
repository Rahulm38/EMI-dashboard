// Booking calculations reused from the Finder; inputs come from the active dashboard dataset.
import { fmtDate, TICKET_BANDS, EMI_BANDS, ROI_BANDS } from './engine.js';
import { buildPareto, buildRepeatEconomics, buildRepeatTiming, findPossibleRetries, hasIncome, incomeOf } from './booking-economics.js';
import { addDays, istToday, isIsoDay } from './ist.js';
import { buildBusinessMetrics, selectBookingRows } from './business-metrics.js';
import { findPatterns } from './assistant-patterns.js';

const validDay = isIsoDay;
const error = message => new Error(message);

const metric = (label, value, format = 'number', detail = '') => ({ label, value, format, detail });
const base = () => ({ title: '', summary: '', metrics: [], chart: null, table: null, notes: [], provenance: [], suggestions: [] });

function windowFor(plan, range, now = Date.now(), maxSpan = 366) {
  if ((plan.from != null && !validDay(plan.from)) || (plan.to != null && !validDay(plan.to))) throw error('Use real calendar dates in YYYY-MM-DD format.', 'BAD_WINDOW', 400);
  if ((plan.from == null) !== (plan.to == null)) throw error('Provide both the start date and end date.', 'BAD_WINDOW', 400);
  const to = plan.to ?? range?.to ?? addDays(istToday(now), -1);
  const from = plan.from ?? (range?.from ? [range.from, addDays(to, -6)].sort().at(-1) : addDays(to, -6));
  if (from > to) throw error('The start date must be on or before the end date.', 'BAD_WINDOW', 400);
  if (to >= istToday(now)) throw error('Use closed IST days; today and future dates are incomplete.', 'PARTIAL_DAY', 400);
  if ((Date.parse(to) - Date.parse(from)) / 86400000 > maxSpan) throw error(`Choose a window of at most ${maxSpan + 1} days.`, 'BAD_WINDOW', 400);
  return { from, to, defaulted: plan.from == null };
}


const MEASURES = {
  amount: { label: 'Loan amount', format: 'currency', value: r => Number.isFinite(r.amount) && r.amount > 0 ? r.amount : null },
  tenure: { label: 'Tenure (months)', format: 'number', value: r => Number.isFinite(r.tenure) && r.tenure > 0 ? r.tenure : null },
  interestRate: { label: 'Interest rate', format: 'percent', value: r => r.roiKnown && Number.isFinite(r.roi) && r.roi >= 0 ? r.roi : null },
  emi: { label: 'Monthly EMI', format: 'currency', value: r => r.emiKnown && Number.isFinite(r.emi) && r.emi > 0 ? r.emi : null },
  // Per-loan cost measures need positive principal and the recorded fee (and interest); a missing value is left out, never zero.
  costBurden: { label: 'Cost burden (% of principal)', format: 'percent', value: r => hasIncome(r) ? incomeOf(r) / r.amount * 100 : null },
  feePct: { label: 'Processing fee (% of principal)', format: 'percent', value: r => r.feeKnown === true && Number.isFinite(r.fee) && Number.isFinite(r.amount) && r.amount > 0 ? r.fee / r.amount * 100 : null },
  income: { label: 'Income (interest + fee)', format: 'currency', value: r => hasIncome(r) ? incomeOf(r) : null },
};
// Correlation keeps its original four measures; the cost measures are derived from them and would only repeat the matrix.
const CORE_MEASURES = ['amount', 'tenure', 'interestRate', 'emi'];
// Grouped totals of these use all loans in the group that have the inputs: income is a sum, the two rates are principal-weighted.
const DERIVED_MEASURES = ['costBurden', 'feePct', 'income'];
function derivedValue(measureId, rows) {
  if (measureId === 'income') { const used = rows.filter(hasIncome); return used.length ? { value: used.reduce((s, r) => s + incomeOf(r), 0), n: used.length } : { value: null, n: 0 }; }
  const used = rows.filter(measureId === 'costBurden' ? hasIncome : r => MEASURES.feePct.value(r) !== null);
  const principal = used.reduce((s, r) => s + r.amount, 0);
  const cost = used.reduce((s, r) => s + (measureId === 'costBurden' ? incomeOf(r) : r.fee), 0);
  return principal > 0 ? { value: cost / principal * 100, n: used.length } : { value: null, n: used.length };
}
// Band groupings reuse the engine's band definitions and order; empty bands are left out.
const BAND_GROUPS = {
  ticketBand: { label: 'Ticket band', order: TICKET_BANDS, key: r => r.ticketBand },
  emiBand: { label: 'EMI band', order: EMI_BANDS, key: r => r.emiBand },
  roiBand: { label: 'Interest-rate band', order: ROI_BANDS, key: r => r.roiBand },
};
const BREAKDOWNS = ['platform', 'tenure', ...Object.keys(BAND_GROUPS)];
const ANALYSES = ['standard', 'distribution', 'boxplot', 'scatter', 'heatmap', 'correlation', 'compare', 'weekday', 'cumulative', 'spikes', 'pareto', 'repeat', 'weekly', 'calendar'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const rangeDays = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
const percentageChange = (current, previous) => previous === 0 || current === null || previous === null ? null : (current - previous) / Math.abs(previous) * 100;
// Baseline for compare: the planner's explicit window when given, else the preceding equal-length period.
function baselineWindow(plan, win, now = Date.now()) {
  const { baselineFrom: from, baselineTo: to } = plan;
  if (from == null && to == null) { const length = rangeDays(win.from, win.to); return { from: addDays(win.from, -length), to: addDays(win.from, -1), explicit: false }; }
  if (from == null || to == null || !validDay(from) || !validDay(to)) throw error('Provide a real baseline start and end date in YYYY-MM-DD format.', 'BAD_WINDOW', 400);
  if (from > to) throw error('The baseline start must be on or before its end.', 'BAD_WINDOW', 400);
  if (to >= istToday(now)) throw error('Use closed IST days for the baseline; today and future dates are incomplete.', 'PARTIAL_DAY', 400);
  if (rangeDays(from, to) > 367) throw error('Choose a baseline of at most 367 days.', 'BAD_WINDOW', 400);
  if (from <= win.to && to >= win.from) throw error('The baseline must not overlap the selected window.', 'BAD_WINDOW', 400);
  return { from, to, explicit: true };
}

// R-7 quantile: linear interpolation at (n−1)p. Missing values remain outside the sample.
export function describe(values) {
  const xs = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = xs.length;
  const q = p => { if (!n) return null; const at = (n - 1) * p, lo = Math.floor(at); return xs[lo] + (xs[Math.ceil(at)] - xs[lo]) * (at - lo); };
  const mean = n ? xs.reduce((sum, x) => sum + x, 0) / n : null;
  const m2 = n ? xs.reduce((sum, x) => sum + (x - mean) ** 2, 0) : null;
  const variance = n > 1 ? m2 / (n - 1) : null;
  const sd = variance === null ? null : Math.sqrt(variance);
  const q1 = q(.25), q3 = q(.75), iqr = n ? q3 - q1 : null;
  const lowerFence = n ? q1 - 1.5 * iqr : null, upperFence = n ? q3 + 1.5 * iqr : null;
  const outliers = xs.filter(x => x < lowerFence || x > upperFence);
  const inside = xs.filter(x => x >= lowerFence && x <= upperFence);
  const skewness = n > 2 && sd > 0 ? n / ((n - 1) * (n - 2)) * xs.reduce((sum, x) => sum + ((x - mean) / sd) ** 3, 0) : null;
  return { n, min: xs[0] ?? null, max: xs.at(-1) ?? null, mean, median: q(.5), p10: q(.1), q1, q3, p90: q(.9), p95: q(.95), p99: q(.99), range: n ? xs.at(-1) - xs[0] : null,
    variance, sd, cv: sd !== null && mean !== 0 ? sd / Math.abs(mean) * 100 : null, iqr, lowerFence, upperFence, whiskerLow: inside[0] ?? null, whiskerHigh: inside.at(-1) ?? null, outliers, skewness };
}

export function histogram(values) {
  const xs = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!xs.length) return [];
  const stats = describe(xs), span = stats.max - stats.min;
  if (!span) return [{ from: stats.min, to: stats.max, count: xs.length }];
  const width = 2 * stats.iqr / Math.cbrt(xs.length);
  const bins = Math.max(5, Math.min(30, width > 0 ? Math.ceil(span / width) : Math.ceil(Math.sqrt(xs.length))));
  const step = span / bins;
  const points = Array.from({ length: bins }, (_, i) => ({ from: stats.min + step * i, to: i === bins - 1 ? stats.max : stats.min + step * (i + 1), count: 0 }));
  for (const x of xs) points[Math.min(bins - 1, Math.floor((x - stats.min) / step))].count++;
  return points;
}

export function pearson(pairs) {
  const valid = pairs.filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  const n = valid.length;
  if (n < 3) return { n, r: null };
  const mx = valid.reduce((s, p) => s + p[0], 0) / n, my = valid.reduce((s, p) => s + p[1], 0) / n;
  let xx = 0, yy = 0, xy = 0;
  for (const [x, y] of valid) { xx += (x - mx) ** 2; yy += (y - my) ** 2; xy += (x - mx) * (y - my); }
  return { n, r: xx > 0 && yy > 0 ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : null };
}

function sampleEvenly(items, limit) {
  if (items.length <= limit) return items;
  return Array.from({ length: limit }, (_, i) => items[Math.floor(i * (items.length - 1) / (limit - 1))]);
}

function statsTable(stats, measure, missing) {
  return { columns: ['Statistic', measure.label], rows: [
    ['Valid sample size', stats.n], ['Missing / invalid measure', missing], ['Minimum', stats.min], ['10th percentile', stats.p10], ['25th percentile', stats.q1], ['Mean', stats.mean], ['Median', stats.median], ['75th percentile', stats.q3], ['90th percentile', stats.p90], ['95th percentile', stats.p95], ['99th percentile', stats.p99], ['Maximum', stats.max], ['Range', stats.range], ['Sample variance (squared units)', stats.variance], ['Sample standard deviation', stats.sd], ['Coefficient of variation (%)', stats.cv], ['Interquartile range', stats.iqr], ['Tukey lower fence', stats.lowerFence], ['Tukey upper fence', stats.upperFence], ['Outlier count (1.5 × IQR)', stats.outliers.length], ['Adjusted sample skewness', stats.skewness],
  ] };
}

export function bookingAnalysis(dataset, plan, opts = {}) {
  if (plan.metric === 'conversion' || plan.metric === 'activity' || plan.intent === 'funnel' || plan.groupBy === 'status') throw error('Booking exports support loan count, converted amount, daily trends, platform/tenure breakdowns, and descriptive statistics. They do not contain a conversion denominator or event statuses.');
  const analysis = plan.analysis || 'standard';
  if (!ANALYSES.includes(analysis)) throw error('Choose a supported booking analysis.');
  if (analysis === 'spikes') throw error('Spike analysis needs the cached funnel; run it through executeAnalysis.');
  if (analysis === 'weekly') throw error('The weekly table needs the daily booking source; run it through executeAnalysis.');
  const measureId = plan.measure || 'amount';
  if (!Object.hasOwn(MEASURES, measureId)) throw error('Choose amount, tenure, interestRate, emi, costBurden, feePct or income as the measure.');
  const measure = MEASURES[measureId];
  let platform = null;
  if (plan.platform != null) {
    platform = /^android$/i.test(plan.platform) ? 'Android' : /^ios$/i.test(plan.platform) ? 'iOS' : null;
    if (!platform) throw error('Platform filters support Android or iOS only.');
  }
  // Deduplicate before platform filtering so a conflicting older duplicate cannot
  // reappear in the wrong platform cohort.
  const scoped = platform && dataset ? { ...dataset, rows: selectBookingRows(dataset, dataset.meta.firstDate, dataset.meta.lastDate).filter(r => r.os === platform) } : dataset;
  const win = windowFor(plan, { from: dataset?.meta.firstDate, to: dataset?.meta.lastDate }, opts.now);
  const out = base();
  const business = buildBusinessMetrics(scoped || { rows: [], meta: {} }, win);
  const coverage = business.coverage;
  out.provenance = [{ source: 'Dashboard booking dataset', from: win.from, to: win.to, grain: 'deduplicated booked loans', cached: true, coverage: coverage.state, ...(platform ? { filter: `Platform=${platform}` } : {}) }];
  out.notes = [coverage.detail, 'Only conversion_status=Y and positive amounts count. Duplicate loan numbers are counted once; the partial export day is excluded.'];
  if (platform) out.notes.push(`All displayed booking metrics are filtered to ${platform}.`);
  if (win.defaulted) out.notes.unshift('No dates specified: using the latest available seven-day booking window (or shorter available history), not the current week.');
  out.suggestions = ['Show booked amount by platform', 'Compare bookings with the preceding period', 'Show a weekday and hour booking heatmap', 'Show the median and p90 booking amount'];
  if (coverage.state === 'unavailable') {
    out.title = 'Booking data unavailable for this window';
    out.summary = coverage.sourceTo && win.from > coverage.sourceTo ? `Bookings export ends ${shortDate(coverage.sourceTo)} — amounts after that need a newer export.` : coverage.detail;
    return out;
  }
  const rows = selectBookingRows(scoped, coverage.availableFrom, coverage.availableTo);
  const total = business.totals.amount;
  const amounts = rows.map(r => r.amount);
  const amountStats = describe(amounts);
  out.metrics = [metric('Loans booked', rows.length), metric('Amount converted', total, 'currency'), metric('Average loan', amountStats.mean, 'currency'), metric('Median loan', amountStats.median, 'currency')];
  const suffix = coverage.state === 'partial' ? ' Totals include only the covered portion of the requested window.' : '';
  out.summary = `${rows.length.toLocaleString('en-IN')} deduplicated loans were booked from ${coverage.availableFrom} to ${coverage.availableTo}.${suffix}`;
  const amount = plan.metric === 'amount';

  if (analysis === 'pareto') {
    // Same ranking the Bookings page uses: positive amounts, largest first, "top X%" = round(n × X) loans (at least one).
    const pareto = buildPareto(rows);
    const tier = fraction => pareto.tiers.find(t => t.fraction === fraction);
    out.title = 'Booked amount by loan rank';
    if (!pareto.n) { out.metrics = []; out.summary = 'No loan with a positive amount is available in the covered window.'; return out; }
    out.metrics = [metric('Loans with a positive amount', pareto.n), metric('Amount converted', pareto.total, 'currency'),
      metric('Value from the top 10% of loans', tier(0.1).sharePct, 'percent', `${tier(0.1).count.toLocaleString('en-IN')} loans`),
      metric('Value from the top 20% of loans', tier(0.2).sharePct, 'percent', `${tier(0.2).count.toLocaleString('en-IN')} loans`)];
    out.summary = `The top 20% of ${pareto.n.toLocaleString('en-IN')} loans by amount hold ${tier(0.2).sharePct.toFixed(1)}% of the booked amount; the top 10% hold ${tier(0.1).sharePct.toFixed(1)}%.${suffix}`;
    out.chart = { type: 'line', labels: pareto.curve.map(p => `${Number(p.loansPct.toFixed(1))}%`), datasets: [{ label: 'Cumulative share of booked amount (%)', data: pareto.curve.map(p => p.cumulativeSharePct) }] };
    out.table = { columns: ['Largest loans', 'Loans', 'Amount (INR)', 'Share of booked amount (%)'], rows: pareto.tiers.map(t => [`Top ${Math.round(t.fraction * 100)}%`, t.count, t.amount, t.sharePct]) };
    out.notes.push('Loans are ranked by amount, largest first, after counting each loan number once. "Top X%" is round(loans × X) loans, at least one. The curve shows the cumulative share of booked amount at evenly spaced loan ranks; it is descriptive and says nothing about causes.');
    return out;
  }

  if (analysis === 'repeat') {
    const repeat = buildRepeatEconomics(rows);
    const retries = findPossibleRetries(rows).size;
    out.title = 'Repeat borrower economics';
    out.metrics = [metric('Known borrowers', repeat.borrowers), metric('Repeat borrowers', repeat.repeatBorrowers, 'number', 'More than one distinct loan in the window'),
      metric('Repeat rate', repeat.repeatRatePct, 'percent'), metric('Repeat value share', repeat.repeatValueSharePct, 'percent', 'Principal of repeat borrowers\' loans ÷ all principal'),
      metric('Cross-card share', repeat.crossCard.sharePct, 'percent', `${repeat.crossCard.cross.toLocaleString('en-IN')} of ${repeat.crossCard.pairs.toLocaleString('en-IN')} repeat borrowers with a card on both loans`),
      metric('Median gap, first to second loan (hours)', repeat.gap.medianHours)];
    const pct = value => value === null ? null : Number(value.toFixed(2));
    out.table = { columns: ['Measure', 'Value'], rows: [
      ['Known borrowers', repeat.borrowers], ['Repeat borrowers', repeat.repeatBorrowers], ['Repeat rate (%)', pct(repeat.repeatRatePct)],
      ['Repeat borrowers\' principal (INR)', repeat.repeatAmount], ['All principal (INR)', repeat.totalAmount], ['Repeat value share (%)', pct(repeat.repeatValueSharePct)],
      ['Repeat borrowers with a card on both loans', repeat.crossCard.pairs], ['Second loan on a different card', repeat.crossCard.cross], ['Cross-card share (%)', pct(repeat.crossCard.sharePct)],
      ['Multi-card borrowers', repeat.multiCard.borrowers], ['Multi-card share of repeat borrowers (%)', pct(repeat.multiCard.sharePct)],
      ['Second loan larger than first (> 1% higher, %)', pct(repeat.ticket.higherPct)], ['Second loan about the same (within 1%, %)', pct(repeat.ticket.samePct)], ['Second loan smaller (> 1% lower, %)', pct(repeat.ticket.lowerPct)],
      ['Second loan longer tenure (%)', pct(repeat.tenure.longerPct)], ['Second loan same tenure (%)', pct(repeat.tenure.samePct)], ['Second loan shorter tenure (%)', pct(repeat.tenure.shorterPct)],
      ['Median gap, first to second loan (hours)', repeat.gap.medianHours === null ? null : Number(repeat.gap.medianHours.toFixed(2))], ['Median gap in IST calendar days', repeat.gap.medianCalendarDays],
      ['Possible retries (same day, amount, tenure and card; included above)', retries],
    ] };
    // Timing: elapsed time from first to second loan, same pairs and dedupe as above, follow-up measured to the window's last day.
    const timing = buildRepeatTiming(rows, { dataEnd: coverage.availableTo });
    out.table.rows.push(
      ...timing.buckets.map(b => [`Second loan ${b.label.toLowerCase()} after the first (borrowers)`, b.count]),
      ...timing.cumulative.map(c => [`Cumulative share by ${c.label.toLowerCase()} (%)`, pct(c.sharePct)]),
      ...timing.groups.flatMap(g => [[`${g.label}: borrowers`, g.count], [`${g.label}: share (%)`, pct(g.sharePct)], [`${g.label}: median second-loan ticket (INR)`, g.medianTicket], [`${g.label}: median second-loan tenure (months)`, g.medianTenure], [`${g.label}: second loan on the same card (%)`, pct(g.sameCard.sharePct)]]),
      ['First loans within 30 days of the window end (repeat borrowers)', timing.censoring.pairsNearEnd],
    );
    out.chart = repeat.ticket.pairs || repeat.tenure.pairs ? { type: 'bar', labels: ['Larger / longer', 'About the same', 'Smaller / shorter'], datasets: [
      { label: 'Ticket vs first loan (% of repeat borrowers)', data: [pct(repeat.ticket.higherPct), pct(repeat.ticket.samePct), pct(repeat.ticket.lowerPct)] },
      { label: 'Tenure vs first loan (% of repeat borrowers)', data: [pct(repeat.tenure.longerPct), pct(repeat.tenure.samePct), pct(repeat.tenure.shorterPct)] }] } : null;
    if (timing.pairs) {
      // The timing buckets are the lead chart; the ticket and tenure direction shares stay in the table.
      out.chart = { type: 'bar', title: 'Time from first to second loan', labels: timing.buckets.map(b => b.label), datasets: [{ label: 'Share of repeat borrowers (%)', data: timing.buckets.map(b => pct(b.sharePct)) }] };
      const minutes = timing.medianMs / 60000;
      const [gapValue, gapUnit] = minutes < 120 ? [minutes, 'minutes'] : minutes < 48 * 60 ? [minutes / 60, 'hours'] : [minutes / 1440, 'days'];
      const nearEnd = timing.censoring.pairsNearEnd;
      out.headline = [
        { label: 'Back within an hour', value: timing.withinHour.sharePct, format: 'percent', detail: `${timing.withinHour.count.toLocaleString('en-IN')} of ${timing.pairs.toLocaleString('en-IN')} repeat borrowers`, sub: `${timing.withinHour.count.toLocaleString('en-IN')} of ${timing.pairs.toLocaleString('en-IN')} repeat borrowers` },
        { label: `Median gap (${gapUnit})`, value: Number(gapValue.toFixed(gapValue < 10 ? 1 : 0)), format: 'number', detail: 'Elapsed time between a borrower\'s first two loans', sub: 'first to second loan' },
        { ...metric('Repeat rate', repeat.repeatRatePct, 'percent'), sub: `${repeat.repeatBorrowers.toLocaleString('en-IN')} of ${repeat.borrowers.toLocaleString('en-IN')} known borrowers` },
      ];
      out.notes.push(`Gap buckets use elapsed time between consent timestamps (day buckets are whole 24-hour blocks); back-to-back is under 1 hour, same week 1 hour to 7 days, later over 7 days. ${nearEnd.toLocaleString('en-IN')} of ${timing.pairs.toLocaleString('en-IN')} repeat borrowers took their first loan within 30 days of the window end, so long gaps are understated for them.`);
    }
    out.summary = repeat.repeatBorrowers
      ? `${repeat.repeatBorrowers.toLocaleString('en-IN')} of ${repeat.borrowers.toLocaleString('en-IN')} known borrowers (${repeat.repeatRatePct.toFixed(1)}%) booked more than one loan in ${coverage.availableFrom} to ${coverage.availableTo}; their loans are ${repeat.repeatValueSharePct === null ? 'n/a' : `${repeat.repeatValueSharePct.toFixed(1)}%`} of booked amount.${suffix}`
      : `No known borrower booked more than one distinct loan in the covered window.${suffix}`;
    out.notes.push('Repeat is counted only inside the selected window, from borrowers with a stable auth_id and loan number; earlier loans outside the window are not seen. Direction compares each repeat borrower\'s first two loans (ticket within 1% counts as about the same). Calendar days use IST dates. Possible retries are reported but not excluded here.');
    return out;
  }

  if (analysis === 'compare') {
    const length = rangeDays(win.from, win.to);
    const { explicit, ...prev } = baselineWindow(plan, win, opts.now);
    const old = buildBusinessMetrics(scoped || { rows: [], meta: {} }, prev);
    const comparable = coverage.state === 'complete' && old.coverage.state === 'complete';
    out.provenance.push({ source: 'Dashboard booking dataset (previous period)', ...prev, grain: 'deduplicated booked loans', cached: true, coverage: old.coverage.state, ...(platform ? { filter: `Platform=${platform}` } : {}) });
    out.title = explicit ? 'Bookings compared with the baseline period' : 'Bookings compared with the preceding period';
    out.notes.push(rangeDays(prev.from, prev.to) === length ? `${explicit ? 'Baseline' : 'Previous'} period: ${prev.from} to ${prev.to}. Both windows contain ${length} IST calendar days.` : `Baseline period: ${prev.from} to ${prev.to} (${rangeDays(prev.from, prev.to)} days vs ${length}); totals are not per-day averages.`);
    if (!comparable) out.notes.push('Period changes are withheld because both date windows must have complete coverage.');
    const specs = [['Loans booked', 'bookings', 'number'], ['Amount converted', 'amount', 'currency']];
    out.table = { columns: ['Metric', `${prev.from} to ${prev.to}`, `${win.from} to ${win.to}`, 'Absolute change', 'Change (%)'], rows: specs.map(([label, key]) => {
      const a = comparable ? business.totals[key] : null, b = comparable ? old.totals[key] : null;
      return [label, old.coverage.state === 'complete' ? old.totals[key] : null, coverage.state === 'complete' ? business.totals[key] : null, comparable ? a - b : null, comparable ? percentageChange(a, b) : null];
    }) };
    out.metrics = specs.flatMap(([label, key, format]) => [metric(`Current ${label.toLowerCase()}`, coverage.state === 'complete' ? business.totals[key] : null, format), metric(`${label} change`, comparable ? percentageChange(business.totals[key], old.totals[key]) : null, 'percent', 'Relative change from the preceding equal-length window; unavailable when the prior value is zero or coverage is incomplete.')]);
    if (comparable) {
      const key = amount ? 'amount' : 'bookings';
      out.chart = { type: 'bar', labels: ['Previous period', 'Selected period'], datasets: [{ label: amount ? 'Amount converted (INR)' : 'Loans booked', data: [old.totals[key], business.totals[key]] }] };
      out.summary = `The selected period (${win.from} to ${win.to}) contains ${business.totals.bookings.toLocaleString('en-IN')} booked loans; the preceding equal-length period contains ${old.totals.bookings.toLocaleString('en-IN')}.`;
    } else out.summary = 'A complete comparison is unavailable because one or both date windows extend beyond the booking source coverage.';
    if (comparable && (old.totals.bookings === 0 || old.totals.amount === 0)) out.notes.push('A percentage change from zero has no finite baseline and is shown as unavailable; absolute changes remain available.');
    return out;
  }

  if (analysis === 'heatmap') {
    const observedWeekdays = new Set();
    for (let date = coverage.availableFrom; date <= coverage.availableTo; date = addDays(date, 1)) observedWeekdays.add((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7);
    const cells = Array.from({ length: 7 }, (_, day) => Array(24).fill(observedWeekdays.has(day) ? 0 : null));
    for (const row of rows) { const day = WEEKDAYS.indexOf(row.weekday); if (day >= 0 && Number.isInteger(row.hour) && row.hour >= 0 && row.hour < 24) cells[day][row.hour]++; }
    const points = cells.flatMap((hours, y) => hours.map((value, x) => ({ x, y, value })));
    out.title = 'When bookings happen (IST)';
    out.chart = { type: 'heatmap', labels: Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`), yLabels: WEEKDAYS, unit: 'booked loans', datasets: [{ label: 'Booked loans', data: points }] };
    out.table = { columns: ['Weekday', ...out.chart.labels], rows: cells.map((hours, i) => [WEEKDAYS[i], ...hours]) };
    out.notes.push('Each cell counts booked loans by consent timestamp in IST. Totals reflect the selected calendar dates; weekday exposure can differ. Weekdays absent from the covered window are unavailable, not zero. A brighter cell is not an adjusted propensity to book.');
    return out;
  }

  if (analysis === 'weekday') {
    const exposures = new Map(WEEKDAYS.map(day => [day, 0]));
    for (let date = coverage.availableFrom; date <= coverage.availableTo; date = addDays(date, 1)) exposures.set(WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7], exposures.get(WEEKDAYS[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]) + 1);
    const points = WEEKDAYS.map(day => { const selected = rows.filter(r => r.weekday === day); const sum = amount ? selected.reduce((s, r) => s + r.amount, 0) : selected.length; return [day, exposures.get(day) ? sum : null, exposures.get(day), exposures.get(day) ? sum / exposures.get(day) : null]; });
    out.title = `${amount ? 'Booked amount' : 'Bookings'} by weekday`;
    out.chart = { type: 'bar', labels: WEEKDAYS, datasets: [{ label: amount ? 'Amount converted (INR)' : 'Loans booked', data: points.map(p => p[1]) }] };
    out.table = { columns: ['Weekday', amount ? 'Amount converted (INR)' : 'Loans booked', 'Calendar days observed', 'Average per observed weekday'], rows: points };
    out.notes.push('Weekdays absent from the selected date window are unavailable rather than zero. Use the exposure-adjusted table column when the window contains different numbers of each weekday.');
    return out;
  }

  if (analysis === 'correlation') {
    const entries = Object.entries(MEASURES).filter(([id]) => CORE_MEASURES.includes(id));
    const points = [], pairs = [];
    entries.forEach(([, x], i) => entries.forEach(([, y], j) => {
      const { n, r } = pearson(rows.map(row => [x.value(row), y.value(row)]));
      points.push({ x: i, y: j, value: r, sampleSize: n });
      if (i <= j) pairs.push([x.label, y.label, n, r]);
    }));
    out.title = 'Relationships between booked-loan measures';
    out.chart = { type: 'heatmap', labels: entries.map(([, m]) => m.label), yLabels: entries.map(([, m]) => m.label), domain: [-1, 1], variant: 'matrix', datasets: [{ label: 'Pearson correlation', data: points }] };
    out.table = { columns: ['Measure X', 'Measure Y', 'Pairwise valid sample', 'Pearson r'], rows: pairs };
    out.notes.push('Pearson r describes linear association in the selected booked loans. Correlation is not causation; EMI is mechanically related to principal, tenure and rate. Each pair excludes missing or invalid measures. At least three valid pairs and nonzero variance in both measures are required. No significance test is performed.');
    return out;
  }

  if (analysis === 'scatter') {
    const yMeasure = MEASURES[measureId === 'amount' ? 'emi' : measureId];
    const pairs = rows.map(r => ({ x: MEASURES.amount.value(r), y: yMeasure.value(r) })).filter(p => p.x !== null && p.y !== null);
    const displayed = sampleEvenly(pairs, 1500);
    const relation = pearson(pairs.map(p => [p.x, p.y]));
    out.title = `Loan amount vs ${yMeasure.label === 'Monthly EMI' ? 'monthly EMI' : yMeasure.label.toLowerCase()}`;
    out.chart = { type: 'scatter', labels: [], xLabel: 'Loan amount (INR)', yLabel: yMeasure.label, datasets: [{ label: 'Booked loans', data: displayed }], ...(Number.isFinite(relation.r) ? { pearson: relation.r } : {}) };
    out.metrics = [metric('Pairwise sample', pairs.length), metric('Pearson r', relation.r, 'number', 'Linear association only; no causal or significance claim.'), metric('Plotted observations', displayed.length)];
    out.table = { columns: ['Summary', 'Value'], rows: [['Valid pairs', pairs.length], ['Missing / invalid pairs', rows.length - pairs.length], ['Pearson correlation', relation.r], ['Displayed points', displayed.length]] };
    out.notes.push('No borrower or loan identifiers are included. Each point is a loan amount and its paired measure; duplicate coordinates can overlap.', 'Correlation is an association, not a causal effect or a significance test. EMI is mechanically related to principal, tenure and rate.');
    if (displayed.length < pairs.length) out.notes.push(`The chart displays ${displayed.length} evenly spaced observations in chronological order from ${pairs.length} valid pairs. The correlation uses all valid pairs. This display sample is deterministic, not a random inferential sample.`);
    return out;
  }

  if (plan.intent === 'statistics' || ['distribution', 'boxplot'].includes(analysis)) {
    const values = rows.map(measure.value).filter(v => v !== null);
    const stats = describe(values);
    const missing = rows.length - stats.n;
    out.title = `${measure.label} distribution and statistics`;
    out.metrics = [metric('Sample size', stats.n), metric(measureId === 'amount' ? 'Mean amount' : `Mean ${measure.label.toLowerCase()}`, stats.mean, measure.format), metric(measureId === 'amount' ? 'Median amount' : `Median ${measure.label.toLowerCase()}`, stats.median, measure.format), metric('90th percentile', stats.p90, measure.format), metric('Sample standard deviation', stats.sd, measure.format), metric('Outliers (1.5 × IQR)', stats.outliers.length)];
    out.table = statsTable(stats, measure, missing);
    out.notes.push('Percentiles use R-7 linear interpolation between sorted values. Sample variance and standard deviation use n−1 and require two values. Skewness uses the adjusted Fisher–Pearson sample coefficient and requires three values with nonzero variance. CV is sample standard deviation divided by the absolute mean.', 'Tukey outliers lie strictly below Q1−1.5×IQR or above Q3+1.5×IQR. They are descriptive flags and are not automatically errors. Missing measures are excluded, not converted to zero.');
    if (analysis === 'boxplot') {
      out.chart = stats.n ? { type: 'boxplot', labels: [measure.label], datasets: [{ label: measure.label, data: [{ min: stats.whiskerLow, q1: stats.q1, median: stats.median, q3: stats.q3, max: stats.whiskerHigh, lowerFence: stats.lowerFence, upperFence: stats.upperFence, outliers: sampleEvenly(stats.outliers, 500) }] }] } : null;
      if (stats.outliers.length > 500) out.notes.push('The boxplot displays at most 500 evenly spaced outlier values. The statistics and outlier count use the full sample.');
    } else {
      const bins = histogram(values);
      const round = value => Number(value.toPrecision(6)).toLocaleString('en-IN', { maximumFractionDigits: 3 });
      out.chart = bins.length ? { type: 'bar', labels: bins.map(bin => bin.from === bin.to ? round(bin.from) : `${round(bin.from)}–${round(bin.to)}`), datasets: [{ label: 'Booked loans', data: bins.map(bin => bin.count) }], variant: 'histogram' } : null;
      out.notes.push('Histogram bins use the Freedman–Diaconis rule (5–30 bins; square-root fallback when IQR is zero). Ranges are left-inclusive and right-exclusive, except the final bin includes its upper endpoint. Identical values use one bin.');
      out.histogram = { columns: ['Bin from (inclusive)', 'Bin to (last inclusive)', 'Booked loans'], rows: bins.map(bin => [bin.from, bin.to, bin.count]) };
    }
    if (!stats.n) out.summary = `No valid ${measure.label.toLowerCase()} values are available in the selected ${rows.length} booked loans.`;
    else out.summary = `${stats.n.toLocaleString('en-IN')} valid ${measure.label.toLowerCase()} observations from ${rows.length.toLocaleString('en-IN')} booked loans; ${missing.toLocaleString('en-IN')} missing or invalid values are excluded.${suffix}`;
    return out;
  }

  const group = BREAKDOWNS.includes(plan.groupBy) ? plan.groupBy : 'day';
  const groupKey = row => group === 'platform' ? row.os : group === 'tenure' ? (row.tenure > 0 ? `${row.tenure} months` : 'Unknown tenure') : BAND_GROUPS[group].key(row);
  const groupName = group === 'day' ? 'Date (IST)' : group === 'platform' ? 'Platform' : group === 'tenure' ? 'Tenure' : BAND_GROUPS[group].label;
  // income, costBurden and feePct replace the loan count or amount when the plan asks for them with a grouping.
  const derived = DERIVED_MEASURES.includes(measureId);
  if (derived && analysis === 'cumulative' && measureId !== 'income') throw error('A running total of a percentage is not meaningful; use income, loan count or amount for cumulative analysis.');
  let points; let used = null;
  if (derived) {
    const buckets = new Map();
    if (group === 'day') for (const p of business.daily) buckets.set(p.date, []);
    for (const row of rows) { const key = group === 'day' ? row.date : groupKey(row); if (!buckets.has(key)) buckets.set(key, []); buckets.get(key).push(row); }
    const computed = [...buckets].map(([key, list]) => ({ key, ...derivedValue(measureId, list) }));
    if (group !== 'day') computed.sort(group in BAND_GROUPS ? (a, b) => BAND_GROUPS[group].order.indexOf(a.key) - BAND_GROUPS[group].order.indexOf(b.key) : (a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity));
    points = computed.map(c => [c.key, c.value]);
    used = computed.map(c => c.n);
  } else if (group === 'day') points = business.daily.map(p => [p.date, amount ? p.amount : p.bookings]);
  else {
    const groups = new Map();
    for (const row of rows) { const key = groupKey(row); groups.set(key, (groups.get(key) || 0) + (amount ? row.amount : 1)); }
    points = group in BAND_GROUPS ? BAND_GROUPS[group].order.filter(key => groups.has(key)).map(key => [key, groups.get(key)]) : [...groups].sort((a, b) => b[1] - a[1]);
  }
  const label = derived ? MEASURES[measureId].label : amount ? 'Amount converted (INR)' : 'Loans booked';
  if (analysis === 'cumulative') {
    if (group !== 'day') throw error('Cumulative analysis requires a daily grouping.');
    let running = 0;
    points = points.map(([date, value]) => [date, (running += value ?? 0)]);
    out.notes.push('Cumulative totals reset at the beginning of the available selected window. They do not include earlier bookings.');
  }
  if (derived) out.notes.push(measureId === 'income'
    ? 'Income is contractual interest plus processing fee over loans with both recorded; a group with none is unavailable, not zero. These are amounts due at booking, not realised receipts.'
    : `${MEASURES[measureId].label} per group is principal-weighted (${measureId === 'costBurden' ? '(interest + fee) ÷ principal' : 'fee ÷ principal'} over loans with the values recorded); a group with none is unavailable, not zero.`);
  out.title = derived ? `${label} by ${group}` : `${analysis === 'cumulative' ? 'Cumulative ' : ''}${amount ? 'Booked amount' : 'Bookings'} by ${group}`;
  out.chart = { type: ['bar', 'line', 'doughnut', 'table'].includes(plan.chart) ? plan.chart : group === 'day' ? 'line' : 'bar', labels: points.map(p => p[0]), datasets: [{ label: analysis === 'cumulative' ? `Cumulative ${label.toLowerCase()}` : label, data: points.map(p => p[1]) }], ...(group === 'day' && analysis !== 'cumulative' ? { markLines: averageMarkLine(points.map(p => p[1])) } : {}) };
  out.table = derived && analysis !== 'cumulative' ? { columns: [groupName, label, 'Loans used'], rows: points.map((p, i) => [p[0], p[1], used[i]]) } : { columns: [groupName, label], rows: points };
  return out;
}


const shortDate = day => fmtDate(day).slice(0, -5);
const shortRange = (a, b) => a === b ? shortDate(a) : a.slice(5, 7) === b.slice(5, 7) ? `${Number(a.slice(8))}–${shortDate(b)}` : `${shortDate(a)} – ${shortDate(b)}`;

const finiteNumbers = values => values.filter(v => Number.isFinite(v));
export function averageMarkLine(values) {
  const xs = finiteNumbers(values);
  return xs.length >= 2 ? [{ label: 'Average', value: Number((xs.reduce((s, v) => s + v, 0) / xs.length).toPrecision(6)) }] : [];
}
export function spikeAnnotations(values, spikes) {
  if (!spikes?.enough) return { markLines: [], highlight: [] };
  return {
    markLines: [{ label: 'Median', value: spikes.median }, { label: 'Spike threshold', value: Number(spikes.threshold.toPrecision(6)) }],
    highlight: values.map((v, i) => (spikes.flags[i] ? i : -1)).filter(i => i >= 0),
  };
}


export function patternBookings(dataset, plan, opts = {}) {
  if (plan.platform != null) throw error('Patterns are found across both platforms; ask without a platform filter.');
  const rows = dataset?.rows || [], days = rows.map(r => r.date).filter(Boolean).sort();
  const win = plan.from != null || plan.to != null ? windowFor(plan, null, opts.now, 366) : { from: days[0], to: days.at(-1) };
  const found = findPatterns(rows, win), range = win.from ? shortRange(win.from, win.to) : 'the booking export';
  const loans = rows.filter(r => r.date >= win.from && r.date <= win.to).length;
  const provenance = [{ source: 'Dashboard booking dataset', from: win.from ?? null, to: win.to ?? null, grain: 'deduplicated booked loans', cached: true, coverage: found.length ? 'complete' : 'partial' }];
  // Detector text carries raw counts ("22400 loans"); group the digits, leaving dates, times, decimals and ₹ amounts alone.
  const grouped = s => typeof s === 'string' ? s.replace(/(?<![\d.,₹:-])\d{4,}(?![\d.:-])/g, n => Number(n).toLocaleString('en-IN')) : s;
  const view = (p, title = grouped(p.headline)) => ({ ...base(), title, summary: grouped(p.detail), chart: p.chart || null, notes: [p.test, p.caveat].filter(Boolean).map(grouped), provenance });
  const out = base();
  out.provenance = provenance;
  out.suggestions = ['Show the ticket size distribution', 'How soon do borrowers come back?', 'Show bookings by hour and weekday'];
  if (!found.length) {
    out.title = 'Unusual patterns in bookings';
    out.summary = `No pattern clears the significance and size thresholds in ${range} (${loans.toLocaleString('en-IN')} loans; at least 200 are needed).`;
    return out;
  }
  const [top, ...rest] = found;
  Object.assign(out, view(top, 'Unusual patterns in bookings'), { provenance, suggestions: out.suggestions });
  out.summary = `${found.length} patterns stand out in ${loans.toLocaleString('en-IN')} loans over ${range}. Strongest: ${grouped(top.headline)}. ${grouped(top.detail)}`;
  out.table = { columns: ['Pattern', 'Measure', 'Value', 'Test'], rows: found.map(p => [grouped(p.headline), p.metric, p.value, grouped(p.test)]) };
  out.notes.push('Each pattern is a deterministic test on the export with a significance and a size threshold; patterns are associations, not causes.');
  // The other findings stack after the answer as cards, like companions, under their own label.
  out.extraViews = rest.map(p => ({ ...view(p), companion: true, companionKey: p.id, group: 'More patterns' }));
  return out;
}
