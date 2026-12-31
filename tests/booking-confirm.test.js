const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

function confirmed(data) {
  return !!(data && data.status === 'confirmed' && data.eventId);
}

test('a booking is confirmed only with a calendar event id', () => {
  assert.equal(confirmed({ status: 'confirmed' }), false);
  assert.equal(confirmed({ status: 'confirmed', eventId: '' }), false);
  assert.equal(confirmed({ ok: true, status: 'confirmed', eventId: 'evt_1' }), true);
  assert.equal(confirmed({ status: 'requested' }), false);
});

test('site and agent require eventId before showing a booking', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const agent = fs.readFileSync(path.join(__dirname, '..', 'api', 'agent.js'), 'utf8');
  assert.match(html, /status === 'confirmed' && r\.data\.eventId/);
  assert.match(html, /booking\.status === 'confirmed' && booking\.eventId/);
  assert.match(agent, /d\.status === 'confirmed' && d\.eventId/);
});

test('lead success is not assumed when the webhook fails', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /Request mode: owner confirms by text\. Do not say "sent" unless the lead API accepted it/);
  assert.match(html, /\/api\/owner-alert/);
});

test('corrected workflows notify Joe and write his calendar', () => {
  const engine = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'n8n', '1-booking-engine.json'), 'utf8'));
  const lead = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'n8n', '3-lead-intake.json'), 'utf8'));
  const chat = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'n8n', '2-chat-agent.json'), 'utf8'));
  const calendars = engine.nodes.filter(n => n.type === 'n8n-nodes-base.googleCalendar').map(n => n.parameters.calendar.value);
  assert.deepEqual(calendars, ['sparkleandblingautodetail@gmail.com', 'sparkleandblingautodetail@gmail.com']);
  const email = lead.nodes.find(n => n.name === 'Email Owner');
  assert.equal(email.disabled, false);
  assert.equal(email.parameters.sendTo, 'sparkleandblingautodetail@gmail.com');
  const memory = chat.nodes.find(n => n.name === 'Simple Memory');
  assert.equal(memory.parameters.sessionKey, "={{ $('Normalize').first().json.sessionId }}");
  for (const wf of [engine, lead, chat]) {
    for (const n of wf.nodes) assert.equal(n.credentials, undefined);
  }
});

test('the dead n8n host is gone and the new host is the default', () => {
  const root = path.join(__dirname, '..');
  const skip = new Set(['.git', 'node_modules']);
  const hits = [];
  function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
      if (skip.has(name)) continue;
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full);
      else if (/\.(html|js|md|json)$/.test(name)) {
        const text = fs.readFileSync(full, 'utf8');
        if (text.includes('n8n-production-' + '86e81')) hits.push(path.relative(root, full));
      }
    }
  }
  walk(root);
  assert.deepEqual(hits, []);
  const n8n = require('../api/_n8n');
  assert.equal(n8n.DEFAULT_HOST, 'https://n8n-production-ddb8295a.up.railway.app');
  assert.equal(n8n.webhookBase(), 'https://n8n-production-ddb8295a.up.railway.app/webhook');
  const browser = fs.readFileSync(path.join(root, 'assets', 'n8n-config.js'), 'utf8');
  assert.match(browser, /n8n-production-ddb8295a\.up\.railway\.app/);
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /n8nWebhook\('sparkle-book'\)/);
  assert.match(html, /\/assets\/n8n-config\.js/);
});

test('owner alert rejects missing contact details', async () => {
  const handler = require('../api/owner-alert');
  const res = {
    statusCode: 0,
    headers: {},
    setHeader(k, v) { this.headers[k] = v; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
    end() { return this; }
  };
  await handler({ method: 'POST', headers: { origin: 'https://sparkleblingdetailing.com' }, body: { name: '' } }, res);
  assert.equal(res.statusCode, 400);
});
