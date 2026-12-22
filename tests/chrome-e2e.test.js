'use strict';

// Dependency-free real-Chrome E2E checks. Run with:
//   node --test tests/chrome-e2e.test.js
//   node tests/chrome-e2e.test.js --screenshots tests/e2e-screenshots
// The MIDI device below is entirely synthetic; this suite never opens hardware ports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { test } = require('node:test');
const codec = require('../app/codec.js');
const backup = require('../app/backup.js');

const ROOT = path.resolve(__dirname, '..');
const APP = path.join(ROOT, 'app');
const screenshotArg = process.argv.indexOf('--screenshots');
if (screenshotArg >= 0 && !process.argv[screenshotArg + 1]) {
  throw new Error('--screenshots requires an output directory.');
}
const SCREENSHOT_DIR = screenshotArg >= 0
  ? path.resolve(process.cwd(), process.argv[screenshotArg + 1] || '')
  : process.env.X50_E2E_SCREENSHOTS
    ? path.resolve(process.env.X50_E2E_SCREENSHOTS)
    : null;
const EDITOR_SCREENSHOTS_ONLY = process.argv.includes('--editor-screenshots-only');
const findChrome = require('../scripts/chrome.js');

function setName(raw, offset, name) {
  Buffer.from(name.slice(0, 16).padEnd(16, ' '), 'ascii').copy(raw, offset);
}

function makeAllDump() {
  const sections = [
    { func: 0x51, bank: -1, length: 850, count: 1, size: 850, label: 'Global' },
    { func: 0x52, bank: 0, length: 164480, count: 40, size: 4112, label: 'Drum Kit' },
    { func: 0x69, bank: 0, length: 80320, count: 251, size: 320, label: 'Arpeggio Pattern' },
    ...[0, 1, 2].map((bank) => ({ func: 0x4d, bank: 0x10 + bank, length: 69632, count: 128, size: 544, label: `Combi ${'ABC'[bank]}` })),
    ...[0, 1, 2, 3].map((bank) => ({ func: 0x4c, bank: 0x10 + bank, length: 56832, count: 128, size: 444, label: `Program ${'ABCD'[bank]}` })),
    { func: 0x48, bank: 0, length: 156160, count: 128, size: 1220, label: 'Multi' },
  ];
  const total = sections.reduce((sum, section) => sum + section.length, 0);
  const raw = Buffer.alloc(total);
  let cursor = 0;
  for (const section of sections) {
    const data = raw.subarray(cursor, cursor + section.length);
    for (let i = 0; i < data.length; i++) data[i] = (i * 37 + cursor * 11 + 29) & 0xff;
    if (section.func === 0x51) {
      data[0] = 12; // Master Tune
      data[1] = 0; // Key Transpose
      data[2] = 4; // Velocity Curve
      data[4] = 0x04; // Convert Position; the other documented flags stay off
      data[5] = 1; // Foot SW Assign
      data[6] = 7; // Foot Pedal Assign
      data.fill(0, 8, 328); // User scale values are cents, so zero is valid.
      for (let slot = 0; slot < 16; slot++) {
        const suffix = String(slot).padStart(2, '0');
        setName(data, 328 + slot * 16, slot === 0 ? 'E2E Program Category' : `E2E Prog Cat ${suffix}`);
        setName(data, 584 + slot * 16, slot === 0 ? 'E2E Combi Category' : `E2E Combi Cat ${suffix}`);
      }
    } else {
      for (let i = 0; i < section.count; i++) {
        const name = section.func === 0x52
          ? `E2E Drum Kit ${String(i).padStart(2, '0')}`
          : section.func === 0x69
            ? `E2E Arp ${String(i).padStart(3, '0')}`
            : section.func === 0x4c
              ? `E2E Prog ${'ABCD'[section.bank - 0x10]}${String(i).padStart(3, '0')}`
              : section.func === 0x4d
                ? `E2E Combi ${'ABC'[section.bank - 0x10]}${String(i).padStart(3, '0')}`
                : `E2E Multi ${String(i).padStart(3, '0')}`;
        setName(data, i * section.size, name);
        if (section.func === 0x4c) {
          data.fill(0, i * section.size + 260, i * section.size + 277);
          data.set([10, 25, 80, 30, 65, 20, 50, 35], i * section.size + 260);
        } else if (section.func === 0x4d || section.func === 0x48) {
          const count = section.func === 0x4d ? 8 : 16;
          for (let part = 0; part < count; part++) {
            const base = i * section.size + 128 + part * 28;
            data.fill(0, base, base + 28);
            data[base] = part; data[base + 1] = 0;
            data[base + 5] = 100; data[base + 11] = 64;
            data[base + 21] = 127; data[base + 24] = 127; data[base + 25] = 1;
            if (section.func === 0x4d && part === 3) {
              data[base] = 93; data[base + 1] = 6;
            }
          }
        } else if (section.func === 0x52) {
          for (let key = 0; key < 128; key++) {
            const base = i * section.size + 16 + key * 32;
            data.fill(0, base, base + 32);
            data[base + 3] = 5; data[base + 15] = 6;
            data[base + 24] = 64; data[base + 30] = 64;
          }
        } else if (section.func === 0x69) {
          const base = i * section.size;
          data.fill(0, base + 16, base + 320);
          data[base + 17] = 16;
          for (let tone = 0; tone < 12; tone++) data[base + 20 + tone] = 48 + tone;
          for (let step = 0; step < 48; step++) {
            data[base + 32 + step * 6 + 1] = 75;
            data[base + 32 + step * 6 + 2] = 96;
          }
        }
      }
    }
    cursor += section.length;
  }
  const message = Buffer.concat([
    Buffer.from([0xf0, 0x42, 0x30, 0x7a, 0x50, 0, 0]),
    Buffer.from(codec.encode7(raw)),
    Buffer.from([0xf7]),
  ]);
  return { message, dumps: codec.splitAll(message).map(Buffer.from) };
}

function makeExtDump() {
  const raw = Buffer.alloc(2560);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 43 + 71) & 0xff;
  for (let i = 0; i < 64; i++) setName(raw, i * 40, `E2E Ext ${String(i).padStart(3, '0')}`);
  return Buffer.concat([
    Buffer.from([0xf0, 0x42, 0x30, 0x7a, 0x6e, 0, 0, 0]),
    Buffer.from(codec.encode7(raw)),
    Buffer.from([0xf7]),
  ]);
}

function dumpKey(message) {
  const func = message[4];
  const bank = func === 0x4c || func === 0x4d ? message[6] : 0;
  return `${func}:${bank}`;
}

function compareDumpSets(actual, expected) {
  const actualByKey = new Map(actual.map((message) => [dumpKey(message), message]));
  const expectedByKey = new Map(expected.map((message) => [dumpKey(message), message]));
  assert.deepEqual([...actualByKey.keys()].sort(), [...expectedByKey.keys()].sort(), 'backup has every expected dump');
  for (const [key, expectedMessage] of expectedByKey) {
    assert.deepEqual(Buffer.from(actualByKey.get(key)), Buffer.from(expectedMessage), `dump ${key} is byte-for-byte preserved`);
  }
}

function fakeMidiSource(origin) {
  return `<script>
(() => {
  const paused = localStorage.getItem('x50:e2e-pause-midi') === '1';
  const allReady = fetch('${origin}/fixture/all').then(r => r.arrayBuffer());
  let memoryReady;
  const dump = (func, raw, bank, num) => {
    const header = func === 0x50 ? [0xf0,0x42,0x30,0x7a,func,0,0] :
      [0xf0,0x42,0x30,0x7a,func,0,(num === undefined ? 0x10 : 0x20) | bank,num === undefined ? 0 : num];
    return [...header, ...encode7(raw), 0xf7];
  };
  window.__e2eProtect = 0;
  window.__e2eNak = false;
  window.__e2eAutoParamAck = true;
  window.__e2eSilent = false; // test switch: no reply at all to a write
  window.__e2eFlip = false; // test switch: store a written dump with one byte flipped, so read-back differs
  window.__e2ePageToken = performance.timeOrigin;
  const input = { id: 'synthetic-in', name: 'X50 Synthetic Input', onmidimessage: null };
  const output = {
    id: 'synthetic-out', name: 'X50 Synthetic Output',
    send(data) {
      const bytes = Array.from(data);
      window.__e2eMidiSent.push(bytes);
      window.__e2eMidiEvents.push({ direction: 'send', func: bytes[4], time: performance.now() });
      if (paused) return;
      const fn = bytes[4];
      if (bytes[0] === 0xf0 && fn === 0x41) {
        if (window.__e2eAutoParamAck) setTimeout(() => window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7]), 5);
        return;
      }
      if (fn === 0x12) {
        setTimeout(() => window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x42,0,6,1,0x1f,window.__e2eProtect,2,0,0,0,0,0,0,0,4,0,0,0,0x21,0,0,0,0xf7]), 5);
        return;
      }
      if ([0x1c, 0x1d, 0x0f, 0x4c, 0x4d, 0x50].includes(fn)) {
        if (!memoryReady) memoryReady = allReady.then(b => decode7(new Uint8Array(b).slice(7, -1)));
        memoryReady.then((memory) => {
          const isAll = fn === 0x0f || fn === 0x50, isProg = fn === 0x1c || fn === 0x4c;
          const writing = [0x4c, 0x4d, 0x50].includes(fn);
          const bank = isAll ? 0 : (writing ? bytes[6] : bytes[5]) & 15;
          const single = !isAll && ((writing ? bytes[6] : bytes[5]) >> 4) === 2;
          const num = single ? (writing ? bytes[7] : bytes[6]) : undefined;
          const size = isProg ? 444 : 544;
          const offset = isAll ? 0 : (isProg ? 454546 + bank * 56832 : 245650 + bank * 69632) + (single ? num * size : 0);
          const length = isAll ? 838034 : single ? size : size * 128;
          let reply;
          if (writing) {
            if (window.__e2eSilent) return;
            if (window.__e2eNak) reply = [0xf0,0x42,0x30,0x7a,0x24,2,0xf7];
            else {
              const data = decode7(Uint8Array.from(bytes.slice(isAll ? 7 : 8, -1)));
              if (window.__e2eFlip) data[20] ^= 1;
              memory.set(data, offset); reply = [0xf0,0x42,0x30,0x7a,0x23,0xf7];
            }
          } else reply = dump(isAll ? 0x50 : isProg ? 0x4c : 0x4d, memory.slice(offset, offset + length), bank, num);
          setTimeout(() => window.__e2eEmit(reply), 5);
        }).catch((error) => { window.__e2eFixtureError = String(error); });
        return;
      }
      let endpoint = null;
      if (bytes[0] === 0xf0 && bytes[1] === 0x7e && bytes[3] === 0x06 && bytes[4] === 0x01) endpoint = 'inquiry';
      else if (fn === 0x12) endpoint = 'mode';
      else if (fn === 0x0f) endpoint = 'all';
      else if (fn === 0x0e) endpoint = 'global';
      else if (fn === 0x0d) endpoint = 'drums';
      else if (fn === 0x34) endpoint = 'arps';
      else if (fn === 0x18) endpoint = 'multi';
      else if (fn === 0x1e) endpoint = 'ext';
      else if (fn === 0x1c || fn === 0x1d) endpoint = (fn === 0x1c ? 'prog' : 'combi') + (bytes[5] & 15);
      else if (fn === 0x10 || fn === 0x19) endpoint = fn === 0x10 ? 'current-prog' : 'current-combi';
      else if (fn === 0x4e) {
        setTimeout(() => window.__e2eEmit([0xf0, 0x42, 0x30, 0x7a, 0x23, 0xf7]), 5);
        return;
      }
      if (!endpoint) return;
      fetch('${origin}/fixture/' + endpoint)
        .then((response) => response.arrayBuffer())
        .then((buffer) => window.__e2eEmit(Array.from(new Uint8Array(buffer))))
        .catch((error) => { window.__e2eFixtureError = String(error); });
    }
  };
  const access = {
    inputs: paused ? new Map() : new Map([[input.id, input]]),
    outputs: paused ? new Map() : new Map([[output.id, output]]),
    onstatechange: null
  };
  window.__e2eMidiSent = [];
  window.__e2eReceived = [];
  window.__e2eMidiEvents = [];
  window.__e2eEmit = (bytes) => {
    window.__e2eReceived.push(bytes);
    window.__e2eMidiEvents.push({ direction: 'receive', func: bytes[4], time: performance.now() });
    if (input.onmidimessage) input.onmidimessage({ data: new Uint8Array(bytes), receivedTime: performance.now() });
  };
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true, value: async (options) => {
      if (!options || options.sysex !== true) throw new Error('Web MIDI SysEx access is required');
      return access;
    }
  });
})();
</script>`;
}

