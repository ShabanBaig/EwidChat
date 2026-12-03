import * as pdfjsLib from './vendor/pdfjs/pdf.min.mjs';
import { createLiveTalk } from './live.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
const vendor = dir => new URL('./vendor/pdfjs/' + dir + '/', import.meta.url).href;
const Core = window.EwidCore;
const Voice = window.EwidVoice, voice = Voice.create(window);
let voiceOn = false, liveEnabled = false, voiceAllowed = false, afterAllow = null, chatting = false, listening = false, reading = false, speakingButton = null, voiceTurn = 0;
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const MAX_FILE = 40 * 1024 * 1024, MAX_PAGES = 800;
let docs = [], history = [], nextId = 1, running = null, loading = 0, ready = false, needsPassword = false, viewToken = 0;

/* ---------- PDF reading ---------- */
// Rebuild page text from positioned items, remembering which characters each item produced.
function assemble(items) {
  let text = ''; const spans = []; let last = null;
  for (const it of items) {
    if (typeof it.str !== 'string') continue;
    if (it.str) {
      if (last && text && !/\s$/.test(text)) {
        const h = Math.max(it.height, last.height, 1);
        if (Math.abs(it.transform[5] - last.transform[5]) > h * .5) text += '\n';
        else if (!/^\s/.test(it.str) && it.transform[4] - (last.transform[4] + last.width) > h * .15) text += ' ';
      }
      spans.push({ s: text.length, e: text.length + it.str.length, item: it });
      text += it.str; last = it;
    }
    if (it.hasEOL && !text.endsWith('\n')) text += '\n';
  }
  return { text, spans };
}

async function readPdf(data, name, isSample) {
  const pdf = await pdfjsLib.getDocument({ data, isEvalSupported: false, cMapUrl: vendor('cmaps'), cMapPacked: true, standardFontDataUrl: vendor('standard_fonts'), wasmUrl: vendor('wasm') }).promise;
  if (pdf.numPages > MAX_PAGES) { pdf.loadingTask.destroy(); throw new Error('has more than ' + MAX_PAGES + ' pages. Split it into smaller files.'); }
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const content = await page.getTextContent();
    const { text, spans } = assemble(content.items);
    pages.push({ n, text, spans });
  }
  return { id: nextId++, name, pdf, pages, isSample };
}

const note = (text, cls) => $('notes').append(el('p', cls || 'err', text));

async function addFiles(files) {
  stopVoice();
  $('notes').replaceChildren();
  for (const f of files) {
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { note(f.name + ' is not a PDF.'); continue; }
    if (f.size > MAX_FILE) { note(f.name + ' is over 40 MB.'); continue; }
    loading++; sync(); const status = el('p', 'muted', 'Reading ' + f.name + '…'); $('notes').append(status);
    try {
      const doc = await readPdf(new Uint8Array(await f.arrayBuffer()), f.name, false);
      // The sample must never mix with real documents, and its chat must not carry over.
      if (docs.some(d => d.isSample)) { docs.filter(d => d.isSample).forEach(drop); newChat(); }
      if (docs.some(d => d.name === doc.name)) { let k = 2; while (docs.some(d => d.name === doc.name + ' (' + k + ')')) k++; doc.name += ' (' + k + ')'; }
      docs.push(doc);
    } catch (e) {
      note(e && e.name === 'PasswordException' ? f.name + ' is password protected. Remove the password and add it again.'
        : f.name + ': ' + (e && e.message || 'could not be read.'));
    }
    status.remove(); loading--; renderDocs();
  }
}

function drop(doc) { docs = docs.filter(d => d !== doc); doc.pdf.loadingTask.destroy(); closeViewer(); }

