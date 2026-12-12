import { bookingAnalysis, patternBookings, spikeAnnotations } from './booking-analysis.js';
import { analysisInsights } from './assistant-insights.js';
import { composeUI, DEFAULT_UI } from './assistant-ui.js';
import { journeyAnalysis, ratio } from './journey.js';
import { addDays, daysBetween, isIsoDay, istToday } from './ist.js';
import { detectSpikes } from './stats.js';

const PRESETS = {
  overview: { source: 'bookings' },
  funnel: { source: 'events', intent: 'funnel', metric: 'conversion' },
  platforms: { source: 'bookings', groupBy: 'platform' },
  statistics: { source: 'bookings', intent: 'statistics', analysis: 'distribution' },
};

const base = {
  source: 'bookings', analysis: 'standard', intent: 'overview', metric: 'bookings',
  groupBy: 'day', dimension: 'none', measure: 'amount', ui: DEFAULT_UI,
};

function quickPlan(prompt, previous) {
  const q = prompt.toLowerCase();
  const plan = { ...base };
  const followUp = /^(what about|how about|same for|and for|and ios|and android)\b/.test(q);
  if (followUp && previous) Object.assign(plan, previous, { from: null, to: null, baselineFrom: null, baselineTo: null });
  const explicit = q.match(/\d{4}-\d{2}-\d{2}/g)?.filter(isIsoDay) || [];
  if (explicit.length) [plan.from, plan.to = plan.from] = explicit;
  const last = q.match(/\b(?:last|past)\s+(\d{1,2})\s+(days?|weeks?)\b/);
  if (last) {
    const unit = last[2].startsWith('week') ? 'weeks' : 'days';
    plan[unit] = Math.max(1, Number(last[1]));
  }
  if (/since .*started|all time|entire history/.test(q)) plan.all = true;
  if (/\b(?:last week|this week)\b/.test(q)) plan.week = /this week/.test(q) ? 'current' : 'previous';
  if (/\bthis month\b/.test(q)) plan.month = true;
  const months = q.match(/last (\d) months/);
  if (months) plan.months = Number(months[1]);
  if (/(android|ios)/.test(q) && !/android.*ios|ios.*android/.test(q)) plan.platform = /android/.test(q) ? 'Android' : 'iOS';

  const bookingSpikes = /\b(?:spikes?|anomaly|anomalies)\b/.test(q) && /\bbook(?:ed|ing|ings|s)?\b/.test(q);
  const event = /journey|funnel|drop.?off|leave|eligible|eligibility|convert (?:differently|best|day)|conversion|non-bookers|pick no payment|users start|app versions?|channel|campaign|swipe|review|error|recover|declin|retry|confirmed|attempt|payments? show/.test(q);
  if (event && !bookingSpikes) {
    Object.assign(plan, { source: 'events', intent: 'funnel', metric: 'conversion' });
    if (/how long|time between|take between|time to convert/.test(q)) plan.analysis = 'timetoconvert';
    else if (/path|where.*(?:leave|flow)/.test(q)) plan.analysis = 'paths';
    else if (/day by day|daily|each day/.test(q)) plan.analysis = 'steptrend';
    else if (/compare| vs /.test(q) && /week|month|period/.test(q)) plan.analysis = 'compare';
    else {
      plan.dimension = /recover|retry|non-bookers/.test(q) ? 'recovery' : /error|declin|fail|not eligible/.test(q) ? 'errorCode'
        : /android|ios|platform/.test(q) ? 'platform' : /version/.test(q) ? 'appVersion'
          : /campaign|in-app|channel/.test(q) ? 'entryChannel' : /weekday/.test(q) ? 'weekday' : 'none';
      if (plan.dimension !== 'none') plan.analysis = 'segment';
    }
    return plan;
  }

  if (/fee percentage|fee pct/.test(q)) Object.assign(plan, { measure: 'feePct', groupBy: 'ticketBand' });
  else if (/cost burden/.test(q)) Object.assign(plan, { measure: 'costBurden', groupBy: 'ticketBand' });
  else if (/income|yield/.test(q)) Object.assign(plan, { measure: 'income', groupBy: /interest|rate/.test(q) ? 'roiBand' : 'day' });
  else if (/platform|android.*ios|ios.*android/.test(q)) plan.groupBy = 'platform';
  else if (/tenure/.test(q) && !/correlat|scatter/.test(q)) Object.assign(plan, { groupBy: 'tenure', chart: 'doughnut' });
  if (/how much|amount.*by day|converted value/.test(q)) plan.metric = 'amount';

  const analysis = [
    ['patterns', /hidden|surprising|unusual patterns/], ['correlation', /correlat|relationship/],
    ['heatmap', /heatmap|hour and weekday|weekday by hour/], ['boxplot', /box\s*plot|quartiles/],
    ['scatter', /scatter|\bplot\b.*against/], ['pareto', /pareto|top \d+%|concentration/],
    ['repeat', /repeat|second loan|borrowers come back|first.*second/], ['spikes', /spike|anomal/],
    ['weekly', /week by week|bookings by week\b/], ['weekday', /weekday/], ['calendar', /calendar/],
    ['cumulative', /cumulative|running total/], ['compare', /compare|\bvs\b/],
    ['distribution', /statistics|histogram|distribution|median|loan sizes|percentile|amount stats/],
  ].find(([, test]) => test.test(q))?.[0];
  if (analysis && !(analysis === 'compare' && plan.groupBy === 'platform' && !/week|month|period/.test(q))) plan.analysis = analysis;
  if (!followUp && !analysis && plan.groupBy === 'day' && plan.measure === 'amount' && !/book|loan|emi|portfolio|amount|principal|conversion/.test(q)) plan.source = 'knowledge';
  return plan;
}

