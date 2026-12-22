// Korg X50 / microX Combination parameters: field specs for codec.js field() over one 544-byte Combi.
// Source: Korg MIDI Implementation, TABLE 2 (Combination parameters) and TABLE 5 (Combination Play mode).
// off = byte No. (decimal), id = [parameter ID, sub ID] for Parameter Change, bits = [lo, hi] with bit 0 = LSB.
// For signed fields min/max are the decoded (two's complement) values field() returns.
// Runs in the browser (globals) and in node (`node params-combi.js` runs the self-check).
'use strict';

const COMBI_PARAMS = (() => {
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
  add('Insert Effect', [
    [16, 'IFX parameters', [0x0d, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [32, 'IFX type', [0x0c, 0x00], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [33, 'IFX control channel', [0x0c, 0x06], 0, 17, CH_ALL, { bits: [0, 5] }],
    [33, 'IFX on/off', [0x0c, 0x01], 0, 1, OFFON, { bits: [6, 6] }],
    [36, 'IFX pan', [0x0c, 0x02], 0, 127, 'L001-R127'],
    [37, 'IFX bus select', [0x0c, 0x03], 0, 7, { 0: 'L/R', 1: '1', 2: '2', 5: '1/2', 7: 'Off' }],
    [38, 'IFX send 1', [0x0c, 0x04], 0, 127],
    [39, 'IFX send 2', [0x0c, 0x05], 0, 127],
  ]);
  add('Master Effect', [
    [40, 'MFX1 parameters', [0x0f, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [56, 'MFX1 type', [0x0e, 0x00], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [57, 'MFX1 control channel', [0x0e, 0x0a], 0, 16, CH, { bits: [0, 5] }],
    [57, 'MFX1 on/off', [0x0e, 0x02], 0, 1, OFFON, { bits: [6, 6] }],
    [60, 'MFX2 parameters', [0x10, 0x00], 0, 255, 'see MIDIFX.TXT', { len: 16 }],
    [76, 'MFX2 type', [0x0e, 0x01], 0, 89, '0 = No Effect .. 89 = Reverb-Gate'],
    [77, 'MFX2 control channel', [0x0e, 0x0b], 0, 16, CH, { bits: [0, 5] }],
    [77, 'MFX2 on/off', [0x0e, 0x03], 0, 1, OFFON, { bits: [6, 6] }],
    [79, 'Arp length control', [0x09, 0x06], -64, 63, null, { signed: true }],
    [80, 'MFX1 return', [0x0e, 0x04], 0, 127],
    [81, 'MFX2 return', [0x0e, 0x05], 0, 127],
    [82, 'MFX chain signal', [0x0e, 0x08], 0, 2, { 0: 'LR Mix', 1: 'L Only', 2: 'R Only' }, { bits: [0, 1] }],
    [82, 'MFX chain direction', [0x0e, 0x07], 0, 1, { 0: 'MFX1>MFX2', 1: 'MFX2>MFX1' }, { bits: [2, 2] }],
    [82, 'MFX chain on/off', [0x0e, 0x06], 0, 1, OFFON, { bits: [3, 3] }],
    [82, 'Octave up/down', [0x00, 0x10], -3, 3, 'microX only', { bits: [4, 7], signed: true }],
    [83, 'MFX chain level', [0x0e, 0x09], 0, 127],
    [84, 'Master EQ low gain', [0x11, 0x00], -36, 36, 'x0.5 dB', { signed: true }],
    [85, 'Master EQ mid gain', [0x11, 0x01], -36, 36, 'x0.5 dB', { signed: true }],
    [86, 'Master EQ high gain', [0x11, 0x02], -36, 36, 'x0.5 dB', { signed: true }],
    [87, 'Master EQ low Fc', [0x11, 0x03], 0, 49, '0 = 20 Hz .. 49 = 1.00 kHz'],
    [88, 'Master EQ mid Fc', [0x11, 0x04], 0, 97, '0 = 300 Hz .. 97 = 10.00 kHz'],
    [89, 'Master EQ high Fc', [0x11, 0x05], 0, 195, '0 = 500 Hz .. 195 = 20.00 kHz'],
    [90, 'Master EQ mid Q', [0x11, 0x06], 0, 95, '0.5 + 0.1 x value'],
    [91, 'Master EQ low dmod', [0x11, 0x07], 0, 31, 'Off..Tempo, see MIDIFX.TXT *1'],
    [92, 'Master EQ high dmod', [0x11, 0x08], 0, 31, 'Off..Tempo, see MIDIFX.TXT *1'],
    [93, 'Master EQ control channel', [0x0e, 0x0c], 0, 16, CH],
    [94, 'Arp gate control', [0x09, 0x04], -64, 63, null, { signed: true }],
    [95, 'Arp velocity control', [0x09, 0x05], -64, 63, null, { signed: true }],
  ]);
  add('Arpeggiator', [
    [96, 'Tempo', [0x09, 0x00], 40, 240, 'BPM'],
    [97, 'Arp switch', [0x09, 0x01], 0, 1, OFFON, { bits: [0, 0] }],
    [97, 'Arp A run', [0x09, 0x02], 0, 1, OFFON, { bits: [1, 1] }],
    [97, 'Arp B run', [0x09, 0x03], 0, 1, OFFON, { bits: [2, 2] }],
  ]);
  for (const [ab, base, pid] of [['A', 98, 0x0a], ['B', 108, 0x0b]]) add('Arpeggiator ' + ab, [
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
    [118, 'Category', null, 0, 15, 'name from Global COMBI CATEGORY NAME (Global byte 584 + 16 x value)', { bits: [0, 3] }],
    [119, 'Scale type', [0x00, 0x01], 0, 26, SCALE],
    [120, 'Scale key', [0x00, 0x02], 0, 11, 'C..B'],
    [121, 'Random intensity', [0x00, 0x03], 0, 7],
    [122, 'SW1 assign', [0x00, 0x04], 0, 12, SW, { bits: [0, 5] }],
    [122, 'SW1 mode', [0x00, 0x08], 0, 1, { 0: 'Toggle', 1: 'Momentary' }, { bits: [6, 6] }],
    [122, 'SW1 on/off', [0x00, 0x06], 0, 1, OFFON, { bits: [7, 7] }],
    [123, 'SW2 assign', [0x00, 0x05], 0, 12, SW, { bits: [0, 5] }],
    [123, 'SW2 mode', [0x00, 0x09], 0, 1, { 0: 'Toggle', 1: 'Momentary' }, { bits: [6, 6] }],
    [123, 'SW2 on/off', [0x00, 0x07], 0, 1, OFFON, { bits: [7, 7] }],
    [124, 'Knob 1 assign', [0x00, 0x0a], 0, 124, KNOB, { bits: [0, 6] }],
    [124, 'Realtime controls', [0x00, 0x0e], 0, 1, 'low bit: 0 = A, 1 = B (with MSB: 2 = C)', { bits: [7, 7] }],
    [125, 'Knob 2 assign', [0x00, 0x0b], 0, 124, KNOB, { bits: [0, 6] }],
    [125, 'Realtime controls MSB', [0x00, 0x0f], 0, 1, 'high bit: 0 = A or B, 1 = C', { bits: [7, 7] }],
    [126, 'Knob 3 assign', [0x00, 0x0c], 0, 124, KNOB],
    [127, 'Knob 4 assign', [0x00, 0x0d], 0, 124, KNOB],
  ]);
  for (let t = 1; t <= 8; t++) {
    const o = 128 + 28 * (t - 1), id = (s) => [t, s], timbre = { timbre: t }, x = (e) => Object.assign({}, timbre, e);
    add('Timbre ' + t, [
      [o, 'Program', id(0x00), 0, 127, null, timbre],
      [o + 1, 'Bank', id(0x00), 0, 6, { 0: 'A', 1: 'B', 2: 'C', 3: 'D' }, timbre],
      [o + 2, 'MIDI channel', id(0x04), 0, 16, CH, x({ bits: [0, 4] })],
      [o + 2, 'Status', id(0x03), 0, 3, { 0: 'INT', 1: 'Off', 2: 'EXT', 3: 'EX2' }, x({ bits: [5, 7] })],
      [o + 3, 'Bank select MSB', id(0x05), 0, 127, 'EX2 only', timbre],
      [o + 4, 'Bank select LSB', id(0x06), 0, 127, 'EX2 only', timbre],
      [o + 5, 'Volume', id(0x02), 0, 127, null, timbre],
      [o + 6, 'Bend range', id(0x0c), -25, 24, { '-25': 'PROG' }, x({ signed: true })],
      [o + 7, 'Transpose', id(0x0a), -24, 24, null, x({ signed: true })],
      [o + 8, 'Detune', id(0x0b), -1200, 1200, 'cents', x({ bytes: 2, signed: true })],
      [o + 10, 'Delay', id(0x0d), 0, 97, 'see Korg table **1-5 (0-25 x2 ms ..), 97 = KeyOff', timbre],
      [o + 11, 'Pan', id(0x01), 0, 127, { 0: 'RND', 64: 'C064' }, timbre],
      [o + 12, 'Send 1', id(0x29), 0, 127, null, timbre],
      [o + 13, 'Send 2', id(0x2a), 0, 127, null, timbre],
      [o + 15, 'Drum kit IFX patch', id(0x2b), 0, 5, { 0: 'IFX', 5: 'L/R' }, x({ bits: [0, 2] })],
      [o + 16, 'Bus select', id(0x28), 0, 13, { 0: 'DKit', 1: 'L/R', 2: 'IFX', 7: '1', 8: '2', 11: '1/2', 13: 'Off' }, timbre],
      ...['Program change', 'Aftertouch', 'Damper', 'Portamento', 'JS X as AMS', 'JS +Y', 'JS -Y', 'Ribbon']
        .map((n, b) => [o + 17, n + ' filter', id(0x0f + b), 0, 1, DISENA, x({ bits: [b, b] })]),
      ...['Knob 1', 'Knob 2', 'Knob 3', 'Knob 4', 'SW 1', 'SW 2', 'Foot pedal/SW', 'Other control']
        .map((n, b) => [o + 18, n + ' filter', id(0x17 + b), 0, 1, DISENA, x({ bits: [b, b] })]),
      [o + 19, 'Force OSC mode', id(0x07), 0, 3, { 0: 'Program', 1: 'Poly', 2: 'Mono', 3: 'Mono Legato' }, x({ bits: [0, 1] })],
      [o + 19, 'OSC select', id(0x08), 0, 2, { 0: 'Both', 1: 'OSC1', 2: 'OSC2' }, x({ bits: [2, 3] })],
      [o + 19, 'Arp assign', id(0x27), 0, 2, { 0: 'Off', 1: 'A', 2: 'B' }, x({ bits: [4, 5] })],
      [o + 19, "Use program's scale", id(0x0e), 0, 1, DISENA, x({ bits: [6, 6] })],
      [o + 20, 'Portamento', id(0x09), -1, 127, { '-1': 'PRG', 0: 'Off' }, x({ signed: true })],
      [o + 21, 'Key zone top', id(0x1f), 0, 127, KEY, timbre],
      [o + 22, 'Key zone bottom', id(0x22), 0, 127, KEY, timbre],
      [o + 23, 'Key zone top slope', id(0x20), 0, 15, SLOPE, x({ bits: [0, 3] })],
      [o + 23, 'Key zone bottom slope', id(0x21), 0, 15, SLOPE, x({ bits: [4, 7] })],
      [o + 24, 'Velocity zone top', id(0x23), 1, 127, null, timbre],
      [o + 25, 'Velocity zone bottom', id(0x26), 1, 127, null, timbre],
      [o + 26, 'Velocity zone top slope', id(0x24), 0, 15, 'x8', x({ bits: [0, 3] })],
      [o + 26, 'Velocity zone bottom slope', id(0x25), 0, 15, 'x8', x({ bits: [4, 7] })],
    ]);
  }
  for (let t = 1; t <= 8; t++) for (let k = 0; k < 6; k++) {
    const o = 352 + 24 * (t - 1) + 4 * k, nn = 0x11 + t;
    add('Timbre ' + t + ' tone adjust', [
      [o, 'Tone adjust ' + (k + 1) + ' destination', [nn, 2 * k], 0, 24, TA_DEST, { timbre: t }],
      // range depends on destination: +-99 (0-F, 12-13), +-199 (10), +-1200 (11, 15-16), +-12 (14), -1/0/1 = Off/PRG/On (17-18)
      [o + 2, 'Tone adjust ' + (k + 1) + ' value', [nn, 2 * k + 1], -1200, 1200, 'range depends on destination', { timbre: t, bytes: 2, signed: true }],
    ]);
  }
  return P;
})();

// TABLE 5: Parameter Change IDs in Combination Play mode. Where the value is stored 1:1 in the Combi, off/bits say where.
// ponytail: Bank/Program (n,00) is bank x 128 + program, which field() cannot express; read Program/Bank from COMBI_PARAMS.
const COMBI_PLAY_PARAMS = (() => {
  const OFFON = { 0: 'Off', 1: 'On' }, P = [];
  for (let t = 1; t <= 8; t++) {
    const o = 128 + 28 * (t - 1), g = 'Timbre ' + t;
    P.push({ name: 'Bank/Program', group: g, timbre: t, id: [t - 1, 0x00], min: 0, max: 0x2ff, values: 'bank x 128 + program, A000..g(d)128' },
      { name: 'Pan', group: g, timbre: t, id: [t - 1, 0x01], off: o + 11, min: 0, max: 127, values: { 0: 'RND', 64: 'C064' } },
      { name: 'Volume', group: g, timbre: t, id: [t - 1, 0x02], off: o + 5, min: 0, max: 127 },
      { name: 'Status', group: g, timbre: t, id: [t - 1, 0x03], off: o + 2, bits: [5, 7], min: 0, max: 3, values: { 0: 'INT', 1: 'Off', 2: 'EXT', 3: 'EX2' } });
  }
  P.push({ name: 'Tempo', group: 'Arpeggio', id: [0x08, 0x00], off: 96, min: 40, max: 240 },
    { name: 'Arp switch', group: 'Arpeggio', id: [0x08, 0x01], off: 97, bits: [0, 0], min: 0, max: 1, values: OFFON },
    { name: 'Arp A run', group: 'Arpeggio', id: [0x08, 0x02], off: 97, bits: [1, 1], min: 0, max: 1, values: OFFON },
    { name: 'Arp B run', group: 'Arpeggio', id: [0x08, 0x03], off: 97, bits: [2, 2], min: 0, max: 1, values: OFFON },
    { name: 'Gate knob', group: 'Arpeggio', id: [0x08, 0x04], off: 94, signed: true, min: -64, max: 63 },
    { name: 'Velocity knob', group: 'Arpeggio', id: [0x08, 0x05], off: 95, signed: true, min: -64, max: 63 },
    { name: 'Length knob', group: 'Arpeggio', id: [0x08, 0x06], off: 79, signed: true, min: -64, max: 63 });
  for (const [ab, base, pid] of [['A', 98, 0x09], ['B', 108, 0x0a]]) {
    const g = 'Arpeggiator ' + ab;
    P.push({ name: 'Pattern', group: g, id: [pid, 0x00], off: base, min: 0, max: 220, values: '0-4 = P000-P004, 5-220 = U000-U215' },
      { name: 'Resolution', group: g, id: [pid, 0x01], off: base + 1, bits: [2, 4], min: 0, max: 5, values: { 0: '16T', 1: '16', 2: '8T', 3: '8', 4: '4T', 5: '4' } },
      { name: 'Octave', group: g, id: [pid, 0x02], off: base + 1, bits: [0, 1], min: 0, max: 3, values: { 0: '1', 1: '2', 2: '3', 3: '4' } },
      ...['Sort', 'Latch', 'Key sync', 'Keyboard'].map((name, b) => ({ name, group: g, id: [pid, 0x06 + b], off: base + 5, bits: [b, b], min: 0, max: 1, values: OFFON })));
  }
  P.push({ name: 'SW1 on/off', group: 'Switch', id: [0x0b, 0x00], off: 122, bits: [7, 7], min: 0, max: 1, values: OFFON },
    { name: 'SW2 on/off', group: 'Switch', id: [0x0b, 0x01], off: 123, bits: [7, 7], min: 0, max: 1, values: OFFON },
    { name: 'Realtime controls', group: 'Switch', id: [0x0b, 0x02], off: 124, bits: [7, 7], min: 0, max: 1, values: { 0: 'A', 1: 'B' } },
    { name: 'Realtime controls MSB', group: 'Switch', id: [0x0b, 0x03], off: 125, bits: [7, 7], min: 0, max: 1, values: { 0: 'A or B', 1: 'C' } },
    { name: 'Octave up/down', group: 'Switch', id: [0x0b, 0x04], off: 82, bits: [4, 7], signed: true, min: -3, max: 3, values: 'microX only' });
  return P;
})();

if (typeof module !== 'undefined') {
  module.exports = { COMBI_PARAMS, COMBI_PLAY_PARAMS };
  if (require.main === module) {
    const fs = require('fs'), path = require('path'), { items, field, decode7 } = require('./codec.js');
    const dumps = require('../scripts/local-dumps.js'), backup = (f) => fs.readFileSync(path.join(dumps, f));
    const SIZE = 544, combis = !dumps ? [] : ['A', 'B', 'C'].flatMap((b) => items(backup('combi' + b + '.syx')));
    if (dumps && combis.length !== 384) throw new Error('expected 384 combis, got ' + combis.length);
    // ponytail: TABLE 5 says patterns 0-220 (U000-U215); real combis use up to 251 (TABLE 2 allows 0-255), so its Pattern is not range-checked.
    const skip = (f) => f.len || (COMBI_PLAY_PARAMS.includes(f) && f.name === 'Pattern');
    const ok = (f, v) => (v >= f.min && v <= f.max) || (typeof f.values === 'object' && v in f.values);
    const mask = new Array(SIZE).fill(0);
    for (const f of COMBI_PARAMS) {
      const n = f.len || f.bytes || 1;
      if (f.off < 0 || f.off + n > SIZE) throw new Error('outside the item: ' + f.name);
      for (let i = 0; i < n; i++) {
        const m = f.bits && n === 1 ? ((1 << (f.bits[1] + 1)) - 1) & ~((1 << f.bits[0]) - 1) : 0xff;
        if (mask[f.off + i] & m) throw new Error('overlap at byte ' + (f.off + i) + ': ' + f.group + ' / ' + f.name);
        mask[f.off + i] |= m;
      }
    }
    // Tone adjust value range per destination (TABLE 2 **2-4).
    const taMax = (dest) => (dest === 0x10 ? 199 : dest === 0x11 || dest === 0x15 || dest === 0x16 ? 1200 : dest === 0x14 ? 12 : dest >= 0x17 ? 1 : 99);
    let checked = 0;
    for (const c of combis) for (const f of [...COMBI_PARAMS, ...COMBI_PLAY_PARAMS]) {
      if (f.off === undefined) continue;
      if (f.len === 16 && f.min === 0x20) { // names: every character within the range
        if (field(c.data, f).some((b) => b < f.min || b > f.max)) throw new Error(`${c.name}: ${f.name} has a byte outside 20-7F`);
        checked++;
      }
      if (skip(f)) continue;
      const v = field(c.data, f);
      if (!ok(f, v)) throw new Error(`${c.name}: ${f.group} / ${f.name} = ${v} outside ${f.min}..${f.max}`);
      if (/value$/.test(f.name) && Math.abs(v) > taMax(c.data[f.off - 2])) throw new Error(`${c.name}: ${f.group} / ${f.name} = ${v} outside the range of destination ${c.data[f.off - 2]}`);
      checked++;
    }
    if (dumps) {
    // Ground truth: Combi A000 "StereophonicKeys" as shown by the original editor.
    const a = combis[0].data, get = (name, timbre, group) => {
      const f = COMBI_PARAMS.find((p) => p.name === name && p.timbre === timbre && (!group || p.group === group));
      return field(a, f);
    };
    const eq = (got, want, what) => { if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error(`${what}: ${JSON.stringify(got)} != ${JSON.stringify(want)}`); };
    const T = [1, 2, 3, 4, 5, 6, 7, 8], prog = (t) => 'ABC'[get('Bank', t)] + ':' + String(get('Program', t)).padStart(3, '0');
    eq(combis[0].name, 'StereophonicKeys', 'name');
    eq(T.map(prog), ['A:001', 'C:003', 'C:100', 'A:020', 'B:000', 'B:001', 'A:000', 'A:000'], 'timbre programs');
    eq(T.map((t) => get('Volume', t)), [127, 100, 84, 101, 127, 127, 127, 127], 'timbre volumes');
    eq(T.map((t) => get('Pan', t)), [64, 64, 0, 64, 64, 64, 64, 64], 'timbre pans (0 = RND)');
    eq(get('Tempo'), 98, 'tempo');
    // ponytail: the editor screen showed the arpeggiator switch On, but byte 97 of A000 is 0x00 in every capture
    // (combiA.syx, all.syx). Over the 384 combis bits 1/2 (Run A/B) correlate with the timbres'
    // arp assign, and all 20 combis without an arp timbre store 0; A000, A005-A007, A051 and B046 store 0 although
    // timbres use an arpeggiator. Asserting the stored value (Off); the screen's On is unexplained.
    eq(get('Arp switch'), 0, 'arpeggiator switch (stored)');
    for (const [ab, pat, res] of [['A', 237, '8'], ['B', 161, '16']]) {
      const g = 'Arpeggiator ' + ab, rf = COMBI_PARAMS.find((p) => p.group === g && p.name === 'Resolution');
      eq(get('Pattern', undefined, g) - 5, pat, 'arp ' + ab + ' pattern U' + pat + ' (stored = U number + 5)');
      eq(rf.values[field(a, rf)], res, 'arp ' + ab + ' resolution');
      eq(get('Octave', undefined, g) + 1, 1, 'arp ' + ab + ' octave');
      eq([get('Sort', undefined, g), get('Latch', undefined, g)], [1, 1], 'arp ' + ab + ' sort/latch');
    }
    const g = backup('global.syx'), gd = decode7(g.slice(6, g.length - 1)), cat = get('Category');
    eq(String.fromCharCode(...gd.slice(584 + 16 * cat, 600 + 16 * cat)).trimEnd(), 'Keyboard', 'category');
    } else console.log('checks on real sounds skipped: no local dumps (see CONTRIBUTING.md)');
    const covered = mask.filter((m) => m).length;
    console.log(`params-combi self-check passed: ${COMBI_PARAMS.length} combi fields + ${COMBI_PLAY_PARAMS.length} play-mode fields, ` +
      `${covered}/${SIZE} bytes covered, ${checked} values range-checked over ${combis.length} combis`);
  }
}
