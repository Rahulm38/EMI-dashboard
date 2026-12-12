// Small schematic thumbnails for the chat's analysis library: one per chart type the renderer draws.
// Shapes are illustrative (not data) and use theme colours through CSS classes in chat.css.

const W = 72;
const H = 44;
const pts = (values) => values.map((v, i) => `${(4 + (i * (W - 8)) / (values.length - 1)).toFixed(1)},${(H - 4 - v * (H - 10)).toFixed(1)}`).join(' ');
const line = (values, cls = 'vt-a') => `<polyline class="${cls}" points="${pts(values)}"/>`;
const bars = (values, cls = 'vt-f') => {
  const bw = (W - 8) / values.length;
  return values.map((v, i) => `<rect class="${cls}" x="${(4 + i * bw + bw * 0.18).toFixed(1)}" y="${(H - 4 - v * (H - 10)).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(v * (H - 10)).toFixed(1)}" rx="1"/>`).join('');
};
const hbars = (values, cls = 'vt-f') => values.map((v, i) => `<rect class="${cls}" x="4" y="${4 + i * ((H - 8) / values.length)}" width="${(v * (W - 8)).toFixed(1)}" height="${((H - 8) / values.length) * 0.66}" rx="1"/>`).join('');
const base = `<line class="vt-g" x1="4" x2="${W - 4}" y1="${H - 4}" y2="${H - 4}"/>`;

