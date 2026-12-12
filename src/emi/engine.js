// Booking rows never leave the machine.

import { IST_OFFSET_MS, addDays, daysBetween, isIsoDay, istDateOf } from './ist.js';
import { EMI_BAND_EDGES, TICKET_BAND_EDGES } from './constants.js';

export const TICKET_BANDS = ['<10K', '10K-25K', '25K-50K', '50K-1L', '1L+'];
export const EMI_BANDS = ['<2.5K', '2.5K-5K', '5K-7K', '7K-10K', '10K+', 'Unknown'];
// Interest-rate (ROI) bands: the lower edge of each band after the first. Labels derive from the edges.
export const ROI_BAND_EDGES = [18, 21, 24];
export const roiBandLabels = (edges) => [...edges.map((edge, i) => (i === 0 ? `<${edge}%` : `${edges[i - 1]}%-${edge}%`)), `${edges[edges.length - 1]}%+`];
const ROI_KNOWN_BANDS = roiBandLabels(ROI_BAND_EDGES);
export const ROI_BANDS = [...ROI_KNOWN_BANDS, 'Unknown'];
export const TIME_BANDS = ['00-03', '03-06', '06-09', '09-12', '12-15', '15-18', '18-21', '21-24'];
export const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];



export const NO_VALUE = '—';
// A missing or non-numeric value is not zero; Number(null) is 0, so null and blank are screened first.
const finiteOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
export const fmtNum = (v) => {
  const n = finiteOrNull(v);
  return n === null ? NO_VALUE : Math.round(n).toLocaleString('en-IN');
};
export const fmtDec = (v, d = 1) => (Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: d });
export const fmtPct = (v, d = 1) => {
  const n = finiteOrNull(v);
  return n === null ? NO_VALUE : `${n.toFixed(d)}%`;
};
export const fmtSigned = (v, d = 1, suffix = '%') => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(d)}${suffix}`;
export const fmtINR = (v) => {
  const n = finiteOrNull(v);
  if (n === null) return NO_VALUE;
  const a = Math.abs(n);
  if (a >= 1e7) return `Rs. ${(n / 1e7).toFixed(2)}Cr`;
  if (a >= 1e5) return `Rs. ${(n / 1e5).toFixed(2)}L`;
  if (a >= 1e3) return `Rs. ${(n / 1e3).toFixed(1)}K`;
  return `Rs. ${Math.round(n)}`;
};
export const fmtDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
};
const fmtShortDate = (d) => {
  const [, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]}`;
};
export const rangeLabel = (from, to) => {
  if (from === to) return fmtDate(from);
  return from.slice(0, 4) === to.slice(0, 4) ? `${fmtShortDate(from)} – ${fmtDate(to)}` : `${fmtDate(from)} – ${fmtDate(to)}`;
};

export { addDays, daysBetween };

