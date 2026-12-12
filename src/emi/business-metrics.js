import { addDays, applyFilters, daysBetween, fmtINR, fmtNum, rangeLabel } from './engine.js';
import { FEW_ROWS } from './constants.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const FIELDS = [
  { id: 'bookings', label: 'Loans booked', format: 'num', totalKey: 'bookings' },
  { id: 'borrowers', label: 'Borrowers', format: 'num', totalKey: 'borrowers' },
  { id: 'amount', label: 'Amount converted', format: 'inr', totalKey: 'amount' },
  { id: 'interest', label: 'Interest on booked loans', format: 'inr', totalKey: 'interest' },
  { id: 'fees', label: 'Processing fees', format: 'inr', totalKey: 'fees' },
  { id: 'payable', label: 'Total payable', format: 'inr', totalKey: 'payable' },
];

const validDate = (value) => {
  const raw = String(value || '');
  if (!DATE.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw;
};
const number = (value) => value === null || value === undefined || String(value).trim() === ''
  ? null : Number.isFinite(Number(value)) ? Number(value) : null;
const timestamp = (row) => number(row.ts) ?? 0;
const sourceField = (field) => field === 'fees' ? 'fee' : field;
const present = (row, field) => {
  const key = sourceField(field);
  return row[`${key}Known`] === true && number(row[key]) !== null;
};
const display = (value, format) => value === null ? '—' : format === 'inr' ? fmtINR(value) : fmtNum(value);
const pctChange = (value, previous) => previous ? ((value - previous) / Math.abs(previous)) * 100 : null;

function sourceRange(dataset) {
  const rows = Array.isArray(dataset?.rows) ? dataset.rows : [];
  const dates = rows.map((row) => row.date).filter(validDate).sort();
  return {
    from: validDate(dataset?.meta?.firstDate) ? dataset.meta.firstDate : dates[0] || null,
    to: validDate(dataset?.meta?.lastDate) ? dataset.meta.lastDate : dates.at(-1) || null,
  };
}

function coverageFor(dataset, from, to) {
  const { from: sourceFrom, to: sourceTo } = sourceRange(dataset);
  const requestValid = validDate(from) && validDate(to) && from <= to;
  const overlaps = requestValid && sourceFrom && sourceTo && sourceFrom <= to && sourceTo >= from;
  const availableFrom = overlaps ? (from > sourceFrom ? from : sourceFrom) : null;
  const availableTo = overlaps ? (to < sourceTo ? to : sourceTo) : null;
  const state = !overlaps ? 'unavailable'
    : sourceFrom <= from && sourceTo >= to ? 'complete' : 'partial';
  const requestedLabel = requestValid ? rangeLabel(from, to) : 'the selected range';
  const availableLabel = availableFrom ? rangeLabel(availableFrom, availableTo) : null;
  let label; let detail;
  if (state === 'complete') {
    label = 'Complete coverage';
    detail = `The dataset covers all of ${requestedLabel}.`;
  } else if (state === 'partial') {
    label = 'Partial coverage';
    detail = `Showing ${availableLabel} of ${requestedLabel}; totals include only the available dates.`;
  } else {
    label = 'Unavailable';
    detail = sourceFrom && sourceTo
      ? `The dataset has no dates in ${requestedLabel}; available dates are ${rangeLabel(sourceFrom, sourceTo)}.`
      : 'The dataset has no complete booking dates available for this range.';
  }
  return { state, requestedFrom: from || null, requestedTo: to || null, availableFrom, availableTo, sourceFrom, sourceTo, label, detail };
}

// One row per loan number (the latest timestamp wins); rows without a loan number are kept. Every business card,
// and every economics view that must agree with the cards, counts loans through this rule.
export function dedupeLoans(rows) {
  const loans = new Map(); const unkeyed = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const loan = String(row.loan ?? '').trim();
    if (!loan) { unkeyed.push(row); continue; }
    const prior = loans.get(loan);
    if (!prior || timestamp(row) >= timestamp(prior)) loans.set(loan, row);
  }
  return [...loans.values(), ...unkeyed].sort((a, b) => timestamp(a) - timestamp(b));
}

