'use strict';
/* Calls the chosen AI provider and returns the reply parsed as JSON. */
const { cleanSecret } = require('./env.js');

const PROVIDERS = {
  anthropic: { label: 'Anthropic', prefix: 'ANTHROPIC', base: 'https://api.anthropic.com',
    answerModel: 'claude-sonnet-5-5', quickModel: 'claude-haiku-5-5', efforts: ['low', 'medium', 'high'] },
  openrouter: { label: 'OpenRouter', prefix: 'OPENROUTER', base: 'https://openrouter.ai/api/v1',
    answerModel: 'anthropic/claude-sonnet-5.5', quickModel: 'anthropic/claude-haiku-5.5', efforts: ['low', 'medium', 'high'] },
  gemini: { label: 'Google Gemini', prefix: 'GEMINI', base: 'https://generativelanguage.googleapis.com/v1beta/openai',
    answerModel: 'gemini-3.8-flash', quickModel: 'gemini-3.8-flash', efforts: ['low', 'medium', 'high'] },
  openai: { label: 'OpenAI', prefix: 'OPENAI', base: 'https://api.openai.com/v1',
    answerModel: 'gpt-6.2-sol', quickModel: 'gpt-6-luna', efforts: ['low', 'medium', 'high'] },
  // Any other service with an OpenAI-compatible /chat/completions endpoint.
  custom: { label: 'Other (OpenAI-compatible)', prefix: 'CUSTOM', base: '', answerModel: '', quickModel: '', efforts: ['low', 'medium', 'high'] }
};
const NAMES = Object.keys(PROVIDERS);
const MAX_TOKENS = 16000; // includes any thinking tokens

class ProviderError extends Error {
  constructor(code, detail) { super(code + (detail ? ': ' + detail : '')); this.code = code; this.detail = detail || ''; }
}

function loadProvider(env) {
  const clean = v => String(v || '').trim();
  const keyOf = n => cleanSecret(env[PROVIDERS[n].prefix + '_API_KEY']);
  let name = clean(env.PROVIDER).toLowerCase();
  if (!name) {
    const found = NAMES.filter(keyOf);
    if (found.length > 1) throw new Error('More than one API key is filled in (' + found.join(', ') + '). Choose one with PROVIDER=' + found[0]);
    name = found[0];
    if (!name) throw new Error('No API key found. Fill in one of ' + NAMES.map(n => PROVIDERS[n].prefix + '_API_KEY').join(', ') + ' in .env (see .env.example).');
  }
  if (!Object.hasOwn(PROVIDERS, name)) throw new Error('PROVIDER must be one of: ' + NAMES.join(', ') + '.');
  const def = PROVIDERS[name], P = def.prefix;
  const key = keyOf(name);
  if (!key) throw new Error('PROVIDER is ' + name + ' but ' + P + '_API_KEY is empty.');
  if (/[^\x21-\x7E]/.test(key)) throw new Error(P + '_API_KEY contains a space or an unusual character. Copy it again.');
  const effort = clean(env.EFFORT).toLowerCase();
  if (effort && !def.efforts.includes(effort)) throw new Error('EFFORT must be low, medium, high or empty.');
  const chosen = clean(env[P + '_MODEL']) || clean(env.ANSWER_MODEL);
  const answerModel = chosen || def.answerModel;
  const base = (clean(env[P + '_BASE_URL']) || def.base).replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  if (name === 'custom') {
    if (!base) throw new Error('Set CUSTOM_BASE_URL, for example https://your-service.example/v1');
    if (!answerModel) throw new Error('Set CUSTOM_MODEL to the model name your service uses.');
    let url;
    try { url = new URL(base); } catch (e) { throw new Error('CUSTOM_BASE_URL is not a valid address.'); }
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))
      throw new Error('CUSTOM_BASE_URL must start with https:// so your key stays encrypted (http:// is allowed only for localhost).');
  }
  return {
    name, label: def.label, key, effort, answerModel, base,
    // A custom answer model is reused for keywords unless QUICK_MODEL is set too.
    quickModel: clean(env.QUICK_MODEL) || (chosen ? answerModel : def.quickModel),
    timeoutMs: Number(env.MODEL_TIMEOUT_MS) || 180000
  };
}

