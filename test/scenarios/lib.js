const path = require('path'), Core = require('../../lib/core.js');
const list = require('./scenarios.json').map(s => ({ ...s, docs: s.docs.map((d, i) => ({ id: i + 1, name: d[0], pages: d[1].map((text, j) => ({ n: j + 1, text })) })) }));
module.exports = { list, Core };
