import { compactNumber } from './compact-number.js';
import { shortRange } from './date-format.js';
const finite = value => typeof value === 'number' && Number.isFinite(value);
const n = value => value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pct = value => value.toLocaleString('en-IN', { maximumFractionDigits: 1 });
const display = (value, currency) => `${currency ? '₹' : ''}${currency || Math.abs(value) >= 1000 ? compactNumber(value) : n(value)}`;
export function analysisInsights(result, plan) {
  if (result.provenance?.some(p => !['complete', 'reference'].includes(p.coverage))) return [];
  const insights = [];
  const metrics = Object.fromEntries((result.metrics || []).map(m => [m.label, m.value]));
  const rows = result.table?.rows || [];
  const stats = Object.fromEntries(rows.filter(row => typeof row[0] === 'string').map(row => [row[0], row[1]]));
  const currency = !plan.measure || ['amount', 'emi', 'income'].includes(plan.measure);
  if ((plan.intent === 'statistics' || ['distribution','boxplot'].includes(plan.analysis)) && finite(stats.Median)) {
    if (finite(stats.Mean)) insights.push(`The median is ${display(stats.Median,currency)}; the mean is ${display(stats.Mean,currency)}${stats.Mean > stats.Median ? ', with larger values pulling the average above the midpoint' : stats.Mean < stats.Median ? ', below the midpoint of the observations' : ''}.`);
    if (finite(stats['25th percentile']) && finite(stats['75th percentile'])) insights.push(`The middle half of observations lies between ${display(stats['25th percentile'],currency)} and ${display(stats['75th percentile'],currency)}.`);
    if (finite(stats['Outlier count (1.5 × IQR)']) && stats['Valid sample size'] > 0) insights.push(`${n(stats['Outlier count (1.5 × IQR)'])} observations (${pct(stats['Outlier count (1.5 × IQR)']/stats['Valid sample size']*100)}% of the valid sample) fall outside the Tukey fences. These are descriptive outlier flags.`);
  } else if (plan.analysis === 'compare') {
    // Only tables whose fourth column is a change column (funnel and daily comparison tables hold baseline counts there).
    const hasChange = /change|difference/i.test(String(result.table?.columns?.[3] ?? ''));
    if (hasChange) for (const row of rows) if (finite(row[3])) insights.push(`${row[0]} ${row[3] > 0 ? 'increased' : row[3] < 0 ? 'decreased' : 'did not change'} by ${display(Math.abs(row[3]),row[0] === 'Amount converted')}${finite(row[4]) ? ` (${pct(Math.abs(row[4]))}%)` : ''} against the preceding equal-length period.`);
  } else if (plan.analysis === 'correlation') {
    const pairs = rows.filter(row => row[0] !== row[1] && finite(row[3])).sort((a,b)=>Math.abs(b[3])-Math.abs(a[3]));
    if (pairs.length) { const pair=pairs[0];insights.push(`The strongest observed linear association is between ${pair[0].toLowerCase()} and ${pair[1].toLowerCase()}: r = ${n(pair[3])}, using ${n(pair[2])} valid pairs. This does not establish a causal relationship.`); }
  } else if (plan.analysis === 'scatter' && finite(metrics['Pearson r'])) {
    insights.push(`The selected measures have a Pearson correlation of ${n(metrics['Pearson r'])}, calculated across ${n(metrics['Pairwise sample'])} valid pairs. Overlapping points can hide repeated values.`);
  } else if (plan.analysis === 'heatmap') {
    const chart=result.chart, points=chart?.datasets?.[0]?.data?.filter(p=>finite(p.value)) || [];
    const best=points.reduce((best,p)=>!best || p.value>best.value ? p : best,null);
    if (best?.value > 0) insights.push(`The largest observed cell is ${chart.yLabels[best.y]} at ${chart.labels[best.x]} IST, with ${n(best.value)} booked loans. Calendar exposure differs by weekday; this is an observed total.`);
  } else if (plan.source === 'events' && !['segment', 'steptrend', 'compare', 'spikes', 'paths', 'timetoconvert'].includes(plan.analysis) && (!plan.dimension || plan.dimension === 'none') && (plan.intent === 'funnel' || plan.metric === 'conversion')) {
    const valid=rows.length>1 && rows.every((row,i)=>finite(row[1]) && (!i || row[1]<=rows[i-1][1]));
    if (valid) { const gaps=rows.slice(0,-1).map((row,i)=>({from:row[0],to:rows[i+1][0],count:row[1]-rows[i+1][1],base:row[1]})).sort((a,b)=>b.count-a.count);const gap=gaps[0];if(gap.base>0)insights.push(`The largest arithmetic step gap is ${gap.from} → ${gap.to}: ${n(gap.count)} ${result.provenance[0].grain} (${pct(gap.count/gap.base*100)}% of that step's base). The missing next step does not identify an exit reason.`); }
  } else if (plan.source === 'bookings' && result.chart?.labels?.length && ['standard','cumulative','weekday',undefined].includes(plan.analysis)) {
    const values=result.chart.datasets[0].data;
    if (plan.analysis!=='cumulative' && values.every(v=>v===null||finite(v))) {const pairs=values.map((value,i)=>({value,label:result.chart.labels[i]})).filter(p=>finite(p.value));const peak=pairs.reduce((best,p)=>!best || p.value>best.value ? p:best,null);if(peak)insights.push(`${shortRange(peak.label, peak.label) ?? peak.label} has the largest observed ${plan.metric==='amount'?'booked amount':'booking count'} in this view: ${display(peak.value,plan.metric==='amount')}.`);}
  }
  return insights;
}
