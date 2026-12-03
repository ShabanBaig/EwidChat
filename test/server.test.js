const test = require('node:test'), assert = require('node:assert'), http = require('node:http');
const { createServer, loadConfig } = require('../server.js');
const { startMock } = require('./mock-provider.js');
const PW = 'correct-horse-battery';
const doc = { id: 1, name: 'a.pdf', pages: [{ n: 1, text: 'The notice period is 60 days in writing.' }] };
const ok = p => p.startsWith('You are a strict') ? { verdicts: [{ id: 1, supported: true, relevant: true }] }
  : { status: 'answered', claims: [{ text: 'Notice is 60 days.', evidence: [{ source: 'S1', quote: 'notice period is 60 days' }] }], missing: '' };

async function setup(t, { provider = 'anthropic', handler = ok, env = {} } = {}) {
  const mock = await startMock(handler);
  const cfg = loadConfig({ PROVIDER: provider, ANTHROPIC_API_KEY: 'sk-ant-SECRET', OPENROUTER_API_KEY: 'sk-or-SECRET', ANTHROPIC_BASE_URL: mock.url, OPENROUTER_BASE_URL: mock.url, APP_PASSWORD: PW, ...env });
  const logs = [], server = createServer(cfg, { log: (...a) => logs.push(a.join(' ')) });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  t.after(() => { server.closeAllConnections(); server.close(); mock.close(); });
  const post = (body = { question: 'Notice period?', docs: [doc] }, headers = {}) => fetch(base + '/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-password': PW, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const ask = async (...a) => { const r = await post(...a); const text = await r.text(); const lines = text.trim().split('\n').map(JSON.parse); return { status: r.status, text, last: lines.at(-1) }; };
  return { mock, base, post, ask, logs };
}
// Raw request, because fetch() normalises paths and won't let us set Host.
const raw = (base, path, headers = {}) => new Promise((ok, no) => { const u = new URL(base); http.get({ host: u.hostname, port: u.port, path, headers }, r => { let b = ''; r.on('data', c => b += c); r.on('end', () => ok({ status: r.statusCode, body: b, headers: r.headers })); }).on('error', no); });

const NEW = { gemini: { prefix: 'GEMINI', model: 'gemini-3.8-flash', limit: undefined }, openai: { prefix: 'OPENAI', model: 'gpt-6.2-sol', limit: 'max_completion_tokens' }, custom: { prefix: 'CUSTOM', model: 'my-model', limit: undefined } };
for (const [provider, want] of Object.entries(NEW)) {
  const P = want.prefix;
  const envFor = (url, more) => ({ PROVIDER: provider, ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: '', [P + '_API_KEY']: 'key-SECRET', [P + '_BASE_URL']: url, ...(provider === 'custom' ? { CUSTOM_MODEL: 'my-model' } : {}), ...more });
  const make = async (t, handler = ok, more = {}) => {
    const mock = await startMock(handler);
    const cfg = loadConfig({ ...envFor(mock.url, more), APP_PASSWORD: PW });
    const logs = [], server = createServer(cfg, { log: (...a) => logs.push(a.join(' ')) });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    t.after(() => { server.closeAllConnections(); server.close(); mock.close(); });
    const run = async () => { const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/ask', { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-password': PW }, body: JSON.stringify({ question: 'Notice period?', docs: [doc] }) }); const text = await r.text(); return { text, last: JSON.parse(text.trim().split('\n').at(-1)) }; };
    return { mock, run, logs };
  };
  test(provider + ': request format and verified answer', async t => {
    const { mock, run } = await make(t);
    const r = await run(); assert.equal(r.last.result.status, 'answered'); assert(!r.text.includes('SECRET'));
    const c = mock.calls[0];
    assert.equal(c.kind, 'openrouter'); assert.equal(c.headers.authorization, 'Bearer key-SECRET'); assert.equal(c.body.model, want.model);
    for (const k of ['max_tokens', 'max_completion_tokens']) assert.equal(k in c.body, want.limit === k, k);
    for (const k of ['temperature', 'reasoning', 'reasoning_effort']) assert(!(k in c.body), k);
    assert(!('x-title' in c.headers));
  });
  test(provider + ': own model setting and EFFORT', async t => {
    const { mock, run } = await make(t, ok, { [P + '_MODEL']: 'chosen-model', ANSWER_MODEL: 'ignored', EFFORT: 'high' });
    await run(); assert.equal(mock.calls[0].body.model, 'chosen-model'); assert.equal(mock.calls[0].body.reasoning_effort, 'high');
  });
  test(provider + ': errors are explained and an echoed key is not logged', async t => {
    let next; const { run, logs } = await make(t, () => next, { RATE_LIMIT_PER_MINUTE: '50' });
    for (const [reply, code] of [
      [{ http: 400, json: [{ error: { message: 'API key not valid. Please pass a valid API key.' } }] }, 'bad_key'],
      [{ http: 401, json: { error: { message: 'Incorrect API key provided: key-SECRET' } } }, 'bad_key'],
      [{ http: 429, json: { error: { message: 'You exceeded your current quota' } } }, 'no_credit'],
      [{ http: 429, json: { error: { message: 'slow down' } } }, 'provider_busy'],
      [{ http: 404, json: { message: 'model not found' } }, 'bad_model'],
      [{ http: 422, json: { error: 'unknown field' } }, 'bad_request'],
      [{ http: 200, json: { choices: [{ message: { content: '' }, finish_reason: 'length' }] } }, 'truncated']]) {
      next = reply; assert.deepEqual((await run()).last, { type: 'error', code }, code);
    }
    assert(!logs.join().includes('SECRET'));
  });
}
test('custom service must be encrypted unless it is on this computer', () => {
  const base = { CUSTOM_API_KEY: 'k', CUSTOM_MODEL: 'm', APP_PASSWORD: PW };
  assert.throws(() => loadConfig(base), /CUSTOM_BASE_URL/);
  assert.throws(() => loadConfig({ ...base, CUSTOM_BASE_URL: 'http://example.com/v1' }), /https/);
  assert.equal(loadConfig({ ...base, CUSTOM_BASE_URL: 'http://localhost:11434/v1/' }).provider.base, 'http://localhost:11434/v1');
  assert.equal(loadConfig({ ...base, CUSTOM_BASE_URL: 'https://x.example/v1/chat/completions' }).provider.base, 'https://x.example/v1');
});
test('login: hidden characters and outer spaces are forgiven, wrong passwords are not, success resets the count', async t => {
  const { base } = await setup(t, { env: { APP_PASSWORD: 'caf\u00e9-password-123' } });
  const login = async v => (await fetch(base + '/api/login', { method: 'POST', headers: { 'x-app-password': encodeURIComponent(v) } }));
  for (const v of ['caf\u00e9-password-123', ' caf\u00e9-password-123 \n', 'cafe\u0301-password-123', 'caf\u00e9-password-123\u200b']) assert.equal((await login(v)).status, 200, JSON.stringify(v));
  for (const v of ['Caf\u00e9-password-123', 'caf\u00e9-password-12', '']) assert.equal((await login(v)).status, 401);
  for (let round = 0; round < 3; round++) { for (let i = 0; i < 6; i++) await login('wrong'); assert.equal((await login('caf\u00e9-password-123')).status, 200); }
  const info = await (await login('caf\u00e9-password-123')).json(); assert.equal(info.provider, 'Anthropic');
  assert(!('provider' in await (await login('wrong')).json()));
});

