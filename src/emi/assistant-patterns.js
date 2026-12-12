// Deterministic pattern detectors over prepared booking rows (public/engine.js prepareDataset rows).
// Pure functions: no I/O, no clock, seeded resampling. Every number is computed from the rows; a detector returns
// nothing unless its effect clears both a significance and a size threshold.
import { IST_OFFSET_MS } from './ist.js';
import { compactNumber } from './compact-number.js';

// ---------- statistics helpers ----------
const fin = Number.isFinite;
const sum = (a) => a.reduce((s, v) => s + v, 0);
const mean = (a) => (a.length ? sum(a) / a.length : NaN);
const sortedCopy = (a) => [...a].sort((x, y) => x - y);
export const median = (a) => {
  if (!a.length) return NaN;
  const s = sortedCopy(a); const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
const quantileSorted = (s, q) => (s.length ? s[Math.min(s.length - 1, Math.max(0, Math.floor(q * (s.length - 1))))] : NaN);
const r1 = (v) => (fin(v) ? Math.round(v * 10) / 10 : v);
const r2 = (v) => (fin(v) ? Math.round(v * 100) / 100 : v);
const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
const inr = (v) => `₹${compactNumber(Math.round(v))}`;

export function rng(seed = 20260930) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Standard normal survival function (Abramowitz-Stegun 7.1.26 erfc).
export function normSf(z) {
  const x = Math.abs(z) / Math.SQRT2; const t = 1 / (1 + 0.3275911 * x);
  const erfc = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  const p = erfc / 2; return z >= 0 ? p : 1 - p;
}
const twoSided = (z) => Math.min(1, 2 * normSf(Math.abs(z)));

// Mann-Whitney U with tie correction; auc = P(a > b) + 0.5 P(tie); cliffs = 2 auc - 1.
export function mannWhitney(a, b) {
  const n1 = a.length; const n2 = b.length;
  if (n1 < 2 || n2 < 2) return { auc: NaN, z: NaN, p: NaN, cliffs: NaN };
  const all = [...a.map((v) => [v, 0]), ...b.map((v) => [v, 1])].sort((x, y) => x[0] - y[0]);
  let r1sum = 0; let tie = 0; let i = 0; const N = all.length;
  while (i < N) {
    let j = i; while (j + 1 < N && all[j + 1][0] === all[i][0]) j += 1;
    const rank = (i + j) / 2 + 1; const t = j - i + 1; tie += t ** 3 - t;
    for (let k = i; k <= j; k += 1) if (all[k][1] === 0) r1sum += rank;
    i = j + 1;
  }
  const U = r1sum - n1 * (n1 + 1) / 2; const mu = n1 * n2 / 2;
  const sd = Math.sqrt(n1 * n2 / 12 * ((N + 1) - tie / (N * (N - 1))));
  const z = sd > 0 ? (U - mu) / sd : 0; const auc = U / (n1 * n2);
  return { auc, z, p: twoSided(z), cliffs: 2 * auc - 1 };
}
// Two-sided z for k successes of n against p0.
const binomZ = (k, n, p0 = 0.5) => (n > 0 ? (k - n * p0) / Math.sqrt(n * p0 * (1 - p0)) : NaN);
// Two-proportion z (pooled).
function twoPropZ(k1, n1, k2, n2) {
  if (!n1 || !n2) return NaN;
  const p = (k1 + k2) / (n1 + n2); const se = Math.sqrt(p * (1 - p) * (1 / n1 + 1 / n2));
  return se > 0 ? (k1 / n1 - k2 / n2) / se : 0;
}
export function bootstrapCI(data, stat, B = 400, seed = 7, alpha = 0.05) {
  if (data.length < 2) return [NaN, NaN];
  const rand = rng(seed); const out = [];
  for (let b = 0; b < B; b += 1) {
    const s = new Array(data.length);
    for (let i = 0; i < data.length; i += 1) s[i] = data[Math.floor(rand() * data.length)];
    out.push(stat(s));
  }
  out.sort((x, y) => x - y);
  return [quantileSorted(out, alpha / 2), quantileSorted(out, 1 - alpha / 2)];
}
export function gini(values) {
  const s = sortedCopy(values); const n = s.length; const tot = sum(s);
  if (n < 2 || tot <= 0) return NaN;
  let cum = 0; let g = 0; for (const v of s) { cum += v; g += cum; }
  return 1 + 1 / n - (2 * g) / (n * tot);
}
const topShare = (sortedAsc, p) => {
  const n = sortedAsc.length; const k = Math.max(1, Math.ceil(n * p)); const tot = sum(sortedAsc);
  return tot > 0 ? sum(sortedAsc.slice(n - k)) / tot : NaN;
};
// Hill / Pareto MLE alpha for x >= xmin.
const hillAlpha = (sortedAsc, xmin) => {
  const t = sortedAsc.filter((v) => v >= xmin); if (t.length < 30) return NaN;
  const s = sum(t.map((v) => Math.log(v / xmin))); return s > 0 ? 1 + t.length / s : NaN;
};
function rank(values) {
  const idx = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]); const r = new Array(values.length);
  let i = 0; while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j += 1; for (let k = i; k <= j; k += 1) r[idx[k][1]] = (i + j) / 2 + 1; i = j + 1; }
  return r;
}
export function spearman(x, y) {
  if (x.length < 5) return NaN;
  const a = rank(x); const b = rank(y); const ma = mean(a); const mb = mean(b);
  let sxy = 0; let sx = 0; let sy = 0;
  for (let i = 0; i < a.length; i += 1) { sxy += (a[i] - ma) * (b[i] - mb); sx += (a[i] - ma) ** 2; sy += (b[i] - mb) ** 2; }
  return sx > 0 && sy > 0 ? sxy / Math.sqrt(sx * sy) : NaN;
}

