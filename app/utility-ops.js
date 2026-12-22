// Offline copies of documented parameter fields. Never sends MIDI.
'use strict';
const UtilityOps = (() => {
  const tables = typeof module !== 'undefined'
    ? { prog: require('./params-program.js').PROGRAM_PARAMS, combi: require('./params-combi.js').COMBI_PARAMS, multi: require('./params-multi.js').MULTI_PARAMS }
    : { prog: PROGRAM_PARAMS, combi: COMBI_PARAMS, multi: MULTI_PARAMS };
  const sizes = { prog: 444, combi: 544, multi: 1220 };
  function check(kind, data) {
    if (!tables[kind] || !(data instanceof Uint8Array) || data.length !== sizes[kind])
      throw new Error('Expected a decoded ' + kind + ' item of the documented size');
  }
  function masks(fields, size) {
    const out = new Uint8Array(size);
    for (const f of fields) {
      const n = f.len || f.bytes || 1, [lo, hi] = f.bits || [0, n * 8 - 1];
      for (let b = lo; b <= hi; b++) {
        const i = f.off + (f.le || f.len ? b >> 3 : n - 1 - (b >> 3));
        out[i] |= 1 << (b & 7);
      }
    }
    return out;
  }
  function copyFields(source, destination, sourceFields, destFields) {
    const out = destination.slice();
    if (sourceFields.length !== destFields.length) throw new Error('Incompatible field sets');
    for (let i = 0; i < sourceFields.length; i++) {
      const a = sourceFields[i], b = destFields[i];
      const am = masks([a], source.length), bm = masks([b], destination.length);
      const an = a.len || a.bytes || 1, bn = b.len || b.bytes || 1;
      if (an !== bn) throw new Error('Incompatible field widths');
      for (let j = 0; j < an; j++) {
        const sm = am[a.off + j], dm = bm[b.off + j];
        if (sm !== dm) throw new Error('Incompatible field masks');
        out[b.off + j] = (out[b.off + j] & ~dm) | (source[a.off + j] & dm);
      }
    }
    return out;
  }
  function oscFields(n) {
    if (n !== 1 && n !== 2) throw new Error('Oscillator must be 1 or 2');
    // ponytail: the OSC 1-only drum-kit setting has no OSC 2 counterpart; preserve it.
    return tables.prog.filter(f => f.group.startsWith('OSC ' + n) && f.name !== 'Use DKit Setting');
  }
  function copyOscillator(source, destination, from, to) {
    check('prog', source); check('prog', destination);
    return copyFields(source, destination, oscFields(from), oscFields(to));
  }
  function swapOscillators(data) {
    check('prog', data);
    return copyOscillator(data, copyOscillator(data, data, 1, 2), 2, 1);
  }
  function copyInsertEffect(kind, source, destination) {
    check(kind, source); check(kind, destination);
    const fields = tables[kind].filter(f => f.group === 'Insert Effect');
    return copyFields(source, destination, fields, fields);
  }
  function masterFields(kind, n) {
    if (n !== 1 && n !== 2) throw new Error('Master effect must be 1 or 2');
    return tables[kind].filter(f => f.group === 'Master Effect' && f.name.toLowerCase().startsWith('mfx' + n));
  }
  function copyMasterEffect(kind, source, destination, from, to) {
    check(kind, source); check(kind, destination);
    return copyFields(source, destination, masterFields(kind, from), masterFields(kind, to));
  }
  function swapMasterEffects(kind, data) {
    check(kind, data);
    return copyMasterEffect(kind, data, copyMasterEffect(kind, data, data, 1, 2), 2, 1);
  }
  function arpFields(kind, n) {
    if (kind === 'prog') {
      if (n !== 1) throw new Error('Program has one arpeggiator');
      return tables.prog.filter(f => f.group === 'Arpeggiator' && f.off >= 98);
    }
    if (n !== 1 && n !== 2) throw new Error('Arpeggiator must be 1 or 2');
    return tables[kind].filter(f => f.group === 'Arpeggiator ' + (n === 1 ? 'A' : 'B'));
  }
  function copyArpeggiator(kind, source, destination, from, to) {
    check(kind, source); check(kind, destination);
    return copyFields(source, destination, arpFields(kind, from), arpFields(kind, to));
  }
  // ponytail: Copy From Combination is omitted: status/channel translation and the operation's full scope are not established.
  function selfTest() {
    const a = new Uint8Array(444), b = new Uint8Array(444);
    a[134] = 0xc3; a[135] = 7; a[283] = 0xff; b[437] = 0x80;
    const osc = copyOscillator(a, b, 1, 2);
    if (osc[288] !== 0xc3 || osc[289] !== 7 || osc[437] !== 0xff || b[288] !== 0) throw new Error('oscillator copy');
    a[40] = 10; a[60] = 20; a[57] = 0xc0; a[77] = 0x80; a[80] = 3; a[81] = 4;
    const sw = swapMasterEffects('prog', a);
    if (sw[40] !== 20 || sw[60] !== 10 || sw[57] !== 0x80 || sw[77] !== 0xc0 || sw[80] !== 4 || sw[81] !== 3)
      throw new Error('master swap or reserved bits');
    const c = new Uint8Array(544); c[98] = 9; c[99] = 0xff; c[109] = 0xe0;
    const arp = copyArpeggiator('combi', c, c, 1, 2);
    if (arp[108] !== 9 || arp[109] !== 0xff || c[108] !== 0) throw new Error('arp copy');
    c[16] = 5; c[33] = 0x7f;
    const fx = copyInsertEffect('combi', c, new Uint8Array(544));
    if (fx[16] !== 5 || fx[33] !== 0x7f) throw new Error('insert copy');
    let failed = false; try { copyArpeggiator('combi', c, c, 3, 1); } catch (_) { failed = true; }
    if (!failed) throw new Error('invalid selector accepted');
    return 'utility ops self-check passed';
  }
  return { copyOscillator, swapOscillators, copyInsertEffect, copyMasterEffect, swapMasterEffects, copyArpeggiator, selfTest };
})();
if (typeof module !== 'undefined') {
  module.exports = UtilityOps;
  if (require.main === module) console.log(UtilityOps.selfTest());
}
