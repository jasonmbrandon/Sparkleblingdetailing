// Public fallback: the website calls this only after a booking or lead request failed.
// It emails Joe. It does not create a booking and it never returns a confirmed status.
const { alertOwner, rateLimit } = require('./_alert');

const ALLOWED_ORIGINS = [/^https:\/\/(www\.)?sparkleblingdetailing\.com$/, /^https:\/\/[a-z0-9-]+\.vercel\.app$/, /^http:\/\/localhost(:\d+)?$/];

module.exports = async (req, res) => {
  const origin = req.headers.origin || '';
  if (ALLOWED_ORIGINS.some(re => re.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'POST only' });
  if (origin && !ALLOWED_ORIGINS.some(re => re.test(origin))) return res.status(403).json({ ok: false, error: 'Origin not allowed' });

  const ip = String(req.headers['x-forwarded-for'] || req.socket && req.socket.remoteAddress || 'unknown').split(',')[0].trim();
  if (!rateLimit(ip, 8, 10 * 60 * 1000)) return res.status(429).json({ ok: false, error: 'Too many alerts' });

  let body = req.body || {};
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  if (body.website) return res.status(200).json({ ok: true }); // honeypot

  const phone = String(body.phone || '').replace(/\D/g, '');
  const name = String(body.name || '').trim();
  if (!name || phone.length < 10) return res.status(400).json({ ok: false, error: 'name and phone required' });

  const result = await alertOwner({
    subject: 'Website booking or request failed',
    reason: String(body.reason || 'The website could not confirm this with the booking system.').slice(0, 240),
    name, phone: body.phone, email: body.email, when: body.when, address: body.address, city: body.city,
    service: body.service, vehicle: body.vehicle, source: body.source, detail: body.detail
  });
  if (!result.ok) return res.status(502).json({ ok: false, error: result.error });
  return res.status(200).json({ ok: true });
};
