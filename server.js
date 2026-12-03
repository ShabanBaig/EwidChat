'use strict';
/* EwidChat server. No npm packages needed. Stores nothing and never logs document text or questions. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Core = require('./lib/core.js');
const { loadEnv, hints, cleanSecret } = require('./lib/env.js');
const { loadProvider, ask } = require('./lib/providers.js');

const LIMITS = { body: 8 * 1024 * 1024, docs: 20, pages: 2000, text: 5 * 1024 * 1024, question: 2000, concurrent: 4 };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.pdf': 'application/pdf', '.wasm': 'application/wasm' };
const SECURITY = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY'
};

// Only files found here at startup can be served, so a request path never touches the disk.
function listFiles() {
  const files = new Map(), root = path.join(__dirname, 'public');
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.isFile()) files.set('/' + path.relative(root, full).split(path.sep).join('/'), full);
    }
  })(root);
  files.set('/', files.get('/index.html'));
  files.set('/core.js', path.join(__dirname, 'lib', 'core.js'));
  return files;
}

function loadConfig(env) {
  const num = (v, d) => { if (v === undefined || String(v).trim() === '') return d; const n = Number(v); if (!Number.isInteger(n) || n < 0) throw new Error('Limits and ports must be whole numbers, got "' + v + '".'); return n; };
  const cfg = {
    provider: loadProvider(env),
    host: (env.HOST || '').trim() || '127.0.0.1',
    port: num(env.PORT, 3000),
    password: cleanSecret(env.APP_PASSWORD),
    fullReadBytes: Math.min(600, Math.max(20, num(env.FULL_READ_KB, 300))) * 1000,
    perMinute: num(env.RATE_LIMIT_PER_MINUTE, 10),
    perDay: num(env.DAILY_LIMIT, 200),
    trustProxy: env.TRUST_PROXY === 'true',
    // The owner can switch voice off, for example for private documents.
    voice: String(env.VOICE || '').trim().toLowerCase() !== 'false'
  };
  const loopback = ['127.0.0.1', 'localhost', '::1'].includes(cfg.host);
  cfg.localOnly = !cfg.password;
  if (!cfg.password) {
    if (env.ALLOW_NO_PASSWORD !== 'true') throw new Error('Set APP_PASSWORD in .env. Without it, anyone who reaches the server can spend your API credit.\n(For private use on your own computer only, you can set ALLOW_NO_PASSWORD=true instead.)');
    if (!loopback) throw new Error('ALLOW_NO_PASSWORD only works with HOST=127.0.0.1. Set APP_PASSWORD for a hosted server.');
  } else if (cfg.password.length < 12) throw new Error('APP_PASSWORD must be at least 12 characters.');
  return cfg;
}

/* Rebuilds the request from known fields only. Returns null if anything is off. */
function validate(b) {
  const str = (v, max) => typeof v === 'string' && v.length <= max;
  if (!b || !str(b.question, LIMITS.question) || !b.question.trim()) return null;
  if (!Array.isArray(b.docs) || !b.docs.length || b.docs.length > LIMITS.docs) return null;
  let pages = 0, size = 0;
  const docs = [];
  for (const d of b.docs) {
    if (!d || !Number.isInteger(d.id) || !str(d.name, 300) || !Array.isArray(d.pages)) return null;
    const out = { id: d.id, name: d.name, pages: [] };
    for (const p of d.pages) {
      if (!p || !Number.isInteger(p.n) || p.n < 1 || typeof p.text !== 'string') return null;
      pages++; size += p.text.length;
      if (pages > LIMITS.pages || size > LIMITS.text) return null;
      out.pages.push({ n: p.n, text: p.text });
    }
    docs.push(out);
  }
  const history = (Array.isArray(b.history) ? b.history.slice(-4) : [])
    .filter(h => h && str(h.question, LIMITS.question) && str(h.answer, 1200))
    .map(h => ({ question: h.question, answer: h.answer }));
  return { question: b.question.trim(), docs, history };
}

