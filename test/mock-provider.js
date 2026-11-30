// A fake Anthropic + OpenRouter API for tests. `handler(prompt, request)` decides each reply.
const http = require('http');
function startMock(handler) {
  const calls = [];
  const server = http.createServer((req, res) => {
    let raw = ''; req.setEncoding('utf8'); req.on('data', c => raw += c);
    req.on('end', async () => {
      const body = JSON.parse(raw), prompt = body.messages[0].content;
      const kind = req.url === '/v1/messages' ? 'anthropic' : req.url === '/chat/completions' ? 'openrouter' : null;
      calls.push({ kind, headers: req.headers, body });
      const out = await handler(prompt, { kind, body });
      if (out && out.hang) return;
      if (out && out.http) { res.writeHead(out.http, { 'content-type': 'application/json' }); return res.end(out.raw !== undefined ? out.raw : JSON.stringify(out.json)); }
      const text = typeof out === 'string' ? out : JSON.stringify(out);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(kind === 'anthropic'
        ? { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text }], stop_reason: 'end_turn' }
        : { choices: [{ message: { role: 'assistant', content: text }, finish_reason: 'stop' }] }));
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + server.address().port, calls, close: () => { server.closeAllConnections(); server.close(); } })));
}
module.exports = { startMock };
