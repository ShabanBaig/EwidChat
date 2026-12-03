# Real server + real bundled PDF reader + real browser. Only the AI provider is faked,
# replaying replies recorded from blind model runs on the app's own prompts.
import json, os, pathlib, subprocess, sys, tempfile, socket, time, urllib.request
from playwright.sync_api import sync_playwright
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.cidfonts import UnicodeCIDFont
from reportlab.lib.utils import simpleSplit
root = pathlib.Path(__file__).parent.parent
tmp = pathlib.Path(tempfile.mkdtemp())
pdfmetrics.registerFont(UnicodeCIDFont('STSong-Light'))  # not embedded: needs the bundled CMaps
S = json.load(open(root/'test/scenarios/scenarios.json', encoding='utf-8'))
def make(path, pages):
    c = canvas.Canvas(str(path))
    for text in pages:
        cjk = any('一' <= ch <= '鿿' for ch in text)
        font = 'STSong-Light' if cjk else 'Helvetica'; c.setFont(font, 12); y = 780
        for line in ([text[i:i+30] for i in range(0, len(text), 30)] if cjk else simpleSplit(text, font, 12, 450)):
            c.drawString(60, y, line); y -= 18
        c.showPage()
    c.save()
# expected: status, cited pages as (file, page), text that must appear
E = [('answered', [('lease.pdf',2)], '60 days'), ('unknown', [], ''), ('partial', [('manual.pdf',2)], '2 year'),
 ('answered', [('rules-2024.pdf',1),('rules-2025.pdf',1)], '95 euros'), ('answered', [('shop.pdf',1)], '14 days'),
 ('answered', [('rates.pdf',1),('rates.pdf',2)], '282'), ('answered', [('员工手册.pdf',2)], '二十二天'),
 ('answered', [('service.pdf',1)], '30 días'), ('partial', [('library.pdf',1)], 'overdue fines'), ('unknown', [], '')]
def wait(page, js, timeout=15):
    # page.evaluate works under the app's CSP; wait_for_function would need unsafe-eval.
    end = time.time() + timeout
    while not page.evaluate(js):
        if time.time() > end: raise TimeoutError(js)
        time.sleep(.05)
def started(server):
    # Wait for the line printed once the server is really listening.
    for line in server.stdout:
        if 'is running at' in line: return
    raise RuntimeError('the server did not start')
