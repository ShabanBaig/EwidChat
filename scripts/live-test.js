'use strict';
/* Runs 10 scenarios against your REAL provider and key. This costs money (about 18 to 25 model calls). */
const { loadEnvFile } = require('../server.js');
const { loadProvider, ask } = require('../lib/providers.js');
const { list, Core } = require('../test/scenarios/lib.js');

// What each scenario must do: [allowed statuses, text the claims must contain, pages that must be cited]
const EXPECT = [
  [['answered'], /60/, [2]], [['not_found']], [['answered', 'partial'], /\b2[- ]year|two[- ]year/i, [2]],
  [['answered'], /(?=[\s\S]*80)(?=[\s\S]*95)/, [1]], [['answered', 'not_found'], /14/, [1]],
  [['answered'], /282/, [1, 2]], [['answered'], /二十二|22/, [2]], [['answered'], /30/, [1]],
  [['partial'], /16:00|4 ?p/i, [1]], [['not_found']]];

(async () => {
  let provider;
  try { loadEnvFile(); provider = loadProvider(process.env); }
  catch (e) { console.error(e.message); process.exit(1); }
  console.log('Provider: ' + provider.name + '   Model: ' + provider.answerModel + '\n');
  let passed = 0;
  for (const [i, s] of list.entries()) {
    const [statuses, text, pages] = EXPECT[i];
    try {
      const r = await Core.answerQuestion({ question: s.q, docs: s.docs, ask: (p, tier) => ask(provider, p, tier) });
      const answer = r.claims.map(c => c.text).join(' ');
      const cited = r.claims.flatMap(c => c.evidence.map(e => e.page));
      const good = statuses.includes(r.status) && !(i === 4 && /365/.test(answer)) &&
        (r.status === 'not_found' || (text.test(answer) && pages.every(p => cited.includes(p))));
      if (good) passed++;
      console.log((good ? 'PASS ' : 'CHECK') + ' ' + (i + 1) + '. ' + s.name + '\n      Q: ' + s.q + '\n      ' +
        (r.status === 'not_found' ? "I don't know (" + r.reason + ')' : r.status + ': ' + answer + '  [pages ' + [...new Set(cited)].join(', ') + ']'));
    } catch (e) {
      console.log('ERROR ' + (i + 1) + '. ' + s.name + ': ' + (e.code || e.message) + (e.detail ? ' - ' + e.detail : ''));
      if (['bad_key', 'no_credit', 'bad_model', 'network'].includes(e.code)) process.exit(1);
    }
  }
  console.log('\n' + passed + ' of ' + list.length + ' passed. Read any CHECK line yourself: wording can differ and still be correct.');
  process.exit(passed === list.length ? 0 : 1);
})();
