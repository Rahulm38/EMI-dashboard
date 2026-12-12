// Booking economics: pure functions over prepared booking rows (engine.js prepareDataset shape), shared by the
// Bookings page and the chat tools. Browser + Node; no DOM.
//
// Row sets: callers pass the rows the business cards use (range + filters, one row per loan number). The repeat and
// Pareto builders also collapse duplicate loan numbers themselves, which is idempotent.
// A missing interest, fee, EMI or card is excluded from the measure that needs it and counted in `n`, never zero.
// Percent fields are 0-100 numbers; shares of nothing are null.

import { dedupeLoans } from './business-metrics.js';
import { daysBetween, DAY_MS, HOUR_MS, MINUTE_MS, istDayEndMs } from './ist.js';
import {
  EMI_COMFORT_LINE, EMI_COMFORT_PERCENTILE, FEW_ROWS, PARETO_SHARES, REPEAT_DIRECTION_BAND_PCT, SCATTER_MAX_POINTS,
} from './constants.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const pct = (part, whole) => (whole > 0 ? (part / whole) * 100 : null);
const sum = (values) => values.reduce((total, v) => total + v, 0);

// True median (mean of the two middle values for an even count); null for no values.
export function medianOf(values) {
  const sorted = values.filter(isNum).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Nearest-rank percentile (the page's P50/P90 convention): the sorted value at ceil(p x n).
export function nearestRank(values, p) {
  const sorted = values.filter(isNum).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))] : null;
}

export function sampleEvenly(items, limit) {
  if (items.length <= limit) return items;
  return Array.from({ length: limit }, (_, i) => items[Math.floor((i * (items.length - 1)) / (limit - 1))]);
}

// Rows whose contractual income is fully recorded: positive principal plus both interest and fee.
export const hasIncome = (row) => isNum(row.amount) && row.amount > 0
  && row.interestKnown === true && row.feeKnown === true && isNum(row.interest) && isNum(row.fee);
export const incomeOf = (row) => row.interest + row.fee;

// ---------- income quadrant ----------

export const QUADRANTS = [
  { id: 'cashCow', label: 'Cash cows', hint: 'Loan size and income both at or above the median' },
  { id: 'smallHighIncome', label: 'Small, high income', hint: 'Below-median loan size, income at or above the median' },
  { id: 'bigLowIncome', label: 'Large, low income', hint: 'Loan size at or above the median, income below it' },
  { id: 'longTail', label: 'Long tail', hint: 'Loan size and income both below the median' },
];

export function quadrantOf(amount, income, medianAmount, medianIncome) {
  const big = amount >= medianAmount; const rich = income >= medianIncome;
  return big && rich ? 'cashCow' : !big && rich ? 'smallHighIncome' : big ? 'bigLowIncome' : 'longTail';
}

export function buildIncomeQuadrant(rows, { maxPoints = SCATTER_MAX_POINTS } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const complete = list.filter(hasIncome);
  const base = { n: complete.length, excluded: list.length - complete.length, few: complete.length < FEW_ROWS };
  if (!complete.length) {
    return { ...base, medianAmount: null, medianIncome: null, totalIncome: null, quadrants: [], points: [], sampled: false };
  }
  const medianAmount = medianOf(complete.map((r) => r.amount));
  const medianIncome = medianOf(complete.map(incomeOf));
  const totalIncome = sum(complete.map(incomeOf));
  const tally = new Map(QUADRANTS.map((q) => [q.id, { loans: 0, income: 0 }]));
  const tagged = complete.map((row) => {
    const income = incomeOf(row);
    const quadrant = quadrantOf(row.amount, income, medianAmount, medianIncome);
    const t = tally.get(quadrant); t.loans += 1; t.income += income;
    return { x: row.amount, y: income, quadrant };
  });
  const quadrants = QUADRANTS.map((q) => {
    const t = tally.get(q.id);
    return { ...q, loans: t.loans, income: t.income, loanShare: pct(t.loans, complete.length), incomeShare: totalIncome > 0 ? pct(t.income, totalIncome) : null };
  });
  const points = sampleEvenly(tagged, maxPoints);
  return { ...base, medianAmount, medianIncome, totalIncome, quadrants, points, sampled: points.length < tagged.length };
}

// ---------- interest share vs principal share ----------

