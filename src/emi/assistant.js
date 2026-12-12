import { init as initChart, use as registerCharts } from 'echarts/core';
import { BarChart, BoxplotChart, FunnelChart, HeatmapChart, LineChart, PieChart, SankeyChart, ScatterChart } from 'echarts/charts';
import { CalendarComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import icons from './icons.svg?url';
import { compactNumber } from './compact-number.js';
import { bindChartActions, chartActionsHtml } from './ui/chart-actions.js';
import { ASK_LIBRARY, ASK_SUGGESTIONS } from './ask-suggestions.js';
import { visualThumb } from './ui/visual-thumbs.js';

// Shared chart and chat renderer for the Ask EMI panel.
//   const chat = mountAssistant(rootEl, { analyze });
//   chat.ask(question[, presetId])  submits (if a request is running it only fills the composer and returns false)
//   chat.prefill(question)          fills and focuses the composer
// Every element is found with root.querySelector('[data-ai="…"]'); nothing is looked up by a document-global id, and an
// element a host leaves out is simply inert. `in-conversation` is toggled on root.
registerCharts([
  BarChart, BoxplotChart, FunnelChart, HeatmapChart, LineChart, PieChart, SankeyChart, ScatterChart,
  CalendarComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, VisualMapComponent,
  CanvasRenderer,
]);
let instances = 0;

// Keys match QUICK_ANALYSES in lib/assistant-route.mjs.
const INSTANT_PROMPTS = { overview: 'Give me an overview of our latest booking data', funnel: 'Show the EMI journey funnel', platforms: 'Compare bookings by platform', statistics: 'Show booking amount statistics' };
const INSTANT_LABELS = { overview: 'Booking overview', funnel: 'Journey funnel', platforms: 'Android vs iOS', statistics: 'Loan amounts' };

/** Compact chat markup (welcome + presets, conversation, composer) for hosts that do not bring their own layout. */
export function assistantPanelHtml() {
  // Instant pills run server presets (no model call, work with no signed-in CLI); question pills use the selected provider.
  const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pill = (question, preset) => `<button class="pill${preset ? ' pill-instant' : ''}" type="button" data-prompt="${esc(question)}"${preset ? ` data-preset="${preset}"` : ''} title="${esc(preset ? `${question} · instant, no AI call` : question)}">${esc(preset ? INSTANT_LABELS[preset] : question)}</button>`;
  return `<div class="ai-scroll"><div class="ai-welcome welcome" data-ai="welcome"><p class="ai-lead">Ask about EMI</p>
      <div class="pills ai-pills" aria-label="Instant analyses">${Object.entries(INSTANT_PROMPTS).map(([preset, question]) => pill(question, preset)).join('')}</div>
      <div class="pills ai-pills" aria-label="Suggested questions">${ASK_SUGGESTIONS.slice(0, 3).map(q => pill(q)).join('')}</div>
      <button class="ai-browse" type="button" data-ai-library-toggle>Browse all analyses <svg class="icon" aria-hidden="true"><use href="${icons}#chevron-right"/></svg></button></div>
    <section class="ai-library" data-ai="library" aria-label="Analysis library" hidden>
      <header class="ai-library-head"><p class="ai-lead">What you can ask</p><button class="icon-btn" type="button" data-ai-library-close aria-label="Close library" title="Close"><svg class="icon" aria-hidden="true"><use href="${icons}#x"/></svg></button></header>
      ${ASK_LIBRARY.map(g => `<div class="ai-lib-group"><h3>${esc(g.group)}</h3><div class="ai-lib-items">${g.items.map(it => `<button type="button" class="ai-lib-item" data-prompt="${esc(it.q)}"${it.preset ? ` data-preset="${it.preset}"` : ''}>${visualThumb(it.view)}<span class="ai-lib-text"><span>${esc(it.q)}</span><small>${it.preset ? '⚡ ' : ''}${esc(it.view)}</small></span></button>`).join('')}</div></div>`).join('')}
    </section>
    <section class="conversation" data-ai="conversation" aria-label="Analysis conversation"></section></div>
    <form class="composer" data-ai="askForm">
      <label class="composer-field composer-field-text"><span class="sr-only">Your question about EMI</span><textarea data-ai="question" autofocus rows="2" maxlength="4000" placeholder="What would you like to understand?" required></textarea></label>
      <div class="composer-bar"><div class="composer-options">
        <button class="ghost-btn" type="button" data-ai-library-toggle title="Browse what you can ask"><svg class="icon" aria-hidden="true"><use href="${icons}#layers"/></svg><span>Library</span></button>
      </div>
        <button data-ai="askButton" class="send-button" aria-label="Send question" title="Send (Enter)" type="submit"><svg class="icon" aria-hidden="true"><use href="${icons}#arrow-up"/></svg></button>
        <button data-ai="stopButton" class="stop-button" type="button" aria-label="Stop analysis" hidden><span class="stop-square" aria-hidden="true"></span>Stop</button></div>
      <p data-ai="providerStatus" class="composer-note" role="status"></p></form>`;
}

export function mountAssistant(root, opts = {}) {
const uid = `ai${++instances}`;
const stubs = {};
// Missing optional elements resolve to a detached stub so hosts can leave controls out.
const $ = key => root.querySelector(`[data-ai="${key}"]`) || (stubs[key] ??= document.createElement('div'));
const conversation = $('conversation');
const textarea = $('question');
// A label wrapping a select or textarea must not be .sr-only (that clips the control itself): keep the text for screen readers only.
for (const label of root.querySelectorAll('label.sr-only')) {
  const control = label.querySelector('select, textarea');
  if (!control) continue;
  const text = [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim();
  for (const n of [...label.childNodes]) if (n.nodeType === 3) n.remove();
  if (text && !control.hasAttribute('aria-label')) control.setAttribute('aria-label', text);
  label.classList.remove('sr-only'); label.classList.add('composer-field');
}
let controller = null, messages = [], serial = 0, destroyed = false;
const charts = new Set(), redraws = new Set(), disposers = new Set();
// Plain values come back as is; the dashboard's light-dark() tokens are resolved through a hidden probe so ECharts gets a colour.
const probe = document.createElement('span'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none';
const css = name => { const raw = getComputedStyle(root).getPropertyValue(name).trim(); if (!raw || !raw.startsWith('#') && !raw.includes('(') || /^(rgba?|hsla?)\(/i.test(raw)) return raw; if (!probe.isConnected) root.append(probe); probe.style.color = ''; probe.style.color = raw; return getComputedStyle(probe).color || raw; };
// Chart palette: filled from the --s1..--s6 tokens (clay, slate, sage, ochre, plum, teal) each time theme() runs, so charts follow light/dark.
const palette = [];
const make = (tag, className, text) => { const el = document.createElement(tag); if (className) el.className = className; if (text !== undefined) el.textContent = text; return el; };
const finite = value => value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
const number = (value, digits = 1) => !finite(value) ? 'Unavailable' : Number(value).toLocaleString('en-IN', { maximumFractionDigits: digits });
const compact = value => finite(value) ? compactNumber(Number(value)) : 'Unavailable';
const format = (value, type) => !finite(value) ? 'Unavailable' : type === 'currency' ? `${Number(value) < 0 ? '-' : ''}₹${compact(Math.abs(value))}` : type === 'percent' ? `${number(value)}%` : compact(value);
const exact = (value, type) => !finite(value) ? 'Unavailable' : type === 'currency' ? `₹${number(value, 2)}` : type === 'percent' ? `${number(value, 2)}%` : number(value, 3);
const compactText = text => String(text ?? '').replace(/(₹)?(\d{1,3}(?:,\d{2,3})+)(\.\d+)?/g, (m, cur, digits, frac) => `${cur || ''}${compact(Number(digits.replaceAll(',', '') + (frac || '')))}`);
const firstSentence = text => { const t = String(text || '').trim(); const m = t.match(/^[\s\S]*?[.!?](?=\s|$)/); return m ? m[0] : t; };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = day => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day || ''); return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}` : day; };
const range = (a, b) => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(a || ''), y = /^(\d{4})-(\d{2})-(\d{2})/.exec(b || ''); if (!x) return ''; if (!y || a === b) return dayLabel(a); return x[1] === y[1] && x[2] === y[2] ? `${+x[3]}–${+y[3]} ${MONTHS[+x[2] - 1]}` : `${dayLabel(a)} – ${dayLabel(b)}`; };
const hexA = (color, a) => { const [r = 0, g = 0, b = 0] = String(color).match(/[\d.]+/g) || []; return `rgba(${r},${g},${b},${a})`; };
const SVG_NS = 'http://www.w3.org/2000/svg';
const icon = name => { const svg = document.createElementNS(SVG_NS, 'svg'); svg.classList.add('icon'); svg.setAttribute('aria-hidden', 'true'); const use = document.createElementNS(SVG_NS, 'use'); use.setAttribute('href', `${icons}#${name}`); svg.append(use); return svg; };
const CHART_ICONS = { bar: 'M5 20V11m7 9V4m7 16v-6', line: 'M3 17l5-6 4 3 8-9', area: 'M3 19V13l5-5 4 3 8-6v14z', stacked: 'M5 20v-5h4v5zM5 15V9h4v6zm10 5v-8h4v8zm0-8V6h4v6z', doughnut: 'M12 3v9h9a9 9 0 1 1-9-9z', funnel: 'M4 5h16l-6 7v7l-4-2v-5z', calendar: 'M4 6h16v14H4zM4 11h16M9 4v4m6-4v4', histogram: 'M4 20v-8h4v8m0 0V6h4v14m0 0v-9h4v9m0 0v-5h4v5', matrix: 'M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z', scatter: 'M6 17h.01M10 11h.01M14 14h.01M18 7h.01M8 7h.01', sankey: 'M4 5h3v14H4zM17 5h3v8h-3zM17 16h3v3h-3zM7 7c6 0 4 2 10 2M7 15c6 0 4 3 10 3' };
const chartIcon = type => { const svg = document.createElementNS(SVG_NS, 'svg'), path = document.createElementNS(SVG_NS, 'path'); svg.classList.add('icon'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', '0 0 24 24'); path.setAttribute('d', CHART_ICONS[type] || CHART_ICONS.bar); svg.append(path); return svg; };
function download(name, body, type) { const url = URL.createObjectURL(new Blob([body], { type })); const a = make('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
function csvCell(value) { let text = value == null ? '' : String(value); if (/^[=+@\-\t\r]/.test(text) && typeof value !== 'number') text = `'${text}`; return `"${text.replaceAll('"', '""')}"`; }
function downloadTable(data, title) { download(`${title.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.csv`, '﻿' + [data.columns, ...data.rows].map(row => row.map(csvCell).join(',')).join('\r\n'), 'text/csv;charset=utf-8'); }
function destroyCharts() { for (const chart of charts) { try { chart.dispose(); } catch { /* The chart may already be disposed. */ } } charts.clear(); for (const stop of disposers) stop(); disposers.clear(); redraws.clear(); }
// Colours are read from computed styles, so redraw charts when the OS scheme or the dashboard's data-theme changes.
const redrawAll = () => redraws.forEach(draw => draw());
const schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
schemeQuery.addEventListener('change', redrawAll);
const themeObserver = typeof MutationObserver === 'function' ? new MutationObserver(redrawAll) : null;
themeObserver?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
function busy(value) {
  $('askButton').hidden = value; $('stopButton').hidden = !value;
  $('askForm').setAttribute('aria-busy', String(value));
  root.querySelectorAll('[data-prompt]').forEach(button => button.disabled = value);
}
const fit = () => { textarea.style.height = 'auto'; textarea.style.height = Math.min(132, textarea.scrollHeight) + 'px'; };
function reset() {
  controller?.abort(); controller = null; serial++; destroyCharts(); messages = []; conversation.replaceChildren(); $('recent').replaceChildren(make('p', '', 'Your questions will appear here.')); root.classList.remove('in-conversation'); busy(false); textarea.value = ''; fit(); $('providerStatus').textContent = ''; textarea.focus();
}
$('newChat').addEventListener('click', reset);
$('stopButton').addEventListener('click', () => controller?.abort());
root.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); reset(); } });
textarea.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!controller) $('askForm').requestSubmit(); } });
textarea.addEventListener('input', fit);
$('askForm').addEventListener('submit', e => { e.preventDefault(); ask(textarea.value); });
const library = root.querySelector('[data-ai="library"]');
const showLibrary = open => { if (!library) return; library.hidden = !open; root.classList.toggle('show-library', open); if (open) library.scrollIntoView({ block: 'start' }); };
root.querySelectorAll('[data-ai-library-toggle]').forEach(button => button.addEventListener('click', () => showLibrary(Boolean(library?.hidden))));
root.querySelector('[data-ai-library-close]')?.addEventListener('click', () => showLibrary(false));
root.querySelectorAll('[data-prompt]').forEach(button => button.addEventListener('click', () => { showLibrary(false); ask(button.dataset.prompt, button.dataset.preset); }));
const hasChart = r => Boolean(r.chart?.datasets?.length && r.chart.type !== 'table');
const coverageLabel = c => c === 'complete' ? 'Complete' : c === 'partial' ? 'Partial' : c === 'unavailable' ? 'Unavailable' : c;
const worstCoverage = results => { const states = results.flatMap(r => r?.provenance || []).filter(p => p.coverage && p.coverage !== 'reference'); return states.length ? (states.find(p => p.coverage !== 'complete')?.coverage || 'complete') : ''; };
function covDot(coverage, className = '') { const dot = make('span', `cov-dot coverage-${coverage} ${className}`.trim()); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', `Coverage: ${coverageLabel(coverage)}`); dot.title = `Coverage: ${coverageLabel(coverage)}`; return dot; }

// A metric may carry: delta { value, unit: '%' | 'pts', label } (coloured change chip), signed (show +), sub (muted line).
const signedText = (value, unit) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${number(Math.abs(value))}${unit === 'pts' ? ' pts' : '%'}`;
function renderMetrics(result) {
  const list = result.headline?.length ? result.headline : result.metrics;
  if (!list?.length) return document.createDocumentFragment();
  const strip = make('div', 'metrics');
  list.forEach((metric, i) => {
    const type = metric.format || metric.type, item = make('div', 'metric'); item.title = `${exact(metric.value, type)}${metric.detail ? ` · ${metric.detail}` : ''}`;
    const shown = metric.signed && finite(metric.value) ? signedText(Number(metric.value), type === 'percent' ? '%' : 'pts') : format(metric.value, type);
    const value = make('div', 'metric-value', shown), spark = i === 0 && typeof document.createElementNS === 'function' ? sparkline(result) : null;
    item.append(make('div', 'metric-label', metric.label));
    if (spark) { const row = make('div', 'metric-row'); row.append(value, spark); item.append(row); } else item.append(value);
    if (metric.delta && finite(metric.delta.value)) {
      const d = Number(metric.delta.value), line = make('div', 'metric-delta');
      const chip = make('span', `delta-chip ${d > 0 ? 'is-up' : d < 0 ? 'is-down' : ''}`.trim(), signedText(d, metric.delta.unit));
      line.append(chip); if (metric.delta.label) line.append(make('span', '', metric.delta.label));
      item.append(line);
    }
    if (metric.sub) item.append(make('div', 'metric-sub', metric.sub));
    strip.append(item);
  });
  return strip;
}
// Disclosure items are { label, icon?, panel }; consecutive items share one toggle row.
function tableItem(result) {
  const data = result.table; if (!data?.rows?.length) return null;
  const panel = make('div', 'panel'), wrap = make('div', 'table-scroll'), table = make('table'); table.setAttribute('aria-label', result.title || 'Analysis data');
  const head = make('thead'), tr = make('tr'); data.columns.forEach(col => { const th = make('th', '', col); th.scope = 'col'; tr.append(th); }); head.append(tr); table.append(head);
  const body = make('tbody'); data.rows.forEach(row => { const tr = make('tr'); row.forEach(value => tr.append(make('td', '', value == null ? '—' : typeof value === 'number' ? number(value, 3) : String(value)))); body.append(tr); }); table.append(body); wrap.append(table); panel.append(wrap);
  const actions = make('div', 'table-actions'); actions.append(make('span', '', 'Exact values')); const button = make('button', 'text-button', 'Download CSV ↓'); button.type = 'button'; button.addEventListener('click', () => downloadTable(data, result.title || 'EMI analysis')); actions.append(button); panel.append(actions);
  return { label: `Data · ${number(data.rows.length, 0)} rows`, panel };
}
function notesItem(result) {
  const panel = make('div', 'panel notes');
  const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), seen = [result.summary, ...(result.insights || [])].map(norm).filter(Boolean);
  const ul = make('ul'); for (const note of result.notes || []) { const k = norm(note); if (note && k && !seen.some(x => x === k || x.includes(k) || k.includes(x))) { seen.push(k); ul.append(make('li', '', note)); } } if (ul.children.length) panel.append(ul);
  for (const source of result.provenance || []) { const row = make('div', 'provenance'); row.title = [source.grain, source.filter, source.cached ? 'Dashboard data' : ''].filter(Boolean).join(' · '); row.append(make('span', `cov-dot coverage-${source.coverage}`), make('span', '', [source.source, source.from ? `${dayLabel(source.from)} → ${dayLabel(source.to)}` : 'Reference', source.coverage !== 'complete' && source.coverage !== 'reference' ? coverageLabel(source.coverage) : ''].filter(Boolean).join(' · '))); panel.append(row); }
  return panel.children.length ? { label: 'Sources', icon: 'info', panel } : null;
}
function renderToggles(items, openFirst = false) {
  items = items.filter(Boolean); if (!items.length) return document.createDocumentFragment();
  const wrap = make('div', 'toggles'), row = make('div', 'toggle-row'), panels = make('div', 'toggle-panels');
  items.forEach((item, i) => {
    const id = `${uid}-panel-${++serial}`, button = make('button', 'toggle'), open = openFirst && i === 0; button.type = 'button'; button.setAttribute('aria-controls', id); button.setAttribute('aria-expanded', String(open));
    if (item.icon) button.append(icon(item.icon)); button.append(make('span', '', item.label), icon('chevron-down'));
    item.panel.id = id; item.panel.hidden = !open;
    button.addEventListener('click', () => { const next = button.getAttribute('aria-expanded') !== 'true'; button.setAttribute('aria-expanded', String(next)); item.panel.hidden = !next; });
    row.append(button); panels.append(item.panel);
  });
  wrap.append(row, panels); return wrap;
}
function renderFollowUps(result) { if (!result.suggestions?.length) return document.createDocumentFragment(); const wrap = make('div', 'suggestions'); for (const question of (result.suggestions || []).slice(0, 4)) { const button = make('button', '', question); button.title = question; button.type = 'button'; button.addEventListener('click', () => { textarea.value = question; fit(); textarea.focus(); }); wrap.append(button); } return wrap; }
function insightList(result) { if (!result.insights?.length) return null; const ul = make('ul', 'analysis-insights'); result.insights.slice(0, 2).forEach(text => { const li = make('li', '', compactText(text)); li.title = text; ul.append(li); }); return ul; }

// ---- charts (Apache ECharts) ----
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const KIND_LABELS = { line: 'Line', area: 'Area', bar: 'Bar', stacked: 'Stacked', doughnut: 'Doughnut', scatter: 'Scatter', funnel: 'Funnel', calendar: 'Calendar', histogram: 'Histogram', matrix: 'Matrix', heatmap: 'Heatmap', boxplot: 'Box plot', sankey: 'Path' };
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isDateSeries = chart => Boolean(chart.labels?.length && chart.labels.every(label => DATE_RE.test(label)));
const shortLabel = (label, max = 30) => { const l = String(label); return DATE_RE.test(l) ? dayLabel(l) : l.length > max + 2 ? `${l.slice(0, max)}…` : l; };
const theme = () => {
  palette.length = 0;
  palette.push(css('--s1'), css('--s2'), css('--s3'), css('--s4'), css('--s5'), css('--s6'), css('--down'), css('--muted'));
  return { ink: css('--muted'), text: css('--ink-2'), grid: css('--grid'), surface: css('--surface'), subtle: css('--surface-2'), border: css('--line'), tipBg: css('--surface'), tipText: css('--ink'), accent: palette[0], warn: css('--s4'), down: css('--down') };
};
// Annotations: a 'Spike' dataset becomes highlight indices; the payload's markLines/highlight win when present.
function normalizeChart(chart) {
  const spikeSet = chart.datasets.length > 1 ? chart.datasets.find(set => /^spike$/i.test(set.label || '')) : null;
  const sets = chart.datasets.filter(set => set !== spikeSet);
  const highlight = Array.isArray(chart.highlight) ? chart.highlight.filter(Number.isInteger) : spikeSet ? spikeSet.data.map((v, i) => finite(v) ? i : -1).filter(i => i >= 0) : [];
  const markLines = (chart.markLines || []).filter(m => m && finite(m.value) && m.label);
  return { sets, highlight, markLines };
}
function allowedKinds(result) {
  const chart = result.chart, { sets } = normalizeChart(chart), multi = sets.length > 1, values = sets[0]?.data || [];
  if (chart.type === 'boxplot') return ['boxplot'];
  if (chart.type === 'sankey') return ['sankey'];
  if (chart.type === 'calendar' && isDateSeries(chart)) return multi ? ['line', 'bar'] : ['calendar', 'line', 'bar'];
  if (chart.type === 'scatter') return ['scatter'];
  if (chart.type === 'heatmap') return [chart.variant === 'matrix' || values.some(p => p?.sampleSize !== undefined) || /correlation/i.test(result.title) ? 'matrix' : 'heatmap'];
  if (chart.variant === 'histogram') return ['histogram', 'bar'];
  const funnelShape = chart.variant === 'funnel' && !multi && values.length >= 3 && values.every(v => finite(v) && Number(v) >= 0);
  if (funnelShape) return ['funnel', 'bar'];
  if (isDateSeries(chart)) {
    const kinds = multi ? ['line', 'bar'] : ['line', 'area', 'bar'];
    if (!multi && chart.labels.length >= 21) kinds.push('calendar');
    return kinds;
  }
  if (/^Day \d+$/.test(chart.labels?.[0] || '') || /funnel|journey/i.test(result.title)) return ['bar', 'line'];
  const positive = !multi && values.length >= 2 && values.length <= 12 && values.every(v => finite(v) && Number(v) >= 0);
  return multi ? ['bar', 'stacked', 'line'] : positive ? ['bar', 'line', 'doughnut'] : ['bar', 'line'];
}
function defaultKind(result, kinds) {
  const chart = result.chart;
  if (chart.variant === 'funnel' && kinds.includes('funnel')) return 'funnel';
  if (chart.variant === 'histogram') return 'histogram';
  return kinds.includes(chart.type) ? chart.type : kinds[0];
}
const chartHeading = (result, sets) => result.chart.title || (sets.length > 1 ? result.title : sets[0]?.label || result.title);
function chartSummary(result, kind, sets) {
  const chart = result.chart, name = KIND_LABELS[kind] || 'Chart', title = chartHeading(result, sets);
  if (kind === 'boxplot') { const d = sets[0]?.data?.[0]; return d ? `${name} of ${title}: median ${compact(d.median)}, middle half ${compact(d.q1)} to ${compact(d.q3)}, range ${compact(d.min)} to ${compact(d.max)}.` : `${name} of ${title}.`; }
  if (kind === 'sankey') { const steps = (chart.nodes || []).filter(n => n.kind === 'step'); return `${name} diagram of ${title}${steps.length > 1 ? `: ${steps[0].name} to ${steps.at(-1).name}, with users leaving after each step` : ''}. Exact values are in the data table.`; }
  if (kind === 'heatmap' || kind === 'matrix' || kind === 'scatter') return `${name} of ${title}${kind === 'scatter' && finite(chart.pearson) ? `, Pearson r ${number(chart.pearson, 2)}` : ''}. Exact values are in the data table.`;
  const values = sets[0]?.data.filter(finite).map(Number) || [], first = chart.labels?.[0], last = chart.labels?.at(-1);
  const span = first !== undefined && last !== undefined && chart.labels.length > 1 ? ` from ${shortLabel(first)} to ${shortLabel(last)}` : '';
  const stats = values.length ? `, ranging ${compact(Math.min(...values))} to ${compact(Math.max(...values))}` : '';
  return `${name} chart of ${title}${sets.length > 1 ? ` (${sets.map(s => s.label).join(' vs ')})` : ''}: ${chart.labels?.length || values.length} points${span}${stats}.`;
}
// Tiny inline-SVG sparkline for the first KPI; gaps (nulls) break the line.
function sparkline(result) {
  const chart = result.chart; if (!chart || !isDateSeries(chart) || !chart.datasets?.[0]) return null;
  const data = chart.datasets[0].data, vals = data.filter(finite).map(Number); if (vals.length < 3) return null;
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1, W = 60, H = 20, step = W / (data.length - 1);
  const svg = document.createElementNS(SVG_NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('sparkline');
  let run = [];
  const flush = () => { if (run.length > 1) { const path = document.createElementNS(SVG_NS, 'polyline'); path.setAttribute('points', run.join(' ')); svg.append(path); } else if (run.length === 1) { const [x, y] = run[0].split(',').map(Number), dot = document.createElementNS(SVG_NS, 'circle'); dot.setAttribute('cx', x); dot.setAttribute('cy', y); dot.setAttribute('r', 1.2); svg.append(dot); } run = []; };
  data.forEach((v, i) => { if (!finite(v)) { flush(); return; } run.push(`${(i * step).toFixed(1)},${(H - 2 - (Number(v) - lo) / span * (H - 4)).toFixed(1)}`); });
  flush(); return svg;
}
function buildOption(result, kind, width) {
  const t = theme(), chart = result.chart, { sets, highlight, markLines } = normalizeChart(chart), labels = chart.labels || [];
  const money = /amount|₹|inr|emi|revenue|value/i.test(`${sets[0]?.label || ''} ${chart.yLabel || ''}`);
  const fmtV = v => finite(v) ? (money ? '₹' : '') + compact(v) : 'Unavailable';
  const tipV = v => finite(v) ? `${fmtV(v)}${Math.abs(v) >= 1000 ? ` (${money ? '₹' : ''}${number(v, 2)})` : ''}` : 'Unavailable';
  const tooltip = extra => ({ confine: true, backgroundColor: t.tipBg, borderColor: t.border, borderWidth: 1, padding: [6, 8], textStyle: { color: t.tipText, fontSize: 12 }, extraCssText: 'border-radius:8px;box-shadow:var(--shadow-lg);', ...extra });
  const dot = color => `<span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>`;
  const axisTip = params => { const rows = (Array.isArray(params) ? params : [params]).filter(p => finite(p.value)); if (!rows.length) return ''; return `<div style="font-weight:600;margin-bottom:2px">${esc(shortLabel(rows[0].axisValueLabel ?? rows[0].name, 60))}</div>${rows.map(p => `<div>${dot(p.color)}${sets.length > 1 ? esc(p.seriesName) + ': ' : ''}${tipV(p.value)}</div>`).join('')}`; };
  // Legend names are truncated (the full name is the hover tooltip); the legend only pages when even the short names do not fit.
  const legendName = name => shortLabel(name, 18), legendNames = sets.map(set => legendName(set.label || ''));
  const legendFits = legendNames.reduce((sum, name) => sum + name.length * 6.4 + 28, 0) <= Math.max(120, width - 16);
  const legend = { show: sets.length > 1, top: 0, right: 0, type: legendFits ? 'plain' : 'scroll', itemWidth: 8, itemHeight: 8, itemGap: 12, icon: 'circle', formatter: legendName, tooltip: { show: true, formatter: p => esc(p.name) }, textStyle: { color: t.ink, fontSize: 11 }, pageIconSize: 10, pageTextStyle: { color: t.ink } };
  const base = { animation: !reducedMotion(), animationDuration: 300, color: palette, textStyle: { color: t.ink, fontSize: 11, fontFamily: 'inherit' }, aria: { enabled: false } };
  const grid = { left: 2, right: 10, top: sets.length > 1 ? 28 : 10, bottom: 2, containLabel: true };
  const catAxis = (extra = {}) => ({ type: 'category', data: labels, boundaryGap: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.ink, fontSize: 11, hideOverlap: true, margin: 8, formatter: v => shortLabel(v) }, ...extra });
  const valAxis = (extra = {}) => ({ type: 'value', splitNumber: 4, axisLine: { show: false }, axisTick: { show: false }, splitLine: { lineStyle: { color: t.grid, width: 1 } }, axisLabel: { color: t.ink, fontSize: 11, formatter: v => compact(v) }, ...extra });
  const marks = horizontal => markLines.length ? { silent: true, symbol: 'none', animation: false, lineStyle: { type: 'dashed', color: t.ink, width: 1 }, data: markLines.map(m => ({ [horizontal ? 'xAxis' : 'yAxis']: m.value, label: { formatter: `${m.label} ${fmtV(m.value)}`, position: 'insideEndTop', color: t.ink, fontSize: 10 } })) } : undefined;

  if (kind === 'doughnut') {
    const values = sets[0].data;
    return { ...base, legend: { ...legend, show: true, top: 'middle', right: 0, orient: 'vertical', type: labels.length > 8 ? 'scroll' : 'plain', formatter: legendName }, tooltip: tooltip({ trigger: 'item', formatter: p => `${dot(p.color)}${esc(p.name)}: ${tipV(p.value)} · ${number(p.percent, 1)}%` }),
      series: [{ type: 'pie', radius: ['56%', '80%'], center: ['38%', '50%'], avoidLabelOverlap: true, label: { show: false }, itemStyle: { borderColor: t.surface, borderWidth: 2 }, data: labels.map((name, i) => ({ name: shortLabel(name), value: values[i] })).filter(d => finite(d.value)) }] };
  }
  if (kind === 'scatter') {
    const pts = sets[0].data.filter(p => finite(p?.x) && finite(p?.y)).map(p => [Number(p.x), Number(p.y)]);
    const series = [{ type: 'scatter', name: sets[0].label, symbolSize: 5, itemStyle: { color: palette[0], opacity: .6 }, data: pts }];
    if (finite(chart.pearson) && pts.length >= 3) {
      const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
      const sxx = pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0), slope = sxx ? pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / sxx : 0, xs = pts.map(p => p[0]), x0 = Math.min(...xs), x1 = Math.max(...xs);
      series.push({ type: 'line', name: `Trend (r = ${number(chart.pearson, 2)})`, silent: true, showSymbol: false, symbol: 'none', lineStyle: { color: t.warn, width: 1.5, type: 'dashed' }, data: [[x0, my + slope * (x0 - mx)], [x1, my + slope * (x1 - mx)]], z: 3 });
    }
    const axisName = (name, gap) => ({ name, nameLocation: 'middle', nameGap: gap, nameTextStyle: { color: t.ink, fontSize: 11 } });
    return { ...base, grid: { ...grid, top: 10, bottom: 18 }, legend: { show: false }, tooltip: tooltip({ trigger: 'item', formatter: p => p.seriesType === 'line' ? esc(p.seriesName) : `${fmtV(p.value[0])}, ${fmtV(p.value[1])}` }),
      xAxis: valAxis({ scale: true, splitLine: { show: false }, ...axisName(chart.xLabel || 'Booked amount (INR)', 26) }), yAxis: valAxis({ scale: true, ...axisName(chart.yLabel || sets[0].label, 38) }), series };
  }
  if (kind === 'heatmap' || kind === 'matrix') {
    const yLabels = chart.yLabels || labels, points = sets[0].data.filter(p => finite(p?.value)), isMatrix = kind === 'matrix', max = Math.max(1, ...points.map(p => Math.abs(p.value)));
    return { ...base, grid: { left: 2, right: 10, top: 4, bottom: isMatrix ? 34 : 4, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: p => `<div style="font-weight:600">${esc(yLabels[p.value[1]])} · ${esc(labels[p.value[0]])}</div><div>${isMatrix ? `r = ${number(p.value[2], 3)}${p.data.n !== undefined ? ` · n=${number(p.data.n, 0)}` : ''}` : `${number(p.value[2], 0)} ${esc(chart.unit || sets[0].label || 'value')}`}</div>` }),
      xAxis: catAxis({ splitArea: { show: false }, axisLabel: { color: t.ink, fontSize: 10, hideOverlap: true, interval: isMatrix ? 0 : 'auto', formatter: v => shortLabel(v, isMatrix ? 12 : 30) } }),
      yAxis: { type: 'category', data: yLabels, inverse: true, axisLine: { show: false }, axisTick: { show: false }, axisLabel: { color: t.ink, fontSize: 11, formatter: v => shortLabel(v, 16) } },
      visualMap: isMatrix ? { min: -1, max: 1, show: true, calculable: false, orient: 'horizontal', left: 'center', bottom: 0, itemWidth: 10, itemHeight: 120, text: ['+1', '−1'], textStyle: { color: t.ink, fontSize: 10 }, inRange: { color: [t.down, t.subtle, palette[0]] } } : { min: 0, max, show: false, inRange: { color: [t.subtle, palette[0]] } },
      series: [{ type: 'heatmap', data: points.map(p => ({ value: [p.x, p.y, p.value], n: p.sampleSize })), label: { show: isMatrix && labels.length <= 8, formatter: p => number(p.value[2], 2), fontSize: 10, color: t.text }, itemStyle: { borderColor: t.surface, borderWidth: 2, borderRadius: 3 }, emphasis: { itemStyle: { borderColor: t.text } } }] };
  }
  if (kind === 'boxplot') {
    const d = sets[0].data[0] || {}, out = (d.outliers || []).filter(Number.isFinite);
    return { ...base, grid: { ...grid, top: 12 }, legend: { show: false }, tooltip: tooltip({ trigger: 'item', formatter: p => p.seriesType === 'scatter' ? `Outlier: ${number(p.value[1], 2)}` : ['Low whisker', 'Q1', 'Median', 'Q3', 'High whisker'].map((n, i) => `<div>${n}: ${number(p.value[i + 1], 2)}</div>`).join('') }),
      xAxis: catAxis({ data: [sets[0].label] }), yAxis: valAxis({ scale: true }),
      series: [{ type: 'boxplot', boxWidth: [20, 60], itemStyle: { color: hexA(palette[0], .15), borderColor: palette[0], borderWidth: 1.5 }, data: [[d.min, d.q1, d.median, d.q3, d.max]] }, { type: 'scatter', symbolSize: 5, itemStyle: { color: palette[0], opacity: .5 }, data: out.map(v => [0, v]) }] };
  }
  if (kind === 'funnel') {
    const values = sets[0].data.map(Number), labelW = Math.max(96, Math.round(width * .46));
    return { ...base, legend: { show: false }, tooltip: tooltip({ trigger: 'item', formatter: p => `<div style="font-weight:600">${esc(p.name)}</div><div>${tipV(p.value)}${p.data.step !== null ? ` · ${p.data.step}% of previous step` : ''}</div>` }),
      series: [{ type: 'funnel', left: 2, top: 4, bottom: 4, width: '50%', minSize: '6%', gap: 2, sort: 'none', itemStyle: { borderWidth: 0 },
        label: { show: true, position: 'right', color: t.text, fontSize: 11, lineHeight: 14, width: labelW, overflow: 'truncate' }, labelLine: { show: true, length: 10, lineStyle: { color: t.border, width: 1 } },
        data: labels.map((name, i) => { const step = i && values[i - 1] > 0 ? Number((values[i] / values[i - 1] * 100).toFixed(1)) : null; return { name: String(name), value: values[i], step, itemStyle: { color: hexA(palette[0], Math.max(.3, .95 - i * .075)) }, label: { formatter: `${shortLabel(name, 26)}\n${compact(values[i])}${step === null ? '' : ` · ${step}%`}` } }; }) }] };
  }
  if (kind === 'calendar') {
    // Days without data are not plotted: they stay as empty outlined cells, so a gap never reads as a low count or zero.
    const data = sets[0].data, points = labels.map((d, i) => [d, data[i]]).filter(p => finite(p[1])), max = Math.max(1, ...points.map(p => Number(p[1])));
    return { ...base, legend: { show: false }, tooltip: tooltip({ trigger: 'item', formatter: p => `<div style="font-weight:600">${esc(dayLabel(p.value[0]))}</div><div>${tipV(p.value[1])}</div>` }),
      visualMap: { type: 'continuous', min: 0, max, show: true, calculable: false, orient: 'horizontal', right: 8, bottom: 0, itemWidth: 10, itemHeight: 70, text: [compact(max), '0'], textStyle: { color: t.ink, fontSize: 10 }, inRange: { color: [hexA(palette[0], .14), palette[0]] } },
      calendar: { top: 22, left: 26, right: 8, bottom: 22, cellSize: ['auto', 18], range: [labels[0], labels.at(-1)], splitLine: { show: false }, itemStyle: { color: 'transparent', borderColor: t.border, borderWidth: 1 }, yearLabel: { show: false }, monthLabel: { color: t.ink, fontSize: 10 }, dayLabel: { firstDay: 1, color: t.ink, fontSize: 10, nameMap: ['S', 'M', 'T', 'W', 'T', 'F', 'S'] } },
      series: [{ type: 'heatmap', coordinateSystem: 'calendar', data: points, itemStyle: { borderColor: t.surface, borderWidth: 2 } }] };
  }
  if (kind === 'sankey') {
    // Left to right: the continue path in the accent colour, drop-offs muted. Node labels are short step names with the count.
    const nodes = chart.nodes || [], links = (chart.links || []).filter(l => finite(l.value) && l.value > 0), muted = t.ink;
    const count = new Map(nodes.map(n => [n.name, n.value])), kindOf = new Map(nodes.map(n => [n.name, n.kind]));
    return { ...base, legend: { show: false }, tooltip: tooltip({ trigger: 'item', formatter: p => p.dataType === 'edge'
      ? `<div style="font-weight:600">${esc(p.data.source)} → ${esc(p.data.target)}</div><div>${dot(kindOf.get(p.data.target) === 'left' ? muted : palette[0])}${tipV(p.data.value)}${count.get(p.data.source) > 0 ? ` · ${number(p.data.value / count.get(p.data.source) * 100, 1)}% of ${esc(p.data.source)}` : ''}</div>`
      : `<div style="font-weight:600">${esc(p.name)}</div><div>${tipV(count.get(p.name))}</div>` }),
      // Labels sit beside the nodes (above, they collide with the tall first step); drop-off nodes carry only "−N left".
      series: [{ type: 'sankey', orient: 'horizontal', left: 8, right: 64, top: 12, bottom: 12, nodeAlign: 'left', nodeWidth: 8, nodeGap: 14, layoutIterations: 0, draggable: false, emphasis: { focus: 'adjacency' },
        label: { show: true, position: 'right', distance: 4, color: t.text, fontSize: 10, lineHeight: 12 },
        data: nodes.map(n => ({ name: n.name, itemStyle: { color: n.kind === 'left' ? muted : palette[0], opacity: n.kind === 'left' ? .45 : 1, borderWidth: 0 }, label: n.kind === 'left'
          ? { color: t.ink, formatter: `−${compact(n.value)} left` }
          : { color: t.text, fontWeight: 600, formatter: `${n.short || shortLabel(n.name, 12)}\n{v|${compact(n.value)}}`, rich: { v: { color: t.ink, fontWeight: 400, fontSize: 10 } } } })),
        links: links.map(l => ({ source: l.source, target: l.target, value: l.value, lineStyle: { color: l.kind === 'left' ? muted : palette[0], opacity: l.kind === 'left' ? .14 : .45, curveness: .5 } })) }] };
  }
  // Cartesian: line, area, bar, stacked, histogram.
  const horizontal = kind === 'bar' && (labels.some(l => String(l).length > 25) || (chart.variant === 'funnel') || /funnel|journey/i.test(result.title) && !isDateSeries(chart));
  const line = kind === 'line' || kind === 'area', stacked = kind === 'stacked', histogram = kind === 'histogram';
  const percentAxis = /%/.test(`${chart.title || ''} ${chart.yLabel || ''}`) || sets.every(s => /%/.test(s.label));
  const share = !stacked && percentAxis && sets.every(s => s.data.every(v => !finite(v) || (v >= 0 && v <= 100)));
  const valueAxis = () => valAxis(share ? { max: 100 } : {});
  const series = sets.map((set, k) => {
    const color = palette[k % palette.length], data = set.data.map(v => finite(v) ? Number(v) : null);
    const common = { name: set.label, data, emphasis: { focus: 'none' } };
    if (line) return { ...common, type: 'line', smooth: data.length >= 8 ? .15 : 0, showSymbol: false, symbol: 'circle', symbolSize: 6, connectNulls: false, lineStyle: chart.overlay && sets.length > 2 && k > 0 ? { width: 1.5, color, opacity: .7 } : { width: chart.overlay && sets.length > 2 ? 2.5 : 2, color }, itemStyle: { color }, areaStyle: kind === 'area' ? { color, opacity: .14 } : undefined, markLine: k === 0 ? marks(false) : undefined };
    const items = data.map((v, i) => highlight.includes(i) && k === 0 ? { value: v, itemStyle: { color: t.warn } } : v);
    return { ...common, data: items, type: 'bar', stack: stacked ? 'total' : undefined, barMaxWidth: histogram ? undefined : 28, barCategoryGap: histogram ? '0%' : '36%', itemStyle: { color, borderRadius: stacked ? 0 : horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0], borderColor: histogram ? t.surface : undefined, borderWidth: histogram ? 1 : 0 }, markLine: k === 0 ? marks(horizontal) : undefined };
  });
  return { ...base, legend, grid, tooltip: tooltip({ trigger: 'axis', axisPointer: { type: line ? 'line' : 'shadow', lineStyle: { color: t.ink, width: 1 }, shadowStyle: { color: t.grid }, z: 0 }, formatter: axisTip }),
    xAxis: horizontal ? valueAxis() : catAxis({ boundaryGap: !line }), yAxis: horizontal ? catAxis({ inverse: true, axisLabel: { color: t.ink, fontSize: 11, formatter: v => shortLabel(v, 28) } }) : valueAxis(), series };
}
// The ⋯ menu (Download PNG · Download CSV · Copy image) on every chart. Menus are bound once on the conversation and look the
// chart up by key; each chart registers a function returning its ECharts instance and the values behind it.
const chartExports = new Map();
let chartSeq = 0;
function chartRows(result, kind, sets) {
  const chart = result.chart, labels = chart.labels || [], set = sets[0];
  if (kind === 'scatter') return { columns: [chart.xLabel || 'x', chart.yLabel || set.label || 'y'], rows: (set.data || []).filter(p => finite(p?.x) && finite(p?.y)).map(p => [p.x, p.y]) };
  if (kind === 'heatmap' || kind === 'matrix') { const yLabels = chart.yLabels || labels; return { columns: ['Row', 'Column', set.label || 'Value'], rows: (set.data || []).filter(p => finite(p?.value)).map(p => [yLabels[p.y], labels[p.x], p.value]) }; }
  if (kind === 'sankey') return { columns: ['From', 'To', 'Users'], rows: (chart.links || []).map(l => [l.source, l.target, l.value]) };
  if (kind === 'boxplot') { const d = set.data?.[0] || {}; return { columns: ['Measure', 'Low whisker', 'Q1', 'Median', 'Q3', 'High whisker'], rows: [[set.label, d.min, d.q1, d.median, d.q3, d.max]] }; }
  return { columns: [chart.xLabel || (isDateSeries(chart) ? 'Date' : 'Label'), ...sets.map(s => s.label || 'Value')], rows: labels.map((label, i) => [label, ...sets.map(s => { const v = s.data?.[i]; return finite(v) ? Number(v) : ''; })]) };
}
function chartMenu(result, key, getKind, getInstance, sets) {
  chartExports.set(key, () => ({ instance: getInstance(), ...chartRows(result, getKind(), sets), filename: `emi-${chartHeading(result, sets)}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') }));
  disposers.add(() => chartExports.delete(key));
  const tools = make('span', 'chart-actions'); tools.innerHTML = chartActionsHtml(key, { label: 'Chart actions' }); return tools;
}
let statusTimer = 0;
const notify = message => { const note = $('providerStatus'); note.textContent = message; clearTimeout(statusTimer); statusTimer = setTimeout(() => { if (note.textContent === message) note.textContent = ''; }, 2500); };
const unbindChartActions = bindChartActions(conversation, { resolve: key => chartExports.get(key)?.() || null, notify });
function renderChart(result, style = 'auto') {
  if (!hasChart(result)) return document.createDocumentFragment();
  const card = make('div', 'chart-card'); const chart = result.chart; card.title = result.provenance?.[0]?.grain || '';
  const insights = insightList(result), done = () => { if (insights) card.append(insights); return card; };
  const { sets } = normalizeChart(chart), allowed = allowedKinds(result);
  // An unsupported style for this payload falls back to auto silently.
  let type = style !== 'auto' && allowed.includes(style) ? style : defaultKind(result, allowed);
  const head = make('div', 'chart-head'); head.append(make('strong', '', chartHeading(result, sets)));
  const segmented = make('div', 'seg'); segmented.setAttribute('role', 'group'); segmented.setAttribute('aria-label', 'Visualization type');
  const buttons = allowed.map(t => { const name = KIND_LABELS[t] || t, button = make('button'); button.type = 'button'; button.title = name; button.setAttribute('aria-label', name); button.setAttribute('aria-pressed', String(t === type)); button.append(chartIcon(t)); button.addEventListener('click', () => { type = t; buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(allowed[i] === t))); sizeFor(); label(); draw(); }); segmented.append(button); return button; });
  let instance, observer;
  const tools = make('span', 'chart-tools');
  if (allowed.length > 1) tools.append(segmented);
  tools.append(chartMenu(result, `${uid}-chart-${++chartSeq}`, () => type, () => instance, sets));
  head.append(tools); card.append(head);
  if (type === 'boxplot' && !(Number.isFinite(sets[0]?.data?.[0]?.min) && Number.isFinite(sets[0].data[0].max))) { card.append(make('p', 'empty-chart', 'Insufficient data for a box plot.')); return done(); }
  const container = make('div', 'chart-container'); container.setAttribute('role', 'img'); card.append(container);
  const sizeFor = () => { container.classList.toggle('tall', ['funnel', 'matrix', 'sankey'].includes(type)); container.classList.toggle('flow', type === 'sankey'); };
  const label = () => container.setAttribute('aria-label', chartSummary(result, type, sets));
  sizeFor(); label();
  function draw() {
    if (!container.isConnected || !container.clientWidth) return;
    if (!instance) { instance = initChart(container, null, { renderer: 'canvas' }); charts.add(instance); }
    instance.setOption(buildOption(result, type, container.clientWidth), true); instance.resize();
  }
  redraws.add(draw);
  if (typeof ResizeObserver === 'function') { observer = new ResizeObserver(() => { if (!instance) draw(); else if (container.clientWidth) instance.resize(); }); observer.observe(container); disposers.add(() => observer.disconnect()); }
  // Wait for a composed tab/grid to enter the document before measuring it.
  requestAnimationFrame(draw);
  return done();
}
const viewOf = (node, answer) => answer.views?.[node.props?.view || 0] || answer;
function renderNode(node, answer) {
  const result = viewOf(node, answer);
  switch (node.type) {
    case 'Stack': {
      const el = make('div', 'ui-stack'); let run = [];
      const flush = () => { if (run.length) el.append(renderToggles(run)); run = []; };
      for (const child of node.children) {
        if (child.type === 'DataTable') run.push(tableItem(viewOf(child, answer)));
        else if (child.type === 'Notes') run.push(notesItem(viewOf(child, answer)));
        else { flush(); el.append(renderNode(child, answer)); }
      }
      flush(); return el;
    }
    case 'Grid': { const el=make('div','ui-grid'); el.style.setProperty('--columns',node.props.columns); node.children.forEach(child=>el.append(renderNode(child,answer))); return el; }
    case 'Tabs': { const wrap=make('div','ui-tabs'), bar=make('div','tab-bar'); bar.setAttribute('role','tablist'); const panels=[]; const buttons=[]; const shown=node.children.map((child,i)=>({content:renderNode(child,answer),label:node.props.labels[i]})).filter(item=>item.content.childNodes.length); if(!shown.length)return document.createDocumentFragment(); if(shown.length===1)return shown[0].content; shown.forEach((item,i)=>{ const button=make('button','',item.label); button.type='button'; button.setAttribute('role','tab'); const panel=make('div','tab-panel'); const tid=`${uid}-tabs-${++serial}-${i}`; panel.id=tid; panel.setAttribute('role','tabpanel'); button.id=`${tid}-tab`; button.setAttribute('aria-controls',tid); panel.setAttribute('aria-labelledby',button.id); panel.hidden=i!==0; button.setAttribute('aria-selected',String(i===0)); button.tabIndex=i===0 ? 0 : -1; panel.append(item.content); const activate=()=>{panels.forEach((p,j)=>{p.hidden=i!==j;buttons[j].setAttribute('aria-selected',String(i===j));buttons[j].tabIndex=i===j?0:-1;}); requestAnimationFrame(()=>charts.forEach(chart=>{if(chart.getDom().isConnected)chart.resize();}));}; button.addEventListener('click',activate);button.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?shown.length-1:(i+(e.key==='ArrowRight'?1:-1)+shown.length)%shown.length;buttons[next].click();buttons[next].focus();}}); buttons.push(button);panels.push(panel);bar.append(button);});wrap.append(bar,...panels);return wrap; }
    case 'Heading':{ if(node.props.subtitle){ const same=String(node.props.text||'').toLowerCase().replace(/\W+/g,'')===String(answer.title||'').toLowerCase().replace(/\W+/g,''); return same?document.createDocumentFragment():make('p','ui-subtitle',node.props.text); } return make('h3','ui-heading',node.props.text); }
    case 'Summary':{ const wrap=make('div','summary-block');
      if(result.provenance?.some(p=>p.coverage==='unavailable')&&!result.metrics?.length&&!hasChart(result)&&!result.table?.rows?.length){ const card=make('div','empty-state');card.append(icon('triangle-alert'),make('span','',compactText(firstSentence(result.summary)||'Data unavailable for this window.')));if(result.summary)card.title=result.summary;wrap.append(card);return wrap; }
      const p=make('p','answer-summary',compactText(firstSentence(result.summary)));if(result.summary)p.title=result.summary;wrap.append(p);
      // With a chart, insights render beneath it; otherwise they stay with the summary.
      if(!hasChart(result)){const insights=insightList(result);if(insights)wrap.append(insights);}return wrap; }
    case 'Metrics':return renderMetrics(result);
    case 'Chart':return renderChart(result,node.props.style);
    case 'DataTable':return renderToggles([tableItem(result)],true);
    case 'Notes':return renderToggles([notesItem(result)]);
    case 'FollowUps':return renderFollowUps(result);
    case 'Divider':return make('hr','ui-divider');
    case 'Related':return renderRelated(node.props.views,answer,node.props.label);
    default:return document.createDocumentFragment();
  }
}
// "Related": companion views the server added (result.companion). Each is a compact card: title and window, metrics, chart,
// one insight or summary, and the data and sources collapsed. Gaps stay visible: a partial window shows its coverage dot.
function relatedCard(result, index, answer) {
  const card = make('article', 'related-card'), head = make('div', 'related-card-head');
  const title = make('strong', 'related-title', result.title || 'Related view'); if (result.summary) title.title = result.summary;
  const source = (result.provenance || []).find(p => p.from), when = range(source?.from, source?.to), coverage = worstCoverage([result]);
  head.append(title); if (when) head.append(make('span', 'related-when', when)); if (coverage && coverage !== 'complete') head.append(covDot(coverage));
  card.append(head, renderMetrics({ ...result, metrics: result.metrics?.slice(0, 4), headline: result.headline?.slice(0, 4) }), renderChart(result, 'auto'));
  // With a chart the insight renders under it; the summary only stands in when there is none.
  if (!(hasChart(result) && result.insights?.length)) card.append(renderNode({ type: 'Summary', props: { view: index } }, answer));
  card.append(renderToggles([tableItem(result), notesItem(result)]));
  return card;
}
function renderRelated(indexes, answer, title = 'Related') {
  const cards = (indexes || []).map(i => ({ i, view: answer.views?.[i] })).filter(item => item.view);
  if (!cards.length) return document.createDocumentFragment();
  const section = make('section', 'related'), label = make('h3', 'related-label', title); label.title = 'Computed from the same dashboard data';
  const list = make('div', 'related-list'); for (const { i, view } of cards) list.append(relatedCard(view, i, answer));
  section.append(label, list); return section;
}
function renderAnswer(element, answer) {
  element.replaceChildren();
  const all = [answer, ...(answer.views || []).filter(v => !v.companion)];
  const name = { codex: 'ChatGPT', claude: 'Claude', antigravity: 'Antigravity', 'quick-analysis': 'Quick analysis' }[answer.provider] || 'Dashboard analysis';
  const source = all.flatMap(v => v?.provenance || []).find(p => p.from);
  const head = make('header', 'answer-head'), meta = make('span', 'answer-meta', [answer.model && answer.model !== 'default' ? `${name} · ${answer.model}` : name, range(source?.from, source?.to)].filter(Boolean).join(' · '));
  meta.title = `Analysis layout${answer.reusedPlan ? ' · reused plan' : ''}`;
  head.append(make('h2', 'answer-title', answer.title), meta);
  const coverage = worstCoverage(all); if (coverage) head.append(covDot(coverage));
  element.append(head);
  const first = answer.ui.root?.children?.[0]; if (first?.type === 'Heading') first.props = { ...first.props, subtitle: true };
  element.append(renderNode(answer.ui.root, answer));
  if (answer.ui.fallback && !['quick-analysis', 'dashboard'].includes(answer.provider)) element.append(make('p', 'chart-footnote', 'Standard layout shown.'));
}
function skeleton() {
  const wrap = make('div', 'skeleton'); wrap.setAttribute('aria-hidden', 'true');
  const bar = (className, parent = wrap) => parent.append(make('span', `sk ${className}`));
  bar('sk-title'); bar('sk-line');
  const metrics = make('div', 'sk-metrics'); for (let i = 0; i < 4; i++) bar('sk-metric', metrics); wrap.append(metrics); bar('sk-chart');
  return wrap;
}
function prefill(question) { textarea.value = String(question || ''); fit(); textarea.focus(); }
async function ask(question, preset) {
  question=String(question ?? '').trim(); if (!question || destroyed) return false;
  showLibrary(false);
  if (controller) { prefill(question); return false; } // a request is running: keep the question ready instead of dropping it
  $('providerStatus').textContent='';
  const generation=++serial; controller=new AbortController(); const active=controller;
  const history=messages.slice(-4); const user=make('div','user-message',question); user.id=`${uid}-question-${generation}`;
  const answer=make('article','assistant-answer'); answer.setAttribute('aria-label','Analysis response'); const loading=make('div','loading'), status=make('div','loading-status'); status.setAttribute('role','status'); const loadingText=make('span','','Preparing your analysis…'); status.append(make('span','loading-dot'),loadingText); loading.append(status,skeleton()); answer.append(loading); conversation.append(user,answer); root.classList.add('in-conversation');
  const recent=make('button','',question); recent.type='button'; recent.title=question; recent.addEventListener('click',()=>user.scrollIntoView({behavior:'smooth',block:'start'})); if($('recent').querySelector('p'))$('recent').replaceChildren();$('recent').prepend(recent);
  textarea.value='';fit();busy(true);user.scrollIntoView({behavior:'smooth',block:'start'});
  try {
    const result = await opts.analyze({ prompt: question, preset, history }, active.signal);
    if (!active.signal.aborted && !destroyed) {
      renderAnswer(answer, result);
      messages.push({ role: 'user', content: question }, { role: 'assistant', content: JSON.stringify(result.plan) });
    } else if (!destroyed && controller === active) {
      answer.replaceChildren(make('p', 'error-card', 'Analysis stopped. You can ask another question.'));
    }
  } catch (error) {
    if (!destroyed && controller === active) {
      answer.replaceChildren();
      const card = make('div', 'error-card');
      card.setAttribute('role', 'alert');
      card.append(make('p', '', active.signal.aborted ? 'Analysis stopped.' : error.message));
      answer.append(card);}}
  finally{if(controller===active){controller=null;busy(false);textarea.focus({preventScroll:true});}}
  return true;
}
function destroy() {
  destroyed = true; controller?.abort(); controller = null; destroyCharts();
  schemeQuery.removeEventListener('change', redrawAll); themeObserver?.disconnect();
  clearTimeout(statusTimer);
  unbindChartActions?.();
}
const api = { ask, prefill, reset, focus: () => textarea.focus(), destroy, get busy() { return Boolean(controller); } };
return api;
}
