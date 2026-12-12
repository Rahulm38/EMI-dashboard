import { isIsoDay, istToday } from './ist.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "16–22 Sep", "26 Aug – 1 Sep", "28 Sep" for YYYY-MM-DD days; null for anything else.
// year: 'auto' appends the end year unless it is the current IST year, 'always' appends it,
// 'cross-year' and 'never' omit it. A range that spans two years prints both years, except under 'never'.
export function shortRange(from, to, { year = 'auto', now = Date.now() } = {}) {
  if (!isIsoDay(from) || !isIsoDay(to)) return null;
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  const start = `${fromDay} ${MONTHS[fromMonth - 1]}`;
  const end = `${toDay} ${MONTHS[toMonth - 1]}`;
  const endYear = year === 'always' || (year === 'auto' && toYear !== Number(istToday(now).slice(0, 4))) ? ` ${toYear}` : '';
  if (from === to) return `${end}${endYear}`;
  if (fromYear !== toYear && year !== 'never') return `${start} ${fromYear} – ${end} ${toYear}`;
  if (fromYear === toYear && fromMonth === toMonth) return `${fromDay}–${end}${endYear}`;
  return `${start} – ${end}${endYear}`;
}
