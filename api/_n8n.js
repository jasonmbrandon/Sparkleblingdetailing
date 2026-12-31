// Single n8n base for the Vercel API.
// N8N_BASE_URL is the host, with or without a trailing /webhook.
// SB_N8N_BASE is accepted as the older name for the same value.
const DEFAULT_HOST = 'https://n8n-production-ddb8295a.up.railway.app';

function webhookBase() {
  const raw = process.env.N8N_BASE_URL || process.env.SB_N8N_BASE || DEFAULT_HOST;
  const base = String(raw).trim().replace(/\/$/, '');
  return /\/webhook$/i.test(base) ? base : base + '/webhook';
}

module.exports = { DEFAULT_HOST, webhookBase };
