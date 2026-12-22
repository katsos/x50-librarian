// Dev server: serves app/ on http://localhost:8765 and appends what the page POSTs to /log into out/page.log,
// so a session with the real X50 in Chrome can be read afterwards. Run: node scripts/serve.js
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'app'), logFile = path.join(__dirname, '..', 'out', 'page.log');
fs.mkdirSync(path.dirname(logFile), { recursive: true });
http.createServer((q, s) => {
  if (q.method === 'POST' && q.url === '/log') {
    let body = '';
    q.on('data', (d) => { if (body.length < 1e5) body += d; });
    q.on('end', () => fs.appendFile(logFile, body + '\n', () => s.writeHead(204).end()));
    return;
  }
  const url = q.url.split('?')[0], file = path.join(root, path.normalize(url === '/' ? '/index.html' : url));
  if (!file.startsWith(root)) return s.writeHead(403).end();
  fs.readFile(file, (e, d) => e ? s.writeHead(404).end()
    : s.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/html', 'cache-control': 'no-store' }).end(d));
}).listen(8765, '127.0.0.1');