def free_port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p
mock_js = tmp/'mock.js'
mock_js.write_text("""
const {startMock}=require(%r), S=require(%r), A=require(%r), V=require(%r);
startMock(p=>{ const i=S.findIndex(s=>p.includes('QUESTION:'+(p.startsWith('You are a strict')?' ':'\\n')+JSON.stringify(s.q)));
 // Two scenarios share a document but never a question.
 if(i<0) return {http:400,json:{}}; if(!p.startsWith('You are a strict')) return A[i];
 return V.find(v=>v.task===i+1).reply; }).then(m=>console.log(m.url));
""" % tuple((root/'test'/f).resolve().as_posix() for f in ('mock-provider.js', 'scenarios/scenarios.json', 'scenarios/recorded-answers.json', 'scenarios/recorded-verdicts.json')), encoding='utf-8')
mock = subprocess.Popen(['node', str(mock_js)], stdout=subprocess.PIPE, text=True); url = mock.stdout.readline().strip()
shots = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
# A pretend microphone and speaker: test machines have neither. The app code is the real one.
FAKE_SPEECH = """
window.__recs = 0; window.__spoken = []; window.__hold = false;
window.SpeechRecognition = class { start() { window.__recs++; window.__rec = this; } stop() { this.onend(); } abort() { if (window.__rec === this) window.__rec = null; } };
window.__say = text => { const r = window.__rec; window.__rec = null; r.onresult({ results: [Object.assign([{ transcript: text }], { isFinal: true })] }); r.onend(); };
window.__fail = code => { const r = window.__rec; window.__rec = null; if (code) r.onerror({ error: code }); r.onend(); };
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => [], cancel() {}, speak(u) { window.__spoken.push(u.text); if (!window.__hold) setTimeout(() => u.onend(), 20); } } });
"""
def voice_tests(browser):
    def start(extra, script=FAKE_SPEECH, **view):
        port = free_port()
        env = {'PATH': os.environ['PATH'], 'SYSTEMROOT': os.environ.get('SYSTEMROOT', ''), 'PROVIDER': 'anthropic', 'ANTHROPIC_API_KEY': 'test', 'ANTHROPIC_BASE_URL': url, 'APP_PASSWORD': 'e2e-password-123', 'PORT': str(port), 'RATE_LIMIT_PER_MINUTE': '100', **extra}
        server = subprocess.Popen(['node', str(root/'server.js')], env=env, stdout=subprocess.PIPE, text=True); started(server)
        page = browser.new_page(viewport={'width': 1280, 'height': 820}, **view); page.add_init_script(script)
        problems = []
        page.on('pageerror', lambda e: problems.append(str(e)))
        page.on('console', lambda m: problems.append(m.text) if m.type in ('error', 'warning') else None)
        page.goto(f'http://127.0.0.1:{port}/'); page.wait_for_selector('#docs li')
        page.fill('#password', 'e2e-password-123'); page.press('#password', 'Enter'); page.wait_for_selector('#login', state='hidden')
        return server, page, problems
    def has(page, text): wait(page, f"document.querySelector('#voicestatus').textContent.includes({json.dumps(text)})")
    def listening(page, n): wait(page, f"window.__recs === {n} && !!window.__rec")
    def check(name, ok=True):
        assert ok, name
        print('PASS voice     ', name)

    server, page, problems = start({})
    try:
        make(tmp/S[0]['docs'][0][0], S[0]['docs'][0][1])
        page.set_input_files('#file', [str(tmp/S[0]['docs'][0][0])])
        wait(page, "document.querySelector('#docs li')?.textContent.includes('lease.pdf') && !document.querySelector('#file').disabled")
        q = S[0]['q']
        page.click('#mic'); page.wait_for_selector('#voiceask', state='visible')
        check('asks for permission before the microphone starts', page.evaluate('window.__recs') == 0)
        if shots: page.screenshot(path=str(shots/'voice-consent.png'))
        page.click('#voiceno'); check('"Not now" starts nothing', page.evaluate('window.__recs') == 0 and not page.is_visible('#voiceask'))
        page.click('#mic'); page.click('#voiceyes'); listening(page, 1)
        if shots: time.sleep(.5); page.screenshot(path=str(shots/'voice-listening.png'))
        page.evaluate('__say(%s)' % json.dumps(q)); has(page, 'Check your question')
        check('microphone fills the box and does not send', page.input_value('#input') == q and page.locator('.turn .q').count() == 0)
        page.fill('#input', ''); page.click('#mic'); listening(page, 2); page.evaluate("__fail('not-allowed')"); has(page, 'microphone is blocked')
        check('blocked microphone is explained')

        page.evaluate('window.__spoken = []'); page.click('#talk'); listening(page, 3); page.evaluate('__say(%s)' % json.dumps(q))
        listening(page, 4)
        spoken = ' '.join(page.evaluate('window.__spoken'))
        check('voice chat asks, reads the answer and its source, then listens again', '60 days' in spoken and 'Source: lease, page 2.' in spoken)
        check('answer is also on screen with its source', page.locator('.turn .cites .cite').count() >= 1)
        if shots: page.screenshot(path=str(shots/'voice-chat.png'))
        page.evaluate("__say('Stop.')"); has(page, 'Voice chat ended.')
        check('saying "stop" ends voice chat', page.get_attribute('#talk', 'aria-pressed') == 'false' and page.locator('.turn .q').count() == 1)

        page.click('#clear'); page.evaluate('window.__hold = true'); page.click('#talk'); listening(page, 5); page.evaluate('__say(%s)' % json.dumps(q))
        has(page, 'Reading the answer'); check('microphone does not listen while the app is speaking', page.evaluate('window.__recs') == 5 and page.is_enabled('#mic'))
        page.click('#mic'); listening(page, 6); check('microphone button skips the reading')
        page.evaluate("__fail('')"); listening(page, 7); page.evaluate("__fail('')"); has(page, "didn't hear anything")
        check('two silences end voice chat')
        page.click('#talk'); listening(page, 8); page.click('#clear')
        check('"New chat" stops the microphone', page.evaluate('!window.__rec') and page.get_attribute('#talk', 'aria-pressed') == 'false')
        page.click('#talk'); listening(page, 9); page.click('#talk')
        check('"End voice chat" stops the microphone', page.evaluate('!window.__rec'))

        page.fill('#input', q); page.press('#input', 'Enter'); wait(page, "!!document.querySelector('.turn .listen')")
        page.click('.turn .listen'); wait(page, "document.querySelector('.turn .listen').textContent === 'Stop reading'")
        page.click('.turn .listen'); check('Listen starts and stops reading', page.inner_text('.turn .listen') == 'Listen')
        page.select_option('#lang', 'ur-PK'); page.click('#mic'); listening(page, 10)
        check('chosen language is used for listening', page.evaluate('window.__rec.lang') == 'ur-PK')
        page.click('#lock'); check('"Lock" stops the microphone', page.evaluate('!window.__rec'))
        page.fill('#password', 'e2e-password-123'); page.press('#password', 'Enter'); page.wait_for_selector('#login', state='hidden')
        for width in (320, 375):
            page.set_viewport_size({'width': width, 'height': 700})
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'horizontal scroll'
            box = page.locator('#send').bounding_box(); assert box['x'] + box['width'] <= width and box['y'] + box['height'] <= 700, 'Ask button off screen'
        check('fits narrow phone screens')
        if shots: page.screenshot(path=str(shots/'voice-phone.png'))
        check('no browser errors', not problems or print(problems))
    finally:
        server.terminate(); server.wait(); page.close()

    server, page, problems = start({'VOICE': 'false'})
    try:
        page.fill('#input', 'x')
        check('VOICE=false hides voice', not page.is_visible('#mic') and not page.is_visible('#voicebar'))
    finally:
        server.terminate(); server.wait(); page.close()

    server, page, problems = start({}, FAKE_SPEECH + 'window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined;')
    try:
        page.wait_for_selector('#voicebar', state='visible')
        check('browser without voice input: microphone hidden, reason shown', not page.is_visible('#mic') and not page.is_visible('#talk') and "can't take voice questions" in page.inner_text('#voicestatus'))
    finally:
        server.terminate(); server.wait(); page.close()

