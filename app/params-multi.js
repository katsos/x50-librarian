// Korg X50 / microX Multi parameters: field specs for codec.js field() over one 1,220-byte Multi.
// Source: Korg MIDI Implementation, TABLE 3 (Multi parameters). Bytes 0-127 repeat the Combi layout with other IDs.
// off = byte No. (decimal), id = [parameter ID, sub ID] for Parameter Change, bits = [lo, hi] with bit 0 = LSB.
// For signed fields min/max are the decoded (two's complement) values field() returns.
// Runs in the browser (globals) and in node (`node params-multi.js` runs the self-check).
'use strict';

const MULTI_PARAMS = (() => {
  const OFFON = { 0: 'Off', 1: 'On' }, DISENA = { 0: 'Dis', 1: 'Ena' };
  const CH = { 16: 'Global' }, CH_ALL = { 16: 'Global', 17: 'All Routed' };
  const KEY = 'note number, 0 = C-1 .. 127 = G9';
  const SLOPE = { 0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '6', 6: '8', 7: '10', 8: '12', 9: '18', 10: '24', 11: '30', 12: '36', 13: '48', 14: '60', 15: '72' };
  const SCALE = { 0: 'Equal Temperament', 1: 'Pure Major', 2: 'Pure Minor', 3: 'Arabic', 4: 'Pythagoras', 5: 'Werkmeister',
    6: 'Kirnberger', 7: 'Slendro', 8: 'Pelog', 9: 'Stretch', 10: 'User All Notes' }; // 11-26: User Octave Scale 00-15
  const SW = { 0: 'Off', 1: 'SW 1/2 Mod', 2: 'Porta SW', 3: 'Octave Down', 4: 'Octave Up', 5: 'Pitch Bend Lock' };
  const KNOB = 'see Korg table **1-3: 0 Off, 1-4 Knob Mod.1-4, ... 0x1D-0x7C MIDI CC#00-95';
  const TA_DEST = { 0: 'LPF Fc', 1: 'Reso/HPF', 2: 'F EG Int', 3: 'A Vel Int', 4: 'F/A EG A', 5: 'F/A EG D', 6: 'F/A EG S',
    7: 'F/A EG R', 8: 'F EG A', 9: 'F EG D', 10: 'F EG S', 11: 'F EG R', 12: 'A EG A', 13: 'A EG D', 14: 'A EG S', 15: 'A EG R',
    16: 'LFO1 Speed', 17: 'Pitch LFO1 Int', 18: 'LFO1 Fade', 19: 'LFO1 Delay', 20: 'Pitch Stretch', 21: 'Detune 1', 22: 'Detune 2',
    23: 'Hold', 24: 'Reverse' };
  const P = [];
  const add = (group, list) => list.forEach(([off, name, id, min, max, values, extra]) =>
    P.push(Object.assign({ off, name, group }, id && { id }, { min, max }, values && { values }, extra)));

  add('Name', [[0, 'Name', null, 0x20, 0x7f, null, { len: 16 }]]);
  // TABLE 3 only says "same as Combi" with IDs 26 (IFX block), 25,00-06 (IFX settings); sub IDs follow the Combi's 0C,00-06.
  add('Insert Effect', [
    [16, 'IFX parameters', [0x26, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [32, 'IFX type', [0x25, 0x00], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [33, 'IFX control channel', [0x25, 0x06], 0, 17, CH_ALL, { bits: [0, 5] }],
    [33, 'IFX on/off', [0x25, 0x01], 0, 1, OFFON, { bits: [6, 6] }],
    [36, 'IFX pan', [0x25, 0x02], 0, 127, 'L001-R127'],
    [37, 'IFX bus select', [0x25, 0x03], 0, 7, { 0: 'L/R', 1: '1', 2: '2', 5: '1/2', 7: 'Off' }],
    [38, 'IFX send 1', [0x25, 0x04], 0, 127],
    [39, 'IFX send 2', [0x25, 0x05], 0, 127],
  ]);
  // IDs 28/29 (MFX blocks), 27,00-0C (Combi 0E,00-0C), 2A,00-08 (Combi 11,00-08), 22,04-06 (Combi 09,04-06).
  add('Master Effect', [
    [40, 'MFX1 parameters', [0x28, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [56, 'MFX1 type', [0x27, 0x00], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [57, 'MFX1 control channel', [0x27, 0x0a], 0, 16, CH, { bits: [0, 5] }],
    [57, 'MFX1 on/off', [0x27, 0x02], 0, 1, OFFON, { bits: [6, 6] }],
    [60, 'MFX2 parameters', [0x29, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [76, 'MFX2 type', [0x27, 0x01], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [77, 'MFX2 control channel', [0x27, 0x0b], 0, 16, CH, { bits: [0, 5] }],
    [77, 'MFX2 on/off', [0x27, 0x03], 0, 1, OFFON, { bits: [6, 6] }],
    [79, 'Arp length control', [0x22, 0x06], -64, 63, null, { signed: true }],
    [80, 'MFX1 return', [0x27, 0x04], 0, 127],
    [81, 'MFX2 return', [0x27, 0x05], 0, 127],
    [82, 'MFX chain signal', [0x27, 0x08], 0, 2, { 0: 'LR Mix', 1: 'L Only', 2: 'R Only' }, { bits: [0, 1] }],
    [82, 'MFX chain direction', [0x27, 0x07], 0, 1, { 0: 'MFX1>MFX2', 1: 'MFX2>MFX1' }, { bits: [2, 2] }],
    [82, 'MFX chain on/off', [0x27, 0x06], 0, 1, OFFON, { bits: [3, 3] }],
    [82, 'Octave up/down', [0x00, 0x10], -3, 3, 'microX only', { bits: [4, 7], signed: true }],
    [83, 'MFX chain level', [0x27, 0x09], 0, 127],
    [84, 'Master EQ low gain', [0x2a, 0x00], -36, 36, 'x0.5 dB', { signed: true }],
    [85, 'Master EQ mid gain', [0x2a, 0x01], -36, 36, 'x0.5 dB', { signed: true }],
    [86, 'Master EQ high gain', [0x2a, 0x02], -36, 36, 'x0.5 dB', { signed: true }],
    [87, 'Master EQ low Fc', [0x2a, 0x03], 0, 49, '0 = 20 Hz .. 49 = 1.00 kHz'],
    [88, 'Master EQ mid Fc', [0x2a, 0x04], 0, 97, '0 = 300 Hz .. 97 = 10.00 kHz'],
    [89, 'Master EQ high Fc', [0x2a, 0x05], 0, 195, '0 = 500 Hz .. 195 = 20.00 kHz'],
    [90, 'Master EQ mid Q', [0x2a, 0x06], 0, 95, '0.5 + 0.1 x value'],
    [91, 'Master EQ low dmod', [0x2a, 0x07], 0, 31, 'Off..Tempo, see MIDIFX.TXT *1'],
    [92, 'Master EQ high dmod', [0x2a, 0x08], 0, 31, 'Off..Tempo, see MIDIFX.TXT *1'],
    // ponytail: TABLE 3 prints 2A,08 beside byte 93; by the Combi table (0E,0C) it is 27,0C.
    [93, 'Master EQ control channel', [0x27, 0x0c], 0, 16, CH],
    [94, 'Arp gate control', [0x22, 0x04], -64, 63, null, { signed: true }],
    [95, 'Arp velocity control', [0x22, 0x05], -64, 63, null, { signed: true }],
  ]);
  add('Arpeggiator', [
    [96, 'Tempo', [0x22, 0x00], 40, 240, 'BPM'],
    [97, 'Arp switch', [0x22, 0x01], 0, 1, OFFON, { bits: [0, 0] }],
    [97, 'Arp A run', [0x22, 0x02], 0, 1, OFFON, { bits: [1, 1] }],
    [97, 'Arp B run', [0x22, 0x03], 0, 1, OFFON, { bits: [2, 2] }],
  ]);
  for (const [ab, base, pid] of [['A', 98, 0x23], ['B', 108, 0x24]]) add('Arpeggiator ' + ab, [
    [base, 'Pattern', [pid, 0x00], 0, 255, '0-4 = P000-P004, 5-255 = U000-U250'],
    [base + 1, 'Octave', [pid, 0x02], 0, 3, { 0: '1', 1: '2', 2: '3', 3: '4' }, { bits: [0, 1] }],
    [base + 1, 'Resolution', [pid, 0x01], 0, 5, { 0: '16T', 1: '16', 2: '8T', 3: '8', 4: '4T', 5: '4' }, { bits: [2, 4] }],
    [base + 2, 'Gate', [pid, 0x03], 0, 101, { 101: 'Step' }],
    [base + 3, 'Velocity', [pid, 0x04], 1, 129, { 128: 'Key', 129: 'Step' }],
    [base + 4, 'Swing', [pid, 0x05], -100, 100, '%', { signed: true }],
    [base + 5, 'Sort', [pid, 0x06], 0, 1, OFFON, { bits: [0, 0] }],
    [base + 5, 'Latch', [pid, 0x07], 0, 1, OFFON, { bits: [1, 1] }],
    [base + 5, 'Key sync', [pid, 0x08], 0, 1, OFFON, { bits: [2, 2] }],
    [base + 5, 'Keyboard', [pid, 0x09], 0, 1, OFFON, { bits: [3, 3] }],
    [base + 6, 'Top key', [pid, 0x0a], 0, 127, KEY],
    [base + 7, 'Bottom key', [pid, 0x0b], 0, 127, KEY],
    [base + 8, 'Top velocity', [pid, 0x0c], 1, 127],
    [base + 9, 'Bottom velocity', [pid, 0x0d], 1, 127],
  ]);
  add('Common', [
    [119, 'Scale type', [0x00, 0x00], 0, 26, SCALE],
    [120, 'Scale key', [0x00, 0x01], 0, 11, 'C..B'],
    [121, 'Random intensity', [0x00, 0x02], 0, 7],
    [122, 'SW1 assign', [0x00, 0x03], 0, 12, SW, { bits: [0, 5] }],
    [122, 'SW1 mode', [0x00, 0x07], 0, 1, { 0: 'Toggle', 1: 'Momentary' }, { bits: [6, 6] }],
    [122, 'SW1 on/off', [0x00, 0x05], 0, 1, OFFON, { bits: [7, 7] }],
    [123, 'SW2 assign', [0x00, 0x04], 0, 12, SW, { bits: [0, 5] }],
    [123, 'SW2 mode', [0x00, 0x08], 0, 1, { 0: 'Toggle', 1: 'Momentary' }, { bits: [6, 6] }],
    [123, 'SW2 on/off', [0x00, 0x06], 0, 1, OFFON, { bits: [7, 7] }],
    [124, 'Knob 1 assign', [0x00, 0x09], 0, 124, KNOB, { bits: [0, 6] }],
    [124, 'Realtime controls', [0x00, 0x0d], 0, 1, 'low bit: 0 = A, 1 = B (with MSB: 2 = C)', { bits: [7, 7] }],
    [125, 'Knob 2 assign', [0x00, 0x0a], 0, 124, KNOB, { bits: [0, 6] }],
    [125, 'Realtime controls MSB', [0x00, 0x0e], 0, 1, 'high bit: 0 = A or B, 1 = C', { bits: [7, 7] }],
    [126, 'Knob 3 assign', [0x00, 0x0b], 0, 124, KNOB],
    [127, 'Knob 4 assign', [0x00, 0x0c], 0, 124, KNOB],
  ]);
  for (let t = 1; t <= 16; t++) {
    const o = 128 + 28 * (t - 1), id = (s) => [t, s], track = { track: t }, x = (e) => Object.assign({}, track, e);
    add('Track ' + t, [
      [o, 'Program', id(0x00), 0, 127, null, track],
      [o + 1, 'Bank', id(0x00), 0, 6, { 0: 'A', 1: 'B', 2: 'C', 3: 'D' }, track],
      [o + 2, 'MIDI channel', id(0x04), 0, 15, 'channel - 1', x({ bits: [0, 4] })],
      [o + 2, 'Status', id(0x03), 0, 4, { 0: 'INT', 1: 'Off', 2: 'BTH', 3: 'EXT', 4: 'EX2' }, x({ bits: [5, 7] })],
      [o + 3, 'Bank select MSB', id(0x05), 0, 127, 'EX2 only', track],
      [o + 4, 'Bank select LSB', id(0x06), 0, 127, 'EX2 only', track],
      [o + 5, 'Volume', id(0x02), 0, 127, null, track],
      [o + 6, 'Bend range', id(0x0c), -25, 24, { '-25': 'PROG' }, x({ signed: true })],
      [o + 7, 'Transpose', id(0x0a), -24, 24, null, x({ signed: true })],
      [o + 8, 'Detune', id(0x0b), -1200, 1200, 'cents', x({ bytes: 2, signed: true })],
      [o + 10, 'Delay', id(0x0d), 0, 97, 'see Korg table **1-5 (0-25 x2 ms ..), 97 = KeyOff', track],
      [o + 11, 'Pan', id(0x01), 0, 127, { 0: 'RND', 64: 'C064' }, track],
      [o + 12, 'Send 1', id(0x29), 0, 127, null, track],
      [o + 13, 'Send 2', id(0x2a), 0, 127, null, track],
      [o + 15, 'Drum kit IFX patch', id(0x2b), 0, 5, { 0: 'IFX', 5: 'L/R' }, x({ bits: [0, 2] })],
      [o + 16, 'Bus select', id(0x28), 0, 13, { 0: 'DKit', 1: 'L/R', 2: 'IFX', 7: '1', 8: '2', 11: '1/2', 13: 'Off' }, track],
      ...['Program change', 'Aftertouch', 'Damper', 'Portamento', 'JS X as AMS', 'JS +Y', 'JS -Y', 'Ribbon']
        .map((n, b) => [o + 17, n + ' filter', id(0x0f + b), 0, 1, DISENA, x({ bits: [b, b] })]),
      ...['Knob 1', 'Knob 2', 'Knob 3', 'Knob 4', 'SW 1', 'SW 2', 'Foot pedal/SW', 'Other control']
        .map((n, b) => [o + 18, n + ' filter', id(0x17 + b), 0, 1, DISENA, x({ bits: [b, b] })]),
      [o + 19, 'Force OSC mode', id(0x07), 0, 3, { 0: 'Program', 1: 'Poly', 2: 'Mono', 3: 'Mono Legato' }, x({ bits: [0, 1] })],
      [o + 19, 'OSC select', id(0x08), 0, 2, { 0: 'Both', 1: 'OSC1', 2: 'OSC2' }, x({ bits: [2, 3] })],
      [o + 19, 'Arp assign', id(0x27), 0, 2, { 0: 'Off', 1: 'A', 2: 'B' }, x({ bits: [4, 5] })],
      [o + 19, "Use program's scale", id(0x0e), 0, 1, DISENA, x({ bits: [6, 6] })],
      [o + 20, 'Portamento', id(0x09), -1, 127, { '-1': 'PRG', 0: 'Off' }, x({ signed: true })],
      [o + 21, 'Key zone top', id(0x1f), 0, 127, KEY, track],
      [o + 22, 'Key zone bottom', id(0x22), 0, 127, KEY, track],
      [o + 23, 'Key zone top slope', id(0x20), 0, 15, SLOPE, x({ bits: [0, 3] })],
      [o + 23, 'Key zone bottom slope', id(0x21), 0, 15, SLOPE, x({ bits: [4, 7] })],
      [o + 24, 'Velocity zone top', id(0x23), 1, 127, null, track],
      [o + 25, 'Velocity zone bottom', id(0x26), 1, 127, null, track],
      [o + 26, 'Velocity zone top slope', id(0x24), 0, 15, 'x8', x({ bits: [0, 3] })],
      [o + 26, 'Velocity zone bottom slope', id(0x25), 0, 15, 'x8', x({ bits: [4, 7] })],
    ]);
  }
  for (let t = 1; t <= 16; t++) for (let k = 0; k < 6; k++) {
    const o = 576 + 24 * (t - 1) + 4 * k, nn = 0x2a + t;
    add('Track ' + t + ' tone adjust', [
      [o, 'Tone adjust ' + (k + 1) + ' destination', [nn, 2 * k], 0, 24, TA_DEST, { track: t }],
      // range depends on destination: +-99 (0-F, 12-13), +-199 (10), +-1200 (11, 15-16), +-12 (14), -1/0/1 = Off/PRG/On (17-18)
      [o + 2, 'Tone adjust ' + (k + 1) + ' value', [nn, 2 * k + 1], -1200, 1200, 'range depends on destination', { track: t, bytes: 2, signed: true }],
    ]);
  }
  for (let t = 1; t <= 16; t++) add('Track names', [[960 + 16 * (t - 1), 'Track ' + t + ' name', null, 0x20, 0x7f, null, { track: t, len: 16 }]]);
  add('Common', [[1216, 'Control track', null, 0, 15, 'track - 1']]);
  return P;
})();

if (typeof module !== 'undefined') {
  module.exports = { MULTI_PARAMS };
  if (require.main === module) {
    const fs = require('fs'), path = require('path'), { items, field } = require('./codec.js');
    const dumps = require('../scripts/local-dumps.js');
    const SIZE = 1220, multis = dumps ? items(fs.readFileSync(path.join(dumps, 'multiAll.syx'))) : [];
    if (!dumps) console.log('checks on real sounds skipped: no local dumps (see CONTRIBUTING.md)');
    if (dumps && multis.length !== 128) throw new Error('expected 128 multis, got ' + multis.length);
    const ok = (f, v) => (v >= f.min && v <= f.max) || (typeof f.values === 'object' && v in f.values);
    const mask = new Array(SIZE).fill(0);
    for (const f of MULTI_PARAMS) {
      const n = f.len || f.bytes || 1;
      if (f.off < 0 || f.off + n > SIZE) throw new Error('outside the item: ' + f.name);
      for (let i = 0; i < n; i++) {
        const m = f.bits && n === 1 ? ((1 << (f.bits[1] + 1)) - 1) & ~((1 << f.bits[0]) - 1) : 0xff;
        if (mask[f.off + i] & m) throw new Error('overlap at byte ' + (f.off + i) + ': ' + f.group + ' / ' + f.name);
        mask[f.off + i] |= m;
      }
    }
    // ponytail: TABLE 3 gives Velocity zone bottom as 01-7F, but 16 of the 128 multis store 0 in all 16 tracks
    // (Combis always store >= 1). Kept the document's range; that field is reported, not asserted.
    const exempt = (f) => f.name === 'Velocity zone bottom', outside = new Set();
    // Tone adjust value range per destination (TABLE 2 **2-4).
    const taMax = (dest) => (dest === 0x10 ? 199 : dest === 0x11 || dest === 0x15 || dest === 0x16 ? 1200 : dest === 0x14 ? 12 : dest >= 0x17 ? 1 : 99);
    let checked = 0;
    for (const mu of multis) for (const f of MULTI_PARAMS) {
      if (f.len) { // names: every character within the range
        if (field(mu.data, f).some((b) => b < f.min || b > f.max)) throw new Error(`${mu.name}: ${f.name} has a byte outside 20-7F`);
        checked++;
        continue;
      }
      const v = field(mu.data, f);
      if (/value$/.test(f.name) && Math.abs(v) > taMax(mu.data[f.off - 2])) throw new Error(`${mu.name}: ${f.group} / ${f.name} = ${v} outside the range of destination ${mu.data[f.off - 2]}`);
      if (ok(f, v)) checked++;
      else if (exempt(f)) outside.add(mu.name);
      else throw new Error(`${mu.name}: ${f.group} / ${f.name} = ${v} outside ${f.min}..${f.max}`);
    }
    if (outside.size) console.log(`Velocity zone bottom outside 1..127 (not asserted) in ${outside.size} multis: ${[...outside].join(', ')}`);
    const covered = mask.filter((m) => m).length;
    console.log(`params-multi self-check passed: ${MULTI_PARAMS.length} fields, ${covered}/${SIZE} bytes covered, ` +
      `${checked} values range-checked over ${multis.length} multis`);
  }
}