function scope(plan, context) {
  let to = plan.to || context.selectedTo;
  let from = plan.from || context.selectedFrom;
  if (plan.all || plan.analysis === 'calendar' && !plan.from && !plan.days) from = context.from;
  if (plan.week) {
    const offset = (new Date(to).getUTCDay() + 6) % 7;
    from = addDays(to, -offset - (plan.week === 'previous' ? 7 : 0));
    if (plan.week === 'previous') to = addDays(from, 6);
  }
  if (plan.month) from = `${to.slice(0, 7)}-01`;
  if (plan.weeks) {
    if (plan.analysis === 'weekly') to = addDays(to, -new Date(to).getUTCDay());
    from = addDays(to, 1 - 7 * plan.weeks);
  }
  if (plan.days) from = addDays(to, 1 - plan.days);
  if (!isIsoDay(from) || !isIsoDay(to) || from > to || daysBetween(from, to) > 366) {
    throw new Error('Choose a valid date range of up to 367 days.');
  }
  return { ...plan, from, to, platform: plan.platform || (context.platform === 'ALL' ? null : context.platform) };
}

function periodsFor(plan) {
  if (plan.comparePeriods?.length >= 2) return plan.comparePeriods;
  const windows = [{ from: plan.from, to: plan.to }];
  if (plan.months) {
    for (let i = 1; i <= plan.months; i++) {
      const month = new Date(`${plan.from.slice(0, 7)}-01T00:00:00Z`);
      month.setUTCMonth(month.getUTCMonth() - i);
      const from = month.toISOString().slice(0, 10);
      month.setUTCMonth(month.getUTCMonth() + 1);
      const end = addDays(month.toISOString().slice(0, 10), -1);
      windows.push({ from, to: [end, addDays(from, daysBetween(plan.from, plan.to))].sort()[0] });
    }
  } else {
    windows.push({
      from: plan.baselineFrom || addDays(plan.from, -daysBetween(plan.from, plan.to) - 1),
      to: plan.baselineTo || addDays(plan.from, -1),
    });
  }
  return windows;
}