export function selectBookingRows(dataset, from, to, filters = {}) {
  const withinRange = (Array.isArray(dataset?.rows) ? dataset.rows : [])
    .filter((row) => validDate(row.date) && row.date >= from && row.date <= to);
  return dedupeLoans(applyFilters(withinRange, filters));
}

// Yield measures over the rows the cards use. Take rate and the weighted rate each use one row set for numerator and
// denominator, so they stay consistent; a missing interest, fee or rate is excluded, never treated as zero.
export function buildYield(rows) {
  const list = Array.isArray(rows) ? rows : [];
  let amount = 0; let income = 0; let incomeRows = 0;
  let roiWeighted = 0; let roiPrincipal = 0; let roiSum = 0; let roiRows = 0;
  for (const row of list) {
    const principal = number(row.amount);
    if (principal === null || principal <= 0) continue;
    if (row.interestKnown === true && row.feeKnown === true && number(row.interest) !== null && number(row.fee) !== null) {
      amount += principal; income += Number(row.interest) + Number(row.fee); incomeRows += 1;
    }
    if (row.roiKnown === true && number(row.roi) !== null) {
      roiWeighted += Number(row.roi) * principal; roiPrincipal += principal; roiSum += Number(row.roi); roiRows += 1;
    }
  }
  return {
    loans: list.length,
    takeRate: amount > 0 ? (income / amount) * 100 : null,
    takeRateRows: incomeRows,
    weightedRoi: roiPrincipal > 0 ? roiWeighted / roiPrincipal : null,
    plainRoi: roiRows > 0 ? roiSum / roiRows : null,
    roiRows,
  };
}

const pp = (current, prior) => (current === null || prior === null ? null : current - prior);
const pct1 = (v) => (v === null ? '—' : `${v.toFixed(1)}%`);

function yieldCards(summary, previous, available, coverage, previousCoverageComplete, rowCount) {
  const detailWith = (text) => (coverage.state === 'partial' ? `${text} ${coverage.detail}` : text);
  const comparable = available && coverage.state === 'complete' && previousCoverageComplete && previous;
  const unavailableDetail = coverage.detail;
  const few = (n) => n > 0 && n < FEW_ROWS;
  const make = (id, label, value, detail, delta, deltaLabel, rowsUsed) => ({
    id, label, value: available ? value : null, display: available ? pct1(value) : '—', format: 'pct',
    detail: available ? detailWith(detail) : unavailableDetail,
    delta: available ? delta : null, deltaUnit: 'pp', deltaLabel: available ? deltaLabel : 'No previous period',
    deltaBasis: 'total', good: 'neutral', spark: [], approx: false, few: available && few(rowsUsed), n: available ? rowsUsed : null,
  });
  const vsPrevious = (key) => (comparable ? pp(summary[key], previous[key]) : null);
  const deltaLabel = (delta) => (delta === null ? 'Comparison unavailable' : 'vs previous period');
  const takeDelta = vsPrevious('takeRate'), weightedDelta = vsPrevious('weightedRoi'), plainDelta = vsPrevious('plainRoi');
  const gap = pp(summary.weightedRoi, summary.plainRoi);
  const roiN = summary.roiRows;
  return [
    make('takeRate', 'Take rate', summary.takeRate,
      `(Interest + fees) ÷ principal over ${fmtNum(summary.takeRateRows)} of ${fmtNum(rowCount)} loans with positive principal and recorded interest and fee. Contractual at booking, not realised receipts.`,
      takeDelta, deltaLabel(takeDelta), summary.takeRateRows),
    make('weightedRoi', 'Weighted interest rate', summary.weightedRoi,
      `Interest rate weighted by principal (Σ rate × principal ÷ Σ principal) over ${fmtNum(roiN)} loans with a recorded rate. ${gap === null ? '' : gap > 0 ? `${gap.toFixed(1)} pp above the simple average: larger loans carry higher rates.` : gap < 0 ? `${(-gap).toFixed(1)} pp below the simple average: smaller loans carry higher rates.` : 'Equal to the simple average.'}`,
      weightedDelta, deltaLabel(weightedDelta), roiN),
    make('avgRoi', 'Simple average rate', summary.plainRoi,
      `Plain average of the recorded interest rate across ${fmtNum(roiN)} loans, every loan counting once.`,
      plainDelta, deltaLabel(plainDelta), roiN),
  ];
}

