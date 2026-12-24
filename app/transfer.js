// Transport-independent X50 transfers. The caller owns the MIDI port and routes incoming messages to feed().
'use strict';

const X50Transfer = (() => {
  const codec = typeof module !== 'undefined' && module.exports ? require('./codec.js') :
    { request, parse, parseMode, encode7, decode7 };
  const info = {
    prog: { func: 0x4c, request: 0x1c, size: 444, maxBank: 3 },
    combi: { func: 0x4d, request: 0x1d, size: 544, maxBank: 2 },
    all: { func: 0x50, request: 0x0f, size: 838034 },
  };
  const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function validate(target, channel) {
    const spec = Object.prototype.hasOwnProperty.call(info, target.kind) && info[target.kind];
    if (!spec || !Number.isInteger(channel) || channel < 0 || channel > 15) throw new Error('Invalid target or channel');
    let hdr = 7, count = 1;
    if (target.kind !== 'all') {
      if (!Number.isInteger(target.bank) || target.bank < 0 || target.bank > spec.maxBank ||
          (target.num !== undefined && (!Number.isInteger(target.num) || target.num < 0 || target.num > 127)))
        throw new Error('Invalid destination');
      hdr = 8; count = target.num === undefined ? 128 : 1;
    }
    const msg = target.message;
    if (!(msg instanceof Uint8Array) || msg[0] !== 0xf0 || msg[1] !== 0x42 ||
        msg[2] !== (0x30 | channel) || msg[3] !== 0x7a || msg[4] !== spec.func ||
        msg[5] !== 0 || msg[msg.length - 1] !== 0xf7 ||
        (target.kind === 'all' ? msg[6] !== 0 :
          msg[6] !== ((target.num === undefined ? 0x10 : 0x20) | target.bank) ||
          msg[7] !== (target.num === undefined ? 0 : target.num)))
      throw new Error('Dump header does not match destination');
    const packed = msg.slice(hdr, -1), raw = codec.decode7(packed);
    if (raw.length !== spec.size * count || !equal(codec.encode7(raw), packed))
      throw new Error('Malformed dump data');
    return raw;
  }
  function requestFor(target, ch) {
    return target.kind === 'all' ? codec.request(ch, 0x0f) :
      codec.request(ch, info[target.kind].request, target.bank, target.num === undefined ? -1 : target.num);
  }
  function label(t) { return t.kind === 'all' ? 'all' : `${t.kind} ${t.bank}:${t.num === undefined ? 'bank' : t.num}`; }
  function create({ send, channel = 0, timeoutMs = 30000 }) {
    if (typeof send !== 'function' || !Number.isFinite(timeoutMs) || timeoutMs <= 0 ||
        !Number.isInteger(channel) || channel < 0 || channel > 15) throw new Error('Invalid transport options');
    let waiting = null, active = false, aborted = false, poisoned = false, lastDump = 0;
    function feed(message) {
      const m = Uint8Array.from(message);
      if (m[0] !== 0xf0 || m[1] !== 0x42 || m[2] !== (0x30 | channel) ||
          m[3] !== 0x7a || m[m.length - 1] !== 0xf7) return false;
      const f = m[4];
      if (f >= 0x40 && f !== 0x42 && [0x40, 0x49, 0x4a, 0x4c, 0x4d, 0x48, 0x51, 0x52, 0x69, 0x6e, 0x50].includes(f))
        lastDump = Date.now();
      if (!waiting) return false;
      if (!waiting.expected.includes(f) && ![0x21, 0x22, 0x23, 0x24, 0x26].includes(f)) return false;
      const w = waiting; waiting = null; clearTimeout(w.timer);
      if (([0x21, 0x23].includes(f) && m.length !== 6) ||
          ([0x22, 0x24, 0x26].includes(f) && (m.length !== 7 || m[5] > 127)))
        w.reject(new Error('Malformed status reply'));
      else if ([0x22, 0x24, 0x26].includes(f)) {
        const parsed = codec.parse(m);
        w.reject(new Error(parsed ? parsed.label : 'Malformed error reply'));
      } else if (!w.expected.includes(f)) w.reject(new Error('Unexpected status 0x' + f.toString(16)));
      else w.resolve(m);
      return true;
    }
    function abort() {
      aborted = true;
      if (waiting) { const w = waiting; waiting = null; clearTimeout(w.timer); w.reject(new Error('Aborted')); }
    }
    async function exchange(message, expected, isDump = false, onSend = () => {}) {
      // Loop: a timer can fire up to 1 ms early against Date.now().
      for (let delay; !aborted && (delay = lastDump + 300 - Date.now()) > 0;)
        await new Promise((resolve) => setTimeout(resolve, delay));
      if (aborted) throw new Error('Aborted');
      let current;
      const response = new Promise((resolve, reject) => {
        const timer = setTimeout(() => { if (waiting === current) waiting = null; reject(new Error('Timeout waiting for X50')); }, timeoutMs);
        current = waiting = { expected, resolve, reject, timer };
      });
      try {
        if (aborted) throw new Error('Aborted');
        onSend();
        if (isDump) lastDump = Date.now();
        const sent = send(message);
        if (sent && typeof sent.then === 'function') {
          Promise.resolve(sent).catch(() => {});
          throw new Error('send must be synchronous');
        }
      } catch (e) {
        if (waiting === current) { waiting = null; clearTimeout(current.timer); current.reject(e); }
      }
      try { return await response; } finally { if (isDump) lastDump = Date.now(); }
    }
    async function run(targets, options = {}) {
      if (active) throw new Error('Transfer already in progress');
      if (poisoned) throw new Error('Transport requires resynchronization after failure');
      if (options.confirmWrite !== true) throw new Error('Explicit write confirmation required');
      if (!Array.isArray(targets) || !targets.length) throw new Error('No targets');
      const prepared = targets.map((t) => {
        const copy = { ...t, message: Uint8Array.from(t.message) };
        return { target: copy, raw: validate(copy, channel), label: label(copy), state: 'not attempted', snapshot: null };
      });
      if (prepared.some((a, i) => prepared.some((b, j) => i !== j &&
        (a.target.kind === 'all' || b.target.kind === 'all' ||
         (a.target.kind === b.target.kind && a.target.bank === b.target.bank &&
          (a.target.num === undefined || b.target.num === undefined || a.target.num === b.target.num))))))
        throw new Error('Overlapping targets');
      active = true; aborted = false; let error = null;
      try {
        async function checkProtection(list) {
          const modeMsg = await exchange(codec.request(channel, 0x12), [0x42]);
          const mode = codec.parseMode(modeMsg);
          if (!mode || modeMsg.slice(1, -1).some((b) => b > 127) || modeMsg[6] !== 6 || modeMsg[10] !== 2 ||
              modeMsg[14] !== 0 || modeMsg[18] !== 4 || modeMsg[22] !== 0x21)
            throw new Error('Invalid mode data');
          for (const p of list) {
            const protectedKinds = p.target.kind === 'all' ? ['prog', 'combi', 'multi', 'drums', 'arp'] : [p.target.kind];
            if (protectedKinds.some((k) => mode.protect[k])) throw new Error('Memory protected: ' + p.label);
          }
        }
        await checkProtection(prepared);
        // Capture every target before the first write.
        for (const p of prepared) {
          const m = await exchange(requestFor(p.target, channel), [info[p.target.kind].func]);
          validate({ ...p.target, message: m }, channel);
          p.snapshot = m;
        }
        for (const p of prepared) {
          await checkProtection([p]);
          // ponytail: direct single-item and bank/all dump loads are documented, never tried on hardware.
          await exchange(p.target.message, [0x23], true, () => { p.state = 'unknown'; });
          p.state = 'acknowledged';
          const readback = await exchange(requestFor(p.target, channel), [info[p.target.kind].func]);
          const raw = validate({ ...p.target, message: readback }, channel);
          if (!equal(raw, p.raw)) throw new Error('Verification mismatch: ' + p.label);
          p.state = 'verified';
        }
      } catch (e) { error = e.message; poisoned = true; }
      finally { active = false; }
      return { ok: !error, error, targets: prepared.map(({ label: name, state, snapshot }) => ({ name, state, snapshot })) };
    }
    return { run, feed, abort };
  }
  return { create, validate };
})();

if (typeof module !== 'undefined') {
  module.exports = X50Transfer;
  if (require.main === module) require('../scripts/fake-x50.js').selfTest().catch((e) => { console.error(e); process.exitCode = 1; });
}