function renderDocs() {
  // The welcome text and example questions only make sense while the sample is loaded.
  const sampleLoaded = docs.some(d => d.isSample);
  if (!loading) {
    $('suggest').hidden = !sampleLoaded;
    $('introtext').textContent = sampleLoaded
      ? "If the documents don't contain the answer, EwidChat says it doesn't know. A fictional sample handbook is loaded so you can try both cases. It is removed when you add your own PDF."
      : (docs.length ? "If your documents don't contain the answer, EwidChat says it doesn't know." : 'Add a PDF to start.');
  }
  document.querySelector('.label').hidden = !docs.length;
  $('docs').replaceChildren(...docs.map(d => {
    const li = el('li'), info = el('div', 'info');
    const empty = d.pages.filter(p => !p.text.trim()).length;
    info.append(el('div', null, d.name), el('div', 'muted', d.pages.length + (d.pages.length === 1 ? ' page' : ' pages') + (d.isSample ? ' · fictional example' : '')));
    if (empty) info.append(el('div', 'warn', empty === d.pages.length ? 'No readable text. This looks like a scan; run OCR on it first.' : empty + ' page(s) have no readable text and cannot be searched.'));
    const open = el('button', 'cite', 'View'); open.type = 'button'; open.onclick = () => showSource({ docId: d.id, page: 1 });
    info.append(open);
    const x = el('button', null, '×'); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + d.name);
    x.disabled = !!running; x.onclick = () => { drop(d); newChat(); renderDocs(); };
    x.title = 'Remove'; li.append(info, x); return li;
  }));
  sync();
}

/* ---------- source viewer ---------- */
function closeViewer() { viewToken++; $('app').classList.remove('viewing'); document.querySelectorAll('.cite[aria-pressed]').forEach(b => b.removeAttribute('aria-pressed')); }

async function showSource(ev, pageNo) {
  const doc = docs.find(d => d.id === ev.docId);
  const body = $('vbody'), token = ++viewToken;
  $('app').classList.add('viewing');
  body.replaceChildren();
  if (!doc) { $('vtitle').textContent = ev.docName || 'Source'; body.append(el('p', null, 'This document was removed. The quoted text was:'), el('blockquote', null, ev.quote)); return; }
  const n = pageNo || ev.page, page = doc.pages[n - 1];
  $('vtitle').textContent = doc.name + ', page ' + n + ' of ' + doc.pages.length;
  const nav = el('div', 'cites');
  for (const [label, to] of [['Previous page', n - 1], ['Next page', n + 1]]) {
    const b = el('button', null, label); b.type = 'button'; b.disabled = to < 1 || to > doc.pages.length;
    b.onclick = () => showSource(ev, to); nav.append(b);
  }
  body.append(nav);
  const hit = ev.quote && n === ev.page ? Core.findQuote(page.text, ev.quote) : null;
  if (hit) body.append(el('blockquote', null, ev.quote));
  const wrap = el('div'); wrap.id = 'pagewrap'; body.append(wrap);
  const details = el('details'), pre = el('pre'); details.append(el('summary', null, 'Extracted text of this page'), pre); body.append(details);
  if (hit) pre.append(page.text.slice(0, hit.start), el('mark', null, page.text.slice(hit.start, hit.end)), page.text.slice(hit.end));
  else pre.textContent = page.text || 'No readable text on this page.';
  try {
    const p = await doc.pdf.getPage(n);
    const vp = p.getViewport({ scale: 1.6 });
    const canvas = el('canvas'); canvas.width = vp.width; canvas.height = vp.height;
    await p.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    if (token !== viewToken) return;
    wrap.append(canvas);
    if (hit) {
      let first = null;
      for (const sp of page.spans) {
        if (sp.e <= hit.start || sp.s >= hit.end) continue;
        const t = sp.item.transform, h = sp.item.height || Math.hypot(t[2], t[3]);
        // Trim the box to the quoted share of this text run (approximate for proportional fonts).
        const len = sp.e - sp.s, a = Math.max(0, hit.start - sp.s) / len, z = Math.min(len, hit.end - sp.s) / len;
        const x = t[4] + sp.item.width * a, w = sp.item.width * (z - a);
        const [x1, y1] = vp.convertToViewportPoint(x, t[5] - h * .25), [x2, y2] = vp.convertToViewportPoint(x + w, t[5] + h * .9);
        const box = el('div', 'hl');
        Object.assign(box.style, { left: Math.min(x1, x2) / vp.width * 100 + '%', top: Math.min(y1, y2) / vp.height * 100 + '%', width: Math.abs(x2 - x1) / vp.width * 100 + '%', height: Math.abs(y2 - y1) / vp.height * 100 + '%' });
        wrap.append(box); first = first || box;
      }
      if (first) first.scrollIntoView({ block: 'center' });
    }
  } catch (e) {
    if (token === viewToken) { wrap.remove(); details.open = true; body.append(el('p', 'warn', 'The page image could not be drawn. The extracted text is shown.')); }
  }
}

