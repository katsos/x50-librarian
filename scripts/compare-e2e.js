// Real Chrome, synthetic files only; starts its own read-only local server.
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const { encode7 } = require('../app/codec.js');
const root = path.join(__dirname, '..', 'app'), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'x50-compare-'));
const chrome = require('./chrome.js')();
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const item = (name, category) => {
  const data = new Uint8Array(444);
  data.set(Buffer.from(name.padEnd(16, ' '))); data[110] = category; return data;
};
const dump = (slot, data) => Buffer.from([0xf0, 0x42, 0x30, 0x7a, 0x4c, 0, 0x20, slot, ...encode7(data), 0xf7]);
const left = Buffer.concat([dump(0, item('Glass keys', 1)), dump(1, item('Warm strings', 2)),
  dump(2, item('Soft pad', 3)), dump(4, item('Left sound', 4))]);
const right = Buffer.concat([dump(0, item('Glass keys', 1)), dump(3, item('Warm strings', 2)),
  dump(2, item('Soft pad', 5)), dump(5, item('Right sound', 6))]);
const files = ['left.syx', 'right.syx', 'bad.syx'].map(f => path.join(temp, f));
fs.writeFileSync(files[0], left); fs.writeFileSync(files[1], right); fs.writeFileSync(files[2], Buffer.from([0xf0, 1]));
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.slice(1));
  if (!/^[\w.-]+$/.test(name)) { res.writeHead(400).end(); return; }
  fs.readFile(path.join(root, name), (err, data) => {
    if (err) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': name.endsWith('.js') ? 'text/javascript' : 'text/html' }); res.end(data);
  });
});
(async () => {
  let child, ws;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/compare-preview.html`;
    child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
      '--window-size=1280,1000', '--user-data-dir=' + path.join(temp, 'profile'), url], { stdio: 'ignore' });
    const portFile = path.join(temp, 'profile', 'DevToolsActivePort');
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      if (fs.existsSync(portFile)) port = fs.readFileSync(portFile, 'utf8').split('\n')[0];
      else await sleep(100);
    }
    if (!port) throw new Error('Chrome did not start');
    let target;
    for (let i = 0; i < 100 && !target; i++) {
      target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page' && t.url === url);
      if (!target) await sleep(100);
    }
    if (!target) throw new Error('Chrome did not open preview');
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0;
    const call = (method, params = {}) => new Promise((resolve, reject) => {
      const request = ++id, listener = e => {
        const m = JSON.parse(e.data); if (m.id !== request) return;
        ws.removeEventListener('message', listener);
        m.error ? reject(new Error(m.error.message)) : resolve(m.result);
      };
      ws.addEventListener('message', listener); ws.send(JSON.stringify({ id: request, method, params }));
    });
    await call('Page.enable');
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = (await call('Runtime.evaluate', { expression: "document.readyState === 'complete' && typeof LibraryCompare !== 'undefined'", returnByValue: true })).result.value; }
      catch (e) { if (!e.message.includes('context was destroyed')) throw e; }
      if (!ready) await sleep(100);
    }
    if (!ready) throw new Error('Preview did not load');
    const document = await call('DOM.getDocument');
    async function setFile(selector, file) {
      const node = await call('DOM.querySelector', { nodeId: document.root.nodeId, selector });
      await call('DOM.setFileInputFiles', { nodeId: node.nodeId, files: [file] });
    }
    const evaluate = async expression => {
      const r = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description);
      return r.result.value;
    };
    await setFile('#left', files[2]); await setFile('#right', files[1]);
    await evaluate("document.querySelector('#compare').click()");
    for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#error').textContent")); i++) await sleep(50);
    if (!(await evaluate("document.querySelector('#error').textContent.includes('Invalid')"))) throw new Error('invalid file was not reported');
    await setFile('#left', files[0]);
    await evaluate("document.querySelector('#compare').click()");
    for (let i = 0; i < 100 && !(await evaluate("document.querySelector('#summary').textContent")); i++) await sleep(50);
    const actual = await evaluate(`(() => ({
      summary: document.querySelector('#summary').textContent,
      different: document.querySelector('[data-status="different"]').textContent,
      moved: document.querySelector('[data-status="moved"]').textContent,
      error: document.querySelector('#error').textContent
    }))()`);
    if (actual.error || actual.summary !== '1 identical · 1 different · 1 moved · 1 left only · 1 right only' ||
      !actual.different.includes('Category: 3 → 5') || !actual.moved.includes('A001 → A003'))
      throw new Error('Unexpected results: ' + JSON.stringify(actual));
    const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    if (!process.env.X50_E2E_NO_SCREENSHOTS) {
      const dir = path.join(__dirname, '..', 'docs', 'screenshots'); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'compare-preview.png'), Buffer.from(shot.data, 'base64'));
    }
    console.log('compare Chrome e2e passed');
  } finally {
    if (ws) ws.close();
    if (child) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill(); await exited;
    }
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
