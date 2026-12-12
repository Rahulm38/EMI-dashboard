// Model-composed layouts render only app-owned components; numbers always come from the deterministic tool result.
import { defineComponent, createLibrary, createParser } from '@openuidev/lang-core';
import { z } from 'zod/v4';

const component = (name, props, description) => defineComponent({ name, props, description, component: null });
const index = z.number().int().min(0).max(4).default(0);
const styles = ['auto', 'bar', 'line', 'area', 'stacked', 'doughnut', 'scatter', 'heatmap', 'boxplot', 'funnel', 'calendar', 'histogram', 'matrix'];
const definitions = [
  component('Stack', z.object({ children: z.array(z.any()).max(30) }), 'Vertical layout of components.'),
  component('Grid', z.object({ children: z.array(z.any()).max(12), columns: z.number().int().min(1).max(3).default(2) }), 'Responsive columns. Put related analysis panels side by side.'),
  component('Tabs', z.object({ children: z.array(z.any()).max(6), labels: z.array(z.string().max(60)).max(6) }), 'Interactive tabs; each child is a tab panel, labels match child count.'),
  component('Heading', z.object({ text: z.string().min(1).max(160) }), 'Short descriptive heading. Never claim an uncomputed number or finding.'),
  component('Summary', z.object({ view: index }), 'Verified tool summary for view index, 0 is primary.'),
  component('Metrics', z.object({ view: index }), 'Metric cards calculated by the tool for a view.'),
  component('Chart', z.object({ view: index, style: z.enum(styles).default('auto') }), 'Interactive chart from tool data. auto uses the appropriate computed chart type; an unsupported style silently falls back to auto. Do not use a doughnut for ordered funnel or time series.'),
  component('DataTable', z.object({ view: index }), 'Exact underlying values in an inspectable, downloadable table.'),
  component('Notes', z.object({ view: index }), 'Source coverage, definitions, calculation methods and limitations.'),
  component('FollowUps', z.object({ view: index }), 'Suggested next questions that continue this conversation.'),
  component('Divider', z.object({})),
];
const specs = Object.fromEntries(definitions.map(d => [d.name, d]));
const library = createLibrary({ root: 'Stack', components: definitions });
const parser = createParser(library.toJSONSchema(), 'Stack');
export const DEFAULT_UI = 'root = Stack([Summary(0), Metrics(0), Chart(0, "auto"), DataTable(0), Notes(0), FollowUps(0)])';
export function getUIInstructions() {
  return `Return the required outer JSON plan. ONLY the ui string inside that JSON uses OpenUI Lang. Compose the answer interface in that string. You choose the arrangement and components, not a fixed template. ${library.prompt({ toolCalls: false, bindings: false, builtinFunctions: false }).replace(/^[\s\S]*?(?=## Syntax Rules)/, '').replace(/## Final Verification[\s\S]*$/, '')}
Data is supplied by the app after calculation. Components accept a view index, never model-generated numerical data. 0 is primary, 1+ are additional requested views. For EVERY view index, include Summary(index) and Notes(index), and at least one of Chart(index), DataTable(index), or Metrics(index). All requested views must appear; a secondary view must never be silently hidden. Each view may be inside a tab or grid. Headings are descriptive labels only: no digits, percentages or currency, and no claims about results. Use Tabs for multiple analytical lenses, Grid for comparisons, and DataTable for exact values. Do not include charts for knowledge or unsupported questions. Limit to 35 components and 6 levels of nesting. No Query, Mutation, functions, actions, variables, arbitrary HTML, links, or code. Example: root = Stack([Summary(0), Metrics(0), Tabs([Chart(0, "auto"), DataTable(0)], ["Visualization", "Data"]), Notes(0), FollowUps(0)])`;
}
export function parseUI(source, viewCount = 1) {
  if (typeof source !== 'string' || source.length > 10000 || !source.trim()) throw new Error('Invalid interface source.');
  if (/(?:Query|Mutation|Action)\s*\(|[@$`]/.test(source)) throw new Error('Executable interface expressions are not supported.');
  if (!Number.isInteger(viewCount) || viewCount < 1 || viewCount > 5) throw new Error('Invalid view count.');
  const parsed = parser.parse(source);
  if (!parsed.root || parsed.meta.incomplete || parsed.meta.errors?.length || parsed.meta.unresolved?.length || parsed.queryStatements?.length || parsed.mutationStatements?.length) throw new Error('The generated interface could not be validated.');
  let count = 0;
  const seen = new Set();
  const components = new Set();
  function visit(node, depth) {
    if (++count > 35 || depth > 6 || !node || seen.has(node) || node.partial || node.type !== 'element' || !Object.hasOwn(specs, node.typeName)) throw new Error('Invalid or overly complex interface.');
    seen.add(node);
    const type = node.typeName;
    const checked = specs[type].props.safeParse(node.props);
    if (!checked.success) throw new Error('Invalid interface properties.');
    const props = checked.data;
    if (type === 'Heading' && /[0-9₹$%]/.test(props.text)) throw new Error('Headings cannot contain model-supplied numeric claims.');
    if (props.view !== undefined && props.view >= viewCount) throw new Error('Interface refers to a missing analysis view.');
    const children = props.children?.map(child => visit(child, depth + 1)) || [];
    if (type === 'Tabs' && (props.labels.length !== children.length || !children.length)) throw new Error('Invalid tabs.');
    components.add(`${type}:${props.view ?? ''}`);
    const safeProps = { ...props };
    delete safeProps.children;
    seen.delete(node);
    return { type, props: safeProps, children };
  }
  const root = visit(parsed.root, 0);
  if (root.type !== 'Stack') throw new Error('An answer requires a Stack root.');
  for (let view = 0; view < viewCount; view++) {
    if (!components.has(`Summary:${view}`) || !components.has(`Notes:${view}`)) throw new Error('Every analysis view must include its summary and measurement notes.');
  }
  return root;
}
function defaultUIFor(result) {
  const views = result.views?.length ? result.views : [result];
  if (views.length === 1) return DEFAULT_UI;
  const panels = views.map((view, i) => `Stack([Summary(${i}), Metrics(${i}), Chart(${i}, "auto"), DataTable(${i}), Notes(${i})])`);
  const labels = views.map((view, i) => String(view.title || `Analysis ${i + 1}`).slice(0, 60));
  return `root = Stack([Tabs([${panels.join(',')}], ${JSON.stringify(labels)}), FollowUps(0)])`;
}
function requireDataViews(root, result) {
  const shown = new Set();
  const visit = node => {
    if (['Metrics', 'Chart', 'DataTable'].includes(node.type)) shown.add(node.props.view);
    node.children.forEach(visit);
  };
  visit(root);
  const views = result.views?.length ? result.views : [result];
  views.forEach((view, i) => {
    if ((view.metrics?.length || view.chart || view.table?.rows?.length) && !shown.has(i)) throw new Error('A computed analysis has no visible data component.');
  });
}
// Companion views (result.companion, always after the requested views) are never model-composed: the model's layout, or the
// default one, covers the requested views only, and an app-owned Related node stacks the companions after it (before the
// trailing follow-ups). Related is deliberately not in the OpenUI library, so a model cannot emit it.
export function composeUI(source, result) {
  const all = result.views?.length ? result.views : [result];
  const main = all.filter(view => !view.companion);
  const related = main.length && all.slice(0, main.length).every(view => !view.companion) ? all.map((view, i) => (view.companion ? i : -1)).filter(i => i >= 0) : [];
  const shown = related.length ? { ...result, views: main } : result, count = shown.views?.length || 1;
  let ui;
  try {
    const root = parseUI(source, count);
    requireDataViews(root, shown);
    ui = { engine: 'OpenUI', root, fallback: false };
  } catch {
    ui = { engine: 'OpenUI', root: parseUI(defaultUIFor(shown), count), fallback: true };
  }
  if (related.length) {
    const node = { type: 'Related', props: { views: related, label: all[related[0]].group || 'Related' }, children: [] }, last = ui.root.children.at(-1);
    if (last?.type === 'FollowUps') ui.root.children.splice(-1, 0, node); else ui.root.children.push(node);
  }
  return ui;
}