function aggregate(rows) {
  const knownUsers = new Set(); let unknownUsers = 0;
  let amount = 0; let amountValid = true;
  const financial = { interest: true, fees: true, payable: true };
  const sums = { interest: 0, fees: 0, payable: 0 };
  for (const row of rows) {
    if (row.userKnown === true && String(row.user ?? '').trim()) knownUsers.add(String(row.user));
    else unknownUsers += 1;
    const principal = number(row.amount);
    if (principal === null) amountValid = false;
    else amount += principal;
    for (const field of Object.keys(financial)) {
      if (!present(row, field)) financial[field] = false;
      else sums[field] += Number(row[sourceField(field)]);
    }
  }
  const totals = {
    bookings: rows.length,
    borrowers: rows.length && !knownUsers.size ? null : knownUsers.size,
    amount: amountValid ? amount : null,
    interest: financial.interest ? sums.interest : null,
    fees: financial.fees ? sums.fees : null,
    payable: financial.payable ? sums.payable : null,
    interestAndFees: financial.interest && financial.fees ? sums.interest + sums.fees : null,
  };
  return { totals, knownUsers, unknownUsers, financial, amountValid };
}

function dailySeries(rows, from, to) {
  const byDate = new Map();
  for (const row of rows) {
    const bucket = byDate.get(row.date) || [];
    bucket.push(row);
    byDate.set(row.date, bucket);
  }
  const out = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const bucket = byDate.get(date) || [];
    const sumField = (field) => bucket.every((row) => present(row, field))
      ? bucket.reduce((sum, row) => sum + Number(row[sourceField(field)]), 0) : null;
    const amountValid = bucket.every((row) => number(row.amount) !== null);
    out.push({
      date,
      bookings: bucket.length,
      amount: amountValid ? bucket.reduce((sum, row) => sum + Number(row.amount), 0) : null,
      interest: sumField('interest'),
      fees: sumField('fees'),
      payable: sumField('payable'),
    });
  }
  return out;
}

function detailFor(field, rows, summary, coverage) {
  if (coverage.state === 'unavailable') return coverage.detail;
  if (field.id === 'bookings') return 'Matched loans after deduplication.';
  if (field.id === 'borrowers') {
    if (summary.unknownUsers && !summary.knownUsers.size) {
      return `Borrower count is unavailable: none of the ${fmtNum(rows.length)} matched loans has a stable auth_id.`;
    }
    if (summary.unknownUsers) {
      const loanLabel = summary.unknownUsers === 1 ? 'loan' : 'loans';
      return `${fmtNum(summary.knownUsers.size)} distinct auth_id values; ${fmtNum(summary.unknownUsers)} ${loanLabel} without auth_id excluded.`;
    }
    return 'Distinct stable auth_id values across matched loans.';
  }
  if (field.id === 'amount') return `Converted principal across ${fmtNum(rows.length)} matched loans.`;
  const known = rows.filter((row) => present(row, field.id)).length;
  if (known !== rows.length) {
    const sourceField = field.id === 'fees' ? 'processing_fee' : field.id === 'interest' ? 'total_interest_amount' : 'total_payable_amount';
    return `${field.label} is unavailable because ${fmtNum(rows.length - known)} loans have a missing or invalid ${sourceField}.`;
  }
  return `Contractual terms across ${fmtNum(rows.length)} matched loans.`;
}

// Windows of different length (28- vs 31-day months) are compared per day; equal lengths compare totals.
const windowDays = (window) => daysBetween(window.from, window.to) + 1;

function comparison(rows, coverage, previous, previousCoverage, previousSummary, summary, field, days) {
  if (!previous || coverage.state !== 'complete' || previousCoverage?.state !== 'complete') return null;
  if (field.id === 'borrowers') {
    if ((summary.unknownUsers || previousSummary.unknownUsers) && rows.length && previous.length) return null;
  } else if (field.id === 'amount') {
    if (!summary.amountValid || !previousSummary.amountValid) return null;
  } else if (field.id !== 'bookings') {
    if (!summary.financial[field.id] || !previousSummary.financial[field.id]) return null;
  }
  const value = summary.totals[field.totalKey];
  const prior = previousSummary.totals[field.totalKey];
  if (value === null || prior === null) return null;
  return days.perDay ? pctChange(value / days.current, prior / days.previous) : pctChange(value, prior);
}

