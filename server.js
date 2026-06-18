const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { exec } = require('child_process');

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, 'public');
const REPORT_DIR = path.join(__dirname, 'playwright-report');
const audiences = {
  'trial-users': { label: 'Trial users', count: 1840, allowedChannels: ['Email', 'SMS', 'Push'] },
  'dormant-users': { label: 'Dormant users', count: 1240, allowedChannels: ['Email', 'SMS'] },
  'premium-users': { label: 'Premium customers', count: 620, allowedChannels: ['Email', 'Push'] },
  'all-users': { label: 'All opted-in users', count: 4100, allowedChannels: ['Email', 'SMS', 'Push'] }
};
const validChannels = ['Email', 'SMS', 'Push'];
const validSendModes = ['now', 'scheduled'];
const seedCampaigns = [
  { id: 'cmp-1001', name: 'Dormant Buyer SMS Winback', channel: 'SMS', audienceSegment: 'dormant-users', status: 'Draft', sendMode: 'now', scheduledAt: '', message: 'We saved a limited-time offer for you.', estimatedAudience: 1240, delivery: { accepted: 0, delivered: 0, failed: 0 }, createdAt: '2026-06-01T09:30:00Z' },
  { id: 'cmp-1002', name: 'Trial Upgrade Email', channel: 'Email', audienceSegment: 'trial-users', status: 'Scheduled', sendMode: 'scheduled', scheduledAt: '2026-07-15T10:30', message: 'Your trial ends soon. Upgrade today.', estimatedAudience: 1840, delivery: { accepted: 0, delivered: 0, failed: 0 }, createdAt: '2026-06-02T11:00:00Z' },
  { id: 'cmp-1003', name: 'Premium Push Onboarding', channel: 'Push', audienceSegment: 'premium-users', status: 'Sent', sendMode: 'now', scheduledAt: '', message: 'Welcome to Premium. Here are your next best steps.', estimatedAudience: 620, delivery: { accepted: 620, delivered: 620, failed: 0 }, createdAt: '2026-06-03T15:45:00Z' }
];
let campaigns;
let controls;
let nextCampaignNumber;
let lastExecutionTime = null;
resetState({});

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function resetState(options = {}) {
  campaigns = clone(seedCampaigns);
  controls = {
    audienceEstimateBug: Boolean(options.audienceEstimateBug),
    pastScheduleBug: Boolean(options.pastScheduleBug),
    launchFailures: options.launchFailures && typeof options.launchFailures === 'object' ? { ...options.launchFailures } : {}
  };
  nextCampaignNumber = 1004;
}
function summaryFor(rows) {
  return {
    total: rows.length,
    draft: rows.filter((c) => c.status === 'Draft').length,
    scheduled: rows.filter((c) => c.status === 'Scheduled').length,
    queued: rows.filter((c) => c.status === 'Queued').length,
    sent: rows.filter((c) => c.status === 'Sent').length,
    failed: rows.filter((c) => c.status === 'Failed').length
  };
}
function sendJson(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(json), 'Cache-Control': 'no-store' });
  res.end(json);
}
function errorResponse(status, message, details = []) {
  const codes = { 400: 'CMP-4001', 401: 'CMP-4010', 404: 'CMP-4040', 500: 'CMP-5000' };
  return { code: codes[status] || 'CMP-5000', message, details, traceId: `trace-${Math.random().toString(16).slice(2, 10)}`, timestamp: new Date().toISOString() };
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; if (raw.length > 1_000_000) reject(new Error('Request body too large')); });
    req.on('end', () => { if (!raw) return resolve({}); try { resolve(JSON.parse(raw)); } catch { reject(new Error('Request body must be valid JSON')); } });
    req.on('error', reject);
  });
}
function validateCampaignInput(input) {
  const details = [];
  const namePattern = /^[A-Za-z0-9][A-Za-z0-9 ._-]{1,78}[A-Za-z0-9.]$/;
  const message = typeof input.message === 'string' ? input.message : '';
  const scheduledAt = typeof input.scheduledAt === 'string' ? input.scheduledAt : '';
  if (typeof input.name !== 'string' || input.name.length < 3 || input.name.length > 80 || !namePattern.test(input.name)) details.push({ field: 'name', issue: 'must be 3-80 characters and start/end with a letter, number, or period' });
  if (!validChannels.includes(input.channel)) details.push({ field: 'channel', issue: 'must be one of Email, SMS, or Push' });
  if (!audiences[input.audienceSegment]) details.push({ field: 'audienceSegment', issue: 'must be a known audience segment' });
  if (!validSendModes.includes(input.sendMode)) details.push({ field: 'sendMode', issue: 'must be now or scheduled' });
  if (message.length < 10 || message.length > 240) details.push({ field: 'message', issue: 'must be between 10 and 240 characters' });
  if (input.channel && input.audienceSegment && audiences[input.audienceSegment] && !audiences[input.audienceSegment].allowedChannels.includes(input.channel)) details.push({ field: 'channel', issue: 'is not allowed for the selected audience segment' });
  if (input.sendMode === 'scheduled') {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduledAt)) details.push({ field: 'scheduledAt', issue: 'must be a valid local future date and time' });
    else if (!controls.pastScheduleBug && new Date(scheduledAt).getTime() <= Date.now()) details.push({ field: 'scheduledAt', issue: 'must be in the future' });
  }
  if (input.sendMode === 'now' && scheduledAt !== '') details.push({ field: 'scheduledAt', issue: 'must be empty when send mode is now' });
  return details;
}
function listCampaigns(searchParams) {
  let rows = campaigns.slice();
  const status = searchParams.get('status');
  const channel = searchParams.get('channel');
  const search = searchParams.get('search') || '';
  const limit = Number(searchParams.get('limit') || 20);
  const offset = Number(searchParams.get('offset') || 0);
  if (status) rows = rows.filter((c) => c.status === status);
  if (channel) rows = rows.filter((c) => c.channel === channel);
  if (search) rows = rows.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  return { data: rows.slice(offset, offset + limit), meta: { total: rows.length, limit, offset }, summary: summaryFor(campaigns) };
}
function serveStatic(req, res, pathname) {
  const requested = pathname === '/' ? '/index.html' : pathname === '/qa' ? '/qa.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR)) return sendJson(res, 404, errorResponse(404, 'Not found.'));
  const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8' };
  fs.readFile(filePath, (err, content) => {
    if (err) return sendJson(res, 404, errorResponse(404, 'Not found.'));
    res.writeHead(200, { 'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(content);
  });
}
function serveReport(req, res, pathname) {
  let requested = pathname.substring(7);
  if (requested === '' || requested === '/') requested = '/index.html';
  else if (!requested.startsWith('/')) requested = '/' + requested;
  const filePath = path.normalize(path.join(REPORT_DIR, requested));
  if (!filePath.startsWith(REPORT_DIR)) return sendJson(res, 404, errorResponse(404, 'Not found.'));
  const contentTypes = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.zip': 'application/zip' };
  fs.readFile(filePath, (err, content) => {
    if (err) return sendJson(res, 404, errorResponse(404, 'Not found.'));
    res.writeHead(200, { 'Content-Type': contentTypes[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(content);
  });
}
function runPlaywrightTests() {
  return new Promise((resolve) => {
    const startedAt = Date.now();
    exec('npx playwright test --reporter=json --workers=1', {
      cwd: __dirname,
      timeout: 120_000,
      maxBuffer: 10 * 1024 * 1024,
      env: { ...process.env, PWTEST_HTML_REPORT_OPEN: 'never' }
    }, (error, stdout, stderr) => {
      let report = null;
      try {
        report = JSON.parse(stdout);
      } catch {
        report = null;
      }
      const stats = report?.stats || {};
      resolve({
        ok: !error,
        exitCode: error?.code || 0,
        durationMs: Date.now() - startedAt,
        stats: {
          expected: stats.expected || 0,
          unexpected: stats.unexpected || 0,
          flaky: stats.flaky || 0,
          skipped: stats.skipped || 0
        },
        suites: report?.suites || [],
        stdout: report ? '' : stdout.slice(-4000),
        stderr: stderr.slice(-4000)
      });
    });
  });
}
async function handleApi(req, res, url) {
  if (url.searchParams.get('forceUnauthorized') === 'true') return sendJson(res, 401, errorResponse(401, 'Authentication failed.'));
  if (req.method === 'GET' && url.pathname === '/api/qa/scenarios') {
    return sendJson(res, 200, {
      lastExecutionTime,
      scenarios: [
        { area: 'UI', name: 'Create scheduled campaign', coverage: 'Validates form flow, estimate display, create network call, and persisted API state.' },
        { area: 'UI + API', name: 'Input validation', coverage: 'Checks visible validation and backend field-level errors.' },
        { area: 'UI + API', name: 'Audience estimate', coverage: 'Compares UI estimate with /api/audiences/estimate response.' },
        { area: 'UI + API', name: 'Launch campaign', coverage: 'Verifies Draft to Queued transition, delivery accepted count, filters, and API state.' },
        { area: 'API', name: 'Reset and seeded data', coverage: 'Confirms repeatable setup from known campaigns.' },
        { area: 'API', name: 'Provider failure control', coverage: 'Exercises launchFailures test-control behavior.' }
      ]
    });
  }
  if (req.method === 'POST' && url.pathname === '/api/qa/run-tests') {
    const result = await runPlaywrightTests();
    lastExecutionTime = new Date().toISOString();
    return sendJson(res, result.ok ? 200 : 500, { ...result, lastExecutionTime });
  }
  if (req.method === 'GET' && url.pathname === '/api/health') return sendJson(res, 200, { status: 'ok', service: 'campaign-management' });
  if (req.method === 'GET' && url.pathname === '/api/campaigns') return sendJson(res, 200, listCampaigns(url.searchParams));
  if (req.method === 'POST' && url.pathname === '/api/campaigns') {
    const input = await readBody(req);
    const details = validateCampaignInput(input);
    if (details.length) return sendJson(res, 400, errorResponse(400, 'Campaign request failed validation.', details));
    const campaign = { id: `cmp-${nextCampaignNumber++}`, name: input.name, channel: input.channel, audienceSegment: input.audienceSegment, status: input.sendMode === 'scheduled' ? 'Scheduled' : 'Draft', sendMode: input.sendMode, scheduledAt: input.sendMode === 'scheduled' ? input.scheduledAt : '', message: input.message, estimatedAudience: audiences[input.audienceSegment].count, delivery: { accepted: 0, delivered: 0, failed: 0 }, createdAt: new Date().toISOString() };
    campaigns.unshift(campaign);
    return sendJson(res, 201, campaign);
  }
  const campaignMatch = url.pathname.match(/^\/api\/campaigns\/(cmp-\d{4})(\/launch)?$/);
  if (campaignMatch) {
    const campaign = campaigns.find((item) => item.id === campaignMatch[1]);
    if (!campaign) return sendJson(res, 404, errorResponse(404, 'Campaign not found.'));
    if (req.method === 'GET' && !campaignMatch[2]) return sendJson(res, 200, campaign);
    if (req.method === 'POST' && campaignMatch[2] === '/launch') {
      if (controls.launchFailures[campaign.id]) return sendJson(res, 500, errorResponse(500, `Launch provider failed: ${controls.launchFailures[campaign.id]}.`));
      if (['Sent', 'Queued', 'Failed'].includes(campaign.status)) return sendJson(res, 400, errorResponse(400, 'Campaign is not launchable in its current state.', [{ field: 'status', issue: `${campaign.status} campaigns cannot be launched` }]));
      campaign.status = 'Queued';
      campaign.delivery = { accepted: campaign.estimatedAudience, delivered: 0, failed: 0 };
      return sendJson(res, 200, campaign);
    }
  }
  if (req.method === 'POST' && url.pathname === '/api/audiences/estimate') {
    const input = await readBody(req);
    const details = [];
    if (!audiences[input.audienceSegment]) details.push({ field: 'audienceSegment', issue: 'must be a known audience segment' });
    if (!validChannels.includes(input.channel)) details.push({ field: 'channel', issue: 'must be one of Email, SMS, or Push' });
    if (!details.length && !audiences[input.audienceSegment].allowedChannels.includes(input.channel)) details.push({ field: 'channel', issue: 'is not allowed for the selected audience segment' });
    if (details.length) return sendJson(res, 400, errorResponse(400, 'Audience estimate request failed validation.', details));
    const baseCount = audiences[input.audienceSegment].count;
    return sendJson(res, 200, { audienceSegment: input.audienceSegment, channel: input.channel, estimatedAudience: controls.audienceEstimateBug ? baseCount + 99 : baseCount, allowedChannels: audiences[input.audienceSegment].allowedChannels });
  }
  if (req.method === 'POST' && url.pathname === '/api/test-controls/reset') {
    const input = await readBody(req);
    resetState(input);
    return sendJson(res, 200, { campaigns, summary: summaryFor(campaigns), options: controls });
  }
  sendJson(res, 404, errorResponse(404, 'Not found.'));
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
    else if (url.pathname.startsWith('/report/') || url.pathname === '/report') serveReport(req, res, url.pathname);
    else serveStatic(req, res, url.pathname);
  } catch (error) {
    sendJson(res, 500, errorResponse(500, error.message || 'Unexpected server error.'));
  }
});
server.listen(PORT, () => console.log(`Campaign Management app running at http://localhost:${PORT}`));
