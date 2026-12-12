// IST (Asia/Kolkata, UTC+05:30, no DST) calendar helpers shared by the browser and the Node server.
// Calendar days are "YYYY-MM-DD" strings; arithmetic on them is done in UTC so it never depends on the host timezone.

export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
export const IST_OFFSET_MS = 330 * MINUTE_MS;
export const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDay(value) {
  if (typeof value !== 'string' || !ISO_DAY_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const addDays = (day, amount) => new Date(Date.parse(`${day}T00:00:00.000Z`) + amount * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / DAY_MS);

const toMillis = (value) => {
  if (value == null || value === '') return NaN;
  if (value instanceof Date) return value.getTime();
  return typeof value === 'string' ? Date.parse(value) : Number(value);
};

// IST calendar day containing an instant (Date, epoch ms or date string); null when unparseable.
export function istDateOf(value) {
  const t = toMillis(value);
  return Number.isFinite(t) ? new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10) : null;
}

export const istToday = (now = Date.now()) => new Date(Number(now) + IST_OFFSET_MS).toISOString().slice(0, 10);

// The one maturity rule for cached daily results, used by the dashboard server and the chat: a day's result is
// usable once it was fetched after that IST day closed. A funnel's conversion window does not push this back.
// Daily results are never re-fetched, so a stricter rule (fetched after day + conversion window) is only met by days
// that were backfilled late, and would exclude yesterday and the day before from every default window.
export function isFetchedAfterDayClose(fetchedAt, day) {
  const fetched = toMillis(fetchedAt);
  return Number.isFinite(fetched) && isIsoDay(day) && fetched >= istDayEndMs(day);
}

// Epoch ms at which an IST calendar day begins; the day closes at istDayStartMs(day) + DAY_MS.
export const istDayStartMs = (day) => Date.parse(`${day}T00:00:00.000Z`) - IST_OFFSET_MS;
export const istDayEndMs = (day) => istDayStartMs(day) + DAY_MS;
