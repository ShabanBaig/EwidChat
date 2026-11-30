'use strict';
/* npm run safe-to-push: looks for secrets before they reach GitHub. Never prints a secret.
   It catches common mistakes; it cannot recognise every kind of secret. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseEnv, SECRETS } = require('../lib/env.js');
const root = path.join(__dirname, '..');
const KEY = /sk-(?:ant|or-v1|proj|svcacct)-[A-Za-z0-9_-]{20,}|AIza[A-Za-z0-9_-]{35}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}/;
const git = (...a) => execFileSync('git', a, { cwd: root, maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

let top;
try { top = git('rev-parse', '--show-toplevel').toString().trim(); } catch (e) {
  if (e.code === 'ENOENT') { console.error('Git was not found. Install Git, open a new terminal, then run this again.'); process.exit(1); }
  top = '';
}
if (!top || fs.realpathSync(top) !== fs.realpathSync(root)) {
  console.error('Run "git init" in this folder first, then run this again.'); process.exit(1);
}
// Your own secrets from .env, so any provider's key is recognised if it was copied elsewhere.
const envFile = path.join(root, '.env');
const local = fs.existsSync(envFile) ? parseEnv(fs.readFileSync(envFile)) : {};
const mine = SECRETS.map(k => local[k]).filter(v => v && v.length >= 12); // shorter dummy keys match ordinary words
const leaks = text => KEY.test(text) || mine.some(v => text.includes(v));
const badName = f => { const n = path.posix.basename(f); return (/^\.env($|\.)/i.test(n) && n !== '.env.example') || /^env(\.txt)?$/i.test(n); };
const problems = new Set();

const list = (...a) => git('ls-files', '-z', ...a).toString().split('\0').filter(Boolean);
const tracked = new Set(list('--cached'));
for (const f of new Set([...tracked, ...list('--others', '--exclude-standard')])) {
  if (badName(f)) problems.add(f + ': private settings file would be uploaded');
  if (/\.pdf$/i.test(f) && f !== 'public/sample.pdf') problems.add(f + ': a PDF other than the sample. Is it private?');
  if (f.startsWith('public/vendor/')) continue;
  const versions = [];
  try { versions.push(fs.readFileSync(path.join(root, f))); } catch (e) { /* deleted locally */ }
  if (tracked.has(f)) versions.push(git('show', ':' + f)); // what is staged can differ from the file
  for (const v of versions) {
    const text = v.toString('utf8');
    if (leaks(text)) problems.add(f + ': contains something that looks like a key, or a secret from your .env');
    if (f === '.env.example') { const p = parseEnv(v); for (const k of SECRETS) if (p[k]) problems.add(f + ': ' + k + ' must be empty'); }
  }
}
// Deleted files stay in Git history.
let commits = false;
try { git('rev-parse', '--verify', 'HEAD'); commits = true; } catch (e) { /* nothing committed yet */ }
if (commits) {
  for (const f of git('log', '--all', '--name-only', '--pretty=format:').toString().split('\n'))
    if (f && badName(f)) problems.add(f + ': is in Git HISTORY');
  if (leaks(git('log', '--all', '-p', '--no-color', '--no-ext-diff', '--', '.', ':(exclude)public/vendor').toString()))
    problems.add('Git HISTORY contains something that looks like a secret');
}
if (problems.size) {
  console.error('NOT safe to push:\n  - ' + [...problems].join('\n  - ') + '\nIf a real secret was ever pushed, revoke or change it. Deleting the file is not enough.');
  process.exit(1);
}
console.log('No problems found. (This check knows common key formats and the secrets in your .env, not every possible secret.)');