failed = 0
try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for provider in ('anthropic', 'openrouter'):
            port = free_port()
            env = {'PATH': os.environ['PATH'], 'SYSTEMROOT': os.environ.get('SYSTEMROOT', ''), 'PROVIDER': provider, 'ANTHROPIC_API_KEY': 'test', 'OPENROUTER_API_KEY': 'test', 'ANTHROPIC_BASE_URL': url, 'OPENROUTER_BASE_URL': url, 'APP_PASSWORD': 'e2e-password-123', 'PORT': str(port), 'RATE_LIMIT_PER_MINUTE': '100'}
            server = subprocess.Popen(['node', str(root/'server.js')], env=env, stdout=subprocess.PIPE, text=True); started(server)
            base = f'http://127.0.0.1:{port}/'
            try:
                page = browser.new_page(viewport={'width': 1280, 'height': 820}); problems = []; outside = []
                page.on('pageerror', lambda e: problems.append(str(e)))
                page.on('console', lambda m: problems.append(m.text) if m.type in ('error', 'warning') else None)
                page.on('request', lambda r: outside.append(r.url) if not r.url.startswith((base, 'data:', 'blob:')) else None)
                page.goto(base); page.wait_for_selector('#docs li')
                page.fill('#password', 'wrong-password-000'); page.press('#password', 'Enter')
                wait(page, "document.querySelector('#loginmsg').textContent.includes('wrong')"); assert page.is_disabled('#send')
                problems.clear()  # the browser logs the expected 401
                page.fill('#password', 'e2e-password-123'); page.press('#password', 'Enter'); page.wait_for_selector('#login', state='hidden')
                for i, (s, (status, cites, needle)) in enumerate(zip(S, E)):
                    try:
                        while page.locator('#docs li').count():
                            page.locator('#docs li button[aria-label^=Remove]').first.click()
                        files = []
                        for name, pages in s['docs']:
                            make(tmp/name, pages); files.append(str(tmp/name))
                        assert not page.is_visible('#suggest'), 'sample questions still shown'
                        page.set_input_files('#file', files)
                        wait(page, f"document.querySelectorAll('#docs li').length>={len(files)} && !document.querySelector('#file').disabled")
                        page.click('#clear'); page.fill('#input', s['q']); page.press('#input', 'Enter')
                        wait(page, "document.querySelector('.turn .scope') && document.querySelector('#send').textContent==='Ask'")
                        turn = page.locator('.turn').last; text = turn.inner_text()
                        got = sorted(set(c.inner_text() for c in turn.locator('.cites .cite').all()))
                        assert got == sorted(set(f'{f} · page {n}' for f, n in cites)), got
                        if status == 'unknown': assert "I don't know." in text, text
                        else: assert needle in text and (("I don't know the rest" in text) == (status == 'partial')), text
                        assert '365 days' not in text
                        for k in range(turn.locator('.cites .cite').count()):
                            turn.locator('.cites .cite').nth(k).click(); page.wait_for_selector('#pagewrap canvas'); page.wait_for_selector('.hl')
                            if shots and provider == 'anthropic' and s['name'] == 'Chinese': page.screenshot(path=str(shots/'chinese.png'))
                        print(f'PASS {provider:10} {i+1:2}. {s["name"]}')
                    except Exception as e:
                        failed += 1; print(f'FAIL {provider:10} {i+1:2}. {s["name"]}: {str(e)[:400]}')
                page.set_viewport_size({'width': 375, 'height': 700}); page.click('#vclose') if page.is_visible('#vclose') else None
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), 'horizontal scroll on phone'
                if shots: page.screenshot(path=str(shots/'phone.png'))
                if problems: failed += 1; print('FAIL browser console:', problems[:5])
                if outside: failed += 1; print('FAIL requests left the server:', outside[:5])
                page.close()
            finally:
                server.terminate(); server.wait()
        try: voice_tests(browser)
        except Exception as e:
            failed += 1; print('FAIL voice:', str(e)[:600])
finally:
    mock.terminate()
print('e2e:', 'all passed' if not failed else f'{failed} failed'); sys.exit(1 if failed else 0)
