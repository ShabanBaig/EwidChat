'use strict';
/* Reads .env however a text editor saved it, and explains what is wrong when settings are missing. */
const fs = require('node:fs');
const path = require('node:path');
const SECRETS = ['ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY', 'CUSTOM_API_KEY', 'APP_PASSWORD'];

/* Removes things you can't see that make a correct password or key fail:
   hidden characters, outer spaces, and two ways of encoding the same accented letter. */
const cleanSecret = v => String(v || '').normalize('NFC').replace(/[​-‍⁠﻿]/g, '').trim();

function decode(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return buffer.subarray(2).toString('utf16le');
  if (buffer[0] === 0xfe && buffer[1] === 0xff) return Buffer.from(buffer.subarray(2)).swap16().toString('utf16le');
  return buffer.toString('utf8').replace(/^﻿/, '');
}
const LINE = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=(.*)$/;

function parseEnv(buffer, duplicates) {
  const out = {};
  for (const line of decode(buffer).split(/\r\n|\r|\n/)) {
    const m = LINE.exec(line);
    if (!m) continue;
    const name = m[1], secret = SECRETS.includes(name);
    let v = m[2].trim();
    // Straight quotes, or the curly pairs some editors substitute for them.
    const quoted = /^(?:"(.*?)"|'(.*?)'|“(.*?)[“”]|‘(.*?)[‘’])\s*(?:#.*)?$/.exec(v);
    if (quoted) v = quoted.slice(1).find(x => x !== undefined);
    // A # starts a comment only after a space. Passwords and keys keep the whole line.
    else if (!secret || v.startsWith('#')) v = v.replace(/(^|\s+)#.*$/, '').trim();
    if (secret) v = cleanSecret(v);
    if (name in out) {
      if (duplicates) duplicates.add(name);
      if (v === '') continue; // an empty repeat doesn't erase a filled-in line
    }
    out[name] = v;
  }
  return out;
}

/* Values already set by your computer or host win over .env. Empty ones count as not set. */
function loadEnv(dir, env) {
  const file = path.join(dir, '.env');
  if (!fs.existsSync(file)) return { file, found: false, overridden: [], duplicates: [] };
  const duplicates = new Set(), overridden = [];
  const values = parseEnv(fs.readFileSync(file), duplicates);
  for (const [k, v] of Object.entries(values)) {
    if (v === '') continue;
    if (!String(env[k] || '').trim()) env[k] = v;
    else if (cleanSecret(env[k]) !== cleanSecret(v)) overridden.push(k);
  }
  return { file, found: true, values, overridden, duplicates: [...duplicates] };
}

/* Mistakes in hand-typed lines. Messages name the setting, never its value. */
function typingMistakes(buffer) {
  const out = [];
  for (const line of decode(buffer).split(/\r\n|\r|\n/)) {
    const off = /^\s*#\s*([A-Z_]*(?:API_KEY|APP_PASSWORD))\s*=\s*[^\s#]\S*\s*$/.exec(line);
    if (off) { out.push('A filled-in ' + off[1] + ' line starts with #, so it is ignored. Remove the # at the start.'); continue; }
    const wrong = /^\s*((?:[a-z]+_)?(?:api_key|app_password))\s*([=:])/i.exec(line);
    if (wrong && (wrong[2] === ':' || wrong[1] !== wrong[1].toUpperCase())) {
      out.push('The ' + wrong[1].toUpperCase() + ' line is written wrongly, so it is ignored. Use capital letters and =, like NAME=value.'); continue;
    }
    const m = LINE.exec(line);
    if (!m || !SECRETS.includes(m[1])) continue;
    const v = m[2].trim(), quoted = /^(?:"[^"]*"|'[^']*'|“.*?[“”]|‘.*?[‘’])\s*(?:#.*)?$/.test(v);
    if (!v || quoted || v.startsWith('#')) continue;
    if (/\s#/.test(v)) out.push(m[1] + ' has a space and # after it. All of that is treated as part of the value. Delete the note.');
    if (/^["'“‘]|["'”’]$/.test(v)) out.push(m[1] + ' has a quote mark on only one side. It is treated as part of the value. Remove it.');
    if (/[;,]$/.test(v)) out.push(m[1] + ' ends with ; or , which is treated as part of the value. Remove it if you did not mean it.');
  }
  return out;
}

/* Plain-language hints. Never includes any value. */
function hints(dir, info) {
  const out = [];
  if (info.found) out.push('Read settings file: ' + info.file);
  else {
    out.push('There is no file named .env in: ' + dir);
    const wrong = fs.readdirSync(dir).filter(n => /^(\.env\.txt|\.env\.env|env|env\.txt|\.env\.example\.txt|env\.example)$/i.test(n));
    if (wrong.length) out.push('Found "' + wrong.join('", "') + '". Rename your file to exactly .env');
  }
  for (const k of info.overridden || []) out.push('WARNING: ' + k + ' is also set in your computer or host settings, with a different value. That one is used, NOT the one in .env. Remove it there, or close this terminal and open a new one.');
  for (const k of info.duplicates || []) out.push('WARNING: ' + k + ' appears more than once in .env. The last filled-in line is used. Keep only one.');
  if (info.found) for (const w of typingMistakes(fs.readFileSync(path.join(dir, '.env')))) out.push('WARNING: ' + w);
  const example = path.join(dir, '.env.example');
  if (fs.existsSync(example)) {
    const v = parseEnv(fs.readFileSync(example));
    const filled = SECRETS.filter(k => v[k]);
    if (filled.length) out.push('WARNING: .env.example contains ' + filled.join(', ') + '. The app does not read that file, and Git WOULD upload it. Move these lines into .env and clear them in .env.example.');
  }
  return out;
}

/* Sets values in .env text, replacing every existing line for each name. */
function updateEnvText(text, changes) {
  const done = new Set(), out = [];
  for (const line of text.split(/\r\n|\r|\n/)) {
    const m = LINE.exec(line);
    if (!m || !(m[1] in changes)) { out.push(line); continue; }
    if (!done.has(m[1])) out.push(m[1] + '=' + changes[m[1]]);
    done.add(m[1]);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  for (const [k, v] of Object.entries(changes)) if (!done.has(k)) out.push(k + '=' + v);
  return out.join('\n') + '\n';
}

module.exports = { parseEnv, loadEnv, hints, cleanSecret, decode, updateEnvText, SECRETS };