/* Accepts bare JSON, a fenced block, or JSON with a sentence around it. */
function parseJson(text) {
  const t = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim(); // some models print their reasoning
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(t);
  const a = t.indexOf('{'), b = t.lastIndexOf('}');
  for (const s of [t, fence && fence[1], a >= 0 && b > a ? t.slice(a, b + 1) : null]) {
    if (!s) continue;
    try { const v = JSON.parse(s); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch (e) { /* next */ }
  }
  throw new ProviderError('invalid_json');
}

function codeFor(status, message) {
  // Not every service uses 401 for a wrong key or 402 for an empty account.
  if (/api[ _-]?key/i.test(message) && /invalid|not valid|incorrect|expired/i.test(message)) return 'bad_key';
  if (/insufficient_quota|exceeded your current quota|insufficient (credit|balance|funds)/i.test(message)) return 'no_credit';
  return status === 401 || status === 403 ? 'bad_key' : status === 402 ? 'no_credit' : status === 404 ? 'bad_model' :
    status === 429 ? 'provider_busy' : status === 413 ? 'too_large' : status === 400 || status === 422 ? 'bad_request' : 'provider_down';
}
// Error bodies differ: {error:{message}}, [{error:{message}}], {error:"text"} or {message}.
function errorText(data) {
  const d = Array.isArray(data) ? data[0] : data;
  const e = d && d.error;
  return String((e && (e.message || (typeof e === 'string' ? e : ''))) || (d && d.message) || '');
}

async function post(cfg, path, headers, body, signal) {
  const timer = AbortSignal.timeout(cfg.timeoutMs);
  let res, raw;
  try {
    res = await fetch(cfg.base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timer]) : timer, redirect: 'error' });
    raw = await res.text();
  } catch (e) {
    if (signal && signal.aborted) throw new ProviderError('cancelled');
    throw new ProviderError(timer.aborted ? 'timeout' : 'network', e.cause && e.cause.code);
  }
  let data = null;
  try { data = JSON.parse(raw); } catch (e) { /* handled below */ }
  if (!res.ok) {
    const message = errorText(data).split(cfg.key).join('[key]'); // never log the key, even if echoed back
    throw new ProviderError(codeFor(res.status, message), res.status + ' ' + message.slice(0, 300));
  }
  if (!data) throw new ProviderError('provider_down', 'non-JSON response');
  return data;
}

async function ask(cfg, prompt, tier, signal) {
  const model = tier === 'quick' ? cfg.quickModel : cfg.answerModel;
  const effort = tier === 'quick' ? '' : cfg.effort;
  const messages = [{ role: 'user', content: prompt }];
  if (cfg.name === 'anthropic') {
    const body = { model, max_tokens: MAX_TOKENS, messages };
    if (effort) body.output_config = { effort };
    const d = await post(cfg, '/v1/messages', { 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01' }, body, signal);
    if (d.stop_reason === 'refusal') throw new ProviderError('refused');
    if (d.stop_reason === 'max_tokens') throw new ProviderError('truncated');
    return parseJson((d.content || []).filter(b => b.type === 'text').map(b => b.text).join(''));
  }
  const body = { model, messages };
  // Token limit names differ. Gemini and other services use their own default.
  if (cfg.name === 'openrouter') body.max_tokens = MAX_TOKENS;
  if (cfg.name === 'openai') body.max_completion_tokens = MAX_TOKENS;
  if (effort) { if (cfg.name === 'openrouter') body.reasoning = { effort }; else body.reasoning_effort = effort; }
  const headers = { authorization: 'Bearer ' + cfg.key };
  if (cfg.name === 'openrouter') headers['x-title'] = 'EwidChat';
  const d = await post(cfg, '/chat/completions', headers, body, signal);
  // Some services report an upstream failure inside a 200 response.
  const choice = d.choices && d.choices[0];
  const err = d.error || (choice && choice.error);
  if (err) { const m = errorText({ error: err }).split(cfg.key).join('[key]'); throw new ProviderError(codeFor(Number(err.code), m), m.slice(0, 300)); }
  if (!choice || !choice.message) throw new ProviderError('provider_down', 'empty response');
  const finish = String(choice.finish_reason || '');
  if (choice.message.refusal || /content_filter/.test(finish)) throw new ProviderError('refused');
  if (finish === 'length') throw new ProviderError('truncated');
  if (finish === 'error') throw new ProviderError('provider_down');
  const c = choice.message.content;
  return parseJson(Array.isArray(c) ? c.map(x => x.text || '').join('') : c);
}

module.exports = { loadProvider, ask, parseJson, ProviderError, PROVIDERS };
