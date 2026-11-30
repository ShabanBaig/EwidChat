// node capture.js answer|check : writes the exact prompts the app would send.
const fs = require('fs'), { list, Core } = require('./lib.js');
const stage = process.argv[2];
(async () => {
  const out = [];
  for (const [i, s] of list.entries()) {
    const recorded = stage === 'check' ? require('./recorded-answers.json')[i] : null;
    await Core.answerQuestion({ question: s.q, docs: s.docs, ask: async p => {
      const isCheck = p.startsWith('You are a strict');
      if (stage === (isCheck ? 'check' : 'answer')) { out.push('=== TASK ' + (i + 1) + ' ===\n' + p); throw 'stop'; }
      return recorded;
    } }).catch(e => { if (e !== 'stop') throw e; });
  }
  fs.writeFileSync(__dirname + '/' + stage + '-prompts.txt', 'Below are ' + out.length + ' completely independent tasks. Answer each as if it were the only one. Return only a JSON array with one object per task, in order, each being {"task": <task number>, "reply": <the JSON that task asks for>}.\n\n' + out.join('\n\n'));
  console.log(out.length, 'prompts');
})();
