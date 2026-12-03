const test = require('node:test'), assert = require('node:assert');
const Voice = require('../public/voice.js');
const { loadConfig } = require('../server.js');

const answer = { status: 'answered', claims: [
  { text: 'Staff get 22 days.', evidence: [{ docName: 'Handbook.pdf', page: 2 }] },
  { text: 'Five days carry over.', evidence: [{ docName: 'Handbook.pdf', page: 2 }, { docName: 'Handbook.pdf', page: 3 }] }
] };

test('spoken answer reads the statements, then each source once', () => {
  const parts = Voice.spokenParts(answer, 'en-US');
  assert.deepEqual(parts.map(p => p.text), ['Staff get 22 days.', 'Five days carry over.', 'Source: Handbook, page 2 and page 3.']);
});

test('spoken answer says I don\'t know, in full or for the rest', () => {
  assert.match(Voice.spokenParts({ status: 'not_found', claims: [] })[0].text, /^I don't know\./);
  const part = Voice.spokenParts({ ...answer, status: 'partial', missing: 'Sick leave.' }).map(p => p.text);
  assert(part.includes("I don't know the rest.") && part.includes('Sick leave.'));
  assert(Voice.spokenParts({ ...answer, status: 'partial', missing: '' }).some(p => p.text === 'This answer may be incomplete.'));
});

test('long text is split into short pieces without losing words', () => {
  const text = 'This sentence is about notice periods and rent. '.repeat(20).trim();
  const pieces = Voice.chunk(text);
  assert(pieces.length > 1 && pieces.every(p => p.length <= 180));
  assert.equal(pieces.join(' '), text);
  assert.equal(Voice.chunk('x'.repeat(500)).join(''), 'x'.repeat(500));
  assert.deepEqual(Voice.chunk('   '), []);
});

test('a voice on the device is preferred, and a missing language gives none', () => {
  const voices = [{ name: 'online', lang: 'en-US', localService: false }, { name: 'local', lang: 'en_US', localService: true }, { name: 'gb', lang: 'en-GB', localService: true }];
  assert.equal(Voice.pickVoice(voices, 'en-US').name, 'local');
  assert.equal(Voice.pickVoice(voices, 'en-GB').name, 'gb');
  assert.equal(Voice.pickVoice(voices, 'ur-PK'), null);
});

// A pretend browser: the test decides what the microphone and the speaker do.
function fakeWindow({ voices = [], silent = false } = {}) {
  const log = { spoken: [], recognitions: [] };
  class Rec { constructor() { log.recognitions.push(this); } start() {} stop() { this.onend(); } abort() {} }
  const win = {
    webkitSpeechRecognition: Rec, setTimeout, clearTimeout,
    SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
    speechSynthesis: { getVoices: () => voices, cancel() {}, speak(u) { log.spoken.push(u); if (!silent) setImmediate(() => u.onend()); } }
  };
  return { win, log };
}
const results = (...items) => ({ results: items.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })) });

test('listening returns the final words and shows words as they arrive', async () => {
  const { win, log } = fakeWindow(), seen = [];
  const pending = Voice.create(win).listen('ur-PK', t => seen.push(t));
  const rec = log.recognitions[0];
  rec.onresult(results(['how much ', false])); rec.onresult(results(['how much notice', true])); rec.onend();
  assert.deepEqual(await pending, { text: 'how much notice' });
  assert.equal(rec.lang, 'ur-PK');
  assert.deepEqual(seen, ['how much', 'how much notice']);
});

test('listening reports a blocked microphone, silence, and a stop', async () => {
  const { win, log } = fakeWindow(), voice = Voice.create(win);
  let p = voice.listen('en-US'); log.recognitions[0].onerror({ error: 'not-allowed' }); log.recognitions[0].onend();
  assert.deepEqual(await p, { error: 'not-allowed' });
  p = voice.listen('en-US'); log.recognitions[1].onend();
  assert.deepEqual(await p, { error: 'no-speech' });
  p = voice.listen('en-US'); voice.stopListening();
  assert.deepEqual(await p, { error: 'aborted' });
});