function bookingTrend(dataset, plan, journey) {
  const result = bookingAnalysis(dataset, { ...plan, analysis: 'standard', groupBy: 'day', chart: 'line' });
  if (!result.chart) return result;
  const { labels, datasets: [series] } = result.chart;
  if (plan.analysis === 'calendar') {
    result.title = 'Bookings calendar';
    result.chart.type = 'calendar';
  } else if (plan.analysis === 'spikes') {
    const spikes = detectSpikes(series.data);
    Object.assign(result.chart, spikeAnnotations(series.data, spikes), { type: 'bar' });
    const spikeDays = new Set(result.chart.highlight.map(i => labels[i]));
    result.title = 'Booking spikes and journey conversion';
    result.summary = spikes.enough
      ? `${spikeDays.size} of ${labels.length} days crossed the spike threshold.`
      : 'At least seven observed days are needed to identify spikes.';
    const points = journey.filter(row => labels.includes(row.day) && (!plan.platform || row.platform === plan.platform));
    result.table = { columns: ['Days', 'Calendar days', series.label, 'Journey conversion (%)', 'Spike dates (IST)'], rows: [true, false].map(isSpike => {
      const indices = labels.flatMap((day, i) => spikeDays.has(day) === isSpike ? [i] : []);
      const funnel = points.filter(row => spikeDays.has(row.day) === isSpike);
      const rate = ratio(funnel.reduce((sum, row) => sum + row.counts.at(-1), 0), funnel.reduce((sum, row) => sum + row.counts[0], 0));
      return [isSpike ? 'Spike days' : 'Other days', indices.length, indices.reduce((sum, i) => sum + series.data[i], 0), rate, isSpike ? [...spikeDays].join(', ') : null];
    }) };
  } else {
    const weeks = labels.flatMap((day, i) => new Date(day).getUTCDay() === 1 && labels[i + 6] === addDays(day, 6)
      ? [[day, series.data.slice(i, i + 7).reduce((sum, value) => sum + value, 0)]] : []);
    result.title = 'Bookings by week';
    result.summary = `${weeks.length} complete Monday–Sunday weeks in the selected booking window.`;
    result.chart = { type: 'bar', labels: weeks.map(([day]) => day), datasets: [{ ...series, data: weeks.map(([, count]) => count) }] };
    result.table = { columns: ['Week starting (IST)', series.label, 'Change vs prior week (%)'], rows: weeks.map(([day, count], i) => [day, count, i && weeks[i - 1][1] ? (count / weeks[i - 1][1] - 1) * 100 : null]) };
  }
  return result;
}

function compare(dataset, journey, plan) {
  const periods = periodsFor(plan);
  const event = plan.source === 'events';
  const unit = event ? 'Booking conversion (%)' : plan.metric === 'amount' ? 'Amount converted (INR)' : 'Loans booked';
  const views = periods.map(period => {
    const { from, to } = period;
    if (event) {
      const result = journeyAnalysis(journey, { ...plan, ...period, analysis: 'standard', dimension: 'none' });
      const complete = from >= dataset.meta.firstDate && to <= dataset.meta.lastDate;
      return { ...result, value: complete ? result.metrics[2]?.value ?? null : null, source: { ...result.provenance[0], coverage: complete ? result.provenance[0].coverage : 'partial' } };
    }
    const result = bookingAnalysis(dataset, { ...plan, ...period, analysis: 'standard', groupBy: 'day' });
    return { ...result, value: result.provenance[0].coverage === 'complete' ? result.metrics[plan.metric === 'amount' ? 1 : 0]?.value ?? null : null, source: result.provenance[0] };
  });
  const columns = periods.map(({ from, to }) => `${from} – ${to}`);
  const values = views.map(view => view.value);
  const labels = event ? views.find(view => view.chart?.labels?.length)?.chart.labels || [] : Array.from({ length: Math.max(...periods.map(w => daysBetween(w.from, w.to) + 1)) }, (_, i) => `Day ${i + 1}`);
  const datasets = views.map((view, i) => ({
    label: columns[i],
    data: labels.map((_, j) => {
      if (view.value === null) return null;
      const n = view.chart?.datasets[0].data[j];
      return event && n != null ? ratio(n, view.chart.datasets[0].data[0]) : n ?? null;
    }),
  }));
  return {
    ...views[0], title: event ? 'Journey conversion comparison' : 'Booking period comparison',
    summary: values.every(value => value != null) ? `Comparing ${values.length} periods. ${event ? 'Each journey step is shown as a share of starts.' : 'The daily series align by day within each period.'}` : 'Some periods extend outside the available dataset.',
    metrics: columns.map((label, i) => ({ label, value: values[i], format: event ? 'percent' : plan.metric === 'amount' ? 'currency' : 'number' })),
    chart: labels.length && values.some(value => value !== null) ? { type: event ? 'bar' : 'line', labels, datasets, yLabel: event ? 'Attempts reaching step (%)' : unit, overlay: true } : null,
    table: { columns: ['Period (IST)', unit, event ? 'Change vs this period (pp)' : 'Change vs this period (%)'], rows: columns.map((label, i) => [label, values[i], i && values[0] != null && values[i] != null ? event ? values[0] - values[i] : ratio(values[0] - values[i], values[i]) : null]) },
    notes: ['Each period uses its own denominator. Partial windows are marked and excluded from comparisons.'],
    provenance: views.map(view => view.source),
  };
}

