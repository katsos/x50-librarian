// Dev server: serves app/ on http://localhost:8765 and appends what the page POSTs to /log into out/page.log,
// so a session with the real X50 in Chrome can be read afterwards. Run: node scripts/serve.js
// With --open (used by the release packages) it also opens the page in a Chromium browser.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const url = 'http://localhost:8765';
function openPage() {
  console.log(`X50 Librarian: ${url} (needs Chrome, Edge or Brave). Close this window to stop it.`);
  if (!process.argv.includes('--open')) return;
  let cmd = 'xdg-open', args = [url];
  if (process.platform === 'darwin') {
    cmd = 'sh';
    args = ['-c', 'for b in "Google Chrome" "Brave Browser" "Microsoft Edge" Chromium; do open -a "$b" "$0" 2>/dev/null && exit; done; open "$0"', url];
  } else if (process.platform === 'win32') {
    const chrome = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]
      .map((d) => d && path.join(d, 'Google', 'Chrome', 'Application', 'chrome.exe')).find((f) => f && fs.existsSync(f));
    [cmd, args] = chrome ? [chrome, [url]] : ['cmd', ['/c', 'start', 'msedge', url]];
  }
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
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
}).on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error('Port 8765 is in use; X50 Librarian may already be running.');
  process.exitCode = 1;
  openPage();
}).listen(8765, '127.0.0.1', openPage);
