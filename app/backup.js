// Offline X50 .syx backups. Load after codec.js in a browser, or require('./backup.js') in Node.
// readBackup(bytes) returns copied section/edit-buffer Uint8Arrays, splitting X50 All with splitAll.
// writeBackup(messages) validates one complete message per entry and concatenates the original bytes
// (including an original All message). Neither helper changes its input or sends MIDI.
// Supported: Program A-D and Combi A-C banks, all Multis/Drums/Arps/Ext.Controls, Global, X50 All,
// current Program (40) and current Combi (49). Ext.Control also accepts microX model flag 01,
// preserving its header verbatim; other microX/unknown/single-item shapes are rejected, not
// guessed. Every duplicate section/edit-buffer type, even an identical one or one on a
// different channel, rejects the entire operation. Edit buffers are independent of stored banks.
'use strict';

const [readBackup, writeBackup, backupSelfTest] = (() => {
  const codec = typeof module !== 'undefined' && module.exports
    ? require('./codec.js') : { splitAll, decode7, encode7 };
  const sections = {
    0x40: { name: 'Current Program', raw: 444, header: 6 },
    0x49: { name: 'Current Combi', raw: 544, header: 6 },
    0x4c: { name: 'Program', raw: 56832, banks: 4 },
    0x4d: { name: 'Combi', raw: 69632, banks: 3 },
    0x48: { name: 'Multi', raw: 156160 },
    0x51: { name: 'Global', raw: 850, header: 6 },
    0x52: { name: 'Drum Kit', raw: 164480 },
    0x69: { name: 'Arpeggio Pattern', raw: 80320 },
    0x6e: { name: 'Ext.Control', raw: 2560 },
    0x50: { name: 'X50 All', raw: 838034, header: 7 },
  };
  const fail = (message) => { throw new Error('Backup: ' + message); };
  function bytesOf(value, label) {
    if (!(value instanceof Uint8Array) && !Array.isArray(value))
      throw new TypeError('Backup: ' + label + ' must be a Uint8Array or byte array');
    for (let i = 0; i < value.length; i++)
      if (!Number.isInteger(value[i]) || value[i] < 0 || value[i] > 255)
        fail(label + ': invalid byte at offset ' + i);
    return Uint8Array.from(value);
  }
  function validate(msg, label) {
    if (msg.length < 7 || msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7)
      fail(label + ': expected a complete F0..F7 SysEx message');
    for (let i = 1; i < msg.length - 1; i++)
      if (msg[i] > 0x7f) fail(label + ': non-7-bit byte at offset ' + i);
    if (msg[1] !== 0x42 || msg[2] < 0x30 || msg[2] > 0x3f || msg[3] !== 0x7a)
      fail(label + ': expected Korg X50 header F0 42 3g 7A');
    const func = msg[4], spec = sections[func];
    if (!spec) fail(label + ': unsupported function 0x' + func.toString(16));
    const header = spec.header || 8;
    if (msg[5] !== 0 && !(func === 0x6e && msg[5] === 1))
      fail(label + ': unsupported model/reserved byte (01 is supported only for Ext.Control)');
    if (spec.banks) {
      if (msg[6] < 0x10 || msg[6] >= 0x10 + spec.banks || msg[7] !== 0)
        fail(label + ': ' + spec.name + ' requires a whole bank A-' +
          String.fromCharCode(64 + spec.banks) + ' and number 00');
    } else {
      for (let i = 6; i < header; i++)
        if (msg[i] !== 0) fail(label + ': ' + spec.name + ' requires whole-section range 00');
    }
    const expected = header + spec.raw + Math.ceil(spec.raw / 7) + 1;
    if (msg.length !== expected)
      fail(label + ': ' + spec.name + ' size must be exactly ' + expected + ' bytes, got ' + msg.length);
    // A short final packing group must not hide bits for nonexistent decoded bytes.
    const remainder = spec.raw % 7;
    if (remainder && (msg[header + Math.floor(spec.raw / 7) * 8] >> remainder))
      fail(label + ': nonzero unused packing bits');
    return func;
  }
  function normalize(messages) {
    const result = [], seen = new Set();
    function add(msg, label) {
      const func = validate(msg, label);
      if (func === 0x50) {
        codec.splitAll(msg).forEach((part, i) => add(part, label + ' section ' + (i + 1)));
        return;
      }
      const key = func + ':' + (sections[func].banks ? msg[6] : 0);
      if (seen.has(key)) fail(label + ': duplicate ' + sections[func].name + ' section');
      seen.add(key);
      result.push(msg);
    }
    messages.forEach((msg, i) => add(msg, 'message ' + (i + 1)));
    return result;
  }
  function readBackup(bytes) {
    bytes = bytesOf(bytes, 'input');
    if (!bytes.length) fail('empty stream');
    const messages = [];
    for (let start = 0; start < bytes.length;) {
      if (bytes[start] !== 0xf0) fail('expected F0 at stream offset ' + start);
      let end = start + 1;
      while (end < bytes.length && bytes[end] !== 0xf7) {
        if (bytes[end] > 0x7f) fail('unexpected status byte at stream offset ' + end);
        end++;
      }
      if (end === bytes.length) fail('truncated SysEx message at stream offset ' + start);
      messages.push(bytes.slice(start, end + 1));
      start = end + 1;
    }
    return normalize(messages);
  }
  function writeBackup(messages) {
    if (!Array.isArray(messages)) throw new TypeError('Backup: messages must be an array');
    if (!messages.length) fail('empty message list');
    const copies = Array.from(messages, (msg, i) => bytesOf(msg, 'message ' + (i + 1)));
    normalize(copies);
    const result = new Uint8Array(copies.reduce((sum, msg) => sum + msg.length, 0));
    let offset = 0;
    copies.forEach((msg) => { result.set(msg, offset); offset += msg.length; });
    return result;
  }

  function backupSelfTest() {
    let checks = 0;
    function assert(ok, label) {
      if (!ok) throw new Error('Backup self-check: ' + label);
      checks++;
    }
    const equal = (a, b, label) => assert(a.length === b.length && a.every((v, i) => v === b[i]), label);
    function rejects(fn, label, pattern = /Backup:/) {
      let error;
      try { fn(); } catch (e) { error = e; }
      assert(error instanceof Error && pattern.test(error.message), label);
    }
    const raw = (length, seed) => Uint8Array.from({ length }, (_, i) => (i * 37 + (i >> 8) + seed) & 255);
    function message(func, data, bank = 0, channel = 0) {
      const header = sections[func].header || 8, packed = codec.encode7(data);
      const msg = new Uint8Array(header + packed.length + 1);
      msg.set([0xf0, 0x42, 0x30 + channel, 0x7a, func, 0]);
      if (header === 8) msg[6] = bank;
      msg.set(packed, header); msg[msg.length - 1] = 0xf7;
      return msg;
    }
    const join = (...messages) => {
      const result = new Uint8Array(messages.reduce((n, m) => n + m.length, 0));
      let offset = 0;
      for (const msg of messages) { result.set(msg, offset); offset += msg.length; }
      return result;
    };
    const change = (msg, offset, value) => {
      const copy = msg.slice(); copy[offset] = value; return copy;
    };
    const allRaw = raw(838034, 19), all = message(0x50, allRaw, 0, 15);
    const ext = message(0x6e, raw(2560, 83), 0, 15);
    const stream = join(all, ext), saved = stream.slice(), parts = readBackup(stream);
    assert(parts.length === 12, 'All plus Ext.Control gives twelve sections');
    equal(stream, saved, 'read does not mutate input');
    const layout = [
      [0x51, 0, 850], [0x52, 0, 164480], [0x69, 0, 80320],
      [0x4d, 0x10, 69632], [0x4d, 0x11, 69632], [0x4d, 0x12, 69632],
      [0x4c, 0x10, 56832], [0x4c, 0x11, 56832], [0x4c, 0x12, 56832], [0x4c, 0x13, 56832],
      [0x48, 0, 156160],
    ];
    let offset = 0;
    layout.forEach(([func, bank, length], i) => {
      assert(parts[i] instanceof Uint8Array && parts[i][4] === func &&
        parts[i][2] === 0x3f && (func === 0x51 || parts[i][6] === bank), 'All section header ' + i);
      equal(codec.decode7(parts[i].slice(func === 0x51 ? 6 : 8, -1)),
        allRaw.slice(offset, offset + length), 'All decoded bytes ' + i);
      offset += length;
    });
    equal(parts[11], ext, 'Ext.Control original bytes preserved');
    equal(writeBackup([all, ext]), saved, 'write preserves complete original All and Ext.Control');
    const serialized = writeBackup(parts), reread = readBackup(serialized);
    parts.forEach((part, i) => equal(reread[i], part, 'section roundtrip ' + i));
    equal(writeBackup(readBackup(all)), writeBackup(parts.slice(0, 11)), 'All-only normalization');
    equal(writeBackup(readBackup(join(ext, all))), join(ext, writeBackup(parts.slice(0, 11))), 'input order preserved');
    for (const part of parts) {
      equal(readBackup(part)[0], part, 'standalone section 0x' + part[4].toString(16));
      rejects(() => readBackup(part.slice(0, -2)), 'truncated section');
      rejects(() => readBackup(join(part.slice(0, -2), [0xf7])), 'short packed section');
      rejects(() => readBackup(join(part.slice(0, -1), [0, 0xf7])), 'overlong packed section');
    }
    const global = parts[0], bankA = parts[6], combiA = parts[3];
    equal(readBackup(Array.from(global))[0], global, 'byte array input');
    equal(writeBackup([Array.from(global)]), global, 'byte array message');
    const detached = readBackup(global)[0];
    detached[6] ^= 1;
    assert(detached[6] !== global[6], 'read returns independent copies');
    const output = writeBackup([global]); output[6] ^= 1;
    assert(output[6] !== global[6], 'write returns independent copy');
    rejects(() => readBackup([]), 'empty input');
    rejects(() => writeBackup([]), 'empty output list');
    rejects(() => writeBackup(new Array(1)), 'sparse message list');
    rejects(() => readBackup('syx'), 'wrong byte container');
    rejects(() => writeBackup(global), 'wrong message container');
    for (const value of [-1, 256, 1.5, NaN, undefined, '0', null]) {
      rejects(() => readBackup([value]), 'invalid input byte');
      rejects(() => writeBackup([[value]]), 'invalid output byte');
    }
    rejects(() => readBackup(join([0], global)), 'leading garbage');
    rejects(() => readBackup(join(global, [0])), 'trailing garbage');
    rejects(() => readBackup(join(global, [0xf0, 0x42])), 'truncated trailing message');
    rejects(() => readBackup(join(global.slice(0, -1), global)), 'nested F0');
    rejects(() => readBackup(change(global, 7, 0x80)), '8-bit payload');
    rejects(() => readBackup(change(global, 7, 0xf8)), 'realtime byte');
    for (const [at, value] of [[1, 0x41], [2, 0x2f], [2, 0x40], [3, 0x79], [5, 1]])
      rejects(() => readBackup(change(global, at, value)), 'bad header byte ' + at);
    for (const func of [0x00, 0x4a, 0x41, 0x23, 0x6f, 0x7f])
      rejects(() => readBackup(join(global, change(global, 4, func))), 'unknown or non-section function');
    for (const bank of [0, 0x14, 0x20, 0x7f])
      rejects(() => readBackup(change(bankA, 6, bank)), 'invalid Program bank/kind');
    rejects(() => readBackup(change(combiA, 6, 0x13)), 'Combi D is not X50');
    rejects(() => readBackup(change(bankA, 7, 1)), 'nonzero bank item number');
    for (const part of parts.filter((p) => [0x48, 0x52, 0x69, 0x6e].includes(p[4]))) {
      rejects(() => readBackup(change(part, 6, 1)), 'unmapped single dump range');
      rejects(() => readBackup(change(part, 7, 1)), 'nonzero whole-section number');
    }
    rejects(() => readBackup(change(all, 5, 1)), 'microX All');
    rejects(() => readBackup(change(all, 6, 1)), 'All reserved byte');
    rejects(() => readBackup(join(all.slice(0, -2), [0xf7])), 'truncated All with terminator');
    rejects(() => readBackup(join(all.slice(0, -1), [0, 0xf7])), 'overlong All');
    rejects(() => readBackup(change(global, global.length - 5, 0x08)), 'unused packing bits');
    rejects(() => readBackup(join(global, global)), 'identical duplicate', /duplicate/);
    rejects(() => readBackup(join(global, change(global, 6, global[6] ^ 1))), 'conflicting duplicate', /duplicate/);
    rejects(() => readBackup(join(global, change(global, 2, 0x30))), 'duplicate across channels', /duplicate/);
    rejects(() => readBackup(join(all, bankA)), 'All plus overlapping bank', /duplicate/);
    rejects(() => writeBackup([global, global]), 'write duplicate', /duplicate/);
    rejects(() => writeBackup([all, bankA]), 'write overlapping All', /duplicate/);
    rejects(() => writeBackup([join(global, ext)]), 'one message per write entry');
    rejects(() => writeBackup([global, change(ext, 6, 1)]), 'write validates later malformed entry');
    const currentProgram = message(0x40, raw(444, 7), 0, 0);
    const currentCombi = message(0x49, raw(544, 93), 0, 15);
    for (const [current, size, seed] of [[currentProgram, 444, 7], [currentCombi, 544, 93]]) {
      equal(readBackup(current)[0], current, 'current sound original bytes preserved');
      equal(writeBackup([current]), current, 'current sound write');
      equal(codec.decode7(readBackup(current)[0].slice(6, -1)),
        raw(size, seed), 'current sound decoded bytes');
      assert(current.length === 6 + size + Math.ceil(size / 7) + 1, 'six-byte current-sound header');
      rejects(() => readBackup(join(current.slice(0, -2), [0xf7])), 'short current sound');
      rejects(() => readBackup(join(current.slice(0, -1), [0, 0xf7])), 'overlong current sound');
      rejects(() => readBackup(change(current, 5, 1)), 'current-sound reserved byte');
      rejects(() => readBackup(change(current, 7, 0x80)), 'current-sound 8-bit payload');
      rejects(() => readBackup(join(current, current)), 'duplicate current-sound type', /duplicate/);
      rejects(() => writeBackup([current, current]), 'write duplicate current-sound type', /duplicate/);
    }
    const mixed = join(currentProgram, bankA, currentCombi, combiA);
    equal(writeBackup(readBackup(mixed)), mixed, 'edit buffers independent of stored banks');
    rejects(() => readBackup(message(0x40, raw(544, 0))), 'Combi-sized Program edit buffer');
    rejects(() => readBackup(message(0x49, raw(444, 0))), 'Program-sized Combi edit buffer');
    rejects(() => readBackup(change(currentProgram, currentProgram.length - 5, 0x08)), 'current-sound unused packing bits');
    const microXExt = change(ext, 5, 1);
    equal(readBackup(microXExt)[0], microXExt, 'microX Ext.Control header preserved');
    equal(writeBackup([microXExt]), microXExt, 'microX Ext.Control export preserved');
    equal(writeBackup(readBackup(join(all, microXExt))),
      join(writeBackup(parts.slice(0, 11)), microXExt), 'All plus microX Ext.Control roundtrip');
    rejects(() => readBackup(change(ext, 5, 2)), 'unsupported Ext.Control model flag');
    rejects(() => readBackup(join(ext, microXExt)), 'Ext.Control duplicate across model flags', /duplicate/);
    for (const part of [all, bankA, combiA, parts[10], parts[1], parts[2], currentProgram, currentCombi])
      rejects(() => readBackup(change(part, 5, 1)), 'other microX dump formats remain unsupported');
    equal(stream, saved, 'all operations leave original stream unchanged');
    return 'backup self-check passed (' + checks + ' synthetic checks)';
  }
  return [readBackup, writeBackup, backupSelfTest];
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { readBackup, writeBackup, backupSelfTest };
  if (require.main === module) console.log(backupSelfTest());
}