/* ---------- server ---------- */
const stored = () => { try { return sessionStorage.getItem('ewidchat-password') || ''; } catch (e) { return ''; } };
let password = stored();
const headers = () => ({ 'content-type': 'application/json', 'x-app-password': encodeURIComponent(password) });

// The reply is one JSON object per line: progress stages, then a result or an error.
async function requestAnswer(payload, signal, onStage) {
  let res;
  try { res = await fetch('api/ask', { method: 'POST', headers: headers(), body: JSON.stringify(payload), signal }); }
  catch (e) { throw { code: 'network' }; }
  if (!res.ok) { const d = await res.json().catch(() => ({})); throw { code: d.code || (res.status === 413 ? 'too_large' : 'server_error') }; }
  const reader = res.body.getReader(), decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read().catch(() => { throw { code: 'network' }; });
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n'); buffer = lines.pop();
    for (const l of lines) {
      if (!l.trim()) continue;
      const m = JSON.parse(l);
      if (m.type === 'stage') onStage(m.text);
      if (m.type === 'result') return m.result;
      if (m.type === 'error') throw { code: m.code };
    }
  }
  throw { code: 'network' };
}

const showGate = on => { $('gate').hidden = !on; $('login').hidden = !on; $('shell').inert = on; };

function lock(message) {
  stopVoice();
  ready = false; password = '';
  try { sessionStorage.removeItem('ewidchat-password'); } catch (e) {}
  if (running) running.abort();
  $('model').hidden = true; $('lock').hidden = true;
  showGate(true); $('loginmsg').textContent = message || ''; $('password').focus(); sync();
}

async function login() {
  const res = await fetch('api/login', { method: 'POST', headers: headers() });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) return lock(ERRORS[d.code] || 'The server refused the request.');
  try { sessionStorage.setItem('ewidchat-password', password); } catch (e) {}
  ready = true; showGate(false); $('password').value = '';
  $('model').textContent = d.provider + ' · ' + d.model; $('model').title = $('model').textContent; $('model').hidden = false;
  $('lock').hidden = !needsPassword;
  sync();
}

function grow() { const t = $('input'); t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight, 140) + 'px'; }

/* ---------- chat ---------- */
const WHY = {
  model: "The passages read don't state the answer.",
  quotes: 'A draft answer was withheld because its quotes could not be found in the documents.',
  unsupported: 'A draft answer was withheld because the quoted text did not support it or did not answer the question.',
  no_match: 'The search found no matching passages.',
  no_text: 'None of the loaded documents has readable text.'
};
const ERRORS = {
  password: 'That password is wrong. Select "Show" to check what you typed.',
  locked: 'Too many wrong tries. Wait 10 minutes, or restart the server.',
  rate_limited: 'Too many questions in one minute. Wait a moment.',
  daily_limit: "This server's daily question limit is reached. It resets at 00:00 UTC.",
  server_busy: 'The server is busy. Try again in a moment.',
  too_large: 'These documents are too large to send. Remove some and try again.',
  bad_input: 'These documents or the question are over the limits (20 files, 2,000 pages, about 5 million characters).',
  bad_key: 'The AI provider rejected the API key. The server owner needs to check it.',
  no_credit: 'The AI provider account has no credit left. The server owner needs to add some.',
  bad_model: 'The AI model name was not found. The server owner needs to check it.',
  bad_request: 'The AI provider rejected the request. The server owner can see why in the server log.',
  provider_busy: 'The AI provider is rate limiting requests. Try again shortly.',
  provider_down: 'The AI provider had an error. Try again.',
  timeout: 'The AI provider took too long. Try again.',
  network: 'The connection failed. Check the server and your internet, then try again.',
  truncated: "The model's reply was cut off, so no answer is shown. Ask a narrower question.",
  invalid_json: "The model's reply couldn't be read, so no answer is shown. Try again.",
  refused: 'The model declined to answer this question.',
  local_only: 'This server has no password, so it only accepts requests from its own computer.',
  cancelled: 'Stopped.'
};