// Per group over rows with positive principal and recorded interest and fee: share of principal, share of interest,
// and their gap in percentage points. The callout is the largest |gap| among groups that hold principal.
export function interestPrincipalGap(rows, keyOf) {
  const complete = (Array.isArray(rows) ? rows : []).filter(hasIncome);
  const groups = new Map();
  for (const row of complete) {
    const key = keyOf(row);
    const g = groups.get(key) || { key, n: 0, principal: 0, interest: 0 };
    g.n += 1; g.principal += row.amount; g.interest += row.interest;
    groups.set(key, g);
  }
  const principal = sum([...groups.values()].map((g) => g.principal));
  const interest = sum([...groups.values()].map((g) => g.interest));
  const list = [...groups.values()].map((g) => {
    const pShare = principal > 0 ? pct(g.principal, principal) : null;
    const iShare = interest > 0 ? pct(g.interest, interest) : null;
    return { ...g, pShare, iShare, gapPp: pShare !== null && iShare !== null ? iShare - pShare : null };
  });
  const ranked = list.filter((g) => g.pShare > 0 && g.gapPp !== null);
  const callout = ranked.length ? ranked.reduce((a, b) => (Math.abs(b.gapPp) > Math.abs(a.gapPp) ? b : a)) : null;
  return { n: complete.length, excluded: (Array.isArray(rows) ? rows.length : 0) - complete.length, principal, interest, groups: list, callout };
}

// ---------- repeat economics and possible retries ----------

const stableUser = (row) => row.userKnown === true && String(row.user ?? '').trim() ? String(row.user).trim() : null;
const hasLoan = (row) => String(row.loan ?? '').trim().length > 0;
const cardOf = (row) => String(row.card ?? '').trim();

// A second booking by the same borrower on the same IST date with identical amount, tenure and card but a different
// loan number is a possible retry or double submit. The first of such rows is kept; the rest are flagged.
export function findPossibleRetries(rows) {
  const flagged = new Set();
  const seen = new Set();
  const ordered = dedupeLoans(rows).filter((r) => stableUser(r) && hasLoan(r) && cardOf(r));
  for (const row of ordered) {
    const key = JSON.stringify([stableUser(row), row.date, row.amount, row.tenure, cardOf(row)]);
    if (seen.has(key)) flagged.add(row); else seen.add(key);
  }
  return flagged;
}

const direction = (second, first, bandPct) => {
  const ratio = second / first;
  const band = bandPct / 100;
  return ratio > 1 + band ? 'higher' : ratio < 1 - band ? 'lower' : 'same';
};

// Rows per known borrower (one row per loan number, oldest first) and each repeat borrower's loans.
// `pairs` holds the first two loans of every borrower with more than one distinct loan.
export function repeatPairs(rows, { excludePossibleRetries = false } = {}) {
  const loans = dedupeLoans(rows);
  const retries = findPossibleRetries(loans);
  const used = excludePossibleRetries ? loans.filter((r) => !retries.has(r)) : loans;
  const byUser = new Map();
  for (const row of used) {
    const user = stableUser(row);
    if (!user || !hasLoan(row) || !isNum(row.ts)) continue;
    if (!byUser.has(user)) byUser.set(user, []);
    byUser.get(user).push(row);
  }
  const repeaters = [];
  for (const userLoans of byUser.values()) {
    if (userLoans.length < 2) continue;
    userLoans.sort((a, b) => a.ts - b.ts || String(a.loan).localeCompare(String(b.loan)));
    repeaters.push(userLoans);
  }
  return { loans, retries, used, byUser, repeaters, pairs: repeaters.map((l) => [l[0], l[1]]) };
}

export function buildRepeatEconomics(rows, { excludePossibleRetries = false, bandPct = REPEAT_DIRECTION_BAND_PCT } = {}) {
  const { loans, retries, used, byUser, repeaters, pairs } = repeatPairs(rows, { excludePossibleRetries });
  const validAmount = (row) => (isNum(row.amount) && row.amount > 0 ? row.amount : 0);
  const totalAmount = sum(used.map(validAmount));
  let repeatAmount = 0; let multiCard = 0;
  for (const userLoans of repeaters) {
    repeatAmount += sum(userLoans.map(validAmount));
    if (new Set(userLoans.map(cardOf).filter(Boolean)).size > 1) multiCard += 1;
  }
  const tally = (list, classify) => {
    const out = { pairs: 0 };
    for (const [first, second] of list) {
      const k = classify(first, second);
      if (k === null) continue;
      out.pairs += 1; out[k] = (out[k] || 0) + 1;
    }
    return out;
  };
  const dirTally = (keys, counts) => ({ pairs: counts.pairs, ...Object.fromEntries(keys.flatMap((k) => [[k, counts[k] || 0], [`${k}Pct`, pct(counts[k] || 0, counts.pairs)]])) });
  const ticket = dirTally(['higher', 'same', 'lower'], tally(pairs, (a, b) => (validAmount(a) && validAmount(b) ? direction(b.amount, a.amount, bandPct) : null)));
  const tenure = dirTally(['longer', 'same', 'shorter'], tally(pairs, (a, b) => (a.tenure > 0 && b.tenure > 0 ? (b.tenure > a.tenure ? 'longer' : b.tenure < a.tenure ? 'shorter' : 'same') : null)));
  const cards = tally(pairs, (a, b) => (cardOf(a) && cardOf(b) ? (cardOf(a) !== cardOf(b) ? 'cross' : 'same') : null));
  const hours = pairs.map(([a, b]) => (b.ts - a.ts) / HOUR_MS).filter(isNum);
  const calendarDays = pairs.filter(([a, b]) => a.date && b.date).map(([a, b]) => daysBetween(a.date, b.date));
  const borrowers = byUser.size;
  return {
    loans: used.length,
    possibleRetries: { rows: retries.size, excluded: Boolean(excludePossibleRetries && retries.size), sharePct: pct(retries.size, loans.length) },
    borrowers,
    repeatBorrowers: pairs.length,
    repeatRatePct: pct(pairs.length, borrowers),
    repeatAmount, totalAmount,
    repeatValueSharePct: pct(repeatAmount, totalAmount),
    crossCard: { pairs: cards.pairs, cross: cards.cross || 0, sharePct: pct(cards.cross || 0, cards.pairs) },
    multiCard: { borrowers: multiCard, sharePct: pct(multiCard, pairs.length) },
    ticket, tenure,
    // Elapsed hours between the first two loans; calendar days count IST dates (Monday 23:50 to Tuesday 00:10 is 1).
    gap: { pairs: hours.length, medianHours: medianOf(hours), medianCalendarDays: medianOf(calendarDays) },
    few: pairs.length < FEW_ROWS,
  };
}

