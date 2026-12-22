// Compare decoded X50 library slots without MIDI.
'use strict';
const LibraryCompare = (() => {
  const codec = typeof module !== 'undefined' ? require('./codec.js') : { parse, split, splitAll, items, field, decode7 };
  const tables = typeof module !== 'undefined'
    ? { prog: require('./params-program.js').PROGRAM_PARAMS, combi: require('./params-combi.js').COMBI_PARAMS,
      multi: require('./params-multi.js').MULTI_PARAMS, ...require('./params-global.js') }
    : { prog: PROGRAM_PARAMS, combi: COMBI_PARAMS, multi: MULTI_PARAMS, GLOBAL_PARAMS, DRUMKIT_PARAMS, ARP_PATTERN_PARAMS, EXT_CONTROL_PARAMS };
  const specs = {
    0x40: ['prog', 444, 6], 0x4c: ['prog', 444, 8], 0x49: ['combi', 544, 6], 0x4d: ['combi', 544, 8],
    0x4a: ['multi', 1220, 6], 0x48: ['multi', 1220, 8], 0x51: ['global', 850, 6],
    0x52: ['drum', 4112, 8], 0x69: ['arp', 320, 8], 0x6e: ['ext', 40, 8],
  };
  const fields = { prog: tables.prog, combi: tables.combi, multi: tables.multi, global: tables.GLOBAL_PARAMS,
    drum: tables.DRUMKIT_PARAMS, arp: tables.ARP_PATTERN_PARAMS, ext: tables.EXT_CONTROL_PARAMS };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function parseLibrary(bytes) {
    const messages = codec.split(bytes);
    if (!messages.length || messages.reduce((n, m) => n + m.length, 0) !== bytes.length) throw new Error('Invalid or incomplete SysEx file');
    const out = [], seen = new Set();
    function add(msg) {
      const parsed = codec.parse(msg);
      if (!parsed || parsed.kind !== 'dump') throw new Error('Unsupported SysEx message');
      if ((msg[2] & 0xf0) !== 0x30) throw new Error('Invalid MIDI channel header');
      if (msg[4] === 0x50) {
        if (msg.length !== 957762 || msg[5] !== 0 || msg[6] !== 0 || msg.slice(7, -1).some(b => b > 127))
          throw new Error('Invalid X50 All dump');
        codec.splitAll(msg).forEach(add); return;
      }
      const spec = specs[msg[4]];
      if (!spec) throw new Error('Unsupported dump');
      const [kind, size, hdr] = spec;
      if (msg.length <= hdr + 1 || msg[5] !== 0 || msg.slice(hdr, -1).some(b => b > 127))
        throw new Error('Invalid dump header or packed data');
      const raw = codec.decode7(msg.slice(hdr, -1));
      if (raw.length % size || Math.ceil(raw.length * 8 / 7) !== msg.length - hdr - 1) throw new Error('Invalid dump length');
      let bank = '', start = 0, expected = 1;
      if (msg[4] === 0x4c || msg[4] === 0x4d) {
        const type = msg[6] >> 4, b = msg[6] & 15, limit = kind === 'prog' ? 4 : 3;
        if (b >= limit || ![0, 1, 2].includes(type)) throw new Error('Unsupported bank header');
        if (type === 0 && b !== 0) throw new Error('Invalid all-bank header');
        if (type !== 2 && msg[7] !== 0) throw new Error('Invalid bank header');
        expected = type === 0 ? limit * 128 : type === 1 ? 128 : 1;
        bank = b; start = type === 2 ? msg[7] : 0;
        if (start > 127) throw new Error('Invalid slot');
      } else if (msg[4] === 0x48 || msg[4] === 0x52 || msg[4] === 0x69 || msg[4] === 0x6e) {
        // ponytail: single-item headers for these dumps are not established; reject instead of inventing a slot.
        if (msg[6] !== 0 || msg[7] !== 0) throw new Error('Single-item header is not established');
        expected = { multi: 128, drum: 40, arp: 251, ext: 64 }[kind];
      }
      if (raw.length !== size * expected) throw new Error('Unexpected ' + kind + ' item count');
      for (let i = 0; i < expected; i++) {
        const actualBank = typeof bank === 'number' ? bank + Math.floor(i / 128) : bank;
        const slot = kind === 'global' ? 'Global' : (msg[4] === 0x40 || msg[4] === 0x49 || msg[4] === 0x4a) ? 'Edit buffer'
          : (typeof actualBank === 'number' ? String.fromCharCode(65 + actualBank) : '') +
            String(start + (typeof actualBank === 'number' ? i % 128 : i)).padStart(3, '0');
        const key = kind + ':' + slot;
        if (seen.has(key)) throw new Error('Duplicate slot ' + key);
        seen.add(key);
        const data = raw.slice(i * size, (i + 1) * size);
        const name = kind === 'global' ? 'Global' : String.fromCharCode(...data.slice(0, 16)).replace(/[^\x20-\x7e]/g, '?').trimEnd();
        out.push({ kind, slot, name, data });
      }
    }
    messages.forEach(add);
    return out;
  }
  function differences(a, b) {
    const changed = [], covered = new Uint8Array(a.data.length);
    for (const f of fields[a.kind] || []) {
      const n = f.len || f.bytes || 1, [lo, hi] = f.bits || [0, n * 8 - 1];
      for (let bit = lo; bit <= hi; bit++) {
        const off = f.off + (f.le || f.len ? bit >> 3 : n - 1 - (bit >> 3));
        if (off < covered.length) covered[off] |= 1 << (bit & 7);
      }
      const x = codec.field(a.data, f), y = codec.field(b.data, f);
      if (typeof x === 'number' ? x !== y : !same(x, y))
        changed.push({ group: f.group, name: f.name,
          indices: Object.fromEntries(['key', 'scale', 'note', 'slot', 'step', 'tone'].filter(k => f[k] !== undefined).map(k => [k, f[k]])),
          left: typeof x === 'number' ? x : Array.from(x), right: typeof y === 'number' ? y : Array.from(y) });
    }
    const unknown = [];
    for (let i = 0; i < a.data.length; i++) if (((a.data[i] ^ b.data[i]) & ~covered[i]) !== 0) unknown.push(i);
    return { parameters: changed, unknown };
  }
  function compare(left, right) {
    const l = left.slice(), r = right.slice(), results = [];
    const key = x => x.kind + ':' + x.slot;
    for (const side of [l, r]) {
      const keys = new Set();
      for (const item of side) {
        if (!fields[item.kind] || !(item.data instanceof Uint8Array) || item.data.length !== Object.values(specs).find(s => s[0] === item.kind)[1])
          throw new Error('Invalid decoded item');
        if (keys.has(key(item))) throw new Error('Duplicate slot ' + key(item));
        keys.add(key(item));
      }
    }
    function pair(i, j, status) {
      const a = l.splice(i, 1)[0], b = r.splice(j, 1)[0];
      results.push({ status, left: a, right: b, ...differences(a, b) });
    }
    // Same-slot exact matches win before matching duplicates as moves.
    for (let i = l.length - 1; i >= 0; i--) {
      const j = r.findIndex(b => key(l[i]) === key(b) && same(l[i].data, b.data));
      if (j >= 0) pair(i, j, 'identical');
    }
    for (let i = l.length - 1; i >= 0; i--) {
      const j = r.findIndex(b => l[i].kind === b.kind && same(l[i].data, b.data));
      if (j >= 0) pair(i, j, 'moved');
    }
    for (let i = l.length - 1; i >= 0; i--) {
      const j = r.findIndex(b => key(l[i]) === key(b));
      if (j >= 0) pair(i, j, 'different');
    }
    l.forEach(a => results.push({ status: 'left only', left: a, right: null, parameters: [], unknown: [] }));
    r.forEach(b => results.push({ status: 'right only', left: null, right: b, parameters: [], unknown: [] }));
    return results.sort((a, b) => key(a.left || a.right).localeCompare(key(b.left || b.right)));
  }
  function selfTest() {
    const item = (slot, n) => { const data = new Uint8Array(444); data[110] = n; return { kind: 'prog', slot, name: 'Test', data }; };
    const left = [item('A000', 1), item('A001', 2), item('A002', 3), item('A004', 4)];
    const right = [item('A000', 1), item('A003', 2), item('A002', 5), item('A005', 6)];
    const result = compare(left, right);
    for (const status of ['identical', 'moved', 'different', 'left only', 'right only'])
      if (result.filter(x => x.status === status).length !== 1) throw new Error('Missing ' + status);
    if (!result.find(x => x.status === 'different').parameters.some(x => x.name === 'Category')) throw new Error('Missing parameter diff');
    const unknown = item('A000', 1); unknown.data[443] = 1;
    if (!compare([left[0]], [unknown])[0].unknown.includes(443)) throw new Error('unknown byte missing');
    const msg = Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x4c, 0, 0x20, 7, ...codec.encode7(left[0].data), 0xf7]);
    if (parseLibrary(msg)[0].slot !== 'A007') throw new Error('single slot');
    const arp = new Uint8Array(320 * 251);
    const allArp = Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x69, 0, 0, 0, ...codec.encode7(arp), 0xf7]);
    if (parseLibrary(allArp)[250].slot !== '250') throw new Error('arpeggio slots');
    let failed = false; try { parseLibrary(msg.slice(0, -1)); } catch (_) { failed = true; }
    if (!failed) throw new Error('truncated file accepted');
    return 'compare self-check passed';
  }
  return { parseLibrary, compare, selfTest };
})();
if (typeof module !== 'undefined') {
  module.exports = LibraryCompare;
  if (require.main === module) console.log(LibraryCompare.selfTest());
}