// Partial date windows report only their covered subset; rows outside the selected period are never added.
export function buildBusinessMetrics(dataset, period, filters = {}) {
  const from = period?.from || null; const to = period?.to || null;
  const coverage = coverageFor(dataset, from, to);
  const rows = coverage.state === 'unavailable' ? [] : selectBookingRows(dataset, coverage.availableFrom, coverage.availableTo, filters);
  const summary = aggregate(rows);
  const available = coverage.state !== 'unavailable';
  const totals = available ? summary.totals : {
    bookings: null, borrowers: null, amount: null, interest: null, fees: null, payable: null, interestAndFees: null,
  };
  const previousWindow = period?.prev && validDate(period.prev.from) && validDate(period.prev.to) && period.prev.from <= period.prev.to
    ? period.prev : null;
  const previousCoverage = previousWindow ? coverageFor(dataset, previousWindow.from, previousWindow.to) : null;
  const previousRows = previousWindow && previousCoverage.state !== 'unavailable'
    ? selectBookingRows(dataset, previousCoverage.availableFrom, previousCoverage.availableTo, filters) : [];
  const previousSummary = aggregate(previousRows);
  const prevTotals = previousWindow && previousCoverage.state === 'complete' ? previousSummary.totals : null;
  const daily = available ? dailySeries(rows, coverage.availableFrom, coverage.availableTo) : [];
  const days = previousWindow && available
    ? { current: windowDays({ from: coverage.availableFrom, to: coverage.availableTo }), previous: windowDays(previousWindow) }
    : { current: 0, previous: 0 };
  days.perDay = days.current !== days.previous;
  const cards = FIELDS.map((field) => {
    const value = totals[field.totalKey];
    const delta = available && value !== null
      ? comparison(rows, coverage, previousRows, previousCoverage, previousSummary, summary, field, days) : null;
    const deltaLabel = !previousWindow ? 'No previous period'
      : delta !== null ? `vs ${rangeLabel(previousWindow.from, previousWindow.to)}${days.perDay ? ' · per day' : ''}`
        : previousCoverage?.state !== 'complete' ? 'Comparison unavailable: a date window is not fully covered'
          : field.id !== 'bookings' && field.id !== 'borrowers' && field.id !== 'amount'
            ? 'Comparison unavailable: financial field coverage is incomplete'
            : 'Comparison unavailable';
    const spark = field.id === 'bookings' ? daily.map((point) => point.bookings)
      : field.id === 'amount' ? daily.map((point) => point.amount)
        : field.id === 'interest' || field.id === 'fees' || field.id === 'payable' ? daily.map((point) => point[field.id])
          : daily.map((point) => {
            const users = new Set(rows.filter((row) => row.date === point.date && row.userKnown === true && String(row.user ?? '').trim()).map((row) => String(row.user)));
            return users.size;
          });
    const metricDetail = available ? detailFor(field, rows, summary, coverage) : coverage.detail;
    const detail = coverage.state === 'partial' ? `${metricDetail} ${coverage.detail}` : metricDetail;
    return {
      id: field.id, label: field.id === 'borrowers' && summary.unknownUsers && summary.knownUsers.size
        ? 'Known borrowers' : field.label,
      value, display: display(value, field.format), format: field.format,
      detail, delta, deltaUnit: '%', deltaLabel, deltaBasis: days.perDay ? 'per-day' : 'total', good: 'neutral', spark: value === null ? [] : spark,
      approx: false,
    };
  });
  const previousComplete = Boolean(previousWindow && previousCoverage?.state === 'complete');
  const yieldSummary = buildYield(available ? rows : []);
  const previousYield = previousComplete ? buildYield(previousRows) : null;
  return {
    cards, coverage, totals, prevTotals, daily, repaymentAvailable: false,
    yieldCards: yieldCards(yieldSummary, previousYield, available, coverage, previousComplete, available ? rows.length : 0),
  };
}
