import assert from 'node:assert/strict';
import test from 'node:test';
import Papa from 'papaparse';
import { analyze } from '../src/emi/analysis.js';
import { prepareDataset } from '../src/emi/engine.js';
import { buildDemoJourney, journeyModel } from '../src/emi/journey.js';
import { processCsvData } from '../src/utils/dataProcessor.js';
import { generateDemoCsv } from '../src/utils/demoData.js';

const now = new Date('2025-02-14T12:00:00Z');
const csv = generateDemoCsv(now);
const raw = Papa.parse(csv, { header: true, skipEmptyLines: true }).data;
const dataset = prepareDataset(raw.map(row => ({
  ...row,
  auth_id: row.user_id,
  loan_number: row.plan_id,
  aan_number: row.card_id,
  consent_timestamp: row.timestamp,
})), 'Synthetic EMI bookings', now);
const journey = buildDemoJourney(dataset);
const filters = {
  startDate: dataset.meta.firstDate,
  endDate: dataset.meta.lastDate,
  platform: 'ALL',
};

test('the booking spike prompt returns the spike analysis and period comparison', async () => {
  const result = await analyze(dataset, journey, filters, {
    prompt: 'Which days had booking spikes this month, and how did the funnel do on the other days?',
  });
  assert.equal(result.plan.analysis, 'spikes');
  assert.equal(result.title, 'Booking spikes and journey conversion');
  assert.equal(result.chart.type, 'bar');
  assert.equal(result.table.columns.at(-1), 'Spike dates (IST)');
  assert.deepEqual(result.table.rows.map(row => row[0]), ['Spike days', 'Other days']);
  assert.equal(result.table.rows.reduce((sum, row) => sum + row[1], 0), result.chart.labels.length);
});

test('a weekly request counts the last eight complete Monday–Sunday weeks', async () => {
  const result = await analyze(dataset, journey, filters, {
    prompt: 'Show bookings week by week for the last 8 weeks',
  });
  assert.equal(result.table.rows.length, 8);
  assert.equal(result.table.rows.at(-1)[0], '2025-02-03');
  assert.equal(result.plan.to, '2025-02-09');
});

test('fee brackets include all bookings and retain zero fees, decimal boundaries and credits', async () => {
  const checks = [-20, 0, 149.99, 150, 299.99, 300, 499.99, 500, 749.99, 750, 999.99, 1000];
  const fixture = Papa.unparse(checks.map((value, i) => ({ ...raw[i], processing_fee: value })));
  const { metrics } = await processCsvData(fixture);
  assert.deepEqual(metrics.feeData.map(({ count }) => count), [1, 1, 1, 2, 2, 2, 2, 1]);
  assert.match(metrics.insights.fee, /bracket/);
  assert.doesNotMatch(metrics.insights.fee, /flat fee/);
  const generated = await processCsvData(csv);
  assert.ok(generated.metrics.feeData.length <= 8);
  assert.equal(generated.metrics.feeData.reduce((sum, row) => sum + row.count, 0), raw.length);
});

test('filtered booking and journey counts reconcile for both platforms', async () => {
  for (const platform of ['iOS', 'Android']) {
    const selection = { startDate: '2025-02-07', endDate: '2025-02-13', platform };
    const booked = dataset.rows.filter(row => row.os === platform && row.date >= selection.startDate && row.date <= selection.endDate).length;
    const funnel = journeyModel(journey, { from: selection.startDate, to: selection.endDate, platform });
    assert.equal(funnel.counts.at(-1), booked);
    assert.equal(funnel.rows.reduce((sum, row) => sum + row.lost, 0), funnel.counts[0] - booked);
    const result = await analyze(dataset, journey, selection, { prompt: 'Show the EMI journey funnel', preset: 'funnel' });
    assert.equal(result.metrics.find(metric => metric.label === 'Booked').value, booked);
  }
});
