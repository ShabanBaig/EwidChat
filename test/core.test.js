const test = require('node:test'), assert = require('node:assert');
const C = require('../lib/core.js');
const docs = [{ id: 1, name: 'h.pdf', pages: [
  { n: 1, text: 'Core hours are 10:00 to 15:00.' },
  { n: 2, text: 'Full-time employees receive 22 days of paid annual\nleave per calendar year. The limit is 3.5 days. Submit reim-\nbursement forms within 30 days.' }] }];
const page2 = docs[0].pages[1].text;
const good = { status: 'answered', claims: [{ text: 'Staff get 22 days.', evidence: [{ source: 'S2', quote: 'employees receive 22 days of paid annual leave' }] }], missing: '' };
const pass = { verdicts: [{ id: 1, supported: true, relevant: true }] };
const run = (replies, d = docs) => { const calls = []; return C.answerQuestion({ question: 'How many days of leave?', docs: d, ask: async (p, t) => { calls.push({ p, t }); const r = replies.shift(); if (r instanceof Error) throw r; return r; } }).then(r => ({ r, calls })); };
const reply = (quote, source = 'S2') => ({ status: 'answered', claims: [{ text: 'x', evidence: [{ source, quote }] }] });

test('quotes survive line breaks, hyphenation and curly punctuation', () => {
  assert(C.findQuote(page2, 'paid annual leave per calendar year'));
  assert(C.findQuote(page2, 'Submit reimbursement forms within 30 days'));
  assert(C.findQuote(page2, '“Full-time employees receive 22 weeks.”') === null); // wrong word
  assert(C.findQuote('The “grace” period isn’t long', 'the "grace" period isn\'t long'));
});
test('altered, partial-number, sign-changed, stitched or tiny quotes are rejected', () => {
  for (const q of ['employees receive 25 days of paid', 'receive 2 days of paid', '5 days. Submit', 'employees receive ... per calendar year', '22 days', '', undefined])
    assert.equal(C.findQuote(page2, q), null, String(q));
  assert.equal(C.findQuote('The minimum is -5 degrees today', 'minimum is 5 degrees'), null);
});
test('verified answer cites the page from the app, with document text as quote', async () => {
  const { r } = await run([good, pass]);
  assert.equal(r.status, 'answered'); assert.equal(r.claims[0].evidence[0].page, 2);
  assert.equal(r.claims[0].evidence[0].quote, 'employees receive 22 days of paid annual\nleave');
});
test('model not_found gives unknown, with no second call and no stray text', async () => {
  const { r, calls } = await run([{ status: 'not_found', claims: [{ text: 'Typically 12 weeks' }], missing: 'Typically 12 weeks' }]);
  assert.equal(r.status, 'not_found'); assert.deepEqual(r.claims, []); assert.equal(r.missing, ''); assert.equal(calls.length, 1);
});
test('invented quote, wrong page, bad source id, no evidence: all unknown', async () => {
  for (const bad of [reply('parental leave is 12 weeks'), reply('employees receive 22 days of paid', 'S1'), reply('employees receive 22 days of paid', 'S99'), { status: 'answered', claims: [{ text: 'x', evidence: [] }] }, { status: 'answered', claims: [] }]) {
    const { r } = await run([bad]); assert.equal(r.status, 'not_found'); assert.equal(r.reason, 'quotes');
  }
});
test('real quote that does not support the claim is removed', async () => {
  for (const v of [{ verdicts: [{ id: 1, supported: false, relevant: true }] }, { verdicts: [{ id: 1, supported: true, relevant: false }] }, { verdicts: [] }, { verdicts: [{ id: 1, supported: 'true', relevant: true }] }]) {
    const { r } = await run([good, v]); assert.equal(r.status, 'not_found'); assert.equal(r.reason, 'unsupported');
  }
});
test('one bad claim among good ones downgrades to partial', async () => {
  const two = { status: 'answered', claims: [...good.claims, { text: 'made up', evidence: [{ source: 'S2', quote: 'a quote that is not there' }] }] };
  const { r } = await run([two, two, pass]); assert.equal(r.status, 'partial'); assert.equal(r.claims.length, 1); assert.equal(r.removed, 1);
});
test('fails closed when a call errors or replies are malformed', async () => {
  await assert.rejects(run([good, new Error('network')]));
  await assert.rejects(run([good, {}]));
  await assert.rejects(run([{ status: 'sure' }]));
});
test('scanned documents answer unknown without calling the model', async () => {
  const { r, calls } = await run([], [{ id: 1, name: 's.pdf', pages: [{ n: 1, text: ' ' }] }]);
  assert.equal(r.reason, 'no_text'); assert.equal(r.unreadable, 1); assert.equal(calls.length, 0);
});

