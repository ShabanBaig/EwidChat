'use strict';
/* npm run check: shows what the app can read. Prints no secret values and makes no API calls. */
const path = require('node:path');
const { loadEnv, hints, SECRETS } = require('../lib/env.js');
const { loadConfig } = require('../server.js');
const dir = path.join(__dirname, '..');
const info = loadEnv(dir, process.env);
console.log('Node ' + process.version);
for (const h of hints(dir, info)) console.log(h);
for (const k of SECRETS) console.log('  ' + k.padEnd(20) + (String(process.env[k] || '').trim() ? 'filled in' : 'empty'));
try {
  const c = loadConfig(process.env);
  console.log(c.password ? 'Password: ON, ' + c.password.length + ' characters (check this matches what you type)' : 'Password: OFF (this computer only)');
  console.log('\nSettings OK. Provider: ' + c.provider.name + ', model: ' + c.provider.answerModel + '\nNext: npm run live-test (checks that the key really works), then npm start');
} catch (e) { console.log('\nProblem: ' + e.message); process.exit(1); }
