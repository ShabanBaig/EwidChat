/* EwidChat voice: multilingual browser speech input and output.
   Voice quality and language availability depend on voices supplied by the browser/device. */
(function (root) {
  'use strict';

  const LANGUAGES = [
    ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['ur-PK', 'اردو'], ['hi-IN', 'हिन्दी'],
    ['ar-SA', 'العربية'], ['es-ES', 'Español'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'],
    ['pt-BR', 'Português (Brasil)'], ['zh-CN', '中文（普通话）'], ['ja-JP', '日本語'], ['ko-KR', '한국어'],
    ['it-IT', 'Italiano'], ['ru-RU', 'Русский'], ['tr-TR', 'Türkçe'], ['bn-BD', 'বাংলা'],
    ['pa-IN', 'ਪੰਜਾਬੀ'], ['id-ID', 'Bahasa Indonesia'], ['nl-NL', 'Nederlands'], ['pl-PL', 'Polski'],
    ['th-TH', 'ไทย'], ['vi-VN', 'Tiếng Việt']
  ];

  const COPY = {
    en: { unknown: "I don't know. I couldn't find this in your documents.", rest: "I don't know the rest.", partial: 'This answer may be incomplete.', source: 'Source', page: 'page', and: 'and' },
    ur: { unknown: 'مجھے نہیں معلوم۔ مجھے یہ بات آپ کی دستاویزات میں نہیں ملی۔', rest: 'باقی جواب کے بارے میں مجھے معلوم نہیں۔', partial: 'یہ جواب نامکمل ہو سکتا ہے۔', source: 'ماخذ', page: 'صفحہ', and: 'اور' },
    hi: { unknown: 'मुझे नहीं पता। यह जानकारी आपके दस्तावेज़ों में नहीं मिली।', rest: 'बाकी जानकारी मुझे नहीं मिली।', partial: 'यह जवाब अधूरा हो सकता है।', source: 'स्रोत', page: 'पृष्ठ', and: 'और' },
    ar: { unknown: 'لا أعرف. لم أجد هذه المعلومة في مستنداتك.', rest: 'لا أعرف بقية الإجابة.', partial: 'قد تكون هذه الإجابة غير مكتملة.', source: 'المصدر', page: 'الصفحة', and: 'و' },
    es: { unknown: 'No lo sé. No encontré esta información en tus documentos.', rest: 'No conozco el resto de la respuesta.', partial: 'Esta respuesta puede estar incompleta.', source: 'Fuente', page: 'página', and: 'y' },
    fr: { unknown: "Je ne sais pas. Je n'ai pas trouvé cette information dans vos documents.", rest: 'Je ne connais pas la suite de la réponse.', partial: 'Cette réponse est peut-être incomplète.', source: 'Source', page: 'page', and: 'et' },
    de: { unknown: 'Das weiß ich nicht. Ich habe diese Information in deinen Dokumenten nicht gefunden.', rest: 'Den Rest der Antwort weiß ich nicht.', partial: 'Diese Antwort ist möglicherweise unvollständig.', source: 'Quelle', page: 'Seite', and: 'und' },
    pt: { unknown: 'Não sei. Não encontrei essa informação nos seus documentos.', rest: 'Não sei o restante da resposta.', partial: 'Esta resposta pode estar incompleta.', source: 'Fonte', page: 'página', and: 'e' },
    zh: { unknown: '我不知道。我没有在你的文档中找到这项信息。', rest: '我不知道其余部分。', partial: '这个回答可能不完整。', source: '来源', page: '第', and: '和' },
    ja: { unknown: 'わかりません。この情報は文書内で見つかりませんでした。', rest: '残りの内容はわかりません。', partial: 'この回答は不完全な可能性があります。', source: '出典', page: 'ページ', and: 'と' },
    ko: { unknown: '잘 모르겠습니다. 문서에서 이 정보를 찾지 못했습니다.', rest: '나머지 답변은 확인할 수 없습니다.', partial: '답변이 불완전할 수 있습니다.', source: '출처', page: '페이지', and: '및' },
    it: { unknown: 'Non lo so. Non ho trovato questa informazione nei tuoi documenti.', rest: 'Non conosco il resto della risposta.', partial: 'Questa risposta potrebbe essere incompleta.', source: 'Fonte', page: 'pagina', and: 'e' },
    ru: { unknown: 'Я не знаю. Я не нашёл эту информацию в ваших документах.', rest: 'Остальную часть ответа подтвердить не удалось.', partial: 'Этот ответ может быть неполным.', source: 'Источник', page: 'страница', and: 'и' },
    tr: { unknown: 'Bilmiyorum. Bu bilgiyi belgelerinizde bulamadım.', rest: 'Yanıtın geri kalanını bilmiyorum.', partial: 'Bu yanıt eksik olabilir.', source: 'Kaynak', page: 'sayfa', and: 've' },
    bn: { unknown: 'আমি জানি না। আপনার নথিতে এই তথ্যটি খুঁজে পাইনি।', rest: 'বাকি উত্তরটি আমার জানা নেই।', partial: 'এই উত্তরটি অসম্পূর্ণ হতে পারে।', source: 'উৎস', page: 'পৃষ্ঠা', and: 'এবং' },
    pa: { unknown: 'ਮੈਨੂੰ ਨਹੀਂ ਪਤਾ। ਇਹ ਜਾਣਕਾਰੀ ਤੁਹਾਡੇ ਦਸਤਾਵੇਜ਼ਾਂ ਵਿੱਚ ਨਹੀਂ ਮਿਲੀ।', rest: 'ਬਾਕੀ ਜਵਾਬ ਬਾਰੇ ਮੈਨੂੰ ਨਹੀਂ ਪਤਾ।', partial: 'ਇਹ ਜਵਾਬ ਅਧੂਰਾ ਹੋ ਸਕਦਾ ਹੈ।', source: 'ਸਰੋਤ', page: 'ਸਫ਼ਾ', and: 'ਅਤੇ' },
    id: { unknown: 'Saya tidak tahu. Informasi ini tidak ditemukan dalam dokumen Anda.', rest: 'Saya tidak mengetahui sisa jawabannya.', partial: 'Jawaban ini mungkin belum lengkap.', source: 'Sumber', page: 'halaman', and: 'dan' },
    nl: { unknown: 'Dat weet ik niet. Ik heb deze informatie niet in je documenten gevonden.', rest: 'De rest van het antwoord weet ik niet.', partial: 'Dit antwoord is mogelijk onvolledig.', source: 'Bron', page: 'pagina', and: 'en' },
    pl: { unknown: 'Nie wiem. Nie znalazłem tej informacji w Twoich dokumentach.', rest: 'Nie znam pozostałej części odpowiedzi.', partial: 'Ta odpowiedź może być niepełna.', source: 'Źródło', page: 'strona', and: 'i' },
    th: { unknown: 'ฉันไม่ทราบ ไม่พบข้อมูลนี้ในเอกสารของคุณ', rest: 'ฉันไม่ทราบคำตอบส่วนที่เหลือ', partial: 'คำตอบนี้อาจไม่สมบูรณ์', source: 'แหล่งที่มา', page: 'หน้า', and: 'และ' },
    vi: { unknown: 'Tôi không biết. Tôi không tìm thấy thông tin này trong tài liệu của bạn.', rest: 'Tôi không biết phần còn lại của câu trả lời.', partial: 'Câu trả lời này có thể chưa đầy đủ.', source: 'Nguồn', page: 'trang', and: 'và' }
  };

  const STOP = {
    en: ['stop', 'stop listening', 'stop voice chat', 'goodbye'], ur: ['بند کرو', 'ختم', 'خدا حافظ'], hi: ['रुको', 'बंद करो', 'अलविदा'],
    ar: ['توقف', 'إيقاف', 'مع السلامة'], es: ['para', 'detener', 'adiós'], fr: ['arrête', 'stop', 'au revoir'],
    de: ['stopp', 'beenden', 'tschüss'], pt: ['parar', 'encerrar', 'tchau'], zh: ['停止', '结束', '再见'], ja: ['止めて', '終了', 'さようなら'],
    ko: ['그만', '종료', '안녕'], it: ['ferma', 'stop', 'addio'], ru: ['стоп', 'остановись', 'до свидания'], tr: ['dur', 'bitir', 'hoşça kal'],
    bn: ['থামো', 'বন্ধ করো', 'বিদায়'], pa: ['ਰੁਕੋ', 'ਬੰਦ ਕਰੋ', 'ਅਲਵਿਦਾ'], id: ['berhenti', 'akhiri', 'selamat tinggal'],
    nl: ['stop', 'beëindigen', 'tot ziens'], pl: ['stop', 'zakończ', 'do widzenia'], th: ['หยุด', 'จบ', 'ลาก่อน'], vi: ['dừng lại', 'kết thúc', 'tạm biệt']
  };

  const PROBLEMS = {
    'not-allowed': "The microphone is blocked. Allow it in your browser's site settings, then try again.",
    'service-not-allowed': "This browser didn't allow speech recognition. Check its microphone and dictation settings.",
    'audio-capture': 'No microphone was found. Connect one and try again.',
    network: "The browser's speech service couldn't be reached. Check your internet.",
    'language-not-supported': "This browser can't listen in that language. Choose another one.",
    'no-speech': "I didn't hear anything.", failed: 'Voice input could not start. Try again, or type your question.'
  };

  const baseLang = lang => String(lang || 'en-US').toLowerCase().split(/[-_]/)[0];
  const copyFor = lang => COPY[baseLang(lang)] || COPY.en;

  function spokenParts(r, lang = 'en-US') {
    const words = copyFor(lang);
    if (r.status === 'not_found') return [{ text: words.unknown }];
    const parts = r.claims.map(c => ({ text: c.text }));
    if (r.status === 'partial') {
      if (r.missing) parts.push({ text: words.rest }, { text: r.missing });
      else parts.push({ text: words.partial });
    }
    const sources = new Map();
    for (const c of r.claims) for (const e of c.evidence) {
      const name = String(e.docName).replace(/\.pdf\b/i, '');
      if (!sources.has(name)) sources.set(name, new Set());
      sources.get(name).add(e.page);
    }
    const list = [...sources].map(([name, pages]) => `${name}, ${words.page} ${[...pages].join(` ${words.and} ${words.page} `)}`);
    if (list.length) parts.push({ text: `${words.source}: ${list.join('. ')}.` });
    return parts;
  }

  function isStopCommand(text, lang) {
    const commands = STOP[baseLang(lang)] || STOP.en;
    const clean = String(text || '').trim().toLocaleLowerCase().replace(/[.!؟。！？]+$/u, '').trim();
    return commands.some(command => clean === command.toLocaleLowerCase());
  }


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

  // Prefer exact-language voices on-device where possible, then favor natural or neural voices.
  // Voice names vary by OS and browser; there is no reliable way to guarantee a premium voice is installed.
  function pickVoice(voices, lang) {
    const norm = s => String(s || '').toLowerCase().replace(/_/g, '-');
    const target = norm(lang), base = target.split('-')[0];
    const same = voices.filter(v => norm(v.lang).split('-')[0] === base);
    if (!same.length) return null;
    const exact = same.filter(v => norm(v.lang) === target);
    const candidates = exact.length ? exact : same;
    const score = v => {
      const name = norm(v.name);
      let points = norm(v.lang) === target ? 30 : 0;
      if (v.localService) points += 200;
      if (/neural|natural|premium|enhanced/.test(name)) points += 100;
      if (/microsoft|google|apple|siri/.test(name)) points += 25;
      if (/compact|espeak|mbrola|robot|default/.test(name)) points -= 80;
      if (v.default) points += 5;
      return points;
    };
    return candidates.slice().sort((a, b) => score(b) - score(a))[0] || null;
  }

  function create(win) {
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    const synth = win.speechSynthesis;
    const Utterance = win.SpeechSynthesisUtterance;
    const canListen = !!Recognition, canSpeak = !!(synth && Utterance);
    let heard = null, talking = null;
    if (canSpeak) synth.getVoices();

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
            stop: () => rec.stop(),
            abort: () => { rec.onresult = null; try { rec.abort(); } catch (e) { /* already stopped */ } finish({ error: 'aborted' }); }
          };
          rec.start();
        } catch (e) { finish({ error: 'failed' }); }
      });
    }
    function finishListening() { if (heard) { try { heard.stop(); } catch (e) { heard.abort(); } } }
    function stopListening() { if (heard) heard.abort(); }

    // Resolves with { done }, { cancelled } or { done, noVoice } when this device lacks the language.
    function speak(parts, lang) {
      stopSpeaking();
      if (!canSpeak) return Promise.resolve({ cancelled: true });
      return new Promise(resolve => {
        const voices = synth.getVoices();
        const queue = [];
        let noVoice = false;
        for (const p of parts) {
          const want = p.lang || (p.english ? 'en-US' : lang);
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
          // Slightly slower, neutral delivery improves clarity without forcing an artificial pitch.
          u.rate = 0.96; u.pitch = 1; u.volume = 1;
          let moved = false;
          const once = () => { if (moved) return; moved = true; win.clearTimeout(job.timer); next(); };
          u.onend = once; u.onerror = once;
          job.current = u;
          job.timer = win.setTimeout(once, 6000 + item.text.length * 160);
          synth.speak(u);
        };
        next();
      });
    }
    function stopSpeaking() { if (talking) talking.cancel(); }
    return { canListen, canSpeak, listen, finishListening, stopListening, speak, stopSpeaking, stopAll: () => { stopListening(); stopSpeaking(); } };
  }

  const Voice = { LANGUAGES, PROBLEMS, spokenParts, chunk, pickVoice, isStopCommand, create };
  if (typeof module === 'object' && module.exports) module.exports = Voice;
  else root.EwidVoice = Voice;
})(typeof window === 'undefined' ? this : window);
