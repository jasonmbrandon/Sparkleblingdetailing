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
