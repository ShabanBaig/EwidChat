'use strict';
/* npm run password            make a new random password and save it in .env
   npm run password -- "text"  use your own (12+ characters)
   npm run password -- off     no password (this computer only) */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { decode, updateEnvText, parseEnv, cleanSecret } = require('../lib/env.js');
const root = path.join(__dirname, '..');
const file = path.join(root, '.env');

const args = process.argv.slice(2);
if (args.length > 1) { console.error('Put your password in quotes:  npm run password -- "your password"'); process.exit(1); }
const off = args[0] === 'off';
const password = off ? '' : args.length ? cleanSecret(args[0]) : crypto.randomBytes(15).toString('base64url');
if (!off && (password.length < 12 || /["\r\n]/.test(password))) { console.error('The password needs 12 or more characters and no " marks. Nothing was changed.'); process.exit(1); }

const source = fs.existsSync(file) ? file : path.join(root, '.env.example');
const changes = off ? { APP_PASSWORD: '', ALLOW_NO_PASSWORD: 'true', HOST: '127.0.0.1', TRUST_PROXY: 'false' }
  : { APP_PASSWORD: '"' + password + '"', ALLOW_NO_PASSWORD: 'false' };
const text = updateEnvText(decode(fs.readFileSync(source)), changes);
fs.writeFileSync(file, text, { mode: 0o600 });
if (parseEnv(Buffer.from(text)).APP_PASSWORD !== (off ? '' : password)) { console.error('Could not save the password correctly. Check .env.'); process.exit(1); }

if (off) console.log('Password turned OFF. The app now works only on this computer (HOST=127.0.0.1).\nDo not use this on a hosted server or behind a tunnel.');
else console.log('Password saved in .env' + (args.length ? '.' : ':\n\n    ' + password + '\n\nCopy it somewhere safe. Keep this screen private.'));
if (String(process.env.APP_PASSWORD || '').trim()) console.log('\nWARNING: APP_PASSWORD is also set in your computer settings and would be used instead. Remove it there.');
console.log('\nNow restart the app: press Ctrl+C, then run npm start');
