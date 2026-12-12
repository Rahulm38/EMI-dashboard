import { generatePlan, getProviders, isValidModel, PROVIDER_IDS } from './assistant-provider.mjs';
import { isIsoDay } from '../src/emi/ist.js';

const localhost = new Set(['localhost', '127.0.0.1', '[::1]']);
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
let active = false;

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

export default function assistantPlugin() {
  function attach(server) {
    server.middlewares.use('/api/emi-assistant', async (req, res) => {
      try {
        const host = new URL(`http://${req.headers.host}`);
        if (!loopback.has(req.socket.remoteAddress) || !localhost.has(host.hostname) || req.headers['sec-fetch-site'] === 'cross-site') {
          return json(res, 403, { error: 'AI planning is available in the local dashboard session.' });
        }
        if (req.method === 'GET' && req.url === '/status') {
          const status = await getProviders();
          return json(res, 200, status);
        }
        if (req.method !== 'POST' || req.url !== '/plan') return json(res, 404, { error: 'Unknown assistant endpoint.' });
        if (!req.headers.origin || new URL(req.headers.origin).host !== host.host || !req.headers['content-type']?.startsWith('application/json')) {
          return json(res, 403, { error: 'Open Ask EMI from the local dashboard.' });
        }
        let input = '';
        for await (const chunk of req) {
          input += chunk;
          if (input.length > 30_000) return json(res, 413, { error: 'The question and conversation are too large.' });
        }
        let body;
        try { body = JSON.parse(input); } catch { return json(res, 400, { error: 'Invalid request body.' }); }
        const { prompt, provider, model = '', history = [], context = {} } = body || {};
        const dateKeys = ['todayIST', 'from', 'to', 'selectedFrom', 'selectedTo'];
        if (!PROVIDER_IDS.includes(provider) || !isValidModel(model) || !context || !dateKeys.every(key => isIsoDay(context[key]))) {
          return json(res, 400, { error: 'Invalid assistant, model or dataset window.' });
        }
        if (active) return json(res, 429, { error: 'An AI analysis is running. Wait for it to finish.' });
        const controller = new AbortController();
        res.once('close', () => controller.abort());
        active = true;
        try {
          const dates = Object.fromEntries(dateKeys.map(key => [key, context[key]]));
          const platform = ['Android', 'iOS'].includes(context.platform) ? context.platform : 'All platforms';
          const plan = await generatePlan({ provider, model, prompt, history, context: { ...dates, platform, journeyAvailable: context.journeyAvailable === true }, signal: controller.signal });
          if (!res.destroyed) json(res, 200, plan);
        } finally {
          active = false;
        }
      } catch (error) {
        if (!res.destroyed) json(res, error.status || 502, { error: error.status ? error.message : 'The local AI planner could not complete the request.', code: error.code });
      }
    });
  }
  return { name: 'emi-assistant-local', configureServer: attach, configurePreviewServer: attach };
}