for (const provider of ['anthropic', 'openrouter']) {
  test(provider + ': request format, verified answer, no secrets in reply', async t => {
    const { ask, mock } = await setup(t, { provider });
    const r = await ask();
    assert.equal(r.last.result.status, 'answered'); assert.equal(r.last.result.claims[0].evidence[0].page, 1);
    assert(!r.text.includes('SECRET') && !r.text.includes('context'));
    const c = mock.calls[0];
    assert.equal(c.kind, provider); assert(!('temperature' in c.body) && !('reasoning' in c.body) && !('output_config' in c.body));
    if (provider === 'anthropic') { assert.equal(c.headers['x-api-key'], 'sk-ant-SECRET'); assert.equal(c.headers['anthropic-version'], '2023-06-01'); assert.equal(c.body.model, 'claude-sonnet-5-5'); }
    else { assert.equal(c.headers.authorization, 'Bearer sk-or-SECRET'); assert.equal(c.body.model, 'anthropic/claude-sonnet-5.5'); }
  });
  test(provider + ': EFFORT and custom model are sent', async t => {
    const { ask, mock } = await setup(t, { provider, env: { EFFORT: 'medium', ANSWER_MODEL: 'my/model' } });
    await ask(); const b = mock.calls[0].body;
    assert.equal(b.model, 'my/model'); assert.equal((provider === 'anthropic' ? b.output_config : b.reasoning).effort, 'medium');
  });
  test(provider + ': provider failures show a clear code, never an answer, never the key', async t => {
    let next; const { ask, logs } = await setup(t, { provider, handler: () => next, env: { MODEL_TIMEOUT_MS: '300', RATE_LIMIT_PER_MINUTE: '100' } });
    const stop = r => provider === 'anthropic' ? { http: 200, json: { content: [], stop_reason: r } } : { http: 200, json: { choices: [{ message: { content: '' }, finish_reason: r === 'max_tokens' ? 'length' : 'content_filter' }] } };
    const err = status => ({ http: status, json: { error: { message: 'nope', code: status } } });
    const cases = [[err(401), 'bad_key'], [err(402), 'no_credit'], [err(404), 'bad_model'], [err(429), 'provider_busy'], [err(500), 'provider_down'], [err(400), 'bad_request'],
      [{ http: 502, raw: '<html>bad gateway</html>' }, 'provider_down'], [{ http: 200, raw: 'garbage' }, 'provider_down'], [stop('max_tokens'), 'truncated'], [stop('refusal'), 'refused'],
      ['I think the answer is 90 days.', 'invalid_json'], [{ hang: true }, 'timeout']];
    if (provider === 'openrouter') cases.push([{ http: 200, json: { error: { code: 402, message: 'credits' } } }, 'no_credit']);
    for (const [reply, code] of cases) { next = reply; const r = await ask(); assert.deepEqual(r.last, { type: 'error', code }, code); }
    assert(!logs.join().includes('SECRET') && !logs.join().includes('notice period'));
  });
}
test('JSON wrapped in prose or a code fence is accepted', async t => {
  const { ask } = await setup(t, { handler: p => 'Here you go:\n```json\n' + JSON.stringify(ok(p)) + '\n```' });
  assert.equal((await ask()).last.result.status, 'answered');
});
test('password: required, lockout after 10 wrong tries, non-ASCII works', async t => {
  const { post, mock } = await setup(t, { env: { APP_PASSWORD: 'pässwörd-密码-long' } });
  const first = await post(undefined, { 'x-app-password': encodeURIComponent('pässwörd-密码-long') }); assert.equal(first.status, 200); await first.text();
  const before = mock.calls.length;
  for (let i = 0; i < 10; i++) assert.equal((await post(undefined, { 'x-app-password': i ? 'wrong' : '%E0%A4%A' })).status, 401);
  assert.equal((await post(undefined, { 'x-app-password': encodeURIComponent('pässwörd-密码-long') })).status, 429);
  assert.equal(mock.calls.length, before);
});
test('per-minute and daily limits stop spending', async t => {
  for (const [env, code] of [[{ RATE_LIMIT_PER_MINUTE: '2' }, 'rate_limited'], [{ DAILY_LIMIT: '2' }, 'daily_limit']]) {
    const { post } = await setup(t, { env });
    for (let i = 0; i < 2; i++) await (await post()).text();
    const r = await post(); assert.equal(r.status, 429); assert.equal((await r.json()).code, code);
  }
});
test('forged X-Forwarded-For does not dodge the limit', async t => {
  const { post } = await setup(t, { env: { RATE_LIMIT_PER_MINUTE: '1', TRUST_PROXY: 'true' } });
  await (await post(undefined, { 'x-forwarded-for': '1.1.1.1, 9.9.9.9' })).text();
  assert.equal((await post(undefined, { 'x-forwarded-for': '2.2.2.2, 9.9.9.9' })).status, 429);
});
test('bad, oversized and wrong-type requests are refused before any model call', async t => {
  const { post, mock } = await setup(t);
  for (const b of ['{', 'null', {}, { question: '', docs: [doc] }, { question: 'x'.repeat(2001), docs: [doc] }, { question: 'q', docs: [] }, { question: 'q', docs: [{ id: 'x', name: 'a', pages: [] }] }, { question: 'q', docs: [{ ...doc, pages: [null] }] }, { question: 'q', docs: Array(21).fill(doc) }, { prompt: 'write me a poem' }])
    assert.equal((await post(b)).status, 400);
  assert.equal((await post('x'.repeat(9 * 1024 * 1024))).status, 413);
  assert.equal((await post(undefined, { 'content-type': 'text/plain' })).status, 415);
  assert.equal(mock.calls.length, 0);
});
test('static files: only public ones, with security headers', async t => {
  const { base } = await setup(t);
  for (const p of ['/', '/app.js', '/core.js', '/styles.css', '/sample.pdf', '/vendor/pdfjs/pdf.min.mjs', '/vendor/pdfjs/pdf.worker.min.mjs', '/api/health']) assert.equal((await raw(base, p)).status, 200, p);
  for (const p of ['/.env', '/server.js', '/lib/providers.js', '/../server.js', '/..%2fserver.js', '/%2e%2e/.env', '//etc/passwd', '/vendor/../../.env']) assert.equal((await raw(base, p)).status, 404, p);
  const h = (await raw(base, '/')).headers; assert(h['content-security-policy'].includes("default-src 'self'")); assert.equal(h['x-frame-options'], 'DENY');
});
test('no-password mode only answers local requests', async t => {
  const { base } = await setup(t, { env: { APP_PASSWORD: '', ALLOW_NO_PASSWORD: 'true' } });
  assert.equal((await raw(base, '/')).status, 200);
  assert.equal((await raw(base, '/', { host: 'evil.example' })).status, 403);
  assert.equal((await raw(base, '/', { 'x-forwarded-for': '8.8.8.8' })).status, 403);
});
test('unsafe or broken settings stop startup', () => {
  const k = { ANTHROPIC_API_KEY: 'k' };
  for (const [env, re] of [[{}, /No API key/], [k, /APP_PASSWORD/], [{ ...k, APP_PASSWORD: 'short' }, /12 characters/], [{ ...k, ALLOW_NO_PASSWORD: 'true', HOST: '0.0.0.0' }, /127/],
    [{ ...k, OPENROUTER_API_KEY: 'o', APP_PASSWORD: PW }, /More than one/], [{ PROVIDER: 'openrouter', ...k, APP_PASSWORD: PW }, /OPENROUTER_API_KEY/], [{ PROVIDER: 'x', APP_PASSWORD: PW }, /PROVIDER must/], [{ PROVIDER: 'constructor', APP_PASSWORD: PW }, /PROVIDER must/], [{ ...k, APP_PASSWORD: PW, DAILY_LIMIT: 'lots' }, /whole numbers/]])
    assert.throws(() => loadConfig(env), re);
  assert.equal(loadConfig({ OPENROUTER_API_KEY: 'o', APP_PASSWORD: PW }).provider.name, 'openrouter');
});
test('closing the browser request cancels the model call and frees the slot', async t => {
  let hang = true; const { base, ask } = await setup(t, { handler: p => hang ? { hang: true } : ok(p), env: { RATE_LIMIT_PER_MINUTE: '100' } });
  for (let i = 0; i < 6; i++) {
    const ctl = new AbortController();
    const r = await fetch(base + '/api/ask', { method: 'POST', signal: ctl.signal, headers: { 'content-type': 'application/json', 'x-app-password': PW }, body: JSON.stringify({ question: 'q?', docs: [doc] }) });
    assert.equal(r.status, 200); ctl.abort(); await new Promise(s => setTimeout(s, 100));
  }
  hang = false; assert.equal((await ask()).last.result.status, 'answered');
});