function asText(r) {
  if (r.status === 'not_found') return "I don't know. I couldn't find this in the documents.";
  const lines = r.claims.map(c => c.text + ' [' + [...new Set(c.evidence.map(e => e.docName + ', page ' + e.page))].join('; ') + ']');
  if (r.status === 'partial') lines.push(r.missing ? 'Not found: ' + r.missing : 'This answer may be incomplete.');
  return lines.join('\n');
}

function renderResult(box, r) {
  const scope = !r.pagesTotal ? 'No pages could be read.' : r.mode === 'full'
    ? (r.pagesTotal === 1 ? 'Read the 1 page that has text.' : 'Read all ' + r.pagesTotal + ' pages that have text.')
    : 'Large library: read ' + r.passagesRead + ' closest passages from ' + r.pagesRead + ' of ' + r.pagesTotal + ' pages.';
  if (r.status === 'not_found') {
    const u = el('div', 'unknown');
    u.append(el('strong', null, r.reason === 'no_text' ? "I don't know. There is no text to read." : "I don't know. I couldn't find this in your documents."), el('p', null, WHY[r.reason]));
    if (r.mode === 'search') u.append(el('p', null, 'Only part of the library was read. Try the wording the document would use.'));
    box.append(u);
  } else {
    for (const c of r.claims) {
      const d = el('div', 'claim'), cites = el('div', 'cites'), seen = new Set();
      d.append(el('p', null, c.text));
      for (const ev of c.evidence) {
        const key = ev.docId + '|' + ev.page + '|' + ev.quote; if (seen.has(key)) continue; seen.add(key);
        const b = el('button', 'cite', ev.docName + ' · page ' + ev.page); b.type = 'button'; b.title = ev.quote;
        b.onclick = () => { closeViewer(); b.setAttribute('aria-pressed', 'true'); showSource(ev); };
        cites.append(b);
      }
      d.append(cites); box.append(d);
    }
    if (r.status === 'partial') {
      const u = el('div', 'unknown');
      u.append(el('strong', null, r.missing || !r.removed ? "I don't know the rest." : 'This answer may be incomplete.'));
      if (r.missing) u.append(el('p', null, 'Not found in the passages read: ' + r.missing));
      if (r.removed) u.append(el('p', null, r.removed + ' draft statement(s) were removed because they failed the source checks.'));
      box.append(u);
    }
  }
  const foot = el('div', 'foot');
  foot.append(el('p', 'scope', scope + (r.unreadable && r.pagesTotal ? ' ' + r.unreadable + ' page(s) without readable text were not searched.' : '') + (r.status !== 'not_found' ? ' Select a page to check the quote.' : '')));
  const copy = el('button', 'copy', 'Copy'); copy.type = 'button';
  copy.onclick = async () => {
    try { await navigator.clipboard.writeText(asText(r)); copy.textContent = 'Copied'; }
    catch (e) { copy.textContent = 'Select the text to copy'; }
    setTimeout(() => { copy.textContent = 'Copy'; }, 2000);
  };
  if (voiceOn && voice.canSpeak) {
    const hear = el('button', 'copy listen', 'Listen'); hear.type = 'button';
    hear.onclick = () => {
      if (speakingButton === hear) return stopVoice();
      withVoiceAllowed(() => { stopVoice(); readAloud(Voice.spokenParts(r, lang()), hear); });
    };
    box.lastListen = hear; foot.append(hear);
  }
  foot.append(copy); box.append(foot);
}

