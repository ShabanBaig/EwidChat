const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { parseEnv, loadEnv, hints } = require('../lib/env.js');
const text = '# note\nANTHROPIC_API_KEY=\nOPENROUTER_API_KEY=abc\nAPP_PASSWORD=long#pass-word123\n';
const want = { ANTHROPIC_API_KEY: '', OPENROUTER_API_KEY: 'abc', APP_PASSWORD: 'long#pass-word123' };
test('reads .env in every common editor format', () => {
  const crlf = text.replace(/\n/g, '\r\n');
  const le = Buffer.from('﻿' + crlf, 'utf16le');
  for (const b of [Buffer.from(text), Buffer.from('﻿' + text), Buffer.from(crlf), le, Buffer.from(le).swap16()]) assert.deepEqual(parseEnv(b), want);
  // BOM directly before a key line
  assert.equal(parseEnv(Buffer.from('﻿OPENROUTER_API_KEY=abc')).OPENROUTER_API_KEY, 'abc');
});
test('quotes, spaces, export and comments', () => {
  assert.deepEqual(parseEnv(Buffer.from('export A = "x y" # c\nB=\'q#1\'\nC=v   # c\nD=   # only comment')), { A: 'x y', B: 'q#1', C: 'v', D: '' });
});
test('host settings win, but empty ones do not block .env', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-')); fs.writeFileSync(path.join(d, '.env'), 'A=file\nB=file');
  const env = { A: 'host', B: '' }; loadEnv(d, env); assert.deepEqual(env, { A: 'host', B: 'file' });
});
test('hints catch wrong names and keys in .env.example without printing them', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-'));
  fs.writeFileSync(path.join(d, '.env.txt'), 'x'); fs.writeFileSync(path.join(d, '.env.example'), 'OPENROUTER_API_KEY=TOPSECRET');
  const out = hints(d, loadEnv(d, {})).join('\n');
  assert(out.includes('.env.txt') && out.includes('WARNING') && !out.includes('TOPSECRET'));
});
const { updateEnvText } = require('../lib/env.js');
const { execFileSync } = require('node:child_process');
test('secrets survive curly quotes, hidden characters, # signs and repeated lines', () => {
  const d = new Set();
  const v = parseEnv(Buffer.from('APP_PASSWORD=“my-pass-word-123”\nOPENAI_API_KEY=sk-abc​ \nGEMINI_API_KEY=   # empty\nCUSTOM_API_KEY=k\nCUSTOM_API_KEY=\n'), d);
  assert.deepEqual(v, { APP_PASSWORD: 'my-pass-word-123', OPENAI_API_KEY: 'sk-abc', GEMINI_API_KEY: '', CUSTOM_API_KEY: 'k' });
  assert.deepEqual([...d], ['CUSTOM_API_KEY']);
  assert.equal(parseEnv(Buffer.from('APP_PASSWORD=my pass #12345678')).APP_PASSWORD, 'my pass #12345678');
});
test('warns when a computer setting silently replaces .env, without printing either', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-')); fs.writeFileSync(path.join(dir, '.env'), 'APP_PASSWORD=from-the-file-123');
  const out = hints(dir, loadEnv(dir, { APP_PASSWORD: 'old-value-999999' })).join('\n');
  assert(out.includes('NOT the one in .env') && !out.includes('old-value') && !out.includes('from-the-file'));
});
test('npm run password: random, own, off, and bad input leaves the file alone', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dc-'));
  for (const f of ['lib', 'scripts']) fs.cpSync(path.join(__dirname, '..', f), path.join(dir, f), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', '.env.example'), path.join(dir, '.env.example'));
  const run = (...a) => execFileSync('node', [path.join(dir, 'scripts/password.js'), ...a], { env: { PATH: process.env.PATH }, stdio: 'pipe' }).toString();
  const read = () => parseEnv(fs.readFileSync(path.join(dir, '.env')));
  const out = run(); assert.equal(read().APP_PASSWORD.length, 20); assert(out.includes(read().APP_PASSWORD));
  fs.appendFileSync(path.join(dir, '.env'), 'OPENAI_API_KEY=keep-me\nAPP_PASSWORD=second-line-xxxx\n');
  assert(!run('my own # pass $& 123').includes('my own')); assert.equal(read().APP_PASSWORD, 'my own # pass $& 123'); assert.equal(read().OPENAI_API_KEY, 'keep-me');
  const before = fs.readFileSync(path.join(dir, '.env'), 'utf8');
  for (const bad of [['short'], ['two', 'words-long-enough'], ['has"quote-mark-here']]) assert.throws(() => run(...bad));
  assert.equal(fs.readFileSync(path.join(dir, '.env'), 'utf8'), before);
  run('off'); assert.equal(read().APP_PASSWORD, ''); assert.equal(read().ALLOW_NO_PASSWORD, 'true'); assert.equal(read().HOST, '127.0.0.1');
});

test('hints warn about typing mistakes without showing any value', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ewid-typo-'));
  const warn = line => {
    fs.writeFileSync(path.join(dir, '.env'), line + '\n');
    return hints(dir, loadEnv(dir, {})).filter(h => h.startsWith('WARNING')).join(' | ');
  };
  const cases = [
    ['APP_PASSWORD=SecretValue12345 # note', /space and #/],
    ['APP_PASSWORD="SecretValue12345', /one side/],
    ['APP_PASSWORD=SecretValue12345;', /ends with/],
    ['APP_PASSWORD: SecretValue12345', /written wrongly/],
    ['app_password=SecretValue12345', /written wrongly/],
    ['# GEMINI_API_KEY=SecretValue12345', /starts with #/],
  ];
  for (const [line, expected] of cases) {
    const got = warn(line);
    assert.match(got, expected, line);
    assert.ok(!got.includes('SecretValue'), 'value must not be printed');
  }
  for (const ok of ['APP_PASSWORD=SecretValue12345', 'APP_PASSWORD="Secret Value # 12345" # note', "APP_PASSWORD='SecretValue12345'", 'APP_PASSWORD=Secret#Value12345', 'GEMINI_API_KEY=', '# APP_PASSWORD=']) assert.equal(warn(ok), '', ok);
  fs.writeFileSync(path.join(dir, '.env'), fs.readFileSync(path.join(__dirname, '..', '.env.example')));
  assert.deepEqual(hints(dir, loadEnv(dir, {})).filter(h => h.startsWith('WARNING')), []);
  fs.rmSync(dir, { recursive: true, force: true });
});
