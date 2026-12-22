// Real Chrome against the fake-send preview. No MIDI access.
'use strict';
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const chrome = require('./chrome.js')();
const url = process.env.EDITOR_URL || 'http://127.0.0.1:18765/editor-preview.html';
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'x50-editor-test-'));
const child = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0',
  '--user-data-dir=' + profile, url], { stdio: 'ignore' });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
(async () => {
  try {
    let port;
    for (let i = 0; i < 100 && !port; i++) {
      if (fs.existsSync(path.join(profile, 'DevToolsActivePort')))
        port = fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0];
      else await sleep(100);
    }
    if (!port) throw new Error('Chrome did not start');
    let target;
    for (let i = 0; i < 100 && !target; i++) {
      target = (await (await fetch('http://127.0.0.1:' + port + '/json')).json()).find((t) => t.type === 'page' && t.url === url);
      if (!target) await sleep(100);
    }
    if (!target) throw new Error('Chrome did not open the preview');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
    let id = 0;
    const call = (method, params) => new Promise((resolve, reject) => {
      const request = ++id;
      const listen = (e) => {
        const msg = JSON.parse(e.data); if (msg.id !== request) return;
        ws.removeEventListener('message', listen);
        if (msg.error) reject(new Error(msg.error.message)); else resolve(msg.result);
      };
      ws.addEventListener('message', listen); ws.send(JSON.stringify({ id: request, method, params }));
    });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) {
      try {
        ready = (await call('Runtime.evaluate', { expression: "document.readyState === 'complete'", returnByValue: true })).result.value;
      } catch (e) {
        if (!e.message.includes('context was destroyed')) throw e;
      }
      if (!ready) await sleep(100);
    }
    if (!ready) throw new Error('Preview did not finish loading');
    const result = await call('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
      const check = (v, m) => { if (!v) throw new Error(m); };
      for (let i = 0; i < 100 && !document.querySelector('[role=tab]'); i++) await new Promise(r => setTimeout(r, 50));
      const q = s => document.querySelector(s), tab = s => [...document.querySelectorAll('[role=tab]')].find(x => x.textContent === s).click();
      const control = n => [...q('#editor').querySelectorAll('label')].find(x => x.firstChild.textContent === n)?.querySelector('input,select');
      check(q('#error').textContent === '', 'fixture load');
      tab('Common'); check(control('Oscillator Mode').disabled, 'default read-only');
      q('#kind').value = 'combi'; q('#kind').dispatchEvent(new Event('change'));
      tab('Timbre'); check(control('Volume').value === '127', 'combi value');
      const selector = q('.editor-toolbar select'); selector.value = '3'; selector.dispatchEvent(new Event('change'));
      check(control('Volume').value === '84', 'timbre selector');
      q('#live').click(); check(!control('Volume').disabled && control('Program').disabled, 'live and read-only controls');
      let v = control('Volume'); v.value = '90'; v.dispatchEvent(new Event('change'));
      check(q('#log').textContent.includes('FAKE  F0 42 30 7A 41 01 00 03 00 02 00 5A F7'), 'fake message');
      check(control('Volume').value === '90', 'local update');
      const before = q('#log').textContent; v = control('Volume'); v.value = '128'; v.dispatchEvent(new Event('change'));
      check(q('#log').textContent === before, 'out of range rejected');
      q('#kind').value = 'multi'; q('#kind').dispatchEvent(new Event('change')); tab('Track');
      const tracks = q('.editor-toolbar select'); check(tracks.options.length === 16, 'track count');
      tracks.value = '16'; tracks.dispatchEvent(new Event('change')); check(control('Volume') !== undefined, 'track 16');
      check(!('requestMIDIAccess' in navigator) || q('#log').textContent === before, 'no MIDI activity');
      return 'editor Chrome e2e passed';
    })()` });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception.description);
    console.log(result.result.value); ws.close();
  } finally {
    child.kill(); await new Promise((resolve) => child.once('exit', resolve));
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
})().catch((e) => { console.error(e); process.exitCode = 1; });