const parseTimestamp = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const datePart = /^(\d{4}-\d{2}-\d{2})/.exec(raw)?.[1];
  if (datePart && !isIsoDay(datePart)) return null;
  const hasTz = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T');
  const d = new Date(hasTz ? iso : `${iso}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Export file names embed the UTC export time (..._2026-07-03T07_43_30.230862Z.csv).
export const exportTimeFromName = (name) => {
  const m = /(\d{4}-\d{2}-\d{2})T(\d{2})_(\d{2})_(\d{2})/.exec(name || '');
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}:${m[3]}:${m[4]}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

const num = (v) => {
  if (v === null || v === undefined) return 0;
  const n = parseFloat(String(v).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, ''));
  return Number.isFinite(n) ? n : 0;
};
const parsedNumber = (v) => {
  if (v === null || v === undefined) return null;
  const raw = String(v).trim().replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, '');
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
};
export const normalizePlatform = (value) => {
  const raw = String(value ?? '').trim();
  const label = raw.toLowerCase();
  if (!label || /^\(?(empty|not set|unknown|none|null)\)?$/.test(label)) return 'Unknown';
  if (label.includes('android')) return 'Android';
  if (label.includes('ios') || label.includes('iphone') || label.includes('ipad')) return 'iOS';
  if (label.includes('web')) return 'Web';
  return raw;
};
const band = (value, edges, labels) => {
  for (let i = 0; i < edges.length; i += 1) if (value < edges[i]) return labels[i];
  return labels[edges.length];
};

const REQUIRED_COLUMNS = ['converted_amount', 'conversion_status', 'consent_timestamp'];

// Phone numbers are dropped here.
export function prepareDataset(rawRows, sourceName, now = new Date()) {
  const columns = Object.keys(rawRows[0] || {});
  const missing = REQUIRED_COLUMNS.filter((c) => !columns.includes(c));
  if (missing.length) throw new Error(`CSV is missing column(s): ${missing.join(', ')}`);

  let skippedStatus = 0;
  let skippedDate = 0;
  const rows = [];
  rawRows.forEach((r, i) => {
    const amount = parsedNumber(r.converted_amount);
    if (String(r.conversion_status).trim() !== 'Y' || amount === null || amount <= 0) { skippedStatus += 1; return; }
    const ts = parseTimestamp(r.consent_timestamp || r.created_at || r.date);
    if (!ts) { skippedDate += 1; return; }
    const local = new Date(ts.getTime() + IST_OFFSET_MS);
    const hour = local.getUTCHours();
    const tenure = num(r.tenure);
    const emi = num(r.emi_amount_per_month);
    const roi = num(r.interest_rate);
    const emiKnown = parsedNumber(r.emi_amount_per_month) !== null;
    const roiKnown = parsedNumber(r.interest_rate) !== null;
    const fee = num(r.processing_fee);
    const authId = String(r.auth_id ?? '').trim();
    const loanNumber = String(r.loan_number ?? '').trim();
    rows.push({
      ts: ts.getTime(),
      date: local.toISOString().slice(0, 10),
      hour,
      weekday: WEEKDAYS[local.getUTCDay()],
      timeBand: TIME_BANDS[Math.floor(hour / 3)],
      user: authId || loanNumber || `row-${i}`,
      userKnown: Boolean(authId),
      card: String(r.aan_number ?? '').trim(),
      loan: loanNumber,
      os: normalizePlatform(r.os_type),
      tenure,
      tenureLabel: `${tenure}M`,
      amount,
      roi,
      roiKnown,
      fee,
      feeLabel: parsedNumber(r.processing_fee) === null ? NO_VALUE : `Rs. ${Math.round(fee)}`,
      emi,
      emiKnown,
      interest: num(r.total_interest_amount),
      interestKnown: parsedNumber(r.total_interest_amount) !== null,
      payable: num(r.total_payable_amount),
      payableKnown: parsedNumber(r.total_payable_amount) !== null,
      feeKnown: parsedNumber(r.processing_fee) !== null,
      referral: /^y/i.test(String(r.referral_flag || '')) ? 'Yes' : 'No',
      ticketBand: band(amount, TICKET_BAND_EDGES, TICKET_BANDS),
      emiBand: emiKnown ? band(emi, EMI_BAND_EDGES, EMI_BANDS) : 'Unknown',
      roiBand: roiKnown ? band(roi, ROI_BAND_EDGES, ROI_KNOWN_BANDS) : 'Unknown',
    });
  });
  if (!rows.length) throw new Error('No converted bookings (conversion_status = Y) with valid timestamps in this CSV');
  rows.sort((a, b) => a.ts - b.ts);

  const seen = new Map();
  for (const r of rows) {
    const prev = seen.get(r.user);
    r.seq = prev ? prev.seq + 1 : 1;
    r.sameDayRepeat = Boolean(prev && prev.date === r.date);
    seen.set(r.user, { seq: r.seq, date: r.date });
  }

  // The export day (capped at today) is partial, so it is excluded.
  const exportedAt = exportTimeFromName(sourceName);
  const lastTs = new Date(rows[rows.length - 1].ts);
  const today = istDateOf(now);
  const exportedDate = exportedAt ? istDateOf(exportedAt) : null;
  const partialDate = exportedDate
    ? (exportedDate < today ? exportedDate : today)
    : (istDateOf(lastTs) >= today ? today : null);
  const complete = partialDate ? rows.filter((r) => r.date < partialDate) : rows;

  const loanCounts = new Map();
  for (const r of complete) if (r.loan) loanCounts.set(r.loan, (loanCounts.get(r.loan) || 0) + 1);

  return {
    rows: complete,
    meta: {
      source: sourceName,
      rowsInFile: rawRows.length,
      bookings: complete.length,
      skippedStatus,
      skippedDate,
      excludedPartialDate: partialDate,
      excludedPartialRows: rows.length - complete.length,
      firstDate: complete[0]?.date || null,
      lastDate: complete[complete.length - 1]?.date || null,
      lastBookingAt: complete.length ? new Date(complete[complete.length - 1].ts).toISOString() : null,
      exportedAt: exportedAt ? exportedAt.toISOString() : null,
      duplicateLoanNumbers: [...loanCounts.values()].filter((c) => c > 1).length,
    },
  };
}

const numericSort = (a, b) => num(a) - num(b);
export const DIMENSIONS = [
  { id: 'os', label: 'Platform', key: (r) => r.os },
  { id: 'tenure', label: 'Tenure', key: (r) => r.tenureLabel, sort: numericSort },
  { id: 'ticket', label: 'Ticket size', key: (r) => r.ticketBand, order: TICKET_BANDS },
  { id: 'emi', label: 'Monthly EMI', key: (r) => r.emiBand, order: EMI_BANDS },
  { id: 'roi', label: 'Interest rate', key: (r) => r.roiBand, order: ROI_BANDS },
  { id: 'fee', label: 'Processing fee', key: (r) => r.feeLabel, sort: numericSort },
  { id: 'referral', label: 'Referral', key: (r) => r.referral },
  { id: 'weekday', label: 'Weekday', key: (r) => r.weekday, order: WEEKDAY_ORDER },
  { id: 'timeband', label: 'Time of day (IST)', key: (r) => r.timeBand, order: TIME_BANDS },
];
export const dimension = (id) => DIMENSIONS.find((d) => d.id === id);

const orderValues = (dim, values) => {
  if (dim.order) return dim.order.filter((v) => values.includes(v));
  return [...values].sort(dim.sort || ((a, b) => String(a).localeCompare(String(b))));
};
export const dimensionValues = (rows, id) => {
  const dim = dimension(id);
  return orderValues(dim, [...new Set(rows.map(dim.key))]);
};

export function applyFilters(rows, filters = {}) {
  const active = Object.entries(filters).filter(([, v]) => v);
  if (!active.length) return rows;
  const checks = active.map(([id, v]) => [dimension(id).key, v]);
  return rows.filter((r) => checks.every(([key, v]) => key(r) === v));
}

