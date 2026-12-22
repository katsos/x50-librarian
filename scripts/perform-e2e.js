// Real headless Chrome with a fake send callback. Never requests MIDI access.
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), os = require('os');
const path = require('path'), http = require('http');
const root = path.join(__dirname, '..');
const chrome = require('./chrome.js')();
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'x50-perform-'));
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const server = http.createServer((request, response) => {
  const files = { '/perform-preview.html': 'perform-preview.html', '/perform.js': 'perform.js' };
  const file = files[request.url];
  if (!file) { response.writeHead(404).end(); return; }
  response.writeHead(200, { 'Content-Type': file.endsWith('.js') ? 'text/javascript' : 'text/html' });
  fs.createReadStream(path.join(root, 'app', file)).pipe(response);
});
(async () => {
  let child, ws;
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${server.address().port}/perform-preview.html`;
    child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
      '--user-data-dir=' + profile, url], { stdio: 'ignore' });
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      if (fs.existsSync(path.join(profile, 'DevToolsActivePort')))
        port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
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
      const request = ++id;
      const listener = e => {
        const msg = JSON.parse(e.data);
        if (msg.id !== request) return;
        ws.removeEventListener('message', listener);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      };
      ws.addEventListener('message', listener); ws.send(JSON.stringify({ id: request, method, params }));
    });
    const evaluate = async expression => {
      const result = await call('Runtime.evaluate', { expression, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
      return result.result.value;
    };
    await call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try { ready = await evaluate("document.readyState === 'complete' && !!document.querySelector('[data-note]')"); }
      catch (e) { if (!e.message.includes('context was destroyed')) throw e; }
      if (!ready) await sleep(100);
    }
    if (!ready) throw new Error('Preview did not load');
    const shot = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    if (!process.env.X50_E2E_NO_SCREENSHOTS) {
      fs.mkdirSync(path.join(root, 'docs', 'screenshots'), { recursive: true });
      fs.writeFileSync(path.join(root, 'docs', 'screenshots', 'performance.png'), Buffer.from(shot.data, 'base64'));
    }
    await evaluate(`(() => {
      const check = (v, m) => { if (!v) throw new Error(m); };
      check(document.querySelectorAll('[data-note]').length === 88, '88 keys');
      check(document.querySelector('[data-note="21"]') && document.querySelector('[data-note="108"]'), 'range');
      check([...document.querySelectorAll('[data-control=knobs] input')].every(x => x.disabled), 'unconfirmed knobs disabled');
      check(document.querySelectorAll('select[disabled]').length === 1, 'pattern disabled');
      check(JSON.stringify(localControlMessages(2, true)) === JSON.stringify({ start: [178,122,0], exit: [178,122,127] }), 'local control');
      check(JSON.stringify(localControlMessages(2, false).exit) === JSON.stringify([178,122,0]), 'local off restore');
      check(document.querySelector('#about').textContent.includes('preview'), 'about version');
      const bend = document.querySelector('[data-control=bend]');
      bend.value = 16383; bend.dispatchEvent(new Event('input')); bend.dispatchEvent(new Event('change'));
      const mod = document.querySelector('[data-control=mod]');
      mod.value = 42; mod.dispatchEvent(new Event('input'));
      check(JSON.stringify(fakeMessages) === JSON.stringify([[224,127,127],[224,0,64],[176,1,42]]), 'wheel messages');
      check(document.querySelector('#log').textContent.includes('E0 7F 7F'), 'visible log');
      fakeMessages.length = 0;
      const fixture = document.createElement('div'), messages = [], mapping = { A: [70, null, null, null], C: [null, 71, null, null] };
      document.body.append(fixture);
      const dispose = renderPerform(fixture, { channel: 2, send: bytes => messages.push(bytes), knobCC: mapping });
      const knobs = [...fixture.querySelectorAll('[data-control=knobs] input')], bank = fixture.querySelector('[data-control=bank]');
      check(!knobs[0].disabled && knobs[1].disabled, 'configured A mapping');
      mapping.A[0] = 120; // The validated snapshot cannot be mutated into a channel-mode message.
      knobs[0].value = 12; knobs[0].dispatchEvent(new Event('input'));
      bank.value = 'B'; bank.dispatchEvent(new Event('change'));
      check(knobs.every(k => k.disabled), 'missing B mapping');
      bank.value = 'C'; bank.dispatchEvent(new Event('change'));
      check(knobs[0].disabled && !knobs[1].disabled, 'configured C mapping');
      knobs[1].value = 34; knobs[1].dispatchEvent(new Event('input'));
      check(JSON.stringify(messages) === JSON.stringify([[178,70,12],[178,71,34]]), 'configured CC messages');
      dispose(); fixture.remove();
      let rejected = false;
      try { renderPerform(document.createElement('div'), { send: () => {}, knobCC: { A: [120, null, null, null] } }); }
      catch (e) { rejected = e instanceof RangeError; }
      check(rejected, 'channel-mode CC rejected');
    })()`);
    const position = await evaluate(`(() => {
      const a = document.querySelector('[data-note="21"]').getBoundingClientRect();
      const b = document.querySelector('[data-note="23"]').getBoundingClientRect();
      return { x1: a.x + a.width / 2, x2: b.x + b.width / 2, y: a.bottom - 10 };
    })()`);
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: position.x1, y: position.y, button: 'left', buttons: 1, clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x2, y: position.y, button: 'left', buttons: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: position.x2, y: position.y, button: 'left', buttons: 0, clickCount: 1 });
    await evaluate(`(() => {
      if (JSON.stringify(fakeMessages) !== JSON.stringify([[144,21,100],[128,21,0],[144,23,100],[128,23,0]]))
        throw new Error('drag notes: ' + JSON.stringify(fakeMessages));
      fakeMessages.length = 0;
      const key = document.querySelector('[data-note="21"]');
      key.focus(); key.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
      key.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }));
      if (JSON.stringify(fakeMessages) !== JSON.stringify([[144,21,100],[128,21,0]])) throw new Error('keyboard activation');
      fakeMessages.length = 0;
      document.querySelector('[data-control=panic]').click();
      if (JSON.stringify(fakeMessages) !== JSON.stringify([[176,120,0]])) throw new Error('all sound off');
    })()`);
    await evaluate('fakeMessages.length = 0');
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: position.x1, y: position.y, button: 'left', buttons: 1, clickCount: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x1, y: position.y - 150, button: 'left', buttons: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x2, y: position.y, button: 'left', buttons: 1 });
    await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: position.x2, y: position.y, button: 'left', buttons: 0, clickCount: 1 });
    await evaluate(`(() => {
      if (JSON.stringify(fakeMessages) !== JSON.stringify([[144,21,100],[128,21,0],[144,23,100],[128,23,0]]))
        throw new Error('leave and re-enter: ' + JSON.stringify(fakeMessages));
    })()`);
    console.log('perform Chrome e2e passed; screenshot captured');
  } finally {
    if (ws) ws.close();
    if (child) { child.kill(); if (child.exitCode === null) await new Promise(resolve => child.once('exit', resolve)); }
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
