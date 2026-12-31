// Single n8n base for the website and the Henderson-area quote pages.
// Change this host here if the n8n service moves. Do not put keys in this file.
(function () {
  var base = String(window.N8N_BASE_URL || 'https://n8n-production-ddb8295a.up.railway.app').replace(/\/$/, '');
  window.N8N_BASE_URL = base;
  window.n8nWebhook = function (name) {
    return base + '/webhook/' + String(name || '').replace(/^\//, '');
  };
})();
