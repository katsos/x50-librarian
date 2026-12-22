// Offline X50 bank editing. No MIDI access.
'use strict';

const X50LibraryOps = (() => {
  const codec = typeof module !== 'undefined' && module.exports ? require('./codec.js') : { parse, decode7, encode7 };
  const sizes = { prog: 444, combi: 544, multi: 1220 };
  const funcs = { prog: 0x4c, combi: 0x4d, multi: 0x48 };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function read(msg) {
    const parsed = codec.parse(msg), func = msg[4];
    const kind = Object.keys(funcs).find((k) => funcs[k] === func);
    if (!parsed || !kind || (msg[2] & 0xf0) !== 0x30 || msg[5] !== 0 || msg[7] !== 0 ||
        (kind === 'multi' ? msg[6] !== 0 : (msg[6] >> 4) !== 1 || (msg[6] & 15) > (kind === 'prog' ? 3 : 2)))
      throw new Error('Expected an X50 Program/Combi bank or all-Multi dump');
    const packed = msg.slice(8, -1), raw = codec.decode7(packed);
    if (raw.length !== 128 * sizes[kind] || !same(packed, codec.encode7(raw)))
      throw new Error('Invalid or noncanonical bank data');
    return { kind, header: Uint8Array.from(msg.slice(0, 8)),
      items: Array.from({ length: 128 }, (_, i) => raw.slice(i * sizes[kind], (i + 1) * sizes[kind])) };
  }
  function check(bank, index) {
    if (!bank || !sizes[bank.kind] || !Array.isArray(bank.items) || bank.items.length !== 128 ||
        !Number.isInteger(index) || index < 0 || index >= 128 ||
        bank.items.some((x) => !(x instanceof Uint8Array) || x.length !== sizes[bank.kind]))
      throw new Error('Invalid bank or slot');
  }
  function clone(bank) {
    check(bank, 0);
    return { kind: bank.kind, header: Uint8Array.from(bank.header), items: bank.items.map((x) => x.slice()) };
  }
  function rename(bank, index, name) {
    check(bank, index);
    // ponytail: printable ASCII is the evidenced subset; the full X50 character set is not established.
    if (typeof name !== 'string' || name.length > 16 || !/^[\x20-\x7e]*$/.test(name))
      throw new Error('Name must be at most 16 printable ASCII characters');
    const out = clone(bank);
    out.items[index].set(Array.from(name.padEnd(16, ' '), (c) => c.charCodeAt(0)));
    return out;
  }
  function initialise(bank, index, initialItem) {
    check(bank, index);
    // ponytail: callers must supply an authentic initial item; an all-zero patch is not known to be valid.
    if (!(initialItem instanceof Uint8Array) || initialItem.length !== sizes[bank.kind]) throw new Error('Invalid initial item');
    const out = clone(bank); out.items[index] = initialItem.slice(); return out;
  }
  function transfer(operation, source, from, destination, to) {
    check(source, from); check(destination, to);
    if (source.kind !== destination.kind || !['copy', 'move', 'swap'].includes(operation)) throw new Error('Invalid transfer');
    const sameBank = source === destination;
    const a = clone(source), b = sameBank ? a : clone(destination);
    if (sameBank && from === to) return { source: a, destination: b };
    if (operation === 'move') {
      if (sameBank) {
        const item = a.items.splice(from, 1)[0]; a.items.splice(to, 0, item);
      } else {
        // ponytail: no empty synth slot exists; cross-bank move requires an explicit initial item instead.
        throw new Error('Cross-bank move needs an initial item; use moveToInitial');
      }
    } else {
      b.items[to] = source.items[from].slice();
      if (operation === 'swap') a.items[from] = destination.items[to].slice();
    }
    return { source: a, destination: b };
  }
  function moveToInitial(source, from, destination, to, initialItem) {
    if (source === destination) return transfer('move', source, from, destination, to);
    const result = transfer('copy', source, from, destination, to);
    result.source = initialise(source, from, initialItem);
    return result;
  }
  function build(bank) {
    check(bank, 0);
    const raw = new Uint8Array(128 * sizes[bank.kind]);
    bank.items.forEach((item, i) => raw.set(item, i * sizes[bank.kind]));
    const packed = codec.encode7(raw), out = new Uint8Array(8 + packed.length + 1);
    out.set(bank.header); out.set(packed, 8); out[out.length - 1] = 0xf7;
    // Validate the header and packing before returning anything that could be sent.
    read(out);
    return out;
  }
  return { read, rename, initialise, transfer, moveToInitial, build };
})();

if (typeof module !== 'undefined') {
  module.exports = X50LibraryOps;
  if (require.main === module) {
    const assert = require('assert'), codec = require('./codec.js');
    for (const [func, size] of [[0x4c, 444], [0x4d, 544], [0x48, 1220]]) {
      const raw = Uint8Array.from({ length: 128 * size }, (_, i) => (i * 13 + (i >> 8)) & 255);
      const packed = codec.encode7(raw), msg = new Uint8Array(9 + packed.length);
      msg.set([0xf0, 0x42, 0x30, 0x7a, func, 0, func === 0x48 ? 0 : 0x10, 0]);
      msg.set(packed, 8); msg[msg.length - 1] = 0xf7;
      const bank = X50LibraryOps.read(msg);
      assert.deepStrictEqual(X50LibraryOps.build(bank), msg);
      const renamed = X50LibraryOps.rename(bank, 127, 'Test');
      assert.strictEqual(Buffer.from(renamed.items[127].slice(0, 16)).toString(), 'Test            ');
      assert.deepStrictEqual(renamed.items[127].slice(16), bank.items[127].slice(16));
      assert.throws(() => X50LibraryOps.rename(bank, 0, '\u00e9'));
      assert.throws(() => X50LibraryOps.rename(bank, 0, '12345678901234567'));
      const moved = X50LibraryOps.transfer('move', bank, 0, bank, 2).source;
      assert.deepStrictEqual(moved.items[2], bank.items[0]);
      assert.deepStrictEqual(moved.items[0], bank.items[1]);
      const other = X50LibraryOps.read(msg);
      const swapped = X50LibraryOps.transfer('swap', bank, 0, other, 1);
      assert.deepStrictEqual(swapped.source.items[0], other.items[1]);
      assert.deepStrictEqual(swapped.destination.items[1], bank.items[0]);
      const initial = new Uint8Array(size);
      const movedAcross = X50LibraryOps.moveToInitial(bank, 0, other, 1, initial);
      assert.deepStrictEqual(movedAcross.source.items[0], initial);
      assert.deepStrictEqual(movedAcross.destination.items[1], bank.items[0]);
    }
    console.log('library ops self-check passed');
  }
}