// ---------- elapsed time between the first and second loan ----------

// Elapsed-time buckets on consent timestamps. Day buckets count whole elapsed days (24 h blocks), so "1–3 days" is
// 24 h up to but excluding 4 days and "over 30 days" starts at 31 whole days. Each bucket belongs to one behaviour group.
const MIN = MINUTE_MS;
export const REPEAT_GAP_BUCKETS = [
  { id: 'm0', label: 'Under 10 min', fromMs: 0, toMs: 10 * MIN, group: 'backToBack' },
  { id: 'm10', label: '10–60 min', fromMs: 10 * MIN, toMs: HOUR_MS, group: 'backToBack' },
  { id: 'h1', label: '1–6 h', fromMs: HOUR_MS, toMs: 6 * HOUR_MS, group: 'sameWeek' },
  { id: 'h6', label: '6–24 h', fromMs: 6 * HOUR_MS, toMs: DAY_MS, group: 'sameWeek' },
  { id: 'd1', label: '1–3 days', fromMs: DAY_MS, toMs: 4 * DAY_MS, group: 'sameWeek' },
  { id: 'd4', label: '4–7 days', fromMs: 4 * DAY_MS, toMs: 8 * DAY_MS, group: 'sameWeek' },
  { id: 'd8', label: '8–14 days', fromMs: 8 * DAY_MS, toMs: 15 * DAY_MS, group: 'later' },
  { id: 'd15', label: '15–30 days', fromMs: 15 * DAY_MS, toMs: 31 * DAY_MS, group: 'later' },
  { id: 'd31', label: 'Over 30 days', fromMs: 31 * DAY_MS, toMs: Infinity, group: 'later' },
];
export const REPEAT_GAP_GROUPS = [
  { id: 'backToBack', label: 'Back-to-back (under 1 h)' },
  { id: 'sameWeek', label: 'Same week (1 h–7 days)' },
  { id: 'later', label: 'Later (over 7 days)' },
];
export const REPEAT_CENSOR_DAYS = 30;