const THUMBS = {
  line: () => base + line([0.35, 0.42, 0.38, 0.55, 0.5, 0.68, 0.62, 0.8]),
  overlay: () => base + line([0.3, 0.35, 0.32, 0.4, 0.38, 0.45, 0.42], 'vt-m') + line([0.2, 0.28, 0.25, 0.3, 0.27, 0.33, 0.3], 'vt-m2') + line([0.35, 0.4, 0.5, 0.85, 0.6, 0.7, 0.62]),
  spikes: () => base + line([0.3, 0.32, 0.3, 0.85, 0.34, 0.31, 0.78, 0.33]) + `<circle class="vt-dot" cx="${4 + 3 * (W - 8) / 7}" cy="${H - 4 - 0.85 * (H - 10)}" r="2.6"/><circle class="vt-dot" cx="${4 + 6 * (W - 8) / 7}" cy="${H - 4 - 0.78 * (H - 10)}" r="2.6"/>`,
  cumulative: () => `<polygon class="vt-area" points="4,${H - 4} ${pts([0.05, 0.15, 0.27, 0.4, 0.52, 0.66, 0.8, 0.95])} ${W - 4},${H - 4}"/>` + line([0.05, 0.15, 0.27, 0.4, 0.52, 0.66, 0.8, 0.95]),
  steplines: () => base + line([0.8, 0.82, 0.78, 0.84, 0.8, 0.83]) + line([0.55, 0.5, 0.58, 0.52, 0.56, 0.6], 'vt-m') + line([0.25, 0.3, 0.22, 0.28, 0.3, 0.26], 'vt-m2'),
  bars: () => base + bars([0.45, 0.7, 0.9, 0.6, 0.35]),
  weekday: () => base + bars([0.62, 0.7, 0.66, 0.58, 0.55, 0.4, 0.45]),
  grouped: () => base + [0.8, 0.55, 0.35].map((v, i) => `<rect class="vt-f" x="${8 + i * 22}" y="${H - 4 - v * (H - 10)}" width="7" height="${v * (H - 10)}" rx="1"/><rect class="vt-f2" x="${16 + i * 22}" y="${H - 4 - (v - 0.12) * (H - 10)}" width="7" height="${(v - 0.12) * (H - 10)}" rx="1"/>`).join(''),
  ranked: () => hbars([0.95, 0.7, 0.5, 0.34, 0.2]),
  // Median time per step pair: bars with the slowest one in the accent colour.
  timeconvert: () => [0.3, 0.62, 0.22, 0.9, 0.46].map((v, i) => `<rect class="${i === 3 ? 'vt-f3' : 'vt-f'}" x="4" y="${4 + i * 7.6}" width="${(v * (W - 8)).toFixed(1)}" height="5.2" rx="1"/>`).join(''),
  funnel: () => [1, 0.62, 0.45, 0.32, 0.22].map((v, i) => `<rect class="${i === 1 ? 'vt-f3' : 'vt-f'}" x="${(W - v * (W - 8)) / 2}" y="${4 + i * 7.4}" width="${v * (W - 8)}" height="5.6" rx="1"/>`).join(''),
  histogram: () => base + bars([0.15, 0.45, 0.85, 0.95, 0.6, 0.3, 0.15, 0.06].map((v) => v)).replaceAll('rx="1"', 'rx="0"') + `<line class="vt-ref" x1="${4 + 3.5 * (W - 8) / 8}" x2="${4 + 3.5 * (W - 8) / 8}" y1="4" y2="${H - 4}"/>`,
  boxplot: () => `<line class="vt-m" x1="12" x2="${W - 12}" y1="${H / 2}" y2="${H / 2}"/><rect class="vt-box" x="24" y="${H / 2 - 9}" width="24" height="18" rx="2"/><line class="vt-a" x1="34" x2="34" y1="${H / 2 - 9}" y2="${H / 2 + 9}"/><line class="vt-m" x1="12" x2="12" y1="${H / 2 - 5}" y2="${H / 2 + 5}"/><line class="vt-m" x1="${W - 12}" x2="${W - 12}" y1="${H / 2 - 5}" y2="${H / 2 + 5}"/><circle class="vt-dot" cx="${W - 6}" cy="${H / 2}" r="1.8"/>`,
  pareto: () => `<line class="vt-ref" x1="4" y1="${H - 4}" x2="${W - 4}" y2="4"/>` + line([0, 0.38, 0.58, 0.72, 0.82, 0.9, 0.95, 1]),
  donut: () => `<circle class="vt-ring2" cx="${W / 2}" cy="${H / 2}" r="14" pathLength="100" stroke-dasharray="100 0"/><circle class="vt-ring" cx="${W / 2}" cy="${H / 2}" r="14" pathLength="100" stroke-dasharray="58 42" transform="rotate(-90 ${W / 2} ${H / 2})"/>`,
  scatter: () => [[8, 34], [14, 30], [18, 32], [22, 26], [27, 28], [31, 22], [36, 24], [40, 18], [46, 16], [52, 12], [58, 14], [64, 8], [24, 34], [44, 26]].map(([x, y]) => `<circle class="vt-dot2" cx="${x}" cy="${y}" r="1.9"/>`).join('') + `<line class="vt-ref" x1="4" x2="${W - 4}" y1="22" y2="22"/><line class="vt-ref" x1="34" x2="34" y1="4" y2="${H - 4}"/>`,
  heatmap: () => Array.from({ length: 4 }, (_, r) => Array.from({ length: 8 }, (_, c) => `<rect class="vt-cell" x="${4 + c * 8.1}" y="${4 + r * 9}" width="7.3" height="8" rx="1" style="opacity:${(0.15 + ((r * 3 + c * 5) % 9) / 10).toFixed(2)}"/>`).join('')).join(''),
  // Weekday rows by week columns; a dashed outline marks a day without data.
  calendar: () => Array.from({ length: 7 }, (_, r) => Array.from({ length: 11 }, (_, c) => {
    const x = 4 + c * 6, y = 5 + r * 5.2, v = (r * 5 + c * 3) % 7, gap = (r === 2 && c === 4) || (r === 5 && c === 7) || (r === 0 && c === 9);
    return gap ? `<rect class="vt-gap" x="${x}" y="${y}" width="5" height="4.2" rx="1"/>` : `<rect class="vt-cell" x="${x}" y="${y}" width="5" height="4.2" rx="1" style="opacity:${(0.14 + v / 8).toFixed(2)}"/>`;
  }).join('')).join(''),
  // Step columns joined by bands; the accent band continues, the thin muted bands leave.
  sankey: () => {
    const xs = [6, 22, 38, 54], tops = [6, 8, 11, 15], hs = [30, 22, 15, 9];
    const band = (i, y0, y1, h, cls) => { const xa = xs[i] + 4, xb = xs[i + 1], mid = (xa + xb) / 2; return `<path class="${cls}" d="M${xa} ${y0}C${mid} ${y0} ${mid} ${y1} ${xb} ${y1}V${y1 + h}C${mid} ${y1 + h} ${mid} ${y0 + h} ${xa} ${y0 + h}Z"/>`; };
    return xs.slice(0, 3).map((_, i) => band(i, tops[i], tops[i + 1], hs[i + 1], 'vt-band')).join('') + xs.slice(0, 3).map((_, i) => band(i, tops[i] + hs[i + 1], 33 + i * 2, hs[i] - hs[i + 1], 'vt-band2')).join('') + xs.slice(0, 3).map((_, i) => `<rect class="vt-cell2" x="${xs[i + 1]}" y="${33 + i * 2}" width="4" height="${hs[i] - hs[i + 1]}" rx="1"/>`).join('') + xs.map((x, i) => `<rect class="vt-f" x="${x}" y="${tops[i]}" width="4" height="${hs[i]}" rx="1"/>`).join('');
  },
  // A flat baseline with one bar breaking out in the accent colour: a tested anomaly.
  patterns: () => base + bars([0.3, 0.32, 0.28, 0.31, 0, 0.3, 0.29]) + bars([0, 0, 0, 0, 0.9, 0, 0], 'vt-f3') + `<line class="vt-ref" x1="4" x2="${W - 4}" y1="${H - 4 - 0.3 * (H - 10)}" y2="${H - 4 - 0.3 * (H - 10)}"/>`,
  matrix: () => Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<rect class="${r === c ? 'vt-cell' : (r + c) % 3 ? 'vt-cell' : 'vt-cell2'}" x="${16 + c * 10}" y="${3 + r * 10}" width="9" height="9" rx="1" style="opacity:${r === c ? 1 : (0.25 + ((r + c) % 4) / 6).toFixed(2)}"/>`).join('')).join(''),
  stacked100: () => [0, 1].map((i) => { const y = 10 + i * 16; return `<rect class="vt-f" x="4" y="${y}" width="${(W - 8) * 0.22}" height="9" rx="1"/><rect class="vt-f2" x="${4 + (W - 8) * 0.22}" y="${y}" width="${(W - 8) * (i ? 0.62 : 0.12)}" height="9"/><rect class="vt-f3" x="${4 + (W - 8) * (i ? 0.84 : 0.34)}" y="${y}" width="${(W - 8) * (i ? 0.16 : 0.66)}" height="9" rx="1"/>`; }).join(''),
  tiles: () => [0, 1, 2].map((i) => `<rect class="vt-tile" x="${4 + i * 22.5}" y="10" width="19.5" height="24" rx="3"/><rect class="vt-f" x="${8 + i * 22.5}" y="${i === 1 ? 16 : 20}" width="11" height="3.2" rx="1"/><rect class="vt-g2" x="${8 + i * 22.5}" y="26" width="8" height="2" rx="1"/>`).join(''),
  table: () => Array.from({ length: 5 }, (_, r) => `<rect class="${r ? 'vt-g2' : 'vt-f2'}" x="4" y="${5 + r * 7.5}" width="22" height="3" rx="1"/><rect class="vt-g2" x="32" y="${5 + r * 7.5}" width="14" height="3" rx="1"/><rect class="${r % 2 ? 'vt-up' : 'vt-down'}" x="52" y="${5 + r * 7.5}" width="${r ? 14 : 0}" height="3" rx="1"/>`).join(''),
};

// Library entries name their visual in words; this maps those names onto a thumbnail.
const BY_VIEW = {
  'line trend': 'line', 'overlaid lines': 'overlay', 'overlay + change': 'overlay', 'spike markers': 'spikes', 'weekday bars': 'weekday',
  'running total': 'cumulative', heatmap: 'heatmap', funnel: 'funnel', 'step lines': 'steplines', 'paired bars': 'grouped', 'grouped bars': 'grouped',
  'ranked bars': 'ranked', 'recovery rates': 'ranked', 'histogram + stats': 'histogram', 'box plot': 'boxplot', 'pareto curve': 'pareto',
  'band bars': 'bars', donut: 'donut', scatter: 'scatter', 'correlation matrix': 'matrix', 'platform split': 'grouped', 'repeat stats': 'tiles',
  'direction bars': 'stacked100', 'weekly table': 'table', 'calendar heatmap': 'calendar', 'path diagram': 'sankey',
  'time to convert': 'timeconvert', 'pattern findings': 'patterns',
};

export function visualThumb(view) {
  const kind = BY_VIEW[String(view || '').toLowerCase()] || 'bars';
  return `<svg class="vt" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${THUMBS[kind]()}</svg>`;
}