async function ask(question) {
  if (running || loading || !ready || !docs.length || !question) return;
  const turn = el('div', 'turn'), status = el('p', 'status', 'Starting…');
  turn.append(el('p', 'q', question), status); $('log').append(turn); turn.scrollIntoView({ block: 'end' });
  const ctl = new AbortController(); running = ctl; $('input').value = ''; grow(); renderDocs();
  let outcome;
  try {
    const result = await requestAnswer({
      question, history, docs: docs.map(d => ({ id: d.id, name: d.name, pages: d.pages.map(p => ({ n: p.n, text: p.text })) }))
    }, ctl.signal, s => { status.textContent = s + '…'; });
    if (ctl.signal.aborted) throw { code: 'cancelled' };
    status.remove();
    const card = el('div', 'answer'); turn.append(card); renderResult(card, result);
    history.push({ question, answer: result.status === 'not_found' ? 'Not found in the documents.' : result.claims.map(c => c.text).join(' ').slice(0, 1200) });
    history = history.slice(-4);
    outcome = { result, button: card.lastListen };
  } catch (e) {
    const code = ctl.signal.aborted ? 'cancelled' : e && e.code;
    status.className = 'err';
    status.textContent = ERRORS[code] || 'Something went wrong. No answer is shown. Try again.';
    if (code !== 'cancelled') { const retry = el('button', null, 'Try again'); retry.type = 'button'; retry.onclick = () => { stopVoice(); turn.remove(); ask(question); }; turn.append(retry); }
    if (code === 'password') lock(ERRORS.password);
    outcome = { error: status.textContent, code };
  }
  running = null; renderDocs(); turn.scrollIntoView({ block: 'nearest' });
  return outcome;
}

function newChat() { stopVoice(); if (running) running.abort(); history = []; $('log').replaceChildren($('intro')); closeViewer(); }

/* ---------- voice ---------- */
const lang = () => $('lang').value;
const NO_LISTENING = "This browser can't take voice questions. You can still use Listen on answers.";
// With nothing else to report, a browser that can't listen keeps showing why.
const say = text => { $('voicestatus').textContent = text || (voice.canListen ? '' : NO_LISTENING); };
const liveTalk = createLiveTalk({ getHeaders: () => headers(), onStatus: text => { say(text); paintVoice(); } });
const canAsk = () => ready && !running && !loading && !!docs.length;

// Ask before the first use each time the page is opened, because the browser's speech service may be online.
function withVoiceAllowed(action) {
  if (voiceAllowed) return action();
  afterAllow = action; $('voiceask').hidden = false; $('voiceyes').focus();
}

function paintVoice() {
  if ($('live')) {
    $('live').textContent = liveTalk.active ? 'End Live Talk' : 'Live Talk';
    $('live').setAttribute('aria-pressed', String(liveTalk.active));
    $('live').disabled = !liveTalk.active && !ready;
  }
  $('mic').setAttribute('aria-pressed', String(listening));
  $('mic').title = listening ? 'Finish speaking' : 'Speak your question';
  $('mic').setAttribute('aria-label', $('mic').title);
  $('talk').setAttribute('aria-pressed', String(chatting));
  $('talk').textContent = chatting ? 'End voice chat' : 'Start voice chat';
  // While voice chat reads an answer, the microphone button skips to listening.
  $('mic').disabled = !listening && !(chatting && reading) && (chatting || !canAsk());
  if (chatting && reading) { $('mic').title = 'Skip reading and speak'; $('mic').setAttribute('aria-label', $('mic').title); }
  $('talk').disabled = !chatting && !canAsk();
}