test('speaking reads every piece, can be stopped, and reports a missing voice', async () => {
  const a = fakeWindow();
  assert.deepEqual(await Voice.create(a.win).speak([{ text: 'One.' }, { text: 'Two.' }], 'en-US'), { done: true });
  assert.deepEqual(a.log.spoken.map(u => u.text), ['One.', 'Two.']);
  const b = fakeWindow({ silent: true }), voice = Voice.create(b.win);
  const p = voice.speak([{ text: 'One.' }, { text: 'Two.' }], 'en-US'); voice.stopSpeaking();
  assert.deepEqual(await p, { cancelled: true });
  assert.equal(b.log.spoken.length, 1);
  const c = fakeWindow({ voices: [{ lang: 'en-US', localService: true }] });
  assert.deepEqual(await Voice.create(c.win).speak([{ text: 'جواب' }, { text: 'Source.', english: true }], 'ur-PK'), { done: true, noVoice: true });
  assert.deepEqual(c.log.spoken.map(u => u.text), ['Source.']);
});

test('a browser without speech features is detected', () => {
  const voice = Voice.create({});
  assert.equal(voice.canListen, false); assert.equal(voice.canSpeak, false);
});

test('VOICE=false switches voice off; anything else leaves it on', () => {
  const env = { ANTHROPIC_API_KEY: 'k', APP_PASSWORD: 'correct-horse-battery' };
  assert.equal(loadConfig(env).voice, true);
  assert.equal(loadConfig({ ...env, VOICE: ' False ' }).voice, false);
});


test('voice language list covers a broad multilingual set', () => {
  assert(Voice.LANGUAGES.length >= 20);
  for (const code of ['en-US','ur-PK','hi-IN','ar-SA','es-ES','fr-FR','de-DE','pt-BR','zh-CN','ja-JP','ko-KR','it-IT','ru-RU','tr-TR','bn-BD','pa-IN','id-ID','nl-NL','pl-PL','th-TH','vi-VN']) assert(Voice.LANGUAGES.some(([lang]) => lang === code));
});

test('fixed spoken phrases and source labels follow the selected language', () => {
  const ur = Voice.spokenParts({ status: 'not_found', claims: [] }, 'ur-PK');
  assert.match(ur[0].text, /مجھے نہیں معلوم/);
  const es = Voice.spokenParts(answer, 'es-ES');
  assert.match(es.at(-1).text, /^Fuente:/);
  const hi = Voice.spokenParts({ ...answer, status: 'partial', missing: '' }, 'hi-IN');
  assert.match(hi.at(-1).text, /स्रोत:/);
});

test('voice chat stop phrases are recognized in the selected language', () => {
  assert.equal(Voice.isStopCommand('goodbye', 'en-US'), true);
  assert.equal(Voice.isStopCommand('ختم', 'ur-PK'), true);
  assert.equal(Voice.isStopCommand('停止', 'zh-CN'), true);
  assert.equal(Voice.isStopCommand('continue', 'en-US'), false);
});

test('natural and neural device voices are preferred over basic voices', () => {
  const voices = [{ name: 'Compact', lang: 'en-US' }, { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' }];
  assert.equal(Voice.pickVoice(voices, 'en-US').name, 'Microsoft Aria Online (Natural)');
});


test('Live Talk is enabled only when voice is on and an OpenAI API key is configured', () => {
  const env = { PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'anthropic-key', APP_PASSWORD: 'correct-horse-battery' };
  assert.equal(loadConfig(env).liveTalk, false);
  assert.equal(loadConfig({ ...env, OPENAI_API_KEY: 'openai-key' }).liveTalk, true);
  assert.equal(loadConfig({ ...env, OPENAI_API_KEY: 'openai-key', VOICE: 'false' }).liveTalk, false);
});
