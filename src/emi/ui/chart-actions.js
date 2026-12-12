// Per-chart "⋯" menu: Download PNG · Download CSV · Copy image. Shared by the Overview charts and reusable by Journey and the chat.
//
//   chartActionsHtml(key, { label })            → markup for the ⋯ button + menu (put it in the chart's header tools)
//   bindChartActions(container, { resolve, notify })
//        one delegated binding per container; resolve(key) → { instance, columns, rows, filename } | null
//        instance: an ECharts instance (getDataURL), columns: string[], rows: any[][] (the chart's underlying values)
//        notify(message, tone) shows feedback (optional)
//   csvText(columns, rows)                      → RFC 4180 CSV text (quotes, commas and newlines escaped)
//   chartPngDataUrl(instance, { background })   → data URL (2x pixel ratio)
//
// Styles: /ui/chart-actions.css (views layer, tokens only).

const DOTS = '<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
const ACTIONS = [['png', 'Download PNG'], ['csv', 'Download CSV'], ['copy', 'Copy image']];
import { esc, attr } from '../html.js';
import { csvText, downloadBlob, downloadCsv } from '../csv.js';

export { csvText };

export function chartActionsHtml(key, { label = 'Chart actions' } = {}) {
  return `<span class="ca"${attr('data-ca', key)}><button type="button" class="btn btn-ghost btn-icon btn-sm ca-toggle" data-ca-toggle aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}" title="${esc(label)}">${DOTS}</button>`
    + `<span class="ca-menu" role="menu" hidden>${ACTIONS.map(([id, text]) => `<button type="button" class="ca-item" role="menuitem" data-ca-action="${id}">${text}</button>`).join('')}</span></span>`;
}

// Design tokens are light-dark() expressions: resolve one through a probe so the PNG gets a plain background colour.
function tokenColor(name, host = document.body) {
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
  host.append(probe);
  probe.style.color = `var(${name})`;
  const color = getComputedStyle(probe).color;
  probe.remove();
  return color;
}

export function chartPngDataUrl(instance, { background } = {}) {
  return instance.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: background || tokenColor('--surface') });
}

async function run(action, info, notify) {
  const name = String(info.filename || 'chart').replace(/[^\w.-]+/g, '-');
  try {
    if (action === 'csv') {
      downloadCsv(name, info.columns || [], info.rows || []);
      notify?.('CSV downloaded', 'ok');
      return;
    }
    if (!info.instance) { notify?.('The chart is not ready yet', 'warn'); return; }
    const dataUrl = chartPngDataUrl(info.instance);
    const blob = await (await fetch(dataUrl)).blob();
    if (action === 'png') { downloadBlob(blob, `${name}.png`); notify?.('PNG downloaded', 'ok'); return; }
    if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') { notify?.('Copying images is not supported in this browser', 'warn'); return; }
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    notify?.('Image copied', 'ok');
  } catch (error) {
    notify?.(`Could not ${action === 'copy' ? 'copy the image' : 'export the chart'}: ${error?.message || error}`, 'error');
  }
}

export function bindChartActions(container, { resolve, notify } = {}) {
  if (!container || container.__chartActions) { if (container?.__chartActions) Object.assign(container.__chartActions, { resolve, notify }); return; }
  const live = container.__chartActions = { resolve, notify };
  const closeAll = (except = null, { refocus = false } = {}) => {
    for (const menu of container.querySelectorAll('.ca-menu:not([hidden])')) {
      if (menu === except) continue;
      menu.hidden = true;
      const toggle = menu.parentElement.querySelector('[data-ca-toggle]');
      toggle?.setAttribute('aria-expanded', 'false');
      if (refocus) toggle?.focus({ preventScroll: true });
    }
  };
  container.addEventListener('click', (event) => {
    const el = event.target instanceof Element ? event.target : null;
    const toggle = el?.closest('[data-ca-toggle]');
    if (toggle) {
      const menu = toggle.parentElement.querySelector('.ca-menu');
      const open = menu.hidden;
      closeAll(menu);
      menu.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
      if (open) menu.querySelector('.ca-item')?.focus({ preventScroll: true });
      return;
    }
    const item = el?.closest('[data-ca-action]');
    if (item) {
      const key = item.closest('[data-ca]')?.dataset.ca;
      closeAll(null, { refocus: true });
      const info = live.resolve?.(key);
      if (info) run(item.dataset.caAction, info, live.notify);
    }
  });
  container.addEventListener('keydown', (event) => {
    const menu = event.target instanceof Element ? event.target.closest('.ca-menu') : null;
    if (!menu) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeAll(null, { refocus: true }); return; }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const items = [...menu.querySelectorAll('.ca-item')];
      items[(items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    }
  });
  const onOutside = event => { if (!(event.target instanceof Element) || !event.target.closest('.ca')) closeAll(); };
  document.addEventListener('click', onOutside);
  return () => document.removeEventListener('click', onOutside);
}