// Stops the microphone and any reading. A question already being answered keeps going.
function stopVoice(message) {
  liveTalk.stop();
  voiceTurn++; chatting = false; listening = false; reading = false; afterAllow = null;
  voice.stopAll();
  if (speakingButton) { speakingButton.textContent = 'Listen'; speakingButton = null; }
  $('voiceask').hidden = true;
  say(message); paintVoice();
}

async function readAloud(parts, button) {
  if (button) { speakingButton = button; button.textContent = 'Stop reading'; }
  const out = await voice.speak(parts, lang());
  if (button && speakingButton === button) { button.textContent = 'Listen'; speakingButton = null; }
  if (out.noVoice) say('This device has no voice for part of the answer. Read it on screen.');
  return out;
}

async function listenOnce() {
  const turn = voiceTurn, before = $('input').value;
  listening = true; paintVoice(); say('Listening… speak now.');
  const out = await voice.listen(lang(), text => { if (turn === voiceTurn) { $('input').value = text.slice(0, 2000); grow(); } });
  if (turn !== voiceTurn) return null;
  listening = false; paintVoice();
  if (!out.text) { $('input').value = before; grow(); }
  return out;
}

// Microphone button: puts your words in the box, so you can check them before asking.
async function dictate() {
  stopVoice();
  const out = await listenOnce();
  if (!out) return;
  if (out.text) { $('input').value = out.text.slice(0, 2000); grow(); say('Check your question, then select Ask.'); $('send').focus(); }
  else say(Voice.PROBLEMS[out.error] || (out.error === 'aborted' ? '' : Voice.PROBLEMS.failed));
}

// Voice chat: listen, ask, read the answer, listen again.
async function voiceChat() {
  stopVoice(); chatting = true; paintVoice();
  const turn = voiceTurn, ended = () => turn !== voiceTurn;
  let silent = 0;
  while (!ended()) {
    if (!canAsk()) return stopVoice('Voice chat ended.');
    $('input').value = '';
    const out = await listenOnce();
    if (!out || ended()) return;
    if (!out.text) {
      if (out.error === 'no-speech' && ++silent < 2) continue;
      return stopVoice(out.error === 'no-speech' ? "Voice chat ended because I didn't hear anything." : Voice.PROBLEMS[out.error] || 'Voice chat ended.');
    }
    silent = 0;
    if (Voice.isStopCommand(out.text, lang())) { $('input').value = ''; grow(); return stopVoice('Voice chat ended.'); }
    say('Checking your documents…');
    const reply = await ask(out.text.slice(0, 2000));
    if (ended()) return;
    if (!reply || !reply.result) {
      stopVoice('Voice chat ended because of a problem.');
      if (reply && reply.error && reply.code !== 'cancelled') readAloud([{ text: reply.error, english: true }]);
      return;
    }
    say('Reading the answer. Select the microphone to skip.');
    reading = true; paintVoice();
    const spoken = await readAloud(Voice.spokenParts(reply.result, lang()), reply.button);
    if (ended()) return;
    reading = false; paintVoice();
    if (spoken.noVoice) await new Promise(r => setTimeout(r, 2500));
  }
}

function setupVoice() {
  if (!voiceOn) return;
  if (!voice.canListen && !voice.canSpeak && !liveEnabled) return;
  let saved = ''; try { saved = localStorage.getItem('ewidchat-voice-language') || ''; } catch (e) {}
  $('lang').replaceChildren(...Voice.LANGUAGES.map(([code, name]) => { const o = el('option', null, name); o.value = code; return o; }));
  const mine = String(navigator.language || 'en-US').toLowerCase();
  const match = Voice.LANGUAGES.find(l => l[0] === saved) || Voice.LANGUAGES.find(l => l[0].toLowerCase() === mine)
    || Voice.LANGUAGES.find(l => l[0].slice(0, 2) === mine.slice(0, 2));
  $('lang').value = match ? match[0] : 'en-US';
  $('voicebar').hidden = false;
  $('live').hidden = !liveEnabled;
  $('lang').hidden = !voice.canListen && !voice.canSpeak && !liveEnabled;
  $('mic').hidden = !voice.canListen;
  $('talk').hidden = !(voice.canListen && voice.canSpeak);
  say('');
}

