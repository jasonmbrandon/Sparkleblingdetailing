// Fallback alert to Joe when a booking or lead did not fully succeed.
// Uses Resend when RESEND_API_KEY is set. Never logs the API key.
const OWNER = process.env.SB_OWNER_EMAIL || 'sparkleandblingautodetail@gmail.com';
const FROM = process.env.SB_ALERT_FROM || 'Sparkle & Bling <bookings@sparkleblingdetailing.com>';

const hits = new Map();
function rateLimit(ip, max, windowMs) {
  const now = Date.now();
  const row = hits.get(ip) || [];
  const recent = row.filter(t => now - t < windowMs);
  if (recent.length >= max) { hits.set(ip, recent); return false; }
  recent.push(now);
  hits.set(ip, recent);
  return true;
}

function clip(v, n) { return String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').slice(0, n); }

async function alertOwner(payload) {
  const subject = clip(payload.subject || 'Website booking needs attention', 140);
  const lines = [
    payload.reason || 'A website booking or request did not finish cleanly.',
    '',
    'Name: ' + clip(payload.name, 80),
    'Phone: ' + clip(payload.phone, 30),
    'Email: ' + clip(payload.email, 120),
    'When: ' + clip(payload.when, 80),
    'Where: ' + clip(payload.address, 160) + (payload.city ? ', ' + clip(payload.city, 60) : ''),
    'Service: ' + clip(payload.service, 80),
    'Vehicle: ' + clip(payload.vehicle, 80),
    'Source: ' + clip(payload.source, 80),
    payload.detail ? 'Detail: ' + clip(payload.detail, 400) : ''
  ].filter(Boolean);
  const text = lines.join('\n');
  console.error('owner alert:', subject, clip(payload.phone, 30), clip(payload.reason, 180));

  if (!process.env.RESEND_API_KEY) {
    return { ok: false, error: 'RESEND_API_KEY is not set' };
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [OWNER], subject, text })
  });
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    console.error('owner alert email failed', r.status, body.slice(0, 180));
    return { ok: false, error: 'email_failed' };
  }
  return { ok: true };
}

module.exports = { alertOwner, rateLimit, OWNER };