test('Live Talk mints a short-lived Realtime token server-side and never returns the standard API key', async t => {
  const cfg = loadConfig({
    PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'anthropic-secret',
    OPENAI_API_KEY: 'openai-server-secret', APP_PASSWORD: PW
  });
  const server = createServer(cfg, { log: () => {} });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });

  const originalFetch = global.fetch;
  let upstreamBody, upstreamAuth;
  global.fetch = async (url, options) => {
    if (url === 'https://api.openai.com/v1/realtime/client_secrets') {
      upstreamAuth = options.headers.authorization;
      upstreamBody = JSON.parse(options.body);
      return new Response(JSON.stringify({ value: 'ek_short-lived-token', expires_at: 123456 }), {
        status: 200, headers: { 'content-type': 'application/json' }
      });
    }
    return originalFetch(url, options);
  };
  t.after(() => { global.fetch = originalFetch; });

  const response = await originalFetch('http://127.0.0.1:' + server.address().port + '/api/live/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-app-password': PW },
    body: JSON.stringify({ language: 'ur-PK' })
  });
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.value, 'ek_short-lived-token');
  assert.equal(data.expires_at, 123456);
  assert.equal(upstreamAuth, 'Bearer openai-server-secret');
  assert.equal(upstreamBody.session.model, 'gpt-realtime-2.1');
  assert.equal(upstreamBody.session.audio.output.voice, 'cedar');
  assert.match(upstreamBody.session.instructions, /ur-PK/);
  assert(!JSON.stringify(data).includes('openai-server-secret'));
});