function sync() {
  const send = $('send');
  send.textContent = running ? 'Stop' : 'Ask';
  send.disabled = !running && (!ready || !docs.length || !!loading);
  $('clear').disabled = !!running;
  $('file').disabled = !!running || !!loading;
  document.querySelectorAll('#suggest button').forEach(b => b.disabled = !!running || !ready || !docs.length || !!loading);
  paintVoice();
}

$('login').onsubmit = e => { e.preventDefault(); password = $('password').value; login().catch(() => lock(ERRORS.network)); };
$('lock').onclick = () => lock();
$('reveal').onclick = () => {
  const show = $('password').type === 'password';
  $('password').type = show ? 'text' : 'password';
  $('reveal').textContent = show ? 'Hide' : 'Show'; $('reveal').setAttribute('aria-pressed', String(show));
};
// A typed or checked question ends any listening or reading first.
function typed() { const q = $('input').value.trim(); stopVoice(); ask(q); }
$('mic').onclick = () => {
  if (listening) return voice.finishListening();
  if (chatting) return voice.stopSpeaking(); // skip the reading and listen again
  withVoiceAllowed(dictate);
};
$('talk').onclick = () => { if (chatting) stopVoice('Voice chat ended.'); else withVoiceAllowed(voiceChat); };
$('live').onclick = () => {
  if (liveTalk.active) { liveTalk.stop(); paintVoice(); return; }
  stopVoice();
  withVoiceAllowed(() => liveTalk.start(lang()));
};
$('voiceyes').onclick = () => { voiceAllowed = true; $('voiceask').hidden = true; const next = afterAllow; afterAllow = null; if (next) next(); };
$('voiceno').onclick = () => { afterAllow = null; $('voiceask').hidden = true; };
$('lang').onchange = () => { stopVoice(); try { localStorage.setItem('ewidchat-voice-language', lang()); } catch (e) {} };
document.addEventListener('visibilitychange', () => { if (document.hidden && (chatting || listening || speakingButton || liveTalk.active)) stopVoice('Voice stopped because you left this tab.'); });
window.addEventListener('pagehide', () => { voice.stopAll(); liveTalk.stop(); });
$('input').oninput = grow;
$('form').onsubmit = e => { e.preventDefault(); if (running) { stopVoice(); running.abort(); } else typed(); };
$('input').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!running) typed(); } };
$('clear').onclick = () => newChat();
$('vclose').onclick = closeViewer;
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f); };
const dz = $('drop');
for (const type of ['dragover', 'drop']) window.addEventListener(type, e => e.preventDefault());
dz.ondragover = () => dz.classList.add('over'); dz.ondragleave = () => dz.classList.remove('over');
window.addEventListener('drop', e => { dz.classList.remove('over'); if (ready && !running && !loading && e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]); });

for (const q of ['How many days of annual leave do full-time staff get?', 'Can contractors work remotely?', 'What is the parental leave policy?']) {
  const b = el('button', null, q); b.type = 'button'; b.onclick = () => { stopVoice(); ask(q); }; $('suggest').append(b);
}

(async () => {
  sync();
  loading++;
  try {
    const res = await fetch('sample.pdf');
    if (!res.ok) throw new Error('The sample could not be loaded.');
    const bin = new Uint8Array(await res.arrayBuffer());
    docs.push(await readPdf(bin, 'Sample handbook.pdf', true));
  } catch (e) { note(e.message || 'The sample could not be loaded.'); }
  loading--; renderDocs();
})();
(async () => {
  try {
    const config = await (await fetch('api/config')).json();
    needsPassword = config.needsPassword; voiceOn = config.voice !== false; liveEnabled = config.liveTalk === true; setupVoice();
    if (!needsPassword || password) await login();
    else lock();
  } catch (e) { note(ERRORS.network); }
})();
