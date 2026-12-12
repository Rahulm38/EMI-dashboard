// The one CSV writer: cell escaping (RFC 4180 quoting plus spreadsheet-formula guard) and file download.
//
//   csvCell(value)               → numbers are written bare; null/undefined as an empty cell; everything else quoted.
//                                  Text that a spreadsheet would run as a formula ("=", "+", "-", "@" after optional
//                                  whitespace or control characters) gets a leading apostrophe. Numbers and numeric
//                                  strings such as "-3.5" are data, not formulas, and are left alone.
//   csvText(columns, rows)       → CRLF-separated CSV text
//   downloadBlob(blob, name)     → save a Blob through a temporary link
//   downloadCsv(name, columns, rows) → csvText with a UTF-8 BOM (so Excel reads ₹ and – correctly), saved as `name`

const FORMULA_START = /^[\s\u0000-\u001f]*[=+\-@]/; // eslint-disable-line no-control-regex
const NUMERIC_TEXT = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const REVOKE_DELAY_MS = 30000;

export function csvCell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let text = String(value);
  if (FORMULA_START.test(text) && !NUMERIC_TEXT.test(text.trim())) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export const csvText = (columns, rows) => [columns, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');

export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_DELAY_MS);
}

export function downloadCsv(name, columns, rows) {
  downloadBlob(new Blob([`\uFEFF${csvText(columns, rows)}`], { type: 'text/csv;charset=utf-8' }), /\.csv$/i.test(name) ? name : `${name}.csv`);
}
