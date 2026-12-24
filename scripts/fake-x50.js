// Fake-only X50 transport for transfer self-checks. Never opens a MIDI port.
'use strict';
const codec = require('../app/codec.js');
const transfer = require('../app/transfer.js');
const assert = require('assert');

function dump(func, data, bank = 0, num) {
  const packed = codec.encode7(data), header = func === 0x50 ?
    [0xf0, 0x42, 0x30, 0x7a, func, 0, 0] :
    [0xf0, 0x42, 0x30, 0x7a, func, 0, (num === undefined ? 0x10 : 0x20) | bank, num === undefined ? 0 : num];
  const msg = new Uint8Array(header.length + packed.length + 1);
  msg.set(header); msg.set(packed, header.length); msg[msg.length - 1] = 0xf7; return msg;
}
function fake(options = {}) {
  const all = new Uint8Array(838034);
  const memory = { all, prog: Array.from({ length: 4 }, (_, i) => all.subarray(454546 + i * 56832, 454546 + (i + 1) * 56832)),
    combi: Array.from({ length: 3 }, (_, i) => all.subarray(245650 + i * 69632, 245650 + (i + 1) * 69632)) };
  const edit = { prog: new Uint8Array(444), combi: new Uint8Array(544) };
  const sent = [], received = []; let engine, reads = 0;
  const send = (msg) => {
    const now = Date.now(), m = Uint8Array.from(msg), f = m[4];
    sent.push({ msg: m, now });
    if (options.timeout === f) return;
    let response;
    const status = (code, reason) => Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, code, ...(reason === undefined ? [] : [reason]), 0xf7]);
    if (f === 0x12) {
      response = Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x42, 0, 6, 0, 0, options.protect || 0,
        2, 0, 0, 0, 0, 0, 0, 0, 4, 0, 0, 0, 0x21, 0, 0, 0, 0xf7]);
    } else if (f === 0x1c || f === 0x1d || f === 0x0f) {
      reads++;
      const kind = f === 0x1c ? 'prog' : f === 0x1d ? 'combi' : 'all', size = kind === 'prog' ? 444 : 544;
      const single = kind !== 'all' && (m[5] >> 4) === 2, bank = m[5] & 15, num = m[6];
      let raw = kind === 'all' ? memory.all.slice() : single ? memory[kind][bank].slice(num * size, (num + 1) * size) : memory[kind][bank].slice();
      if (options.mismatch && reads > 1) raw[20] ^= 1;
      response = dump(kind === 'all' ? 0x50 : kind === 'prog' ? 0x4c : 0x4d, raw, bank, single ? num : undefined);
    } else if ([0x4c, 0x4d, 0x50, 0x40, 0x49, 0x11, 0x1a].includes(f)) {
      if (options.error) response = status(options.error, options.reason || 0);
      else if (f === 0x11 || f === 0x1a) {
        const kind = f === 0x11 ? 'prog' : 'combi', size = edit[kind].length;
        memory[kind][m[5]].set(edit[kind], m[6] * size); response = status(0x21);
      } else {
        const kind = f === 0x50 ? 'all' : f === 0x4c || f === 0x40 ? 'prog' : 'combi';
        const raw = codec.decode7(m.slice(f === 0x50 ? 7 : f === 0x40 || f === 0x49 ? 6 : 8, -1));
        if (f === 0x40 || f === 0x49) edit[kind] = raw;
        else if (kind === 'all') memory.all.set(raw);
        else memory[kind][m[6] & 15].set(raw, (m[6] >> 4) === 2 ? m[7] * raw.length : 0);
        response = status(0x23);
      }
    } else throw new Error('Unsupported fake request');
    setTimeout(() => { received.push({ msg: response, now: Date.now() }); engine.feed(response); }, options.latency || 1);
  };
  engine = transfer.create({ send, timeoutMs: options.timeoutMs || 1000 });
  return { engine, memory, sent, received };
}
async function selfTest() {
  const target = (kind = 'prog', bank = 0, num = 4) => {
    const size = kind === 'all' ? 838034 : kind === 'prog' ? 444 : 544;
    const raw = new Uint8Array(size * (kind !== 'all' && num === undefined ? 128 : 1)); raw[20] = 42;
    return { kind, bank, num, message: dump(kind === 'all' ? 0x50 : kind === 'prog' ? 0x4c : 0x4d, raw, bank, num) };
  };
  const one = target(), bank = target('combi', 1, undefined), all = target('all');
  // Default parameters in JavaScript treat explicit undefined as omitted.
  delete bank.num; bank.message = dump(0x4d, new Uint8Array(544 * 128).fill(3), 1);
  // Timers may fire a little early against Date.now(); exaggerate that so the pacing checks below always cover it.
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms) => realSetTimeout(fn, ms > 100 && ms <= 300 ? ms - 5 : ms);
  try { for (const t of [one, bank, all]) {
    const x = fake();
    await assert.rejects(x.engine.run([t]), /confirmation/); assert.strictEqual(x.sent.length, 0);
    const result = await x.engine.run([t], { confirmWrite: true });
    assert.strictEqual(result.ok, true, result.error);
    assert.strictEqual(result.targets[0].state, 'verified');
    assert.ok(result.targets[0].snapshot);
    for (let i = 0; i < x.sent.length - 1; i++) {
      if ([0x4c, 0x4d, 0x50].includes(x.sent[i].msg[4]))
        assert.ok(x.sent[i + 1].now - x.sent[i].now >= 300, 'dump pacing');
    }
    for (const received of x.received.filter((r) => [0x4c, 0x4d, 0x50].includes(r.msg[4]))) {
      const next = x.sent.find((s) => s.now > received.now);
      if (next) assert.ok(next.now - received.now >= 300, 'read-back pacing');
    }
    const restored = await x.engine.run([{ ...t, message: result.targets[0].snapshot }], { confirmWrite: true });
    assert.strictEqual(restored.ok, true, restored.error);
  } } finally { globalThis.setTimeout = realSetTimeout; }
  for (const [options, expected, state] of [
    [{ protect: 1 }, /Memory protected/, 'not attempted'],
    [{ error: 0x24, reason: 2 }, /wrong mode/, 'unknown'],
    [{ error: 0x22, reason: 1 }, /destination does not exist/, 'unknown'],
    [{ error: 0x26 }, /data length is wrong/, 'unknown'],
    [{ timeout: 0x4c, timeoutMs: 40 }, /Timeout/, 'unknown'],
    [{ mismatch: true }, /Verification mismatch/, 'acknowledged'],
  ]) {
    const x = fake(options), result = await x.engine.run([one], { confirmWrite: true });
    assert.match(result.error, expected); assert.strictEqual(result.targets[0].state, state);
    await assert.rejects(x.engine.run([one], { confirmWrite: true }), /resynchronization/);
  }
  const x = fake({ timeout: 0x4c, timeoutMs: 1000 });
  const running = x.engine.run([one], { confirmWrite: true });
  setTimeout(() => x.engine.abort(), 400);
  const aborted = await running;
  assert.match(aborted.error, /Aborted/); assert.strictEqual(aborted.targets[0].state, 'unknown');
  const partial = fake({ error: 0x24, reason: 2 });
  const result = await partial.engine.run([one, { ...one, num: 5, message: target('prog', 0, 5).message }], { confirmWrite: true });
  assert.deepStrictEqual(result.targets.map((t) => t.state), ['unknown', 'not attempted']);
  assert.ok(result.targets.every((t) => t.snapshot));
  assert.strictEqual(partial.sent.filter((s) => s.msg[4] === 0x4c).length, 1);
  await assert.rejects(fake().engine.run([one, one], { confirmWrite: true }), /Overlapping/);
  console.log('transfer self-check passed');
}
module.exports = { fake, selfTest };
if (require.main === module) selfTest().catch((e) => { console.error(e); process.exitCode = 1; });
