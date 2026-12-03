/* Voice for EwidChat: speak a question, hear the answer, or talk back and forth.
   Uses only the speech features built into the browser. No key and no package needed.
   Runs in the browser (window.EwidVoice) and in Node (for tests). */
(function (root) {
  'use strict';

  const LANGUAGES = [
    ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['ur-PK', 'اردو'], ['hi-IN', 'हिन्दी'], ['ar-SA', 'العربية'],
    ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['pt-BR', 'Português'], ['zh-CN', '中文（普通话）']
  ];

  const PROBLEMS = {
    'not-allowed': "The microphone is blocked. Allow it in your browser's site settings, then try again.",
    'service-not-allowed': "This browser didn't allow speech recognition. Check its microphone and dictation settings.",
    'audio-capture': 'No microphone was found. Connect one and try again.',
    network: "The browser's speech service couldn't be reached. Check your internet.",
    'language-not-supported': "This browser can't listen in that language. Choose another one.",
    'no-speech': "I didn't hear anything.",
    failed: "Voice input couldn't start. Try again, or type your question."
  };

  const STOP_WORDS = /^\s*(stop|stop listening|stop voice chat|goodbye)\s*[.!]?\s*$/i;

  // What to read aloud. Fixed app phrases are English; document answers use the chosen language.
  function spokenParts(r) {
    if (r.status === 'not_found') return [{ text: "I don't know. I couldn't find this in your documents.", english: true }];
    const parts = r.claims.map(c => ({ text: c.text }));
    if (r.status === 'partial') {
      if (r.missing) parts.push({ text: "I don't know the rest.", english: true }, { text: r.missing });
      else parts.push({ text: 'This answer may be incomplete.', english: true });
    }
    const sources = new Map();
    for (const c of r.claims) for (const e of c.evidence) {
      const name = String(e.docName).replace(/\.pdf\b/i, '');
      if (!sources.has(name)) sources.set(name, new Set());
      sources.get(name).add(e.page);
    }
    const list = [...sources].map(([name, pages]) => name + ', page ' + [...pages].join(' and page '));
    if (list.length) parts.push({ text: 'Source: ' + list.join('. ') + '.', english: true });
    return parts;
  }

  // Long speech stops partway in some browsers, so read it in short pieces.
  function chunk(text, max = 180) {
    const out = [];
    let rest = String(text).replace(/\s+/g, ' ').trim();
    while (rest.length > max) {
      const head = rest.slice(0, max);
      let cut = 0;
      for (const m of head.matchAll(/[.!?;۔؟।](?=\s)|[。！？；]/g)) cut = m.index + 1;
      if (cut < max / 3) cut = head.lastIndexOf(' ') + 1 || max;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    if (rest) out.push(rest);
    return out;
  }

  // A matching voice, preferring one that runs on the device over an online one.
  function pickVoice(voices, lang) {
    const norm = s => String(s).toLowerCase().replace('_', '-');
    const base = norm(lang).split('-')[0];
    const same = voices.filter(v => norm(v.lang).split('-')[0] === base);
    const exact = same.filter(v => norm(v.lang) === norm(lang));
    for (const list of [exact, same]) {
      const found = list.find(v => v.localService) || list[0];
      if (found) return found;
    }
    return null;
  }

  function create(win) {
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    const synth = win.speechSynthesis;
    const Utterance = win.SpeechSynthesisUtterance;
    const canListen = !!Recognition;
    const canSpeak = !!(synth && Utterance);
    let heard = null, talking = null;
    if (canSpeak) synth.getVoices(); // some browsers load the list only after the first request

    // Resolves with { text } or { error }. error is 'aborted' when we stopped it ourselves.
    function listen(lang, onInterim) {
      stopListening();
      return new Promise(resolve => {
        let rec, text = '', error = '', done = false;
        const finish = value => { if (done) return; done = true; if (heard && heard.rec === rec) heard = null; resolve(value); };
        try {
          rec = new Recognition();
          rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
          rec.onresult = e => {
            let final = '', interim = '';
            for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (final += e.results[i][0].transcript) : (interim += e.results[i][0].transcript));
            text = final.trim();
            if (onInterim) onInterim((final + interim).trim());
          };
          rec.onerror = e => { error = e.error || 'failed'; };
          rec.onend = () => finish(error === 'aborted' ? { error } : text ? { text } : { error: error || 'no-speech' });
          heard = {
            rec,
            stop: () => rec.stop(), // keeps what was said so far
            abort: () => { rec.onresult = null; try { rec.abort(); } catch (e) { /* already stopped */ } finish({ error: 'aborted' }); }
          };
          rec.start();
        } catch (e) { finish({ error: 'failed' }); }
      });
    }
    function finishListening() { if (heard) { try { heard.stop(); } catch (e) { heard.abort(); } } }
    function stopListening() { if (heard) heard.abort(); }

    // Resolves with { done } , { cancelled } or { done, noVoice } when this device lacks the language.
    function speak(parts, lang) {
      stopSpeaking();
      if (!canSpeak) return Promise.resolve({ cancelled: true });
      return new Promise(resolve => {
        const voices = synth.getVoices();
        const queue = [];
        let noVoice = false;
        for (const p of parts) {
          const want = p.english ? 'en-US' : lang;
          const voice = pickVoice(voices, want);
          if (!voice && voices.length) { noVoice = true; continue; }
          for (const text of chunk(p.text)) queue.push({ text, lang: want, voice });
        }
        const job = { over: false, timer: 0, current: null };
        const end = value => { if (job.over) return; job.over = true; win.clearTimeout(job.timer); if (talking === job) talking = null; resolve(value); };
        job.cancel = () => { end({ cancelled: true }); synth.cancel(); };
        talking = job;
        const next = () => {
          if (job.over) return;
          const item = queue.shift();
          if (!item) return end(noVoice ? { done: true, noVoice: true } : { done: true });
          const u = new Utterance(item.text);
          u.lang = item.lang; if (item.voice) u.voice = item.voice;
          let moved = false;
          const once = () => { if (moved) return; moved = true; win.clearTimeout(job.timer); next(); };
          u.onend = once; u.onerror = once;
          job.current = u; // keeping a reference stops some browsers dropping the end event
          job.timer = win.setTimeout(once, 6000 + item.text.length * 160); // in case no event arrives
          synth.speak(u);
        };
        next();
      });
    }
    function stopSpeaking() { if (talking) talking.cancel(); }

    return { canListen, canSpeak, listen, finishListening, stopListening, speak, stopSpeaking, stopAll: () => { stopListening(); stopSpeaking(); } };
  }

  const Voice = { LANGUAGES, PROBLEMS, STOP_WORDS, spokenParts, chunk, pickVoice, create };
  if (typeof module === 'object' && module.exports) module.exports = Voice;
  else root.EwidVoice = Voice;
})(typeof window === 'undefined' ? this : window);