function execute(dataset, journey, plan) {
  if (plan.source === 'events' && !journey.length) {
    return {
      title: 'Journey data unavailable', summary: 'The uploaded file contains bookings. Open the synthetic dataset to explore eligibility, attempts and drop-offs.',
      metrics: [], notes: [], suggestions: ['Show bookings by platform'],
    };
  }
  if (plan.source === 'knowledge') {
    return { title: 'Available EMI analyses', summary: 'Ask about bookings, loan amounts, interest, fees, repeat borrowers or the EMI journey. Use the analysis library to see example questions.', metrics: [], notes: [], suggestions: ['Show the EMI journey funnel', 'Show booking amount statistics'] };
  }
  if (plan.analysis === 'compare' || plan.comparePeriods?.length >= 2) return compare(dataset, journey, plan);
  if (plan.source === 'events' && plan.dimension === 'tenure') {
    const result = bookingAnalysis(dataset, { ...base, from: plan.from, to: plan.to, platform: plan.platform, groupBy: 'tenure' });
    return { ...result, title: 'Tenure of booked loans' };
  }
  if (plan.source === 'events') return journeyAnalysis(journey, plan);
  if (plan.analysis === 'patterns') {
    const scoped = plan.platform ? { ...dataset, rows: dataset.rows.filter(row => row.os === plan.platform) } : dataset;
    return patternBookings(scoped, { ...plan, platform: null });
  }
  if (['calendar', 'spikes', 'weekly'].includes(plan.analysis)) return bookingTrend(dataset, plan, journey);
  return bookingAnalysis(dataset, plan);
}

const endpoint = new URL('api/emi-assistant/', documentBase());
function documentBase() { return typeof document === 'undefined' ? 'http://localhost/' : document.baseURI; }

export async function getPlannerStatus() {
  try {
    const res = await fetch(new URL('status', endpoint), { signal: AbortSignal.timeout(30000) });
    if (!res.ok || !res.headers.get('Content-Type')?.includes('application/json')) return { providers: [] };
    return res.json();
  } catch {
    return { providers: [] };
  }
}

async function aiPlan(input, context, signal) {
  const res = await fetch(new URL('plan', endpoint), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, context }), signal,
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || 'The AI planner is unavailable.');
  return body;
}

export async function analyze(dataset, journey, filters, input, signal) {
  const context = {
    todayIST: istToday(), from: dataset.meta.firstDate, to: dataset.meta.lastDate,
    selectedFrom: filters.startDate || dataset.meta.firstDate,
    selectedTo: filters.endDate || dataset.meta.lastDate,
    platform: filters.platform, journeyAvailable: Boolean(journey.length),
  };
  const { prompt, preset, provider, history = [] } = input;
  const previous = history.findLast(message => message.role === 'assistant');
  const requested = preset ? PRESETS[preset] : provider ? await aiPlan(input, context, signal)
    : quickPlan(prompt, previous ? JSON.parse(previous.content) : null);
  signal?.throwIfAborted();
  const plan = scope({ ...base, ...requested, prompt }, context);
  const result = execute(dataset, journey, plan);
  if (result.provenance) {
    result.provenance = result.provenance.map(source => ({
      ...source,
      source: source.source.replace('Dashboard booking dataset', dataset.meta.source),
    }));
  }
  result.insights = analysisInsights(result, plan);
  const views = [result];
  for (const view of plan.views || []) views.push(execute(dataset, journey, { ...plan, ...view, views: [], comparePeriods: [], platform: view.platform || plan.platform }));
  views.push(...(result.extraViews || []).slice(0, 3));
  const selection = { ...plan };
  for (const key of ['ui', 'explanation', 'summary', 'title', 'prompt']) delete selection[key];
  const answer = { ...result, views, plan: selection, provider: preset ? 'quick-analysis' : provider || 'dashboard' };
  const layout = plan.ui;
  const safeLayout = /\b(?:hdfc|zeta|payzapp|semi)\b|smart emi/i.test(layout) ? DEFAULT_UI : layout;
  answer.ui = composeUI(safeLayout, answer);
  return answer;
}