async function freePort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

class Cdp {
  constructor(socket) {
    this.socket = socket;
    this.nextId = 0;
    this.pending = new Map();
    socket.addEventListener('message', (event) => {
      const packet = JSON.parse(event.data);
      if (!packet.id) return;
      const pending = this.pending.get(packet.id);
      if (!pending) return;
      this.pending.delete(packet.id);
      if (packet.error) pending.reject(new Error(packet.error.message));
      else pending.resolve(packet.result);
    });
  }

  static async connect(url) {
    const socket = new WebSocket(url);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', () => reject(new Error('Could not connect to Chrome DevTools Protocol')), { once: true });
    });
    return new Cdp(socket);
  }

  call(method, params = {}, sessionId) {
    const id = ++this.nextId;
    const packet = { id, method, params };
    if (sessionId) packet.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify(packet));
    });
  }

  async evaluate(expression) {
    const result = await this.call('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true, userGesture: true,
    }, this.sessionId);
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    }
    return result.result && result.result.value;
  }

  close() {
    this.socket.close();
  }
}

async function waitFor(description, check, timeout = 12000) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Timed out waiting for ${description}${lastError ? `: ${lastError.message}` : ''}`);
}

function accessibleControlExpression(names) {
  const encoded = JSON.stringify(names.map((name) => name.toLowerCase()));
  return `(() => {
    const expected = ${encoded};
    const controls = Array.from(document.querySelectorAll('button,[role="tab"],[role="button"]'));
    const match = controls.find((el) => {
      if (!el.getClientRects().length) return false;
      const name = (el.getAttribute('aria-label') || el.innerText || el.textContent || '').trim().replace(/\\\\s+/g, ' ').toLowerCase();
      return expected.includes(name);
    });
    if (!match) return false;
    match.click();
    return true;
  })()`;
}

async function clickControl(cdp, names) {
  const clicked = await cdp.evaluate(accessibleControlExpression(names));
  assert.equal(clicked, true, `visible control named ${names.join(' / ')} exists`);
}

async function openLibraryDialog(cdp) {
  const opened = await cdp.evaluate(`(() => {
    document.getElementById('midiBtn').click();
    const tab = document.querySelector('.prefs [aria-controls="pLib"]');
    if (!tab) return false;
    tab.click();
    return true;
  })()`);
  assert.equal(opened, true, 'Library preferences tab exists');
}

async function startServer(fixtures, allMessage) {
  const htmlPath = path.join(APP, 'index.html');
  const sections = new Map(fixtures.map((message) => [dumpKey(message), message]));
  const currentProgram = codec.items(sections.get('76:16'))[0]?.data;
  const currentCombi = codec.items(sections.get('77:16'))[0]?.data;
  const currentDump = (func, raw, header) => Buffer.concat([
    Buffer.from([0xf0, 0x42, 0x30, 0x7a, func, ...header]),
    Buffer.from(codec.encode7(raw)),
    Buffer.from([0xf7]),
  ]);
  const fixtureBytes = new Map([
    ['inquiry', Buffer.from([0xf0, 0x7e, 0, 0x06, 0x02, 0x42, 0x7a, 0, 1, 0, 1, 0, 5, 15, 0xf7])],
    ['mode', Buffer.from([0xf0, 0x42, 0x30, 0x7a, 0x42, 0, 0, 1, 0x1f, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0xf7])],
    ['all', allMessage],
    ['global', sections.get('81:0')],
    ['drums', sections.get('82:0')],
    ['arps', sections.get('105:0')],
    ['multi', sections.get('72:0')],
    ['ext', sections.get('110:0')],
    ['current-prog', currentDump(0x40, currentProgram, [0])],
    ['current-combi', currentDump(0x49, currentCombi, [0])],
  ]);
  for (let bank = 0; bank < 4; bank++) fixtureBytes.set(`prog${bank}`, sections.get(`76:${16 + bank}`));
  for (let bank = 0; bank < 3; bank++) fixtureBytes.set(`combi${bank}`, sections.get(`77:${16 + bank}`));

  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost:8765');
    if (url.pathname === '/') {
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(html);
    } else if (url.pathname.startsWith('/fixture/')) {
      const name = url.pathname.slice('/fixture/'.length);
      const bytes = fixtureBytes.get(name);
      if (!bytes) { response.writeHead(404); response.end(); return; }
      response.writeHead(200, { 'content-type': 'application/octet-stream' });
      response.end(bytes);
    } else if (url.pathname === '/log' && request.method === 'POST') {
      request.resume();
      response.writeHead(204);
      response.end();
    } else {
      const asset = path.basename(url.pathname);
      if (!['codec.js', 'backup.js', 'library-ops.js', 'transfer.js', 'params-global.js', 'global.js',
        'global-edit.js', 'params-program.js', 'params-combi.js', 'params-multi.js', 'editor.js', 'perform.js', 'compare.js', 'utility-ops.js'].includes(asset)) {
        response.writeHead(404); response.end(); return;
      }
      response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
      fs.createReadStream(path.join(APP, asset)).pipe(response);
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = server.address().port;
  const origin = `http://localhost:${port}`;
  const html = fs.readFileSync(htmlPath, 'utf8').replace('</head>', `${fakeMidiSource(origin)}</head>`);
  return { server, port, origin: `http://localhost:${port}` };
}

async function setFileInput(cdp, filePath, selector = '#open') {
  await cdp.evaluate(`document.getElementById('status').textContent = ''`);
  const { root } = await cdp.call('DOM.getDocument', {}, cdp.sessionId);
  const { nodeId } = await cdp.call('DOM.querySelector', { nodeId: root.nodeId, selector }, cdp.sessionId);
  assert.ok(nodeId, `file input ${selector} exists`);
  await cdp.call('DOM.setFileInputFiles', { files: [filePath], nodeId }, cdp.sessionId);
}

async function waitForDownload(filePath, timeout = 12000) {
  return waitFor(`download ${path.basename(filePath)}`, () => {
    if (!fs.existsSync(filePath)) return false;
    const stat = fs.statSync(filePath);
    return stat.size > 0 ? stat : false;
  }, timeout);
}

const DUMP_FUNCS = '[0x4c, 0x4d, 0x50]';
const confirmText = (cdp) => cdp.evaluate(`document.getElementById('confirmWrite').open && document.getElementById('confirmTargets').textContent`);
const sentDumps = (cdp) => cdp.evaluate(`window.__e2eMidiSent.filter((m) => ${DUMP_FUNCS}.includes(m[4])).length`);

// After a failure the page must stay locked: every write control refuses and no dump message goes out.
async function assertLocked(cdp) {
  assert.equal(await cdp.evaluate('transportPoisoned'), true, 'transport is locked after the failure');
  const dumps = await sentDumps(cdp);
  await cdp.evaluate(`document.getElementById('bigWrites').checked = true; document.getElementById('bigWrites').onchange();
    for (const id of ['sendSound', 'sendBank', 'restoreSnapshot', 'transmitAll']) document.getElementById(id).onclick();`);
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.equal(await cdp.evaluate(`document.getElementById('confirmWrite').open`), false, 'no confirmation opens while locked');
  assert.equal(await sentDumps(cdp), dumps, 'no further dump message is sent after the failure');
}

async function pressEscape(cdp) {
  for (const type of ['keyDown', 'keyUp'])
    await cdp.call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, cdp.sessionId);
}