const filler = i => ('General company information about offices and values, section ' + i + '. ').repeat(40);
const big = [{ id: 1, name: 'big.pdf', pages: Array.from({ length: 120 }, (_, i) => ({ n: i + 1, text: i === 86 ? filler(i) + '\nThe sabbatical entitlement is six weeks after seven years.' : filler(i) })) }];
test('large library: search mode finds a late page via expanded keywords and stays in limits', async () => {
  let seen;
  const r = await C.answerQuestion({ question: 'Can I take a long career break?', docs: big, ask: async (p, tier) => {
    if (tier === 'quick') return { keywords: ['sabbatical', 'entitlement'] };
    if (p.startsWith('You are a strict')) return pass;
    assert(C.bytes(p) < 262144); seen = p;
    const line = p.split('\n').find(l => l.startsWith('{"source"') && l.includes('sabbatical'));
    return reply('The sabbatical entitlement is six weeks', JSON.parse(line).source);
  } });
  assert.equal(r.mode, 'search'); assert.equal(r.claims[0].evidence[0].page, 87); assert(r.pagesRead < r.pagesTotal);
});
test('large library with no matching passage is unknown', async () => {
  const r = await C.answerQuestion({ question: 'zzqx?', docs: big, ask: async () => ({ keywords: ['qqzz'] }) });
  assert.equal(r.reason, 'no_match');
});
test('full-read prompt stays under the platform input limit', () => {
  const pages = [{ n: 1, text: 'é'.repeat(70000) }];
  const p = C.allPagePassages([{ id: 1, name: 'a', pages }]);
  assert(C.sizeOf(p) <= C.FULL_READ_BYTES);
  assert(C.bytes(C.answerPrompt('q'.repeat(2000), p, Array(4).fill({ question: 'q'.repeat(2000), answer: 'a'.repeat(1200) }), false)) < 262144);
});
test('dropping an off-topic claim does not mark a complete answer partial', async () => {
  const two = { status: 'answered', claims: [...good.claims, ...good.claims] };
  const { r } = await run([two, { verdicts: [pass.verdicts[0], { id: 2, supported: true, relevant: false }] }]);
  assert.equal(r.status, 'answered'); assert.equal(r.claims.length, 1); assert.equal(r.removed, 0);
});
test('unspaced scripts: partial-sentence quotes match, altered ones do not', () => {
  const zh = '本公司全职员工每年享有二十二天带薪年假。';
  assert(C.findQuote(zh, '全职员工每年享有二十二天带薪年假'));
  assert.equal(C.findQuote(zh, '全职员工每年享有三十天带薪年假'), null);
  assert(C.findQuote('従業員は年間二十日の有給休暇を取得できます。', '年間二十日の有給休暇'));
  assert(C.findQuote('พนักงานมีสิทธิลาพักร้อนยี่สิบสองวันต่อปี', 'ลาพักร้อนยี่สิบสองวัน'));
  assert(C.findQuote('Das Büro ist täglich geöffnet.', 'Büro ist täglich geöffnet'));
});
test('large Chinese library: search finds the right page', () => {
  const pages = Array.from({ length: 60 }, (_, i) => ({ n: i + 1, text: (i === 41 ? '员工享有带薪年假二十二天。' : '') + '公司介绍和办公室信息。'.repeat(150) }));
  assert.equal(C.rank(C.buildChunks([{ id: 1, name: 'z', pages }]), '带薪年假有多少天？')[0].c.page, 42);
});
test('retry: a loosely copied quote is fixed once and still strictly checked', async () => {
  const loose = reply('employees get 22 days of leave');
  const { r, calls } = await run([loose, good, pass]);
  assert.equal(r.status, 'answered'); assert.equal(calls.length, 3); assert(calls[1].p.includes('YOUR PREVIOUS REPLY'));
  const again = await run([loose, loose]); assert.equal(again.r.reason, 'quotes'); assert.equal(again.calls.length, 2);
});
test('retry: if it fails, verified claims are kept; cancelling still stops', async () => {
  const two = { status: 'answered', claims: [...good.claims, { text: 'y', evidence: [] }] };
  assert.equal((await run([two, new Error('down'), pass])).r.claims.length, 1);
  await assert.rejects(run([two, Object.assign(new Error(), { code: 'cancelled' }), pass]));
});
test('search keeps the neighbours of the best match, even across a page break', () => {
  const filler = 'Office information and company history. '.repeat(40);
  const pages = Array.from({ length: 80 }, (_, i) => ({ n: i + 1, text: i === 40 ? filler + 'The sabbatical entitlement is six weeks.' : i === 41 ? 'This does not apply to contractors. ' + filler : filler }));
  const picked = C.pickPassages([{ id: 1, name: 'a', pages }], 'sabbatical entitlement', 20000).map(p => p.page);
  assert(picked.includes(41) && picked.includes(42), String(picked));
});
test('larger documents are now read completely, and FULL_READ limit is respected', async () => {
  const d = [{ id: 1, name: 'a', pages: Array.from({ length: 100 }, (_, i) => ({ n: i + 1, text: 'word '.repeat(450) })) }];
  assert.equal((await C.answerQuestion({ question: 'q', docs: d, ask: async () => ({ status: 'not_found', claims: [] }) })).mode, 'full');
  const r = await C.answerQuestion({ question: 'word', docs: d, fullReadBytes: 50000, ask: async (p, t) => t === 'quick' ? { keywords: [] } : { status: 'not_found', claims: [] } });
  assert.equal(r.mode, 'search');
});