// Gap distribution over the same first-two-loans pairs as buildRepeatEconomics (same dedupe, same retry switch).
// `dataEnd` is the last IST date the data covers (default: the latest row date); first loans with less than 30 whole
// days of follow-up before it cannot show a long gap yet, so their count is reported for a caveat.
export function buildRepeatTiming(rows, { excludePossibleRetries = false, dataEnd = null } = {}) {
  const { used, byUser, pairs } = repeatPairs(rows, { excludePossibleRetries });
  const gaps = pairs.map(([a, b]) => ({ first: a, second: b, ms: Math.max(0, b.ts - a.ts) }));
  const total = gaps.length;
  const lastDate = dataEnd || used.reduce((max, r) => (r.date && r.date > max ? r.date : max), '') || null;
  const cutoff = lastDate ? istDayEndMs(lastDate) - REPEAT_CENSOR_DAYS * DAY_MS : null;
  const nearEnd = (loan) => cutoff !== null && loan.ts > cutoff;
  const censoring = {
    windowDays: REPEAT_CENSOR_DAYS, lastDate,
    pairsNearEnd: cutoff === null ? 0 : pairs.filter(([a]) => nearEnd(a)).length, pairs: total,
    borrowersNearEnd: cutoff === null ? 0 : [...byUser.values()].filter((l) => nearEnd(l.reduce((m, r) => (r.ts < m.ts ? r : m)))).length,
    borrowers: byUser.size,
  };
  censoring.pairsNearEndPct = pct(censoring.pairsNearEnd, total);
  censoring.borrowersNearEndPct = pct(censoring.borrowersNearEnd, censoring.borrowers);

  const buckets = REPEAT_GAP_BUCKETS.map((b) => {
    const count = gaps.filter((g) => g.ms >= b.fromMs && g.ms < b.toMs).length;
    return { ...b, count, sharePct: pct(count, total) };
  });
  let running = 0;
  const cumulative = buckets.map((b) => {
    running += b.count;
    return { id: b.id, label: b.label, upToMs: b.toMs, count: running, sharePct: pct(running, total) };
  });
  const groups = REPEAT_GAP_GROUPS.map((def) => {
    const members = gaps.filter((g) => buckets.find((b) => g.ms >= b.fromMs && g.ms < b.toMs)?.group === def.id);
    const withCards = members.filter((g) => cardOf(g.first) && cardOf(g.second));
    const same = withCards.filter((g) => cardOf(g.first) === cardOf(g.second)).length;
    return {
      ...def, count: members.length, sharePct: pct(members.length, total),
      medianTicket: medianOf(members.map((g) => g.second).filter((r) => isNum(r.amount) && r.amount > 0).map((r) => r.amount)),
      medianTenure: medianOf(members.map((g) => g.second).filter((r) => isNum(r.tenure) && r.tenure > 0).map((r) => r.tenure)),
      sameCard: { pairs: withCards.length, same, sharePct: pct(same, withCards.length) },
    };
  });
  const medianMs = medianOf(gaps.map((g) => g.ms));
  const backToBack = groups[0];
  return {
    pairs: total, buckets, cumulative, groups, censoring,
    medianMs, medianHours: medianMs === null ? null : medianMs / HOUR_MS,
    withinHour: { count: backToBack.count, sharePct: backToBack.sharePct },
    few: total < FEW_ROWS,
  };
}

// ---------- EMI comfort line ----------

export function buildEmiComfort(rows, { line = EMI_COMFORT_LINE, percentile = EMI_COMFORT_PERCENTILE } = {}) {
  const emis = (Array.isArray(rows) ? rows : []).filter((r) => r.emiKnown === true && isNum(r.emi)).map((r) => r.emi);
  const below = emis.filter((emi) => emi < line).length;
  return { line, percentile, n: emis.length, below, sharePct: pct(below, emis.length), pEmi: nearestRank(emis, percentile), few: emis.length < FEW_ROWS };
}

// ---------- matrix and heatmap metrics ----------

export const MATRIX_METRICS = [
  { id: 'count', label: 'Count' },
  { id: 'amount', label: 'Amount' },
  { id: 'income', label: 'Income' },
];
const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Value of an engine.matrix() cell for a metric. Income is unavailable (null) when no loan in the cell has both
// interest and fee, which is different from zero.
export function cellMetric(cell, metric) {
  if (!cell) return null;
  if (metric === 'amount') return cell.amount;
  if (metric === 'income') return cell.incomeRows > 0 ? cell.income : null;
  return cell.bookings;
}

// How many times each weekday falls in the inclusive window, for "average per weekday occurrence".
export function weekdayOccurrences(from, to) {
  const out = Object.fromEntries(WEEKDAY_LABELS.map((d) => [d, 0]));
  if (!from || !to || from > to) return out;
  const span = daysBetween(from, to);
  const startDay = new Date(`${from}T00:00:00Z`).getUTCDay();
  for (let i = 0; i <= span; i += 1) out[WEEKDAY_LABELS[(startDay + i) % 7]] += 1;
  return out;
}

// ---------- Pareto (value by loan rank) ----------

export function buildPareto(rows, shares = PARETO_SHARES, { curvePoints = 50 } = {}) {
  const amounts = dedupeLoans(rows).map((r) => r.amount).filter((a) => isNum(a) && a > 0).sort((a, b) => b - a);
  const n = amounts.length;
  const total = sum(amounts);
  if (!n || total <= 0) return { n, total: n ? total : 0, tiers: [], curve: [] };
  const topSum = (count) => sum(amounts.slice(0, count));
  const tiers = shares.map((p) => {
    const count = Math.max(1, Math.round(n * p));
    const amount = topSum(count);
    return { fraction: p, count, amount, sharePct: (amount / total) * 100 };
  });
  const curve = [];
  let running = 0; let last = 0;
  const points = Math.min(curvePoints, n);
  for (let k = 1; k <= points; k += 1) {
    const rank = Math.ceil((n * k) / points);
    for (let i = last; i < rank; i += 1) running += amounts[i];
    last = rank;
    curve.push({ rank, loansPct: (rank / n) * 100, cumulativeSharePct: (running / total) * 100 });
  }
  return { n, total, tiers, curve };
}