async function selectOption(cdp, selector, value) {
  const found = await cdp.evaluate(`(() => {
    const select = document.querySelector(${JSON.stringify(selector)});
    if (!select) return false;
    select.value = ${JSON.stringify(String(value))};
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  assert.equal(found, true, `select ${selector} exists`);
}

async function changeInputWithoutMidi(cdp, selector, value) {
  const before = await cdp.evaluate(`({
    sent: window.__e2eMidiSent.length,
    received: window.__e2eReceived.length,
    events: window.__e2eMidiEvents.length
  })`);
  const found = await cdp.evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(selector)});
    if (!input) return false;
    input.value = ${JSON.stringify(String(value))};
    input.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  assert.equal(found, true, `input ${selector} exists`);
  const after = await cdp.evaluate(`({
    sent: window.__e2eMidiSent.length,
    received: window.__e2eReceived.length,
    events: window.__e2eMidiEvents.length
  })`);
  assert.deepEqual(after, before, `offline edit of ${selector} causes no MIDI traffic`);
}

async function captureGlobalPages(cdp, directory) {
  fs.mkdirSync(directory, { recursive: true });
  const views = [
    { name: 'drum-kit', button: 'gDrums', selector: '#globalLibrary select[aria-label="Drum Kit"]', option: 'E2E Drum Kit 00' },
    { name: 'arpeggio-pattern', button: 'gArps', selector: '#globalLibrary select[aria-label="Arpeggio Pattern"]', option: 'E2E Arp 000' },
  ];
  await cdp.evaluate(`document.getElementById('mGlobal').click()`);
  for (const view of views) {
    await cdp.evaluate(`document.getElementById(${JSON.stringify(view.button)}).click()`);
    await waitFor(`${view.name} screenshot page`, async () =>
      cdp.evaluate(`document.querySelector(${JSON.stringify(view.selector)})?.options[0]?.textContent.includes(${JSON.stringify(view.option)})`));
    for (const size of [
      { suffix: 'desktop', width: 1440, height: 1000 },
      { suffix: 'narrow', width: 390, height: 844 },
    ]) {
      await cdp.call('Emulation.setDeviceMetricsOverride', {
        width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false,
      }, cdp.sessionId);
      if (size.suffix === 'narrow') {
        assert.equal(await cdp.evaluate(`getComputedStyle(document.querySelector('aside')).display`), 'none',
          'inactive sound list does not crowd the Global page at narrow widths');
        assert.equal(await cdp.evaluate(`document.getElementById('globalLibrary').getBoundingClientRect().top < innerHeight`), true,
          'library page is visible without scrolling at narrow widths');
      }
      await cdp.evaluate('window.scrollTo(0, 0)');
      await new Promise((resolve) => setTimeout(resolve, 150));
      const { data } = await cdp.call('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: false,
      }, cdp.sessionId);
      const file = path.join(directory, `${view.name}-${size.suffix}.png`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`Screenshot: ${file}`);
    }
  }
  const offlineWasEnabled = await cdp.evaluate(`document.getElementById('globalOfflineEdit').checked`);
  if (!offlineWasEnabled)
    await cdp.evaluate(`document.getElementById('globalOfflineEdit').click()`);
  const editableViews = [
    { name: 'global-settings', button: 'gSettings', selector: '#globalSettings input[aria-label="Master Tune"]' },
    { name: 'global-drums', button: 'gDrums', selector: '#globalLibrary input[aria-label="Kit Name"]', kit: 1, key: 36 },
    { name: 'global-arpeggio', button: 'gArps', selector: '#globalLibrary input[aria-label="Pattern Name"]', pattern: 1 },
  ];
  for (const view of editableViews) {
    await cdp.evaluate(`document.getElementById(${JSON.stringify(view.button)}).click()`);
    if (view.kit !== undefined) {
      await selectOption(cdp, '#globalLibrary select[aria-label="Drum Kit"]', view.kit);
      await selectOption(cdp, '#globalLibrary select[aria-label="Drum key"]', view.key);
    }
    if (view.pattern !== undefined)
      await selectOption(cdp, '#globalLibrary select[aria-label="Arpeggio Pattern"]', view.pattern);
    await waitFor(`${view.name} offline screenshot controls`, async () =>
      cdp.evaluate(`!!document.querySelector(${JSON.stringify(view.selector)})`));
    for (const size of [
      { suffix: 'desktop', width: 1440, height: 1000 },
      { suffix: 'narrow', width: 390, height: 844 },
    ]) {
      await cdp.call('Emulation.setDeviceMetricsOverride', {
        width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false,
      }, cdp.sessionId);
      await cdp.evaluate('window.scrollTo(0, 0)');
      await new Promise((resolve) => setTimeout(resolve, 150));
      const { data } = await cdp.call('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: false,
      }, cdp.sessionId);
      const file = path.join(directory, `${view.name}-offline-${size.suffix}.png`);
      fs.writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(`Screenshot: ${file}`);
    }
  }
  await cdp.call('Emulation.clearDeviceMetricsOverride', {}, cdp.sessionId);
  if (!offlineWasEnabled)
    await cdp.evaluate(`document.getElementById('globalOfflineEdit').click()`);
  await cdp.evaluate(`document.getElementById('gSettings').click()`);
}

test('real Chrome E2E: read-only pages, modes, and full library backup', { timeout: 120000 }, async (t) => {
  const chromePath = findChrome();
  const { message: allMessage, dumps } = makeAllDump();
  const extMessage = makeExtDump();
  const expectedDumps = [...dumps, extMessage];
  const allWithExt = Buffer.concat([allMessage, extMessage]);
  const normalized = backup.readBackup(allWithExt);
  compareDumpSets(normalized, expectedDumps);
  compareDumpSets(codec.split(backup.writeBackup(normalized)), expectedDumps);
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'x50-e2e-'));
  const profile = path.join(runtime, 'profile');
  const downloads = path.join(runtime, 'downloads');
  fs.mkdirSync(downloads, { recursive: true });

  const fixturePaths = {
    all: path.join(runtime, 'full-backup.syx'),
    bad: path.join(runtime, 'truncated-program.syx'),
    backup: path.join(runtime, 'exported-backup.syx'),
    afterBad: path.join(runtime, 'after-bad-import.syx'),
  };
  fs.writeFileSync(fixturePaths.all, allWithExt);
  fs.writeFileSync(fixturePaths.bad, Buffer.from([0xf0, 0x42, 0x30, 0x7a, 0x4c, 0, 0x10, 0, 0xf7]));

  let server, chrome, browser, page;
  try {
    const started = await startServer(expectedDumps, allMessage);
    server = started.server;
    const debugPort = await freePort();
    chrome = spawn(chromePath, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--disable-background-networking', '--remote-allow-origins=*',
      `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, 'about:blank',
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    let chromeStderr = '';
    chrome.stderr.on('data', (chunk) => { chromeStderr = (chromeStderr + chunk.toString()).slice(-4000); });
    const versionUrl = `http://127.0.0.1:${debugPort}/json/version`;
    let version;
    try {
      version = await waitFor('Chrome DevTools endpoint', async () => {
        const response = await fetch(versionUrl);
        return response.ok ? response.json() : false;
      }, 15000);
    } catch (error) {
      throw new Error(`${error.message}${chromeStderr ? `; Chrome stderr: ${chromeStderr}` : ''}`);
    }
    browser = await Cdp.connect(version.webSocketDebuggerUrl);
    const { targetId } = await browser.call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await browser.call('Target.attachToTarget', { targetId, flatten: true });
    page = browser;
    page.sessionId = sessionId;
    await page.call('Page.enable', {}, sessionId);
    await page.call('Runtime.enable', {}, sessionId);
    await page.call('DOM.enable', {}, sessionId);
    await page.call('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads }, sessionId);
    await page.call('Page.navigate', { url: started.origin }, sessionId);

    try {
      await waitFor('synthetic X50 connection', async () =>
        (await page.evaluate(`document.getElementById('status')?.textContent || ''`)).includes('X50 connected'));
    } catch (error) {
      const state = await page.evaluate(`({status: document.getElementById('status')?.textContent, log: document.getElementById('log')?.innerText, sent: window.__e2eMidiSent?.map(m => m[4])})`);
      throw new Error(`${error.message}; ${JSON.stringify(state)}`);
    }
    await t.test('import during synchronization does not skip hardware reads', async () => {
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.all);
      await waitFor('backup import while synchronizing', async () =>
        await page.evaluate(`document.getElementById('status')?.textContent.startsWith('Opened')`));
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });
    await waitFor('initial bank loading', async () =>
      await page.evaluate(`document.getElementById('syncBox')?.hidden === true`), 30000);
    const sentInitial = await page.evaluate('window.__e2eMidiSent');
    assert.ok(sentInitial.some((bytes) => bytes[4] === 0x0d), 'Drum Kits are still read after import');
    assert.ok(sentInitial.some((bytes) => bytes[4] === 0x34), 'Arpeggio Patterns are still read after import');

    await t.test('automatic requests are serialized with a 300 ms post-dump rest', async () => {
      const events = await page.evaluate('window.__e2eMidiEvents');
      const reads = new Set([0x1c, 0x1d, 0x18, 0x0e, 0x0d, 0x34]);
      const dumps = new Set([0x40, 0x49, 0x4c, 0x4d, 0x48, 0x51, 0x52, 0x69]);
      let previousDump = null, gaps = 0;
      for (const event of events) {
        if (event.direction === 'receive' && dumps.has(event.func)) previousDump = event.time;
        if (event.direction === 'send' && reads.has(event.func) && previousDump !== null) {
          assert.ok(event.time - previousDump >= 299, 'next read waits at least 300 ms after the preceding dump');
          previousDump = null; gaps++;
        }
      }
      assert.ok(gaps >= 10, 'all automatic section requests were observed');
    });

    await t.test('Read everything uses the queue and accepts an All dump', async () => {
      await openLibraryDialog(page);
      await page.evaluate(`document.getElementById('readAll').click()`);
      await waitFor('All dump request and reply', async () => await page.evaluate(`window.__e2eReceived.filter((bytes) => bytes[4] === 0x50).length === 2`), 30000);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter((bytes) => bytes[4] === 0x0f).length`), 2);
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });

    await t.test('integrated editor, queued live changes, performance and compare', async () => {
      await page.evaluate(`document.getElementById('mProg').click()`);
      await waitFor('Program mode ready', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.querySelector('#list button').click()`);
      await waitFor('Program selected', async () => page.evaluate(`!selecting && liveTarget && liveTarget.mode === 'prog'`));
      await page.evaluate(`document.getElementById('pageEditor').click();
        [...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent === 'Common').click()`);
      assert.equal(await page.evaluate(`document.getElementById('editorView').getClientRects().length > 0`), true, 'editor is visible');
      assert.equal(await page.evaluate(`document.getElementById('liveEdit').checked`), false);
      assert.equal(await page.evaluate(`document.getElementById('offlineEdit').checked`), false);
      const control = `() => [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select')`;
      assert.equal(await page.evaluate(`(${control})().disabled`), true, 'editor is read-only by default');
      await page.evaluate(`document.getElementById('offlineEdit').click();
        const c = (${control})(); c.value = '0'; c.dispatchEvent(new Event('change', { bubbles: true }))`);
      assert.equal(await page.evaluate(`lib.prog[0].modified`), true, 'offline edit marks the bank modified');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length`), 0,
        'offline edit sends no parameter message');
      await page.evaluate(`window.__e2eAutoParamAck = false; document.getElementById('liveEdit').click();
        { const c = (${control})(); c.value = '1'; c.dispatchEvent(new Event('change', { bubbles: true })); }`);
      await waitFor('first parameter message', async () => page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length === 1`));
      await page.evaluate(`{ const c = (${control})(); c.value = '2'; c.dispatchEvent(new Event('change', { bubbles: true })); }`);
      assert.equal(await page.evaluate(`lib.prog[0].modified`), true, 'parameter edit marks bank modified');
      await page.evaluate(`document.getElementById('pagePerform').click();
        const key = document.querySelector('[data-note="60"]');
        key.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        key.dispatchEvent(new KeyboardEvent('keyup', { key: ' ', bubbles: true }))`);
      assert.equal(await page.evaluate(`document.getElementById('performView').getClientRects().length > 0`), true);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => (m[0] & 0xf0) === 0x90).length`), 0,
        'performance notes wait behind the parameter ACK');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length`), 1);
      await page.evaluate(`window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7])`);
      await waitFor('second parameter message', async () => page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length === 2`));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => (m[0] & 0xf0) === 0x90).length`), 0);
      await page.evaluate(`window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7])`);
      await waitFor('queued note on and off', async () => page.evaluate(`!paramBusy && !channelQueue.length &&
        window.__e2eMidiSent.some(m => (m[0] & 0xf0) === 0x90 && m[1] === 60) &&
        window.__e2eMidiSent.some(m => (m[0] & 0xf0) === 0x80 && m[1] === 60)`));
      await page.evaluate(`window.__e2eAutoParamAck = true; document.getElementById('liveEdit').checked = false;
        document.getElementById('pageEditor').click(); document.querySelector('[data-utility="swapMfx"]').click()`);
      assert.match(await page.evaluate(`document.getElementById('editorStatus').textContent`), /Offline change applied/);
      for (const [modeButton, selector, count] of [['mCombi', 'Timbre', 8], ['mMulti', 'Track', 16]]) {
        await page.evaluate(`document.getElementById(${JSON.stringify(modeButton)}).click()`);
        await waitFor(`${selector} mode`, async () => page.evaluate(`!selecting && !waiting && !queue.length`));
        await page.evaluate(`document.querySelector('#list button').click()`);
        await waitFor(`${selector} selected`, async () => page.evaluate(`!selecting`));
        assert.equal(await page.evaluate(`document.querySelector('#editorPanel .editor-toolbar select').options.length`), count);
      }
      await page.evaluate(`document.getElementById('mProg').click()`);
      await waitFor('return to Program', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.querySelector('#list button').click()`);
      await waitFor('Program selected again', async () => page.evaluate(`!selecting`));
      await page.evaluate(`document.getElementById('pageCompare').click()`);
      await setFileInput(page, fixturePaths.all, '#compareRight');
      await page.evaluate(`document.getElementById('compareRun').click()`);
      await waitFor('comparison result', async () => page.evaluate(`document.getElementById('compareSummary').textContent.includes('identical')`), 30000);
      assert.equal(await page.evaluate(`document.getElementById('compareView').getClientRects().length > 0`), true);
      assert.match(await page.evaluate(`document.getElementById('compareSummary').textContent`), /different/);
      await setFileInput(page, fixturePaths.all, '#compareLeft');
      await page.evaluate(`document.getElementById('compareRun').click()`);
      await waitFor('two-file comparison', async () => page.evaluate(`document.getElementById('compareSummary').textContent.includes('0 different')`), 30000);
      await page.evaluate(`document.getElementById('compareLeft').value = ''; document.getElementById('compareRun').click()`);
      await waitFor('library comparison', async () => page.evaluate(`document.getElementById('compareSummary').textContent.includes('1 different')`), 30000);
      if (SCREENSHOT_DIR && !EDITOR_SCREENSHOTS_ONLY) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        for (const [view, button] of [['editor', 'pageEditor'], ['performance', 'pagePerform'], ['compare', 'pageCompare'], ['about', 'pageAbout']]) {
          await page.evaluate(`document.getElementById(${JSON.stringify(button)}).click()`);
          if (view === 'editor') await page.evaluate(`[...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent === 'Common').click()`);
          for (const size of [{ suffix: 'desktop', width: 1440, height: 1000 }, { suffix: 'narrow', width: 390, height: 844 }]) {
            await page.call('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
            await page.evaluate(`window.scrollTo(0, 0)`);
            await new Promise(resolve => setTimeout(resolve, 200));
            const { data } = await page.call('Page.captureScreenshot', { format: 'png', fromSurface: true }, page.sessionId);
            fs.writeFileSync(path.join(SCREENSHOT_DIR, `${view}-${size.suffix}.png`), Buffer.from(data, 'base64'));
          }
        }
        await page.call('Emulation.clearDeviceMetricsOverride', {}, page.sessionId);
      }
      await page.evaluate(`document.getElementById('pagePlay').click()`);
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.all);
      await waitFor('restore fixture after editor', async () => page.evaluate(`document.getElementById('status').textContent.startsWith('Opened')`));
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });

    await t.test('editor graphics and loaded Program picker edit only the selected offline fields', async () => {
      const { PROGRAM_PARAMS } = require('../app/params-program.js');
      const { COMBI_PARAMS } = require('../app/params-combi.js');
      const { MULTI_PARAMS } = require('../app/params-multi.js');
      const bankBytes = async (kind) => Buffer.from(codec.decode7(Uint8Array.from(
        await page.evaluate(`Array.from(lib[${JSON.stringify(kind)}][0].msg)`)).slice(8, -1)));
      const assertOnly = (before, after, offsets, description) => {
        assert.equal(after.length, before.length);
        const expected = Buffer.from(before);
        for (const offset of offsets) expected[offset] = after[offset];
        assert.deepEqual(after, expected, `${description}: all unrelated bank bytes are preserved`);
        assert.ok(offsets.some(offset => before[offset] !== after[offset]), `${description}: a field changed`);
      };
      const selectSound = async (button, kind) => {
        await page.evaluate(`document.getElementById(${JSON.stringify(button)}).click()`);
        await waitFor(`${kind} mode ready`, async () => page.evaluate(`!selecting && !waiting && !queue.length && !paramBusy`));
        await page.evaluate(`document.querySelector('#list button').click()`);
        await waitFor(`${kind} sound selected`, async () => page.evaluate(`!selecting && !waiting && !queue.length && !paramBusy`));
        await page.evaluate(`document.getElementById('pageEditor').click()`);
      };
      const screenshot = async (name, selector) => {
        if (!SCREENSHOT_DIR) return;
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        for (const size of [{ suffix: 'desktop', width: 1440, height: 1000 }, { suffix: 'narrow', width: 390, height: 844 }]) {
          await page.call('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
          await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block: 'center'})`);
          await new Promise(resolve => setTimeout(resolve, 200));
          const { data } = await page.call('Page.captureScreenshot', { format: 'png', fromSurface: true }, page.sessionId);
          fs.writeFileSync(path.join(SCREENSHOT_DIR, `${name}-${size.suffix}.png`), Buffer.from(data, 'base64'));
        }
        await page.call('Emulation.clearDeviceMetricsOverride', {}, page.sessionId);
      };
      const clickTab = async (name) => {
        const found = await page.evaluate(`(() => {
          const tab = [...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent.trim() === ${JSON.stringify(name)});
          if (!tab) return false;
          tab.click(); return true;
        })()`);
        assert.equal(found, true, `editor tab ${name} exists`);
      };
      const assertNoMidi = async (count, description) => {
        await new Promise(resolve => setTimeout(resolve, 350));
        assert.equal(await page.evaluate('window.__e2eMidiSent.length'), count, description);
      };

      await page.evaluate(`if (document.getElementById('offlineEdit').checked) document.getElementById('offlineEdit').click();
        if (document.getElementById('liveEdit').checked) document.getElementById('liveEdit').click()`);
      for (const [button, kind, part, tab, choice, table] of [
        ['mCombi', 'combi', 3, 'Timbre', '1:5', COMBI_PARAMS],
        ['mMulti', 'multi', 16, 'Track', '3:10', MULTI_PARAMS],
      ]) {
        await selectSound(button, kind);
        await selectOption(page, '#editorPanel .editor-toolbar select', part);
        await clickTab(tab);
        const picker = '#editorPanel select[data-program-picker]';
        assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(picker)})?.disabled`), true, 'picker is read-only by default');
        await page.evaluate(`document.getElementById('offlineEdit').checked || document.getElementById('offlineEdit').click()`);
        await page.evaluate(`document.getElementById('liveEdit').click()`);
        assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(picker)})?.disabled`), true, 'picker remains disabled while live edits are enabled');
        await page.evaluate(`document.getElementById('liveEdit').click()`);
        if (kind === 'combi') {
          const beforeUnknown = await bankBytes(kind), beforeMidi = await page.evaluate('window.__e2eMidiSent.length');
          await selectOption(page, '#editorPanel .editor-toolbar select', 4);
          const stored = await page.evaluate(`(() => {
            const s = document.querySelector(${JSON.stringify(picker)});
            return { value: s.value, text: s.selectedOptions[0].textContent };
          })()`);
          assert.equal(stored.value, '6:93', 'unknown stored bank and slot remain selected');
          assert.match(stored.text, /stored|not loaded/i, 'unknown assignment is identified as stored');
          await clickTab('Common');
          await clickTab('Timbre');
          assert.equal(await page.evaluate(`document.querySelector(${JSON.stringify(picker)}).value`), '6:93');
          assert.deepEqual(await bankBytes(kind), beforeUnknown, 'viewing an unknown assignment changes no bank bytes');
          await selectOption(page, '#editorPanel .editor-toolbar select', 3);
          await assertNoMidi(beforeMidi, 'viewing an unknown assignment sends no MIDI');
        }
        const option = await page.evaluate(`(() => {
          const s = document.querySelector(${JSON.stringify(picker)});
          const o = s && [...s.options].find(x => x.value === ${JSON.stringify(choice)});
          return o && { text: o.textContent, disabled: s.disabled || o.disabled };
        })()`);
        assert.ok(option && !option.disabled, 'loaded Program is selectable');
        assert.match(option.text, kind === 'combi' ? /E2E Prog B005/ : /E2E Prog D010/);
        const before = await bankBytes(kind), midiCount = await page.evaluate('window.__e2eMidiSent.length');
        await selectOption(page, picker, choice);
        const after = await bankBytes(kind), base = 128 + (part - 1) * 28;
        assertOnly(before, after, [base, base + 1], `${kind} ${tab} ${part} picker`);
        const specs = ['Program', 'Bank'].map(name => table.find(f => f.name === name && f[kind === 'combi' ? 'timbre' : 'track'] === part));
        assert.deepEqual(specs.map(f => codec.field(after.subarray(0, kind === 'combi' ? 544 : 1220), f)),
          kind === 'combi' ? [5, 1] : [10, 3], 'decoded bank and program match the loaded selection');
        assert.equal(await page.evaluate(`lib[${JSON.stringify(kind)}][0].modified`), true);
        await assertNoMidi(midiCount, 'offline picker sends no MIDI');
        if (kind === 'multi') await screenshot('editor-program-picker', picker);
        await page.evaluate(`document.getElementById('offlineEdit').click()`);
      }

      await selectSound('mProg', 'Program');
      await page.evaluate(`document.getElementById('pagePlay').click()`);
      assert.equal(await page.evaluate(`!document.getElementById('programOverview').hidden`), true, 'Program Play overview is visible');
      const overviewMidi = await page.evaluate('window.__e2eMidiSent.length');
      const controls = await page.evaluate(`[...document.querySelectorAll('#programOverview input')].map(x => ({ value: x.value, disabled: x.disabled }))`);
      assert.equal(controls.length, 8, 'overview contains all eight performance controls');
      assert.ok(controls.every(x => x.disabled && x.value === 'Unknown'), 'performance values are disabled and unknown');
      for (const [label, group] of [['Basic', 'Common'], ['Pitch', 'Pitch EG'], ['Filter', 'OSC 1 Filter EG'],
        ['Amp', 'OSC 1 Amp EG'], ['LFOs', 'OSC 1 LFO 1'], ['Arpeggiator', 'Arpeggiator'],
        ['Insert FX', 'Insert Effect'], ['Master FX', 'Master Effect']]) {
        await page.evaluate(`document.getElementById('pagePlay').click()`);
        const found = await page.evaluate(`(() => {
          const button = [...document.querySelectorAll('#programOverview button')].find(x => x.textContent.trim() === ${JSON.stringify(label)});
          if (!button) return false; button.click(); return true;
        })()`);
        assert.equal(found, true, `overview ${label} jump exists`);
        assert.equal(await page.evaluate(`([...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent.trim() === ${JSON.stringify(group)})?.getAttribute('aria-selected'))`),
          'true', `${label} opens the ${group} editor tab`);
      }
      await assertNoMidi(overviewMidi, 'overview navigation sends no MIDI');
      await page.evaluate(`document.getElementById('pagePlay').click()`);
      assert.equal(await page.evaluate(`(() => {
        const amp = [...document.querySelectorAll('#programOverview button')].find(x => x.textContent.trim() === 'Amp');
        if (!amp) return false; amp.click(); return true;
      })()`), true, 'overview Amp jump exists');
      assert.equal(await page.evaluate(`[...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent.trim() === 'OSC 1 Amp EG')?.getAttribute('aria-selected')`), 'true', 'Amp jump opens the EG editor');
      await page.evaluate(`document.getElementById('offlineEdit').click()`);
      const point = '#editorPanel svg.editor-envelope circle[data-eg-point="Attack"]';
      assert.equal(await page.evaluate(`!!document.querySelector(${JSON.stringify(point)})`), true, 'Attack point exists');
      const time = PROGRAM_PARAMS.find(f => f.group === 'OSC 1 Amp EG' && f.name === 'Attack Time');
      const level = PROGRAM_PARAMS.find(f => f.group === 'OSC 1 Amp EG' && f.name === 'Attack Level');
      const offsets = [time.off, level.off];
      let before = await bankBytes('prog');
      assert.deepEqual(offsets.map(offset => before[offset]), [25, 80], 'valid synthetic envelope values loaded');
      const midiCount = await page.evaluate('window.__e2eMidiSent.length');
      await page.evaluate(`document.querySelector(${JSON.stringify(point)}).scrollIntoView({block:'center'})`);
      const geometry = await page.evaluate(`(() => {
        const p = document.querySelector(${JSON.stringify(point)}).getBoundingClientRect();
        const s = document.querySelector('#editorPanel svg.editor-envelope').getBoundingClientRect();
        return { x: p.x + p.width / 2, y: p.y + p.height / 2, right: s.right, top: s.top };
      })()`);
      const x = Math.min(geometry.x + 45, geometry.right - 10), y = Math.max(geometry.y - 20, geometry.top + 10);
      await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: geometry.x, y: geometry.y }, page.sessionId);
      await page.call('Input.dispatchMouseEvent', { type: 'mousePressed', x: geometry.x, y: geometry.y, button: 'left', buttons: 1, clickCount: 1 }, page.sessionId);
      await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 }, page.sessionId);
      await page.call('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }, page.sessionId);
      let after = await bankBytes('prog');
      assertOnly(before, after, offsets, 'Attack point drag');
      assert.notEqual(after[time.off], before[time.off], 'drag changes Attack Time');
      assert.notEqual(after[level.off], before[level.off], 'drag changes Attack Level');
      for (const f of [time, level]) assert.ok(codec.field(after.subarray(0, 444), f) <= 99, `${f.name} remains valid`);
      before = after;
      await page.evaluate(`document.querySelector(${JSON.stringify(point)}).focus()`);
      await page.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 }, page.sessionId);
      await page.call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 }, page.sessionId);
      after = await bankBytes('prog');
      assertOnly(before, after, offsets, 'Attack point keyboard');
      assert.equal(codec.field(after.subarray(0, 444), time), codec.field(before.subarray(0, 444), time) - 1, 'left arrow decreases Attack Time');
      assert.equal(after[level.off], before[level.off], 'left arrow preserves Attack Level');
      assert.equal(await page.evaluate('lib.prog[0].modified'), true);
      await assertNoMidi(midiCount, 'offline envelope edits send no MIDI');
      await screenshot('editor-envelope', 'svg.editor-envelope');
      await page.evaluate(`document.getElementById('offlineEdit').click(); document.getElementById('pagePlay').click()`);
      const edited = {};
      for (const kind of ['prog', 'combi', 'multi']) edited[kind] = await bankBytes(kind);
      await openLibraryDialog(page);
      const backupMidi = await page.evaluate('window.__e2eMidiSent.length');
      const download = path.join(downloads, 'x50-library.syx');
      const editedBackup = path.join(runtime, 'edited-library.syx');
      fs.rmSync(download, { force: true });
      await page.evaluate(`document.getElementById('save').click()`);
      await waitForDownload(download);
      fs.copyFileSync(download, editedBackup);
      fs.rmSync(download);
      const serialized = new Map(backup.readBackup(fs.readFileSync(editedBackup)).map(message => [dumpKey(message), message]));
      for (const [kind, key] of [['prog', '76:16'], ['combi', '77:16'], ['multi', '72:0']]) {
        const message = serialized.get(key);
        assert.ok(message, `${kind} is present in the exported backup`);
        assert.deepEqual(Buffer.from(codec.decode7(message.slice(8, -1))), edited[kind], `${kind} edited bank is serialized byte-for-byte`);
      }
      await setFileInput(page, fixturePaths.all);
      await waitFor('replace edited library with original fixture', async () => page.evaluate(`document.getElementById('status').textContent.startsWith('Opened')`));
      assert.notDeepEqual(await bankBytes('prog'), edited.prog, 'original import replaces the edited envelope');
      assert.notDeepEqual(await bankBytes('combi'), edited.combi, 'original import replaces the edited timbre');
      assert.notDeepEqual(await bankBytes('multi'), edited.multi, 'original import replaces the edited track');
      await setFileInput(page, editedBackup);
      await waitFor('reopen edited backup', async () => page.evaluate(`document.getElementById('status').textContent.startsWith('Opened')`));
      for (const kind of ['prog', 'combi', 'multi'])
        assert.deepEqual(await bankBytes(kind), edited[kind], `reopened ${kind} bank preserves every byte`);
      assert.deepEqual([edited.combi[128 + 2 * 28], edited.combi[129 + 2 * 28]], [5, 1], 'reopened backup has Timbre 3 B005');
      assert.deepEqual([edited.multi[128 + 15 * 28], edited.multi[129 + 15 * 28]], [10, 3], 'reopened backup has Track 16 D010');
      assert.deepEqual(offsets.map(offset => edited.prog[offset]), offsets.map(offset => after[offset]), 'reopened backup has the edited envelope');
      assert.deepEqual([edited.combi[128 + 3 * 28], edited.combi[129 + 3 * 28]], [93, 6], 'unknown stored assignment survives serialization');
      await assertNoMidi(backupMidi, 'backup export and both imports send no MIDI');
      await page.evaluate(`document.getElementById('midiDlg').close()`);
      for (const [button, kind, part, tab, choice] of [
        ['mCombi', 'combi', 3, 'Timbre', '1:5'],
        ['mMulti', 'multi', 16, 'Track', '3:10'],
      ]) {
        await selectSound(button, kind);
        const verifyMidi = await page.evaluate('window.__e2eMidiSent.length');
        await selectOption(page, '#editorPanel .editor-toolbar select', part);
        await clickTab(tab);
        assert.equal(await page.evaluate(`document.querySelector('[data-program-picker]').value`), choice, `${tab} shows the reopened assignment`);
        if (kind === 'combi') {
          await selectOption(page, '#editorPanel .editor-toolbar select', 4);
          assert.equal(await page.evaluate(`document.querySelector('[data-program-picker]').value`), '6:93', 'unknown assignment is still displayed after reopening');
          assert.match(await page.evaluate(`document.querySelector('[data-program-picker]').selectedOptions[0].textContent`), /stored|not loaded/i);
          assert.deepEqual(await bankBytes(kind), edited[kind], 'unknown assignment is unchanged before replacement');
          await page.evaluate(`document.getElementById('offlineEdit').click()`);
          await selectOption(page, '#editorPanel select[data-program-picker]', '2:7');
          const replaced = await bankBytes(kind), base = 128 + 3 * 28;
          assertOnly(edited[kind], replaced, [base, base + 1], 'explicit replacement of unknown assignment');
          assert.deepEqual([replaced[base], replaced[base + 1]], [7, 2]);
          await page.evaluate(`document.getElementById('offlineEdit').click()`);
        }
        await assertNoMidi(verifyMidi, 'viewing or replacing reopened assignments offline sends no MIDI');
      }
      await selectSound('mProg', 'Program');
      await clickTab('OSC 1 Amp EG');
      const verifyMidi = await page.evaluate('window.__e2eMidiSent.length');
      const pointLabel = await page.evaluate(`document.querySelector(${JSON.stringify(point)}).getAttribute('aria-label')`);
      assert.match(pointLabel, new RegExp(`Attack Time ${after[time.off]}\\b`), 'reopened graphic shows edited Attack Time');
      assert.match(pointLabel, new RegExp(`Attack Level ${after[level.off]}\\b`), 'reopened graphic shows edited Attack Level');
      await assertNoMidi(verifyMidi, 'viewing the reopened envelope sends no MIDI');
      await page.evaluate(`document.getElementById('pagePlay').click()`);
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.all);
      await waitFor('restore fixture after graphics and picker', async () => page.evaluate(`document.getElementById('status').textContent.startsWith('Opened')`));
      for (const [kind, key] of [['prog', '76:16'], ['combi', '77:16'], ['multi', '72:0']]) {
        const original = expectedDumps.find(message => dumpKey(message) === key);
        assert.deepEqual(await bankBytes(kind), Buffer.from(codec.decode7(original.subarray(8, -1))),
          `original ${kind} fixture restored for subsequent tests`);
      }
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });

    await t.test('confirmed transfers use fake MIDI, verify, and restore the connection snapshot', async () => {
      await page.evaluate(`document.getElementById('mProg').click()`);
      await waitFor('selection completion', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.querySelector('#list button').click()`);
      await waitFor('sound selection completion', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.getElementById('organiseName').value = 'Transfer test'; document.getElementById('renameSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[0].items[0].name`), 'Transfer test');
      await openLibraryDialog(page);
      const before = await page.evaluate(`window.__e2eMidiSent.length`);
      const eventStart = await page.evaluate(`window.__e2eMidiEvents.length`);

      // Gate: bank and All writes are hidden, disabled, and refused by the handlers until the checkbox is ticked.
      assert.equal(await page.evaluate(`document.getElementById('bigWrites').checked`), false, 'big writes are off on load');
      for (const id of ['sendBank', 'restoreSnapshot', 'transmitAll']) {
        assert.equal(await page.evaluate(`document.getElementById(${JSON.stringify(id)}).getClientRects().length === 0 && document.getElementById(${JSON.stringify(id)}).disabled`), true, `${id} is hidden and disabled`);
        await page.evaluate(`document.getElementById('transferStatus').textContent = ''; document.getElementById(${JSON.stringify(id)}).onclick()`);
        await waitFor(`${id} refusal`, async () => page.evaluate(`document.getElementById('transferStatus').textContent.includes('Bank and All writes are off')`));
        assert.equal(await page.evaluate(`document.getElementById('confirmWrite').open`), false, `${id} handler opens no confirmation`);
      }
      assert.equal(await page.evaluate(`document.getElementById('sendSound').getClientRects().length > 0`), true, 'Send sound stays visible');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), before, 'gated handlers send nothing');
      await page.evaluate(`document.getElementById('bigWrites').click()`);
      assert.equal(await page.evaluate(`document.getElementById('sendBank').getClientRects().length > 0 && !document.getElementById('sendBank').disabled`), true, 'checkbox reveals Send bank');

      // Bank dialog: counts and lists the differing slots, warns about Combi references, notes the opened file.
      await page.evaluate(`document.getElementById('sendBank').click()`);
      const bankText = await confirmText(page);
      assert.match(bankText, /Program bank A/);
      assert.match(bankText, /1 slot\(s\) differ from what the X50 is known to hold/);
      assert.match(bankText, /Program A000: E2E Prog A000 → Transfer test/);
      assert.match(bankText, /Combis that use those Programs are not remapped/);
      assert.match(bankText, /\.syx file was opened after connecting/);
      assert.equal(await page.evaluate(`document.activeElement && document.activeElement.id`), 'cancelWrite', 'Cancel has default focus');
      await page.evaluate(`document.getElementById('cancelWrite').click()`);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), before, 'cancel sends nothing');

      // Single-sound dialog: slot, the name now on the X50 and the name to be written; Cancel and Escape send nothing.
      await page.evaluate(`document.getElementById('sendSound').click()`);
      const soundText = await confirmText(page);
      assert.match(soundText, /Program A000/);
      assert.match(soundText, /Now on the X50 \(as last read or sent here\): E2E Prog A000/);
      assert.match(soundText, /Will be written: Transfer test/);
      assert.equal(await page.evaluate(`document.activeElement && document.activeElement.id`), 'cancelWrite', 'Cancel has default focus for a single sound');
      await page.evaluate(`document.getElementById('cancelWrite').click()`);
      assert.match(await page.evaluate(`document.getElementById('transferStatus').textContent`), /Cancelled; nothing was sent/);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), before, 'cancelling Send sound sends nothing');
      await page.evaluate(`document.getElementById('transferStatus').textContent = ''; document.getElementById('sendSound').click()`);
      assert.equal(await page.evaluate(`document.getElementById('confirmWrite').open`), true);
      await page.call('Page.bringToFront', {}, page.sessionId);
      await pressEscape(page);
      await waitFor('Escape closes the confirmation', async () => page.evaluate(`!document.getElementById('confirmWrite').open && document.getElementById('transferStatus').textContent.startsWith('Cancelled')`));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), before, 'Escape sends nothing');
      assert.equal(fs.readdirSync(downloads).some((f) => f.startsWith('x50-connection-snapshot')), false, 'no snapshot download before an approval');
      const longList = await page.evaluate(`(() => { const m = Uint8Array.from(connectionSnapshot); for (let i = 100; i < m.length - 100; i += 5000) m[i] ^= 1; return changes({ kind: 'all', message: m }); })()`);
      assert.match(longList, /and \d+ more/, 'a long list of differing slots is capped');
      assert.ok(longList.split('\n').length <= 23, 'at most 20 listed slots');
      if (SCREENSHOT_DIR && !EDITOR_SCREENSHOTS_ONLY) {
        await page.evaluate(`document.getElementById('sendBank').click()`);
        for (const size of [{ suffix: 'desktop', width: 1440, height: 1000 }, { suffix: 'narrow', width: 390, height: 844 }]) {
          await page.call('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
          const { data } = await page.call('Page.captureScreenshot', { format: 'png', fromSurface: true }, page.sessionId);
          fs.writeFileSync(path.join(SCREENSHOT_DIR, `confirm-${size.suffix}.png`), Buffer.from(data, 'base64'));
        }
        await page.call('Emulation.clearDeviceMetricsOverride', {}, page.sessionId);
        await page.evaluate(`document.getElementById('cancelWrite').click()`);
      }
      const confirmAndWait = async (id) => {
        await page.evaluate(`document.getElementById('transferStatus').textContent = ''; document.getElementById(${JSON.stringify(id)}).click()`);
        assert.equal(await page.evaluate(`document.getElementById('confirmWrite').open`), true);
        const text = await confirmText(page);
        if (id === 'transmitAll') {
          assert.match(text, /^0 slot\(s\) differ from what the X50 is known to hold/m, 'the bank sent before counts as known');
        }
        if (id === 'sendSound') {
          assert.match(text, /Now on the X50 \(as last read or sent here\): Transfer test/, 'an earlier write is reflected');
          assert.match(text, /No byte differs/);
        }
        if (id === 'restoreSnapshot') {
          assert.match(text, /^1 slot\(s\) differ/m);
          assert.match(text, /Program A000: Transfer test → E2E Prog A000/);
          assert.match(text, /Combis that use those Programs are not remapped/);
        }
        if (id === 'restoreSnapshot') assert.doesNotMatch(text, /\.syx file was opened/, 'Restore does not use the library');
        await page.evaluate(`document.getElementById('approveWrite').click()`);
        await waitFor(`${id} starts`, async () => page.evaluate(`transferLock`));
        if (id === 'sendBank') {
          await page.evaluate(`document.getElementById('sendBank').click()`);
          assert.equal(await page.evaluate(`transferLock`), true, 'a concurrent attempt cannot release the active transport');
        }
        await waitFor(`${id} verified`, async () => page.evaluate(`!transferLock && document.getElementById('transferStatus').textContent.startsWith('Verified:')`), 30000);
      };
      await confirmAndWait('sendBank');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[4] === 0x4c).length`), 1);
      // The way back: the connection snapshot and the engine's pre-write snapshot were downloaded automatically.
      const connectionFile = await waitForDownload(path.join(downloads, 'x50-connection-snapshot.syx'));
      assert.equal(connectionFile.size, allMessage.length);
      assert.deepEqual(fs.readFileSync(path.join(downloads, 'x50-connection-snapshot.syx')), allMessage, 'connection snapshot is the All dump read at connection');
      await waitForDownload(path.join(downloads, 'x50-before-transfer.syx'));
      assert.deepEqual(fs.readFileSync(path.join(downloads, 'x50-before-transfer.syx')), expectedDumps.find((m) => m[4] === 0x4c && m[6] === 0x10), 'pre-write snapshot is the original bank');
      assert.equal(await page.evaluate('snapshotPending'), false);
      assert.equal(await page.evaluate(`(() => { snapshotPending = true; const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); snapshotPending = false; return e.defaultPrevented; })()`), true,
        'leaving the page warns while a pre-write snapshot is not downloaded');
      await confirmAndWait('sendSound');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[4] === 0x4c && (m[6] >> 4) === 2).length`), 1);
      await confirmAndWait('transmitAll');
      await confirmAndWait('restoreSnapshot');
      const afterSingle = await page.evaluate(`(() => {
        const at = (bank, num, item) => ({ kind: 'prog', bank, num, message: packedDump([0xf0, 0x42, 0x30, 0x7a, 0x4c, 0, 0x20 | bank, num], item.data) });
        const before = items(knownMemory().get('76:0')), sent = at(0, 127, before[5]), undo = at(0, 127, before[127]);
        rememberWrite(sent); const now = items(knownMemory().get('76:0')), text = changes(undo);
        const others = now.every((it, i) => i === 127 || it.data.every((v, k) => v === before[i].data[k]));
        rememberWrite(undo); return { others, text, was: before[5].name, will: before[127].name };
      })()`);
      assert.equal(afterSingle.others, true, 'a single write changes one known slot only');
      assert.ok(afterSingle.text.includes('sent here): ' + afterSingle.was) && afterSingle.text.includes('Will be written: ' + afterSingle.will));
      assert.equal(fs.readdirSync(downloads).filter((f) => f.startsWith('x50-connection-snapshot')).length, 1, 'the connection snapshot is downloaded once per connection');
      const sentAll = await page.evaluate(`window.__e2eMidiSent.filter(m => m[4] === 0x50).map(m => Array.from(m))`);
      assert.equal(sentAll.length, 2);
      assert.deepEqual(Buffer.from(sentAll[1]), allMessage, 'Restore sends the original connection snapshot byte-for-byte');
      assert.notDeepEqual(Buffer.from(sentAll[0]), allMessage, 'Transmit All includes the edited library');
      const events = (await page.evaluate(`window.__e2eMidiEvents`)).slice(eventStart);
      const dumps = new Set([0x4c, 0x4d, 0x50]);
      for (let i = 0; i < events.length; i++) {
        if (!dumps.has(events[i].func)) continue;
        const next = events.slice(i + 1).find((event) => event.direction === 'send');
        if (next) assert.ok(next.time - events[i].time >= 299, 'transfer waits 300 ms after every dump');
      }
      await page.evaluate(`document.getElementById('midiDlg').close()`);
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.all);
      await waitFor('restore original fixture in library', async () => page.evaluate(`document.getElementById('status').textContent.startsWith('Opened')`));
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });

    await page.evaluate(`document.getElementById('mCombi').click()`);
    await waitFor('Combi selection completion', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
    await openLibraryDialog(page);
    let firstLoadedRow;
    try {
      firstLoadedRow = await waitFor('initial fixture bank visible', async () =>
        await page.evaluate(`document.querySelector('#list button')?.textContent || ''`), 3000);
    } catch (error) {
      const state = await page.evaluate(`({
        status: document.getElementById('status')?.textContent,
        mode: ['mCombi','mProg','mMulti','mGlobal'].map((id) => [id, document.getElementById(id)?.getAttribute('aria-pressed')]),
        list: document.getElementById('list')?.innerText,
        log: document.getElementById('log')?.innerText.slice(-1000),
        sent: window.__e2eMidiSent.map((bytes) => bytes[4]),
        received: window.__e2eReceived.map((bytes) => bytes[4]),
        syncHidden: document.getElementById('syncBox')?.hidden
      })`);
      throw new Error(`${error.message}; browser state: ${JSON.stringify(state)}`);
    }
    assert.match(firstLoadedRow, /E2E Combi A000/, 'synthetic Combi fixture is rendered in the browser');
    await setFileInput(page, fixturePaths.all);
    await waitFor('complete imported backup', async () =>
      await page.evaluate(`document.getElementById('status')?.textContent.includes('Opened')`));
    await page.evaluate(`document.getElementById('midiDlg').close()`);

    if (SCREENSHOT_DIR && !EDITOR_SCREENSHOTS_ONLY) await captureGlobalPages(page, SCREENSHOT_DIR);

    await t.test('existing Program, Combi, Multi, and Global navigation', async () => {
      await page.evaluate(`document.getElementById('mProg').click(); document.getElementById('banks').children[3].click()`);
      await waitFor('Program bank D selection', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.getElementById('mCombi').click()`);
      await waitFor('Combi after Program bank D', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      assert.ok(await page.evaluate(`bank() <= 2 && document.querySelectorAll('#list button').length === 128`), 'Combi mode never shows bank D');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.some((m) => m[4] === 0x1d && (m[5] & 15) === 3)`), false, 'Combi bank D is never requested');
      for (const [id, label] of [['mProg', 'Program'], ['mCombi', 'Combi'], ['mMulti', 'Multi'], ['mGlobal', 'Global']]) {
        await page.evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
        await waitFor(`${label} mode`, async () =>
          await page.evaluate(`document.getElementById(${JSON.stringify(id)}).getAttribute('aria-pressed') === 'true'`));
      }
      assert.equal(await page.evaluate(`document.getElementById('global').hidden`), false, 'Global read-only page is shown');
      assert.match(await page.evaluate(`document.getElementById('global').innerText`), /Master Tune/i);
      const outgoing = await page.evaluate(`window.__e2eMidiSent`);
      assert.ok(outgoing.some((bytes) => bytes[4] === 0x4e), 'navigation uses read-only mode selection');
      assert.ok(outgoing.every((bytes) => ![0x11, 0x1a, 0x17].includes(bytes[4])), 'no memory write request is sent');
    });

    await t.test('Drum Kit page displays synthetic data read-only', async () => {
      await page.evaluate(`document.getElementById('mGlobal').click()`);
      await page.evaluate(`document.getElementById('gDrums').click()`);
      await waitFor('Drum Kit fixture name', async () =>
        await page.evaluate(`document.querySelector('#globalLibrary select[aria-label="Drum Kit"]')?.options[0]?.textContent.includes('E2E Drum Kit 00')`));
      await selectOption(page, '#globalLibrary select[aria-label="Drum Kit"]', 1);
      await selectOption(page, '#globalLibrary select[aria-label="Drum key"]', 36);
      const requests = await page.evaluate(`window.__e2eMidiSent.filter((bytes) => bytes[4] === 0x0d).length`);
      assert.ok(requests > 0, 'page reads Drum Kit data with request 0D');
      const writes = await page.evaluate(`window.__e2eMidiSent.filter((bytes) => [0x11,0x1a,0x17,0x53].includes(bytes[4])).length`);
      assert.equal(writes, 0, 'read-only Drum Kit browsing sends no writes or parameter changes');
    });

    await t.test('Arpeggio Pattern page displays synthetic data read-only', async () => {
      await page.evaluate(`document.getElementById('mGlobal').click()`);
      await page.evaluate(`document.getElementById('gArps').click()`);
      await waitFor('Arpeggio fixture name', async () =>
        await page.evaluate(`document.querySelector('#globalLibrary select[aria-label="Arpeggio Pattern"]')?.options[0]?.textContent.includes('E2E Arp 000')`));
      await selectOption(page, '#globalLibrary select[aria-label="Arpeggio Pattern"]', 1);
      const requests = await page.evaluate(`window.__e2eMidiSent.filter((bytes) => bytes[4] === 0x34).length`);
      assert.ok(requests > 0, 'page reads Arpeggio Pattern data with request 34');
      const writes = await page.evaluate(`window.__e2eMidiSent.filter((bytes) => [0x11,0x1a,0x17,0x6d].includes(bytes[4])).length`);
      assert.equal(writes, 0, 'read-only Arpeggio browsing sends no writes or parameter changes');
    });

    await t.test('protected memory, NAK, read-back mismatch, timeout and a blocked download stop transfers', async () => {
      const reconnect = async () => {
        await page.call('Page.reload', {}, page.sessionId);
        await waitFor('reconnected fake', async () => page.evaluate(`document.getElementById('status')?.textContent.includes('X50 connected')`), 15000);
        await waitFor('fake resynchronization', async () => page.evaluate(`document.getElementById('syncBox').hidden && !!connectionSnapshot`), 30000);
        await page.evaluate(`document.getElementById('mProg').click()`);
        await waitFor('program selection', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
        await openLibraryDialog(page);
        assert.equal(await page.evaluate(`!document.getElementById('bigWrites').checked && document.getElementById('sendBank').getClientRects().length === 0`), true,
          'bank and All writes are off again after a reload');
        await page.evaluate(`document.getElementById('bigWrites').click()`);
      };
      await reconnect();
      await page.evaluate(`window.__e2eProtect = 1; document.getElementById('sendBank').click(); document.getElementById('approveWrite').click()`);
      await waitFor('protected refusal', async () => page.evaluate(`transportPoisoned && document.getElementById('transferStatus').textContent.includes('Memory protected')`));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[4] === 0x4c).length`), 0);
      const protectedCount = await page.evaluate(`window.__e2eMidiSent.length`);
      await page.evaluate(`document.getElementById('sendBank').click()`);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), protectedCount);
      await reconnect();
      await page.evaluate(`window.__e2eNak = true; document.getElementById('sendBank').click(); document.getElementById('approveWrite').click()`);
      await waitFor('NAK lock', async () => page.evaluate(`transportPoisoned && document.getElementById('transferStatus').textContent.includes('unknown')`), 15000);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[4] === 0x4c).length`), 1);
      const nakCount = await page.evaluate(`window.__e2eMidiSent.length`);
      await page.evaluate(`document.getElementById('sendBank').click()`);
      assert.equal(await page.evaluate(`window.__e2eMidiSent.length`), nakCount);
      await assertLocked(page);

      await reconnect();
      await page.evaluate(`window.__e2eFlip = true; document.getElementById('sendSound').click(); document.getElementById('approveWrite').click()`);
      await waitFor('read-back mismatch lock', async () => page.evaluate(`transportPoisoned && document.getElementById('transferStatus').textContent.includes('Verification mismatch')`), 15000);
      assert.match(await page.evaluate(`document.getElementById('transferStatus').textContent`), /acknowledged/);
      await assertLocked(page);

      await reconnect();
      await page.evaluate(`TRANSFER_TIMEOUT.one = 800; window.__e2eSilent = true; document.getElementById('sendSound').click(); document.getElementById('approveWrite').click()`);
      await waitFor('timeout lock', async () => page.evaluate(`transportPoisoned && document.getElementById('transferStatus').textContent.includes('Timeout waiting for X50')`), 15000);
      assert.match(await page.evaluate(`document.getElementById('transferStatus').textContent`), /unknown/);
      await assertLocked(page);

      // If the connection snapshot cannot be downloaded, the write is not sent.
      await reconnect();
      const beforeBlocked = await sentDumps(page);
      await page.evaluate(`URL.createObjectURL = () => { throw new Error('blocked by test'); };
        document.getElementById('sendSound').click(); document.getElementById('approveWrite').click()`);
      await waitFor('download refusal', async () => page.evaluate(`document.getElementById('transferStatus').textContent.includes('Could not download the connection snapshot')`));
      await new Promise((resolve) => setTimeout(resolve, 600));
      assert.equal(await sentDumps(page), beforeBlocked, 'no write is sent when the snapshot download fails');
      assert.equal(await page.evaluate('transferLock'), false);
      await reconnect();
      await page.evaluate(`document.getElementById('midiDlg').close()`);
    });

    let backupComparisonError;
    let reimportError;
    await t.test('exports all backup sections and reimports them offline byte-for-byte', async () => {
      await openLibraryDialog(page);
      await page.evaluate(`document.getElementById('save').click()`);
      await waitForDownload(path.join(downloads, 'x50-library.syx'));
      fs.copyFileSync(path.join(downloads, 'x50-library.syx'), fixturePaths.backup);
      try {
        compareDumpSets(codec.split(fs.readFileSync(fixturePaths.backup)), expectedDumps);
      } catch (error) {
        backupComparisonError = error;
      }

      const oldPageToken = await page.evaluate(`window.__e2ePageToken`);
      await page.evaluate(`localStorage.clear(); localStorage.setItem('x50:e2e-pause-midi', '1')`);
      await page.call('Page.reload', {}, page.sessionId);
      await waitFor('fresh page after clearing the library', async () =>
        await page.evaluate(`document.readyState === 'complete' && window.__e2ePageToken !== ${JSON.stringify(oldPageToken)}`), 15000);
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.backup);
      try {
        await waitFor('offline backup import status', async () =>
          await page.evaluate(`document.getElementById('status')?.textContent.startsWith('Opened')`));
        await page.evaluate(`document.getElementById('midiDlg').close()`);
        await page.evaluate(`document.getElementById('mProg').click()`);
        await waitFor('reimported program name', async () =>
          await page.evaluate(`Array.from(document.querySelectorAll('#list button')).some((b) => b.textContent.includes('E2E Prog A000'))`));
        await page.evaluate(`document.getElementById('mGlobal').click()`);
        await page.evaluate(`document.getElementById('gDrums').click()`);
        await waitFor('reimported Drum Kit name', async () =>
          await page.evaluate(`document.querySelector('#globalLibrary select[aria-label="Drum Kit"]')?.options[0]?.textContent.includes('E2E Drum Kit 00')`));
        await page.evaluate(`document.getElementById('gArps').click()`);
        await waitFor('reimported Arpeggio name', async () =>
          await page.evaluate(`document.querySelector('#globalLibrary select[aria-label="Arpeggio Pattern"]')?.options[0]?.textContent.includes('E2E Arp 000')`));
      } catch (error) {
        reimportError = error;
      }
      assert.equal(await page.evaluate(`window.__e2eMidiSent.every((bytes) => bytes[0] === 0xf0 && bytes[1] === 0x7e && bytes[4] === 0x01)`), true,
        'offline reimport sends no request requiring a synth response');
      if (backupComparisonError) throw backupComparisonError;
      if (reimportError) throw reimportError;
    });

    await t.test('Global, Drum Kit, and Arpeggio edits save and reopen offline byte-exact', async () => {
      const restoreFixture = async () => {
        const dialogOpen = await page.evaluate(`document.getElementById('midiDlg').open`);
        if (!dialogOpen) await openLibraryDialog(page);
        await setFileInput(page, fixturePaths.backup);
        await waitFor('original fixture restored after offline-edit scenario', async () =>
          page.evaluate(`document.getElementById('status')?.textContent.startsWith('Opened')`));
        await page.evaluate(`document.getElementById('midiDlg').close()`);
      };
      try {
      await page.evaluate(`document.getElementById('mGlobal').click();
        if (!document.getElementById('globalOfflineEdit').checked) document.getElementById('globalOfflineEdit').click();
        document.getElementById('gSettings').click()`);
      await waitFor('editable Global Basic fields', async () =>
        page.evaluate(`document.querySelector('#globalSettings input[aria-label="Master Tune"]')?.value === '12'`));
      await changeInputWithoutMidi(page, '#globalSettings input[aria-label="Master Tune"]', 30);
      await waitFor('offline Master Tune edit', async () =>
        page.evaluate(`globalModified && decode7(globalMsg.slice(6, -1))[0] === 30`));

      await clickControl(page, ['Category Name']);
      await waitFor('editable Global category names', async () =>
        page.evaluate(`!!document.querySelector('#globalSettings input[aria-label="Program category 00"]')`));
      await changeInputWithoutMidi(page, '#globalSettings input[aria-label="Program category 00"]', 'OfflineCat');
      await waitFor('offline category-name edit', async () =>
        page.evaluate(`String.fromCharCode(...decode7(globalMsg.slice(6, -1)).slice(328, 344)).trimEnd() === 'OfflineCat'`));

      await page.evaluate(`document.getElementById('gDrums').click()`);
      await selectOption(page, '#globalLibrary select[aria-label="Drum Kit"]', 1);
      await selectOption(page, '#globalLibrary select[aria-label="Drum key"]', 36);
      await waitFor('editable Drum Kit fields', async () =>
        page.evaluate(`!!document.querySelector('#globalLibrary input[aria-label="Kit Name"]') &&
          !!document.querySelector('#globalLibrary input[aria-label="Key Pan"]')`));
      await changeInputWithoutMidi(page, '#globalLibrary input[aria-label="Kit Name"]', 'Offline Drum');
      await changeInputWithoutMidi(page, '#globalLibrary input[aria-label="Key Pan"]', 70);
      await waitFor('offline Drum Kit edits', async () =>
        page.evaluate(`String.fromCharCode(...lib.drums[0].items[1].data.slice(0, 16)).trimEnd() === 'Offline Drum' &&
          lib.drums[0].items[1].data[16 + 36 * 32 + 24] === 70`));

      await page.evaluate(`document.getElementById('gArps').click()`);
      await selectOption(page, '#globalLibrary select[aria-label="Arpeggio Pattern"]', 1);
      await waitFor('editable Arpeggio fields', async () =>
        page.evaluate(`!!document.querySelector('#globalLibrary input[aria-label="Pattern Name"]') &&
          !!document.querySelector('#globalLibrary input[aria-label="Pattern Length"]') &&
          !!document.querySelector('#globalLibrary input[aria-label="Step 1 Gate"]')`));
      await changeInputWithoutMidi(page, '#globalLibrary input[aria-label="Pattern Name"]', 'Offline Arp');
      await changeInputWithoutMidi(page, '#globalLibrary input[aria-label="Pattern Length"]', 8);
      await changeInputWithoutMidi(page, '#globalLibrary input[aria-label="Step 1 Gate"]', 88);
      await waitFor('offline Arpeggio edits', async () =>
        page.evaluate(`String.fromCharCode(...lib.arp[0].items[1].data.slice(0, 16)).trimEnd() === 'Offline Arp' &&
          lib.arp[0].items[1].data[17] === 8 && lib.arp[0].items[1].data[32 + 1] === 88`));

      const midiBeforeSave = await page.evaluate(`({
        sent: window.__e2eMidiSent.length,
        received: window.__e2eReceived.length,
        events: window.__e2eMidiEvents.length
      })`);
      fs.rmSync(path.join(downloads, 'x50-library.syx'), { force: true });
      await openLibraryDialog(page);
      await page.evaluate(`document.getElementById('save').click()`);
      await waitForDownload(path.join(downloads, 'x50-library.syx'));
      assert.deepEqual(await page.evaluate(`({
        sent: window.__e2eMidiSent.length,
        received: window.__e2eReceived.length,
        events: window.__e2eMidiEvents.length
      })`), midiBeforeSave, 'saving offline edits causes no MIDI traffic');

      const editedBackupPath = path.join(runtime, 'offline-edits.syx');
      fs.copyFileSync(path.join(downloads, 'x50-library.syx'), editedBackupPath);
      const savedDumps = codec.split(fs.readFileSync(editedBackupPath)).map(Buffer.from);
      const originalByKey = new Map(expectedDumps.map((message) => [dumpKey(message), Buffer.from(message)]));
      const savedByKey = new Map(savedDumps.map((message) => [dumpKey(message), Buffer.from(message)]));
      assert.deepEqual([...savedByKey.keys()].sort(), [...originalByKey.keys()].sort(),
        'offline save preserves the complete set of sections');

      const rawData = (message) => Buffer.from(codec.decode7(message.slice(message[4] === 0x51 ? 6 : 8, -1)));
      const expectedGlobal = rawData(originalByKey.get('81:0'));
      expectedGlobal[0] = 30;
      setName(expectedGlobal, 328, 'OfflineCat');
      const expectedDrums = rawData(originalByKey.get('82:0'));
      setName(expectedDrums, 4112, 'Offline Drum');
      expectedDrums[4112 + 16 + 36 * 32 + 24] = 70;
      const expectedArps = rawData(originalByKey.get('105:0'));
      setName(expectedArps, 320, 'Offline Arp');
      expectedArps[320 + 17] = 8;
      expectedArps[320 + 32 + 1] = 88;
      const expectedEditedRaw = new Map([
        ['82:0', expectedDrums],
        ['105:0', expectedArps],
        ['81:0', expectedGlobal],
      ]);
      for (const [key, original] of originalByKey) {
        const saved = savedByKey.get(key);
        if (expectedEditedRaw.has(key)) {
          assert.deepEqual(rawData(saved), expectedEditedRaw.get(key),
            `${key} has exactly the requested raw-byte edits and no other changes`);
        } else {
          assert.deepEqual(saved, original, `${key} remains byte-for-byte unchanged`);
        }
      }

      const oldPageToken = await page.evaluate(`window.__e2ePageToken`);
      await page.evaluate(`localStorage.clear(); localStorage.setItem('x50:e2e-pause-midi', '1')`);
      await page.call('Page.reload', {}, page.sessionId);
      await waitFor('fresh offline page after edits', async () =>
        page.evaluate(`document.readyState === 'complete' && window.__e2ePageToken !== ${JSON.stringify(oldPageToken)}`), 15000);
      await openLibraryDialog(page);
      await setFileInput(page, editedBackupPath);
      await waitFor('reopened edited backup offline', async () =>
        page.evaluate(`document.getElementById('status')?.textContent.startsWith('Opened')`));
      await page.evaluate(`document.getElementById('midiDlg').close();
        document.getElementById('mGlobal').click();
        document.getElementById('globalOfflineEdit').click();
        document.getElementById('gSettings').click()`);
      await waitFor('reopened Global edit values', async () =>
        page.evaluate(`document.querySelector('#globalSettings input[aria-label="Master Tune"]')?.value === '30'`));
      await clickControl(page, ['Category Name']);
      assert.equal(await page.evaluate(`document.querySelector('#globalSettings input[aria-label="Program category 00"]')?.value`),
        'OfflineCat', 'saved category name reopens');
      await page.evaluate(`document.getElementById('gDrums').click()`);
      await selectOption(page, '#globalLibrary select[aria-label="Drum Kit"]', 1);
      await selectOption(page, '#globalLibrary select[aria-label="Drum key"]', 36);
      assert.equal(await page.evaluate(`document.querySelector('#globalLibrary input[aria-label="Kit Name"]')?.value`),
        'Offline Drum', 'saved Drum Kit name reopens');
      assert.equal(await page.evaluate(`document.querySelector('#globalLibrary input[aria-label="Key Pan"]')?.value`),
        '70', 'saved Drum Kit key field reopens');
      await page.evaluate(`document.getElementById('gArps').click()`);
      await selectOption(page, '#globalLibrary select[aria-label="Arpeggio Pattern"]', 1);
      assert.equal(await page.evaluate(`document.querySelector('#globalLibrary input[aria-label="Pattern Name"]')?.value`),
        'Offline Arp', 'saved Arpeggio name reopens');
      assert.equal(await page.evaluate(`document.querySelector('#globalLibrary input[aria-label="Pattern Length"]')?.value`),
        '8', 'saved Arpeggio length reopens');
      assert.equal(await page.evaluate(`document.querySelector('#globalLibrary input[aria-label="Step 1 Gate"]')?.value`),
        '88', 'saved Arpeggio step field reopens');
      const reopenedRaw = await page.evaluate(`({
        global: Array.from(decode7(globalMsg.slice(6, -1))),
        drums: Array.from(decode7(lib.drums[0].msg.slice(8, -1))),
        arps: Array.from(decode7(lib.arp[0].msg.slice(8, -1)))
      })`);
      assert.deepEqual(Buffer.from(reopenedRaw.global), expectedGlobal, 'reopened Global raw bytes match the saved section');
      assert.deepEqual(Buffer.from(reopenedRaw.drums), expectedDrums, 'reopened Drum Kit raw bytes match the saved section');
      assert.deepEqual(Buffer.from(reopenedRaw.arps), expectedArps, 'reopened Arpeggio raw bytes match the saved section');
      assert.deepEqual(await page.evaluate(`window.__e2eMidiSent`), [], 'reopening and editing the saved file offline sends no MIDI');

      await clickControl(page, ['Copy step to destination']);
      assert.equal(await page.evaluate(`lib.arp[0].items[1].data[33]`), 75, 'step copy replaces the selected step');
      await clickControl(page, ['Copy pattern to selected']);
      assert.deepEqual(await page.evaluate(`Array.from(lib.arp[0].items[1].data)`),
        await page.evaluate(`Array.from(lib.arp[0].items[0].data)`), 'pattern copy preserves the complete source item');
      await page.evaluate(`document.getElementById('gDrums').click()`);
      await clickControl(page, ['Copy key to selected']);
      assert.equal(await page.evaluate(`lib.drums[0].items[1].data[16 + 36 * 32 + 24]`), 64, 'key copy replaces the selected key');
      await clickControl(page, ['Copy kit to selected']);
      assert.deepEqual(await page.evaluate(`Array.from(lib.drums[0].items[1].data)`),
        await page.evaluate(`Array.from(lib.drums[0].items[0].data)`), 'kit copy preserves the complete source item');
      assert.deepEqual(await page.evaluate(`window.__e2eMidiSent`), [], 'offline copy actions send no MIDI');
      } finally {
        await restoreFixture();
      }
    });

    await t.test('a truncated dump leaves the imported library unchanged', async () => {
      await openLibraryDialog(page);
      await setFileInput(page, fixturePaths.bad);
      await waitFor('rejected truncated import', async () =>
        await page.evaluate(`document.getElementById('status')?.textContent.startsWith('Open failed:')`));
      fs.rmSync(path.join(downloads, 'x50-library.syx'), { force: true });
      await page.evaluate(`document.getElementById('save').click()`);
      await waitForDownload(path.join(downloads, 'x50-library.syx'));
      fs.copyFileSync(path.join(downloads, 'x50-library.syx'), fixturePaths.afterBad);
      compareDumpSets(codec.split(fs.readFileSync(fixturePaths.afterBad)), expectedDumps);
    });

    await t.test('organises sounds offline without sending MIDI', async () => {
      await page.evaluate(`document.getElementById('midiDlg').close(); document.getElementById('mProg').click()`);
      await page.evaluate(`document.querySelector('#list button').click()`);
      await page.evaluate(`document.getElementById('organiseName').value = 'Edited'; document.getElementById('renameSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[0].items[0].name`), 'Edited');
      assert.equal(await page.evaluate(`lib.prog[0].modified`), true);
      await page.evaluate(`document.getElementById('destBank').value='1'; document.getElementById('destSlot').value='3'; document.getElementById('copySound').click()`);
      assert.equal(await page.evaluate(`lib.prog[1].items[3].name`), 'Edited');
      await page.evaluate(`document.getElementById('destBank').value='0'; document.getElementById('destSlot').value='2'; document.getElementById('moveSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[0].items[2].name`), 'Edited');
      await page.evaluate(`document.getElementById('destBank').value='1'; document.getElementById('destSlot').value='4'; document.getElementById('swapSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[0].items[0].name`), 'E2E Prog B004');
      assert.equal(await page.evaluate(`lib.prog[1].items[4].name`), 'E2E Prog A001');
      await page.evaluate(`document.getElementById('destBank').value='1'; document.getElementById('destSlot').value='5'; document.getElementById('initialSlot').value='6'; document.getElementById('moveSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[1].items[5].name`), 'E2E Prog B004');
      assert.equal(await page.evaluate(`lib.prog[0].items[0].name`), 'E2E Prog B006');
      await page.evaluate(`document.getElementById('initialiseSound').click()`);
      assert.equal(await page.evaluate(`lib.prog[0].items[0].name`), 'E2E Prog B006');
      await page.evaluate(`ingest(Uint8Array.from(atob(localStorage.getItem('x50:prog0')), c => c.charCodeAt(0)), true)`);
      assert.equal(await page.evaluate(`lib.prog[0].modified`), true, 'device reads do not replace offline edits');
      assert.equal(await page.evaluate(`window.__e2eMidiSent.every((bytes) => bytes[0] === 0xf0 && bytes[1] === 0x7e && bytes[4] === 0x01)`), true);
      if (SCREENSHOT_DIR && !EDITOR_SCREENSHOTS_ONLY) {
        fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
        for (const size of [{ suffix: 'desktop', width: 1440, height: 1000 }, { suffix: 'narrow', width: 390, height: 844 }]) {
          await page.call('Emulation.setDeviceMetricsOverride', { width: size.width, height: size.height, deviceScaleFactor: 1, mobile: false }, page.sessionId);
          await page.evaluate(`document.getElementById('organise').scrollIntoView({block:'end'})`);
          const { data } = await page.call('Page.captureScreenshot', { format: 'png', fromSurface: true }, page.sessionId);
          fs.writeFileSync(path.join(SCREENSHOT_DIR, `organise-${size.suffix}.png`), Buffer.from(data, 'base64'));
        }
        await page.call('Emulation.clearDeviceMetricsOverride', {}, page.sessionId);
      }
    });

    await t.test('parameter NAK stops the queue, including after a late ACK', async () => {
      const oldPageToken = await page.evaluate(`window.__e2ePageToken`);
      await page.evaluate(`localStorage.clear()`);
      await page.call('Page.reload', {}, page.sessionId);
      await waitFor('fresh fake connection', async () => page.evaluate(`window.__e2ePageToken !== ${JSON.stringify(oldPageToken)} &&
        document.getElementById('status').textContent.includes('X50 connected')`), 15000);
      await waitFor('fresh synchronization', async () => page.evaluate(`document.getElementById('syncBox').hidden`), 30000);
      await page.evaluate(`document.getElementById('mProg').click()`);
      await waitFor('Program mode ready after reconnect', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.querySelector('#list button').click()`);
      await waitFor('selected sound after reconnect', async () => page.evaluate(`!selecting && liveTarget && liveTarget.mode === 'prog'`));
      await page.evaluate(`window.__e2eAutoParamAck = false; document.getElementById('pageEditor').click();
        [...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent === 'Common').click();
        document.getElementById('liveEdit').click();
        const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
        c.value = '0'; c.dispatchEvent(new Event('change', { bubbles:true }))`);
      await waitFor('parameter before NAK', async () => page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length === 1`));
      await page.evaluate(`{ const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
        c.value = '1'; c.dispatchEvent(new Event('change', { bubbles:true })); }`);
      await page.evaluate(`document.getElementById('liveEdit').click(); window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7])`);
      await waitFor('live edits disabled', async () => page.evaluate(`!paramBusy`));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length`), 1,
        'turning live edits off cancels the unsent change');
      await page.evaluate(`document.getElementById('liveEdit').click();
        { const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
          c.value = '2'; c.dispatchEvent(new Event('change', { bubbles:true })); }`);
      await waitFor('parameter before NAK after re-enabling', async () => page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length === 2`));
      await page.evaluate(`{ const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
        c.value = '0'; c.dispatchEvent(new Event('change', { bubbles:true })); }`);
      await page.evaluate(`window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x24,2,0xf7])`);
      await waitFor('parameter transport locked', async () => page.evaluate(`transportPoisoned && !paramBusy`));
      await page.evaluate(`window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7])`);
      await new Promise(resolve => setTimeout(resolve, 200));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length`), 2);
      assert.equal(await page.evaluate(`pending.size`), 0);
    });

    await t.test('parameter timeout stops subsequent queued changes', async () => {
      const oldPageToken = await page.evaluate(`window.__e2ePageToken`);
      await page.evaluate(`localStorage.clear()`);
      await page.call('Page.reload', {}, page.sessionId);
      await waitFor('reconnection for timeout', async () => page.evaluate(`window.__e2ePageToken !== ${JSON.stringify(oldPageToken)} &&
        document.getElementById('status').textContent.includes('X50 connected')`), 15000);
      await waitFor('synchronization for timeout', async () => page.evaluate(`document.getElementById('syncBox').hidden`), 30000);
      await page.evaluate(`document.getElementById('mProg').click()`);
      await waitFor('Program mode for timeout', async () => page.evaluate(`!selecting && !waiting && !queue.length`));
      await page.evaluate(`document.querySelector('#list button').click()`);
      await waitFor('selected sound for timeout', async () => page.evaluate(`!selecting && liveTarget && liveTarget.mode === 'prog'`));
      await page.evaluate(`window.__e2eAutoParamAck = false; document.getElementById('pageEditor').click();
        [...document.querySelectorAll('#editorPanel [role=tab]')].find(x => x.textContent === 'Common').click();
        document.getElementById('liveEdit').click();
        const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
        c.value = '0'; c.dispatchEvent(new Event('change', { bubbles:true }))`);
      await waitFor('parameter before timeout', async () => page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length === 1`));
      await page.evaluate(`{ const c = [...document.querySelectorAll('#editorPanel label')].find(x => x.firstChild.textContent === 'Oscillator Mode').querySelector('select');
        c.value = '1'; c.dispatchEvent(new Event('change', { bubbles:true })); }`);
      await waitFor('timeout transport lock', async () => page.evaluate(`transportPoisoned && !paramBusy`), 3000);
      await page.evaluate(`window.__e2eEmit([0xf0,0x42,0x30,0x7a,0x23,0xf7])`);
      await new Promise(resolve => setTimeout(resolve, 200));
      assert.equal(await page.evaluate(`window.__e2eMidiSent.filter(m => m[0] === 0xf0 && m[4] === 0x41).length`), 1);
      assert.equal(await page.evaluate(`pending.size`), 0);
    });
  } finally {
    if (browser) browser.close();
    if (chrome && chrome.exitCode === null) {
      chrome.kill();
      await Promise.race([once(chrome, 'exit'), new Promise((resolve) => setTimeout(resolve, 5000))]);
    }
    if (server) await new Promise((resolve) => server.close(resolve));
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        fs.rmSync(runtime, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    }
  }
});