// ---------- shared row helpers ----------
const group = (rows, keyFn) => { const m = new Map(); for (const r of rows) { const k = keyFn(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const dayMs = 86400000;
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / dayMs);
const istMinute = (r) => Math.floor(((r.ts + IST_OFFSET_MS) % 3600000) / 60000);
const pattern = (o) => ({ id: o.id, headline: o.headline, metric: o.metric, value: o.value, detail: o.detail, test: o.test, caveat: o.caveat, chart: o.chart });

// Daily table with the rate-promo flag shared by several detectors.
function dailyTable(rows) {
  const roiVals = rows.filter((r) => r.roiKnown !== false && fin(r.roi)).map((r) => r.roi);
  const medRoi = median(roiVals);
  const lowCut = medRoi * 0.75;
  const byDay = group(rows, (r) => r.date);
  const days = [...byDay.keys()].sort().map((date) => {
    const v = byDay.get(date); const low = v.filter((r) => fin(r.roi) && r.roi < lowCut).length;
    return { date, rows: v, n: v.length, lowShare: low / v.length, wd: weekdayOf(date) };
  });
  const medN = median(days.map((d) => d.n));
  const ramp = days.find((d) => d.n >= 0.5 * medN)?.date ?? (days[0]?.date ?? '');
  for (const d of days) { d.promo = d.lowShare >= 0.5 && d.n >= 30; d.ramp = d.date < ramp; }
  return { days, lowCut, medRoi, ramp, lowRows: roiVals.filter((v) => v < lowCut).length / (roiVals.length || 1) };
}

// ---------- detectors ----------
export function ratePromoDays(rows, opts = {}) {
  const T = opts._table || dailyTable(rows);
  if (T.lowRows < 0.02 || T.lowRows > 0.6) return null;
  const usable = T.days.filter((d) => !d.ramp);
  const promos = usable.filter((d) => d.promo);
  const plain = usable.filter((d) => d.lowShare < 0.1);
  const lifts = [];
  for (const p of promos) {
    const base = plain.filter((d) => d.wd === p.wd && Math.abs(dayDiff(d.date, p.date)) <= 28).map((d) => d.n);
    if (base.length < 2) continue;
    const b = median(base);
    lifts.push({ date: p.date, n: p.n, base: b, lift: p.n / b });
  }
  if (lifts.length < 4) return null;
  const logs = lifts.map((l) => Math.log(l.lift));
  const medLift = Math.exp(median(logs));
  const up = lifts.filter((l) => l.lift > 1).length;
  const z = binomZ(up, lifts.length);
  const [lo, hi] = bootstrapCI(logs, median, 400, 11);
  if (!(medLift >= 1.15 && twoSided(z) < 0.05)) return null;
  const promoRows = promos.flatMap((d) => d.rows); const plainRows = plain.flatMap((d) => d.rows);
  const mw = mannWhitney(promoRows.map((r) => r.amount), plainRows.map((r) => r.amount));
  const firstP = promoRows.filter((r) => r.seq === 1).length / promoRows.length;
  const firstN = plainRows.filter((r) => r.seq === 1).length / plainRows.length;
  const zFirst = twoPropZ(promoRows.filter((r) => r.seq === 1).length, promoRows.length, plainRows.filter((r) => r.seq === 1).length, plainRows.length);
  const wdNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const wdMix = [...group(promos, (d) => d.wd)].map(([k, v]) => `${wdNames[k]} ${v.length}`).join(', ');
  const rate = median(promoRows.map((r) => r.roi));
  return pattern({
    id: 'rate_promo_days',
    headline: `Days with a flat low rate (about ${r2(rate)}%) book ${r2(medLift)}x the loans of comparable normal-rate days`,
    metric: 'Median daily loan lift on low-rate days',
    value: r2(medLift),
    detail: `${promos.length} low-rate days (${wdMix}); lift measured on ${lifts.length} against the median of same-weekday normal-rate days within 28 days. 95% bootstrap CI ${r2(Math.exp(lo))}x to ${r2(Math.exp(hi))}x; ${up} of ${lifts.length} days above baseline. Median ticket ${inr(median(promoRows.map((r) => r.amount)))} against ${inr(median(plainRows.map((r) => r.amount)))} (Mann-Whitney AUC ${r2(mw.auc)}); first-time borrowers ${pct(firstP)} against ${pct(firstN)}.`,
    test: `Sign test on per-day lift (z ${r1(z)}, p ${twoSided(z).toExponential(1)}); bootstrap CI on median log lift; Mann-Whitney z ${r1(mw.z)} on ticket; two-proportion z ${r1(zFirst)} on first-time share. n=${promoRows.length} low-rate-day loans, ${plainRows.length} normal-rate loans.`,
    caveat: 'Observational. Low-rate days were chosen by the business and probably came with push or marketing, so rate and communication cannot be separated. They cluster on a few weekdays and the launch ramp is excluded. Daily counts are autocorrelated, so the CI is optimistic.',
    chart: { type: 'bar', title: 'Loans on low-rate days vs same-weekday baseline', labels: lifts.map((l) => l.date), datasets: [{ label: 'Loans that day', data: lifts.map((l) => l.n) }, { label: 'Baseline (median same weekday)', data: lifts.map((l) => r1(l.base)) }] },
  });
}

export function surchargeMarkup(rows) {
  const STEP = 0.025; const LO = 0.5; const HI = 6; const BASE = 500;
  const el = rows.filter((r) => r.amount >= 8000 && r.amount <= 100000 && !(Number.isInteger(r.amount) && r.amount % BASE === 0));
  if (el.length < 500) return null;
  const hist = new Map(); const cand = [];
  for (const r of el) {
    const a = r.amount; const ms = [];
    for (let b = Math.ceil(a / (1 + HI / 100) / BASE) * BASE; b <= a / (1 + LO / 100); b += BASE) ms.push((a / b - 1) * 100);
    cand.push(ms);
    for (const m of ms) { const k = Math.round(m / STEP); hist.set(k, (hist.get(k) || 0) + 1 / ms.length); }
  }
  const keys = [...hist.keys()].sort((a, b) => a - b);
  const get = (k) => hist.get(k) || 0;
  const peaks = [];
  for (const k of keys) {
    let s = 0; let n = 0;
    for (let j = -12; j <= 12; j += 1) { if (Math.abs(j) <= 1) continue; s += get(k + j); n += 1; }
    const e = s / n; const c = get(k) + 0.5 * (get(k - 1) + get(k + 1));
    const exp = e * 2; const z = (c - exp) / Math.sqrt(Math.max(exp, 1));
    if (c > exp * 2.2 && z >= 6 && c - exp >= 60 && get(k) >= get(k - 1) && get(k) >= get(k + 1)) peaks.push({ m: k * STEP, count: get(k), exp, z, excess: c - exp });
  }
  if (!peaks.length) return null;
  peaks.sort((a, b) => b.excess - a.excess);
  const top = peaks[0];
  const shareRows = el.length / rows.length;
  const excessShare = (top.excess / rows.length);
  const bins = []; const labels = []; const show = 0.05;
  for (let m = LO; m <= HI + 1e-9; m += show) { labels.push(`${r2(m)}%`); bins.push(0); }
  for (const [k, v] of hist) { const i = Math.round((k * STEP - LO) / show); if (i >= 0 && i < bins.length) bins[i] += v; }
  return pattern({
    id: 'surcharge_markup',
    headline: `About ${pct(excessShare)} of loans are a round-number purchase plus a ${r2(top.m)}% add-on (${peaks.length > 1 ? `${peaks.length} markup spikes in all` : 'one spike'})`,
    metric: 'Share of all loans in the top markup spike',
    value: r2(excessShare * 100),
    detail: `Of ${rows.length} loans, ${el.length} (${pct(shareRows, 0)}) are non-round amounts between 8K and 1L. Dividing each by the multiples of ₹500 just below it, about ${Math.round(top.count)} land at a +${r2(top.m)}% markup against ~${r1(top.exp / 2)} expected from neighbouring bins (about ${Math.round(top.excess)} excess loans). Other spikes: ${peaks.slice(1, 5).map((p) => `+${r2(p.m)}% (${Math.round(p.excess)} excess)`).join(', ') || 'none'}.`,
    test: `Poisson z ${r1(top.z)} against the local baseline of 24 neighbouring 0.025% bins (n=${el.length}); peak needs z>=6, 2.2x the baseline and 60 excess loans.`,
    caveat: 'Mechanism is an inference: a fixed percentage on a round base looks like a payment surcharge (for example rent, fees or tax paid by card) but the export has no merchant or category field. Coincidence with round bases is controlled only by the neighbouring-bin baseline.',
    chart: { type: 'histogram', variant: 'histogram', title: 'Implied markup over the round base (% of amount)', labels, datasets: [{ label: 'Loans (fractional)', data: bins.map(r1) }] },
  });
}

export function roundHeaping(rows) {
  const ints = rows.filter((r) => Number.isInteger(r.amount) && r.amount % 100 === 0);
  if (ints.length < 300) return null;
  const k1000 = ints.filter((r) => r.amount % 1000 === 0).length;
  const share = k1000 / ints.length; const z = binomZ(k1000, ints.length, 0.1);
  const t1000 = ints.filter((r) => r.amount % 1000 === 0);
  const k5000 = t1000.filter((r) => r.amount % 5000 === 0).length;
  const z5 = binomZ(k5000, t1000.length, 0.2);
  if (!(share >= 0.2 && z >= 6)) return null;
  const counts = new Map(); for (const r of rows) counts.set(r.amount, (counts.get(r.amount) || 0) + 1);
  const topAmts = [...counts].filter(([a]) => a % 1000 === 0).sort((a, b) => b[1] - a[1]).slice(0, 10).sort((a, b) => a[0] - b[0]);
  const exact = rows.filter((r) => r.amount % 1000 === 0).length;
  return pattern({
    id: 'round_number_heaping',
    headline: `${pct(exact / rows.length, 0)} of loans are exact ₹1,000 multiples; among hundred-rupee amounts the share is ${pct(share, 0)} against 10% expected`,
    metric: 'Share of hundred-multiples that are thousand-multiples',
    value: r2(share * 100),
    detail: `Of ${ints.length} amounts that are multiples of ₹100, ${k1000} are multiples of ₹1,000, and ${k5000} of those (${pct(k5000 / t1000.length, 0)}) are multiples of ₹5,000 against 20% expected. Most frequent: ${topAmts.slice().sort((a, b) => b[1] - a[1]).slice(0, 4).map(([a, c]) => `${inr(a)} (${c})`).join(', ')}.`,
    test: `Binomial z ${r1(z)} for thousands among hundreds (null 10%); z ${r1(z5)} for fives among thousands (null 20%). n=${ints.length}.`,
    caveat: 'People pick round purchase sizes, and the product may offer or default to round amounts; this is behaviour, not a data fault. Non-round amounts are not evidence against it (see the markup pattern).',
    chart: { type: 'bar', title: 'Most frequent round loan amounts', labels: topAmts.map(([a]) => inr(a)), datasets: [{ label: 'Loans', data: topAmts.map(([, c]) => c) }] },
  });
}
export function tenureNonMonotone(rows) {
  const by = group(rows.filter((r) => fin(r.tenure)), (r) => r.tenure);
  const ten = [...by.keys()].sort((a, b) => a - b).filter((t) => by.get(t).length >= 100);
  if (ten.length < 4) return null;
  let best = null;
  for (let i = 1; i < ten.length; i += 1) { // a longer tenure that outdraws a shorter one, after the first option
    const lo = by.get(ten[i]).length; const hi = by.get(ten[i + 1] ?? -1)?.length;
    if (hi == null) continue;
    const ratio = hi / lo; const z = binomZ(hi, hi + lo);
    if (ratio >= 1.4 && z >= 5 && (!best || z > best.z)) best = { t: ten[i], next: ten[i + 1], lo, hi, ratio, z };
  }
  if (!best) return null;
  const strata = (keyFn) => {
    const g = group(rows, keyFn); let ok = 0; let tot = 0;
    for (const v of g.values()) {
      const a = v.filter((r) => r.tenure === best.t).length; const b = v.filter((r) => r.tenure === best.next).length;
      if (a + b >= 40) { tot += 1; if (b > a) ok += 1; }
    }
    return { ok, tot };
  };
  const sb = strata((r) => r.ticketBand); const so = strata((r) => r.os); const sm = strata((r) => r.date.slice(0, 7));
  const held = (sb.ok + so.ok + sm.ok) / Math.max(1, sb.tot + so.tot + sm.tot);
  if (held < 0.8) return null;
  const total = rows.length;
  return pattern({
    id: 'tenure_non_monotone',
    headline: `${best.next}M is chosen ${r2(best.ratio)}x as often as ${best.t}M, so ${best.t}M is the odd one out`,
    metric: 'Loans at the longer tenure per loan at the shorter tenure',
    value: r2(best.ratio),
    detail: `${best.hi} loans at ${best.next}M (${pct(best.hi / total)}) against ${best.lo} at ${best.t}M (${pct(best.lo / total)}). The reversal holds in ${sb.ok}/${sb.tot} ticket bands, ${so.ok}/${so.tot} platforms and ${sm.ok}/${sm.tot} months.`,
    test: `Binomial z ${r1(best.z)} for ${best.next}M vs ${best.t}M (null 50/50), n=${best.hi + best.lo}; stratified replication ${pct(held, 0)}.`,
    caveat: 'Tenure counts are choices among offered options; if the screen orders or defaults tenures, this can be a layout effect. It does not show lower rates cause the shift.',
    chart: { type: 'bar', title: 'Loans by tenure (months)', labels: ten.map((t) => `${t}M`), datasets: [{ label: 'Loans', data: ten.map((t) => by.get(t).length) }] },
  });
}

export function rapidRepeat(rows, { windowMin = 10 } = {}) {
  const users = group(rows.filter((r) => r.user && r.userKnown !== false), (r) => r.user);
  const gaps = [];
  for (const v of users.values()) {
    if (v.length < 2) continue; const s = [...v].sort((a, b) => a.ts - b.ts);
    for (let i = 1; i < s.length; i += 1) gaps.push({ m: (s[i].ts - s[i - 1].ts) / 60000, a: s[i - 1], b: s[i] });
  }
  if (gaps.length < 100) return null;
  const fast = gaps.filter((g) => g.m <= windowMin);
  const bg = gaps.filter((g) => g.m > 60 && g.m <= 1440).length / 1380; // per-minute background rate
  const fastRate = fast.length / windowMin;
  const ratio = bg > 0 ? fastRate / bg : Infinity;
  if (!(fast.length >= 50 && ratio >= 10)) return null;
  const smaller = fast.filter((g) => g.b.amount < g.a.amount).length;
  const zSmall = binomZ(smaller, fast.length);
  const sameCard = fast.filter((g) => g.a.card === g.b.card).length;
  const iosFast = fast.filter((g) => g.b.os === 'iOS').length / fast.length;
  const iosAll = rows.filter((r) => r.os === 'iOS').length / rows.length;
  const zOs = twoPropZ(fast.filter((g) => g.b.os === 'iOS').length, fast.length, rows.filter((r) => r.os === 'iOS').length, rows.length);
  const fees = sum(fast.map((g) => (fin(g.b.fee) ? g.b.fee : 0)));
  const edges = [[0, 1, '<1m'], [1, 5, '1-5m'], [5, 10, '5-10m'], [10, 30, '10-30m'], [30, 60, '30-60m'], [60, 360, '1-6h'], [360, 1440, '6-24h'], [1440, 10080, '1-7d'], [10080, 1e9, '>7d']];
  const dens = edges.map(([a, b]) => { const c = gaps.filter((g) => g.m >= a && g.m < b).length; return r2(c / Math.min(b - a, 20160)); });
  return pattern({
    id: 'rapid_repeat',
    headline: `${fast.length} loans (${pct(fast.length / rows.length)}) start within ${windowMin} minutes of the same borrower's previous loan, ${r1(ratio)}x the normal arrival rate`,
    metric: 'Rapid follow-on loans',
    value: fast.length,
    detail: `Of ${gaps.length} repeat gaps, ${fast.length} are within ${windowMin} minutes (${pct(fast.length / gaps.length, 0)}); ${pct(smaller / fast.length, 0)} of follow-ons are smaller than the loan before; ${pct(sameCard / fast.length, 0)} are on the same card. Follow-on loans carry ${inr(fees)} in processing fees. iOS makes up ${pct(iosFast, 0)} of them against ${pct(iosAll, 0)} of all loans.`,
    test: `Arrival rate ${r2(fastRate)}/min inside ${windowMin} min vs ${r2(bg)}/min background (1 to 24 h); sign test for smaller follow-on z ${r1(zSmall)}; platform two-proportion z ${r1(zOs)}. n=${fast.length} of ${gaps.length}.`,
    caveat: 'Consistent with users converting several purchases one after another (or retrying after an error), but the export has no transaction ids to confirm. Gaps are per borrower id; a shared device or multiple ids would split them.',
    chart: { type: 'bar', title: 'Repeat-loan gap density (gaps per minute of bucket width)', labels: edges.map((e) => e[2]), datasets: [{ label: 'Gaps per minute', data: dens }] },
  });
}

export function platformTail(rows) {
  const known = rows.filter((r) => r.os === 'iOS' || r.os === 'Android');
  if (known.length < 500) return null;
  const s = [...known].sort((a, b) => b.amount - a.amount);
  const k = Math.ceil(known.length * 0.05); const top = s.slice(0, k);
  const ios = known.filter((r) => r.os === 'iOS').length / known.length;
  const iosTop = top.filter((r) => r.os === 'iOS').length / top.length;
  const z = twoPropZ(top.filter((r) => r.os === 'iOS').length, top.length, known.filter((r) => r.os === 'iOS').length, known.length);
  const se = Math.sqrt(iosTop * (1 - iosTop) / top.length);
  const lift = iosTop / ios;
  if (!(lift >= 1.2 && z >= 3)) return null;
  const a = known.filter((r) => r.os === 'iOS').map((r) => r.amount); const b = known.filter((r) => r.os === 'Android').map((r) => r.amount);
  const mw = mannWhitney(a, b);
  // stratified by tenure: weighted mean AUC
  let w = 0; let ws = 0;
  for (const v of group(known, (r) => r.tenure).values()) {
    const x = v.filter((r) => r.os === 'iOS').map((r) => r.amount); const y = v.filter((r) => r.os === 'Android').map((r) => r.amount);
    if (x.length >= 30 && y.length >= 30) { const m = mannWhitney(x, y); const wt = x.length * y.length; w += wt; ws += wt * m.auc; }
  }
  const groups = [['Bottom 50%', 0, 0.5], ['50-80%', 0.5, 0.8], ['80-95%', 0.8, 0.95], ['Top 5%', 0.95, 1]];
  const asc = [...known].sort((x, y) => x.amount - y.amount);
  const shares = groups.map(([, lo, hi]) => { const v = asc.slice(Math.floor(lo * asc.length), Math.ceil(hi * asc.length)); return r1(100 * v.filter((r) => r.os === 'iOS').length / v.length); });
  return pattern({
    id: 'platform_tail_skew',
    headline: `iOS is ${pct(ios, 0)} of loans but ${pct(iosTop, 0)} of the largest 5% (${r2(lift)}x); the typical iOS ticket is only ${pct(median(a) / median(b) - 1, 0)} higher`,
    metric: 'iOS share of the top 5% by amount divided by iOS share overall',
    value: r2(lift),
    detail: `Top-5% cut-off ${inr(top[top.length - 1].amount)}; iOS share ${pct(iosTop)} (95% CI ${pct(iosTop - 1.96 * se)} to ${pct(iosTop + 1.96 * se)}) vs ${pct(ios)} overall. Medians ${inr(median(a))} (iOS) vs ${inr(median(b))} (Android); means ${inr(mean(a))} vs ${inr(mean(b))}. Within tenure the median-level effect is small (stratified AUC ${r2(ws / (w || 1))}, overall ${r2(mw.auc)}), so the skew lives in the tail.`,
    test: `Two-proportion z ${r1(z)} (tail vs all), n=${known.length}; Mann-Whitney z ${r1(mw.z)}, Cliff's delta ${r2(mw.cliffs)} on the whole distribution.`,
    caveat: 'Observational: platform proxies for income, card type and device wealth, not an effect of the OS. Excludes rows with unknown platform. The top-5% cut uses amounts in the selected window.',
    chart: { type: 'bar', title: 'iOS share of loans by amount rank group (%)', labels: groups.map((g) => g[0]), datasets: [{ label: 'iOS share (%)', data: shares }] },
  });
}

export function amountConcentration(rows) {
  const am = sortedCopy(rows.filter((r) => fin(r.amount) && r.amount > 0).map((r) => r.amount));
  if (am.length < 500) return null;
  const g = gini(am);
  const t1 = topShare(am, 0.01); const t5 = topShare(am, 0.05); const t10 = topShare(am, 0.1);
  const alphas = [0.8, 0.9, 0.95].map((q) => { const xm = quantileSorted(am, q); return { q, xm, a: hillAlpha(am, xm) }; });
  const drift = alphas[2].a / alphas[0].a;
  const [lo, hi] = bootstrapCI(rows.map((r) => r.amount), (x) => topShare(sortedCopy(x), 0.05), 200, 5);
  const inc = rows.filter((r) => fin(r.interest) && fin(r.fee));
  const incSorted = [...inc].sort((a, b) => b.amount - a.amount); const kk = Math.ceil(inc.length * 0.05);
  const incTotal = sum(inc.map((r) => r.interest + r.fee));
  const incTop = incTotal > 0 ? sum(incSorted.slice(0, kk).map((r) => r.interest + r.fee)) / incTotal : NaN;
  if (!(g >= 0.3)) return null;
  const tail = drift > 1.2 ? 'lognormal-like, not a power law' : 'close to a power law';
  return pattern({
    id: 'amount_concentration',
    headline: `Value is moderately concentrated (Gini ${r2(g)}): the top 5% of loans carry ${pct(t5, 0)} of the principal; the tail is ${tail}`,
    metric: 'Share of principal in the top 5% of loans',
    value: r2(t5 * 100),
    detail: `Top 1% ${pct(t1)}, top 5% ${pct(t5)} (95% bootstrap CI ${pct(lo)} to ${pct(hi)}), top 10% ${pct(t10)}. Pareto alpha above the 80th/90th/95th percentile (${alphas.map((x) => compactNumber(Math.round(x.xm))).join('/')}): ${alphas.map((x) => r2(x.a)).join(' / ')}; a stable alpha would indicate a power law, a rising one a thinner, lognormal-type tail. The top 5% by amount produce ${fin(incTop) ? pct(incTop, 0) : 'n/a'} of interest plus fee income.`,
    test: `Gini ${r2(g)} on n=${am.length}; tail check by Hill estimator drift ${r2(drift)}x between the 95th and 80th percentile; bootstrap CI (200 resamples) on the top-5% share.`,
    caveat: 'Hill estimates are sensitive to xmin and a lognormal can mimic a power law over one decade; the verdict is a screening result, not a fitted model comparison. Loan amounts are capped by card limits, which truncates the tail.',
    chart: { type: 'line', title: 'Cumulative share of principal by loan rank (largest first)', labels: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((p) => `${p}%`), datasets: [{ label: 'Share of principal (%)', data: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map((p) => r1(100 * topShare(am, p))) }] },
  });
}

export function flatFeeRegressivity(rows) {
  const v = rows.filter((r) => fin(r.fee) && fin(r.interest) && r.amount > 0 && r.feeKnown !== false);
  if (v.length < 500) return null;
  const fees = v.map((r) => r.fee); const counts = group(v, (r) => r.fee);
  const modalShare = Math.max(...[...counts.values()].map((x) => x.length)) / v.length;
  const s = [...v].sort((a, b) => a.amount - b.amount); const q = Math.floor(s.length / 5);
  const quint = [0, 1, 2, 3, 4].map((i) => s.slice(i * q, i === 4 ? s.length : (i + 1) * q));
  const feePct = quint.map((x) => median(x.map((r) => (100 * r.fee) / r.amount)));
  const incShare = quint.map((x) => sum(x.map((r) => r.fee + r.interest)));
  const incTot = sum(incShare);
  const ratio = feePct[0] / feePct[4];
  const feeIncome = quint.map((x) => sum(x.map((r) => r.fee)) / sum(x.map((r) => r.fee + r.interest)));
  if (!(modalShare >= 0.5 && ratio >= 5)) return null;
  const [lo, hi] = bootstrapCI(quint[0].map((r) => (100 * r.fee) / r.amount), median, 300, 9);
  return pattern({
    id: 'flat_fee_regressive',
    headline: `A near-flat fee makes small loans expensive: the smallest fifth pays ${r1(feePct[0])}% of principal as fee, the largest fifth ${r1(feePct[4])}%`,
    metric: 'Median fee as % of principal, smallest vs largest fifth (ratio)',
    value: r1(ratio),
    detail: `${pct(modalShare, 0)} of loans pay the same fee (median fee ₹${compactNumber(median(fees))}). Fee is ${pct(feeIncome[0], 0)} of income on the smallest fifth but ${pct(feeIncome[4], 0)} on the largest. The smallest fifth produces ${pct(incShare[0] / incTot)} of interest plus fee income; the largest ${pct(incShare[4] / incTot)}.`,
    test: `Quintile medians (bottom-quintile 95% bootstrap CI ${r1(lo)}% to ${r1(hi)}%), n=${v.length}; modal-fee share ${pct(modalShare, 0)}. Fee/amount falls with amount by construction of a flat fee, so no correlation test is added.`,
    caveat: 'Describes the fee schedule as it appears in the export, not whether borrowers perceive it as costly; the fee may be partly waived or refunded outside this data. Small loans may also be short-tenure, which changes interest.',
    chart: { type: 'bar', title: 'Median processing fee as % of principal, by loan-size fifth', labels: ['Smallest 20%', '20-40%', '40-60%', '60-80%', 'Largest 20%'], datasets: [{ label: 'Fee (% of principal)', data: feePct.map(r2) }] },
  });
}
export function dayOfMonthSurge(rows, opts = {}) {
  const T = opts._table || dailyTable(rows);
  const days = T.days; // contiguous-ish calendar days
  const obs = [];
  days.forEach((d, i) => {
    if (d.ramp || d.promo) return;
    const w = days.slice(Math.max(0, i - 14), i + 15).filter((x) => !x.ramp).map((x) => x.n);
    if (w.length < 15) return;
    obs.push({ month: d.date.slice(0, 7), dom: +d.date.slice(8), rel: d.n / median(w) });
  });
  const months = [...new Set(obs.map((o) => o.month))];
  if (months.length < 3 || obs.length < 45) return null;
  const stat = (o, labels) => {
    let best = { v: -Infinity, s: 0 };
    for (let s = 1; s <= 29; s += 1) {
      const x = []; o.forEach((e, i) => { const d = labels[i]; if (d >= s && d <= s + 2) x.push(e.rel); });
      if (x.length >= 6) { const m = median(x); if (m > best.v) best = { v: m, s }; }
    }
    return best;
  };
  const real = stat(obs, obs.map((o) => o.dom));
  if (!fin(real.v) || real.v < 1.3) return null;
  const byMonth = months.map((m) => obs.filter((o) => o.month === m));
  const rand = rng(99); let ge = 0; const P = 1000;
  for (let p = 0; p < P; p += 1) {
    const labels = [];
    for (const mo of byMonth) { const off = Math.floor(rand() * mo.length); for (let i = 0; i < mo.length; i += 1) labels.push(mo[(i + off) % mo.length].dom); }
    const ordered = byMonth.flat();
    if (stat(ordered, labels).v >= real.v) ge += 1;
  }
  const pv = (ge + 1) / (P + 1);
  const inWin = (o) => o.dom >= real.s && o.dom <= real.s + 2;
  const perMonth = months.map((m) => { const x = obs.filter((o) => o.month === m && inWin(o)).map((o) => o.rel); return { m, v: x.length ? median(x) : NaN }; }).filter((x) => fin(x.v));
  const consistent = perMonth.filter((x) => x.v > 1.1).length;
  if (!(pv < 0.05 && consistent / perMonth.length >= 0.75)) return null;
  const win = (a, b) => median(obs.filter((o) => o.dom >= a && o.dom <= b).map((o) => o.rel));
  const doms = Array.from({ length: 31 }, (_, i) => i + 1);
  return pattern({
    id: 'day_of_month_surge',
    headline: `Loans run ${r2(real.v)}x trend on the ${real.s}th to ${real.s + 2}th of the month (days 1-5: ${r2(median(obs.filter((o) => o.dom <= 5).map((o) => o.rel)))}x)`,
    metric: 'Median loans relative to 29-day trend in the peak 3-day window',
    value: r2(real.v),
    detail: `Peak window days ${real.s}-${real.s + 2} (${perMonth.map((x) => `${x.m}: ${r2(x.v)}x`).join(', ')}). For comparison days 1-5 run ${r2(win(1, 5))}x and days 25-31 run ${r2(win(25, 31))}x trend. Low-rate promo days and the launch ramp are excluded.`,
    test: `Month-wise circular-shift permutation test of the best 3-day window (${P} shuffles, p=${pv.toFixed(3)}); n=${obs.length} days over ${months.length} months; consistent in ${consistent}/${perMonth.length} months.`,
    caveat: 'Only three or four monthly cycles, so a calendar-linked cause (card statement date, due date, recurring campaign) is a hypothesis; one-off campaigns that landed on those dates would look the same.',
    chart: { type: 'bar', title: 'Median daily loans relative to 29-day trend, by day of month', labels: doms.map(String), datasets: [{ label: 'x trend', data: doms.map((d) => { const x = obs.filter((o) => o.dom === d).map((o) => o.rel); return x.length ? r2(median(x)) : null; }) }] },
  });
}

function intradayBins(rows) {
  const H = Array.from({ length: 24 }, () => new Array(12).fill(0));
  for (const r of rows) if (fin(r.hour) && fin(r.ts)) H[r.hour][Math.floor(istMinute(r) / 5)] += 1;
  return H;
}
const hhmm = (h, b) => `${String(h).padStart(2, '0')}:${String(b * 5).padStart(2, '0')}`;

export function intradaySurge(rows) {
  const H = intradayBins(rows); const out = [];
  for (let h = 8; h <= 22; h += 1) {
    const tot = sum(H[h]); if (tot < 800) continue;
    for (let s = 0; s <= 9; s += 1) {
      const obs = H[h][s] + H[h][s + 1] + H[h][s + 2]; const exp = ((tot - obs) / 9) * 3;
      const z = (obs - exp) / Math.sqrt(exp);
      if (obs / exp >= 1.3 && z >= 4.5) out.push({ h, s, obs, exp, z, ratio: obs / exp });
    }
  }
  if (!out.length) return [];
  const taken = new Set(); const res = [];
  for (const c of out.sort((a, b) => b.z - a.z)) {
    if (taken.has(c.h) || res.length >= 2) continue; taken.add(c.h);
    res.push(pattern({
      id: `intraday_surge_${String(c.h).padStart(2, '0')}`,
      headline: `Loans jump ${pct(c.ratio - 1, 0)} in the 15 minutes from ${hhmm(c.h, c.s)} IST against the rest of that hour`,
      metric: 'Loans in the surge window vs rest-of-hour rate',
      value: r2(c.ratio),
      detail: `${c.obs} loans in ${hhmm(c.h, c.s)} to ${hhmm(c.h, c.s + 3)} against ${r1(c.exp)} expected from the other ${9} five-minute bins of the hour. The hour holds ${sum(H[c.h])} loans in total.`,
      test: `Poisson z ${r1(c.z)} versus uniform arrivals within the hour (n=${sum(H[c.h])}); selected as the strongest of ${15 * 10} windows, threshold z>=4.5.`,
      caveat: 'The fixed time of day suggests a scheduled push or notification, but the export has no campaign log; the hour edges also carry ramps from neighbouring hours, so uniform-within-hour is only a rough null.',
      chart: { type: 'bar', title: `Loans per 5 minutes, ${String(c.h).padStart(2, '0')}:00 hour (IST)`, labels: H[c.h].map((_, b) => hhmm(c.h, b)), datasets: [{ label: 'Loans', data: H[c.h] }] },
    }));
  }
  return res;
}

export function lateNightCutoff(rows) {
  const H = intradayBins(rows);
  for (let h = 20; h <= 23; h += 1) {
    const first = sum(H[h].slice(0, 6)); const second = sum(H[h].slice(6));
    if (first < 200) continue;
    const ratio = second / first; const z = binomZ(second, first + second);
    if (ratio <= 0.4 && z <= -6) {
      return pattern({
        id: 'late_night_cutoff',
        headline: `Bookings fall ${pct(1 - ratio, 0)} in the second half of the ${String(h).padStart(2, '0')}:00 hour (IST), as if a cut-off applies`,
        metric: 'Second-half to first-half loan ratio',
        value: r2(ratio),
        detail: `${second} loans in ${hhmm(h, 6)} to ${String(h).padStart(2, '0')}:59 against ${first} in the first 30 minutes. The next hours hold ${sum(H[(h + 1) % 24])} and ${sum(H[(h + 2) % 24])} loans.`,
        test: `Binomial z ${r1(z)} for an even split (n=${first + second}).`,
        caveat: 'Looks like a service or bank cut-off window, which is an inference from timing alone; the export has no error or availability log.',
        chart: { type: 'bar', title: `Loans per 5 minutes, ${String(h).padStart(2, '0')}:00 hour (IST)`, labels: H[h].map((_, b) => hhmm(h, b)), datasets: [{ label: 'Loans', data: H[h] }] },
      });
    }
  }
  return null;
}

// Optional: opts.daily = [{ date, started, booked }] (for example simulated journey start and booking users per day).
export function trafficConversion(daily, table) {
  const d = (daily || []).filter((x) => x && fin(x.started) && fin(x.booked) && x.started > 0).map((x) => ({ ...x, conv: x.booked / x.started }));
  if (d.length < 30) return null;
  const rho = spearman(d.map(x => x.started), d.map(x => x.conv));
  const rand = rng(41); let ge = 0; const P = 1000; const conv = d.map((x) => x.conv); const st = d.map((x) => x.started);
  for (let p = 0; p < P; p += 1) {
    const sh = [...conv]; for (let i = sh.length - 1; i > 0; i -= 1) { const j = Math.floor(rand() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    if (Math.abs(spearman(st, sh)) >= Math.abs(rho)) ge += 1;
  }
  const pv = (ge + 1) / (P + 1);
  if (!(Math.abs(rho) >= 0.25 && pv < 0.01)) return null;
  const promoSet = new Set((table?.days || []).filter((x) => x.promo).map((x) => x.date));
  const pc = d.filter((x) => promoSet.has(x.date)); const nc = d.filter((x) => !promoSet.has(x.date));
  const promoNote = pc.length >= 3 ? ` Low-rate days convert ${pct(sum(pc.map((x) => x.booked)) / sum(pc.map((x) => x.started)), 2)} against ${pct(sum(nc.map((x) => x.booked)) / sum(nc.map((x) => x.started)), 2)} on others, with start volume ${compactNumber(Math.round(mean(pc.map((x) => x.started))))} vs ${compactNumber(Math.round(mean(nc.map((x) => x.started))))}.` : '';
  return pattern({
    id: 'traffic_conversion',
    headline: `Busier days convert ${rho < 0 ? 'worse' : 'better'}: start-to-booking conversion has Spearman rho ${r2(rho)} with start volume`,
    metric: 'Spearman rho, daily starts vs conversion',
    value: r2(rho),
    detail: `Across ${d.length} days, conversion ranges ${pct(Math.min(...conv), 1)} to ${pct(Math.max(...conv), 1)}.${promoNote}`,
    test: `Spearman rho ${r2(rho)}, permutation p=${pv.toFixed(3)} (${P} shuffles), n=${d.length} days.`,
    caveat: 'Booked and started users come from different sources/grains if mixed; compare like with like. A negative slope is consistent with lower-intent traffic on high-volume days but also with capacity or eligibility limits; it is not causal.',
    chart: { type: 'scatter', title: 'Daily journey starts vs conversion', labels: [], xLabel: 'Journey starts (users)', yLabel: 'Conversion (%)', datasets: [{ label: 'Days', data: d.map((x) => ({ x: x.started, y: r2(x.conv * 100) })) }] },
  });
}

// ---------- entry point ----------
export function findPatterns(rows, { from, to, daily } = {}) {
  const list = (Array.isArray(rows) ? rows : []).filter((r) => r && fin(r.amount) && typeof r.date === 'string' && (!from || r.date >= from) && (!to || r.date <= to));
  if (list.length < 200) return [];
  const table = dailyTable(list);
  const found = [];
  const add = (x) => { if (Array.isArray(x)) x.forEach(add); else if (x) found.push(x); };
  add(ratePromoDays(list, { _table: table }));
  add(surchargeMarkup(list));
  add(tenureNonMonotone(list));
  add(rapidRepeat(list));
  add(dayOfMonthSurge(list, { _table: table }));
  add(platformTail(list));
  add(intradaySurge(list));
  add(lateNightCutoff(list));
  add(flatFeeRegressivity(list));
  add(amountConcentration(list));
  add(roundHeaping(list));
  if (daily) add(trafficConversion(daily.filter((x) => (!from || x.date >= from) && (!to || x.date <= to)), table));
  return found;
}
