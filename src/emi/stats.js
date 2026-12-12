// Small statistics helpers shared by the browser (Overview) and Node (assistant data tools). No DOM, no Node APIs.
import { MAD_TO_SIGMA, SPIKE_MAD_MULTIPLIER, SPIKE_MIN_DAYS, SPIKE_ZERO_MAD_MEDIAN_FACTOR } from './constants.js';

/** Median of the finite values (average of the two middle values for an even count); null when there are none. */
export function median(values) {
  const xs = (values || []).filter(Number.isFinite).sort((a, b) => a - b);
  if (!xs.length) return null;
  const mid = (xs.length - 1) / 2;
  return (xs[Math.floor(mid)] + xs[Math.ceil(mid)]) / 2;
}

// A spike must also sit more than this many units above the median, so sparse series (0, 1, 2 …) never flag.
export const MIN_SPIKE_EXCESS = 3;

/**
 * Spike days: value > median + 3 × (MAD × 1.4826); a zero MAD falls back to > 1.5 × median (only when the median is
 * above zero). Either way the value must exceed the median by more than MIN_SPIKE_EXCESS. Needs ≥ 7 finite days.
 * Non-finite entries (gaps) are ignored for the baseline and never flagged. `flags` lines up with `values`.
 */
export function detectSpikes(values) {
  const list = Array.isArray(values) ? values : [];
  const xs = list.filter(Number.isFinite);
  if (xs.length < SPIKE_MIN_DAYS) return { enough: false, median: null, mad: null, threshold: null, flags: list.map(() => false) };
  const mid = median(xs);
  const mad = median(xs.map((x) => Math.abs(x - mid)));
  const rule = mad > 0 ? mid + SPIKE_MAD_MULTIPLIER * MAD_TO_SIGMA * mad : mid > 0 ? SPIKE_ZERO_MAD_MEDIAN_FACTOR * mid : mid;
  const threshold = Math.max(rule, mid + MIN_SPIKE_EXCESS);
  return { enough: true, median: mid, mad, threshold, flags: list.map((v) => Number.isFinite(v) && v > threshold) };
}