function createServer(cfg, { log = console.error } = {}) {
  const files = listFiles();
  const buckets = new Map();
  let day = '', usedToday = 0, active = 0;

  // Counts events per key inside a time window.
  function bucket(key, windowMs) {
    const now = Date.now();
    if (buckets.size > 5000) for (const [k, v] of buckets) if (now > v.until) buckets.delete(k);
    let b = buckets.get(key);
    if (!b || now > b.until) buckets.set(key, b = { n: 0, until: now + windowMs });
    return b;
  }
  const clientIp = req => {
    // The last entry is the one your own proxy added; earlier ones can be forged.
    const fwd = cfg.trustProxy && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
    return fwd || req.socket.remoteAddress || '?';
  };
  const hash = s => crypto.createHash('sha256').update(s).digest();
  function checkPassword(req) {
    if (!cfg.password) return 200;
    const fails = bucket('auth:' + clientIp(req), 10 * 60000);
    if (fails.n >= 10) return 429;
    let given = '';
    try { given = cleanSecret(decodeURIComponent(String(req.headers['x-app-password'] || ''))); } catch (e) { /* wrong */ }
    if (crypto.timingSafeEqual(hash(given), hash(cfg.password))) { fails.n = 0; return 200; }
    fails.n++;
    return 401;
  }
  const send = (res, status, body) => { res.writeHead(status, { ...SECURITY, 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };

  function readBody(req) {
    return new Promise((resolve, reject) => {
      const parts = []; let size = 0, over = false;
      req.on('data', c => {
        size += c.length;
        if (size > LIMITS.body) { over = true; parts.length = 0; } else if (!over) parts.push(c);
      });
      req.on('end', () => {
        if (over) return reject({ status: 413, code: 'too_large' });
        try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch (e) { reject({ status: 400, code: 'bad_input' }); }
      });
      req.on('error', () => reject({ status: 400, code: 'bad_input' }));
    });
  }

  async function handleAsk(req, res) {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { code: 'bad_input' });
    const auth = checkPassword(req);
    if (auth !== 200) return send(res, auth, { code: auth === 429 ? 'locked' : 'password' });
    const input = validate(await readBody(req));
    if (!input) return send(res, 400, { code: 'bad_input' });
    const minute = bucket('ask:' + clientIp(req), 60000);
    if (minute.n >= cfg.perMinute) return send(res, 429, { code: 'rate_limited' });
    const today = new Date().toISOString().slice(0, 10);
    if (today !== day) { day = today; usedToday = 0; }
    if (usedToday >= cfg.perDay) return send(res, 429, { code: 'daily_limit' });
    if (active >= LIMITS.concurrent) return send(res, 503, { code: 'server_busy' });
    minute.n++; usedToday++; active++;

    const ctl = new AbortController();
    res.on('close', () => { if (!res.writableEnded) ctl.abort(); });
    res.writeHead(200, { ...SECURITY, 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const line = o => { if (!res.destroyed) res.write(JSON.stringify(o) + '\n'); };
    const heartbeat = setInterval(() => line({ type: 'ping' }), 15000); // keeps proxies from closing a slow request
    try {
      const result = await Core.answerQuestion({
        ...input,
        fullReadBytes: cfg.fullReadBytes,
        ask: (prompt, tier) => { if (ctl.signal.aborted) throw { code: 'cancelled' }; return ask(cfg.provider, prompt, tier, ctl.signal); },
        onStage: text => line({ type: 'stage', text })
      });
      for (const c of result.claims) for (const e of c.evidence) delete e.context;
      line({ type: 'result', result });
    } catch (e) {
      const code = e && e.code ? e.code : 'server_error';
      // Provider status and message only: no keys, questions or document text.
      if (code !== 'cancelled') log('ask failed:', code, (e && e.detail) || (code === 'server_error' && e && e.name) || '');
      line({ type: 'error', code });
    } finally {
      clearInterval(heartbeat); active--; res.end();
    }
  }

  const server = http.createServer(async (req, res) => {
    try {
      // Without a password, refuse other host names (DNS rebinding) and anything forwarded by a proxy.
      if (cfg.localOnly && (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host || '') || req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || req.headers.forwarded))
        return send(res, 403, { code: 'local_only' });
      const url = (req.url || '/').split('?')[0];
      if (req.method === 'GET' && url === '/api/config') return send(res, 200, { needsPassword: !!cfg.password, voice: cfg.voice });
      if (req.method === 'GET' && url === '/api/health') return send(res, 200, { ok: true });
      if (req.method === 'POST' && url === '/api/login') {
        const s = checkPassword(req);
        // Provider details are shown only after the password is accepted.
        return send(res, s, s === 200 ? { code: 'ok', provider: cfg.provider.label, model: cfg.provider.answerModel } : { code: s === 429 ? 'locked' : 'password' });
      }
      if (req.method === 'POST' && url === '/api/ask') return await handleAsk(req, res);
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { code: 'method' });
      const file = files.get(url);
      if (!file) return send(res, 404, { code: 'not_found' });
      const data = await fs.promises.readFile(file);
      res.writeHead(200, { ...SECURITY, 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'content-length': data.length, 'cache-control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) {
      if (!res.headersSent) send(res, e.status || 500, { code: e.code && e.status ? e.code : 'server_error' });
      else res.end();
    }
  });
  server.requestTimeout = 60000;
  return server;
}

const loadEnvFile = () => loadEnv(__dirname, process.env);

if (require.main === module) {
  let cfg, info;
  try { info = loadEnvFile(); cfg = loadConfig(process.env); }
  catch (e) {
    console.error('EwidChat cannot start: ' + e.message);
    if (info) for (const h of hints(__dirname, info)) console.error(h);
    console.error('Run "npm run check" for details.');
    process.exit(1);
  }
  for (const h of hints(__dirname, info)) if (h.startsWith('WARNING')) console.warn(h);
  console.log(cfg.password ? 'Password: ON (' + cfg.password.length + ' characters). Forgot it? Run: npm run password' : 'Password: OFF (this computer only)');
  const server = createServer(cfg);
  server.on('error', e => { console.error('EwidChat cannot start: ' + (e.code === 'EADDRINUSE' ? 'port ' + cfg.port + ' is already in use. Change PORT.' : e.message)); process.exit(1); });
  server.listen(cfg.port, cfg.host, () => console.log('EwidChat is running at http://' + (cfg.host === '0.0.0.0' ? 'localhost' : cfg.host) + ':' + cfg.port + '  (provider: ' + cfg.provider.name + ', model: ' + cfg.provider.answerModel + ')'));
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(); process.exit(0); });
}

module.exports = { createServer, loadConfig, loadEnvFile, validate, LIMITS };
