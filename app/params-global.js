// Korg X50 field specs for the Global (850 B), Drum Kit (4112 B), Arpeggio Pattern (320 B) and
// Ext.Control (40 B) items, plus the Global-mode arpeggiator parameter changes. Read with codec.js field().
// Source: Korg X50/microX MIDI Implementation, Tables 4, 7, 8, 9, 10. `off` = the "No." column (decimal),
// `id` = PARA No. (hex in the document). Signed fields carry signed min/max (what field() returns).
// Runs in the browser (globals) and in node (`node params-global.js` runs the self-check).
'use strict';

// One scope so only the five arrays become browser globals (sibling scripts share the global lexical scope).
const [GLOBAL_PARAMS, GLOBAL_ARP_PARAMS, DRUMKIT_PARAMS, ARP_PATTERN_PARAMS, EXT_CONTROL_PARAMS] = (() => {
const ON = { 0: 'Off', 1: 'On' };
const CENTS = { min: -99, max: 99, signed: true };
const PM64 = { min: -64, max: 63, signed: true };

// Table 4. No PARA No. column, so no ids. The two category tables: 328 = Program, 584 = Combination.
const GLOBAL_PARAMS = (() => {
  const g = 'Global', c = 'Controllers';
  const p = [
    { off: 0, name: 'Master Tune', group: g, min: -50, max: 50, signed: true, values: 'cent' },
    { off: 1, name: 'Key Transpose', group: g, min: -12, max: 12, signed: true },
    { off: 2, name: 'Velocity Curve', group: g, min: 0, max: 7, values: 'shown 1~8' },
    { off: 4, bits: [0, 0], name: 'Foot SW Polarity', group: c, min: 0, max: 1, values: { 0: '-', 1: '+' } },
    { off: 4, bits: [1, 1], name: 'Damper Polarity', group: c, min: 0, max: 1, values: { 0: '-', 1: '+' } },
    { off: 4, bits: [2, 2], name: 'Convert Position', group: g, min: 0, max: 1, values: { 0: 'PreMIDI', 1: 'PostMIDI' } },
    { off: 4, bits: [3, 3], name: 'Prog Auto Arp', group: g, min: 0, max: 1, values: ON },
    { off: 4, bits: [4, 4], name: 'Combi Auto Arp', group: g, min: 0, max: 1, values: ON },
    { off: 4, bits: [5, 5], name: 'Octave Keys', group: g, min: 0, max: 1, values: ON },
    { off: 4, bits: [6, 7], name: 'Multi Mode', group: g, min: 0, max: 1, values: { 0: 'for Ext-Seq', 1: 'for Master' } },
    { off: 5, name: 'Foot SW Assign', group: c, min: 0, max: 0x11, values: {
      0: 'Off', 1: 'Foot SW CC#82', 2: 'Portamento SW CC#65', 3: 'Sostenuto CC#66', 4: 'Soft CC#67', 5: 'Arpeggio SW',
      6: 'Program Up', 7: 'Program Down', 8: 'JS+Y/Mod.Wheel CC#01', 9: 'JS-Y CC#02', 10: 'Aftertouch',
      11: 'Knob 1', 12: 'Knob 2', 13: 'Knob 3', 14: 'Knob 4', 15: 'SW 1', 16: 'SW 2', 17: 'Tap Tempo' } },
    { off: 6, name: 'Foot Pedal Assign', group: c, min: 0, max: 0x12, values: {
      0: 'Off', 1: 'Master Volume', 2: 'Foot Pedal CC#04', 3: 'Portamento Time CC#05', 4: 'Volume CC#07',
      5: 'Post IFX Pan CC#08', 6: 'Pan CC#10', 7: 'Expression CC#11', 8: 'FX Control 1 CC#12', 9: 'FX Control 2 CC#13',
      10: 'MFX Send 1 CC#93', 11: 'MFX Send 2 CC#91', 12: 'JS+Y/Mod.Wheel CC#01', 13: 'JS-Y CC#02', 14: 'Aftertouch',
      15: 'Knob 1', 16: 'Knob 2', 17: 'Knob 3', 18: 'Knob 4' } },
  ];
  // ponytail: "12*16 Bytes" does not say which dimension is outer; read as 16 scales of 12 notes (C..B). Unverified (all 0 here).
  for (let scale = 0; scale < 16; scale++)
    for (let note = 0; note < 12; note++)
      p.push({ off: 8 + scale * 12 + note, name: 'User Octave Scale', group: 'User Scale', scale, note, ...CENTS });
  for (let key = 0; key < 128; key++) p.push({ off: 200 + key, name: 'User All-Notes Scale', group: 'User Scale', key, ...CENTS });
  for (let slot = 0; slot < 16; slot++) {
    p.push({ off: 328 + slot * 16, len: 16, name: 'Program Category Name', group: 'Category', slot, min: 0x20, max: 0x7f });
    p.push({ off: 584 + slot * 16, len: 16, name: 'Combi Category Name', group: 'Category', slot, min: 0x20, max: 0x7f });
  }
  return p;
})();

// Table 9: parameter-change only (id = [0x7C, sub]); not part of any dump, so no `off`. 7C,0A~0D are reserved.
const GLOBAL_ARP_PARAMS = [
  { id: [0x7c, 0x00], name: 'Pattern No.', group: 'Arpeggiator', min: 0, max: 0xff, values: '0~4 Preset-0~4, 5~255 U000~U250' },
  { id: [0x7c, 0x01], name: 'Resolution', group: 'Arpeggiator', min: 0, max: 5, values: { 0: '16T', 1: '16', 2: '8T', 3: '8', 4: '4T', 5: '4' } },
  { id: [0x7c, 0x02], name: 'Octave', group: 'Arpeggiator', min: 0, max: 3, values: 'shown 1~4' },
  { id: [0x7c, 0x06], name: 'Sort', group: 'Arpeggiator', min: 0, max: 1, values: ON },
  { id: [0x7c, 0x07], name: 'Latch', group: 'Arpeggiator', min: 0, max: 1, values: ON },
  { id: [0x7c, 0x08], name: 'Key Sync', group: 'Arpeggiator', min: 0, max: 1, values: ON },
  { id: [0x7c, 0x09], name: 'Keyboard', group: 'Arpeggiator', min: 0, max: 1, values: ON },
  { id: [0x7c, 0x0e], name: 'Realtime Controls A/B', group: 'Controls', min: 0, max: 1, values: { 0: 'A', 1: 'B' } },
  { id: [0x7c, 0x0f], name: 'Realtime Controls C', group: 'Controls', min: 0, max: 1, values: { 0: 'A or B', 1: 'C' } },
  { id: [0x7c, 0x10], name: 'Arp Gate', group: 'Arpeggiator', ...PM64 },
  { id: [0x7c, 0x11], name: 'Arp Velocity', group: 'Arpeggiator', ...PM64 },
  { id: [0x7c, 0x12], name: 'Arp Length', group: 'Arpeggiator', ...PM64 },
  { id: [0x7c, 0x13], name: 'Tempo', group: 'Arpeggiator', min: 40, max: 240, values: 'BPM' },
  { id: [0x7c, 0x14], name: 'Arp On/Off', group: 'Arpeggiator', min: 0, max: 1, values: ON },
];

// Table 7: name, then 128 keys (C-1..G9) of 32 bytes from offset 16. id = PARA No. used with the key index.
const DRUMKIT_PARAMS = (() => {
  const p = [{ off: 0, len: 16, name: 'Name', group: 'Kit', min: 0x20, max: 0x7f }];
  const layer = [ // [rel. offset, name, Higher id, Lower id, extra]
    [1, 'Start Offset', 0x02, 0x0d, { bits: [0, 0], min: 0, max: 1, values: ON }],
    [1, 'Reverse', 0x03, 0x0e, { bits: [1, 1], min: 0, max: 1, values: ON }],
    [2, 'Drumsample', 0x01, 0x0c, { bytes: 2, min: 0, max: 0x205, values: 'X50 0~517 (microX 0~928)' }],
    [4, 'Level', 0x04, 0x0f, CENTS],
    [5, 'Transpose', 0x05, 0x10, PM64],
    [6, 'Tune', 0x06, 0x11, CENTS],
    [7, 'Attack', 0x07, 0x12, PM64],
    [8, 'Decay', 0x08, 0x13, PM64],
    [9, 'Cutoff', 0x09, 0x14, PM64],
    [10, 'Resonance', 0x0a, 0x15, PM64],
  ];
  for (let key = 0; key < 128; key++) {
    const b = 16 + key * 32;
    for (const [i, side] of [[0, 'Higher'], [12, 'Lower']])
      for (const [rel, name, hi, lo, x] of layer)
        p.push({ off: b + i + rel, name: side + ' ' + name, group: side, key, id: i ? lo : hi, ...x });
    p.push(
      { off: b + 24, name: 'Pan', group: 'Key', key, id: 0x16, min: 0, max: 127, values: { 0: 'RND', 64: 'C064' } },
      { off: b + 25, name: 'Bus Select', group: 'Key', key, id: 0x17, min: 0, max: 0x0c, values: { 0: 'L/R', 1: 'IFX', 6: '1', 7: '2', 10: '1/2', 12: 'Off' } },
      { off: b + 26, name: 'Send 1', group: 'Key', key, id: 0x18, min: 0, max: 127 },
      { off: b + 27, name: 'Send 2', group: 'Key', key, id: 0x19, min: 0, max: 127 },
      { off: b + 28, name: 'Exclusive Group', group: 'Key', key, id: 0x1a, min: 0, max: 127, values: { 0: 'Off' } },
      { off: b + 29, bits: [0, 0], name: 'Voice Assign', group: 'Key', key, id: 0x1b, min: 0, max: 1, values: ON },
      { off: b + 29, bits: [1, 1], name: 'Single Trigger', group: 'Key', key, id: 0x1c, min: 0, max: 1, values: ON },
      { off: b + 29, bits: [2, 2], name: 'Receive Note On', group: 'Key', key, id: 0x1d, min: 0, max: 1, values: { 0: 'Dis', 1: 'Ena' } },
      { off: b + 29, bits: [3, 3], name: 'Receive Note Off', group: 'Key', key, id: 0x1e, min: 0, max: 1, values: { 0: 'Dis', 1: 'Ena' } },
      { off: b + 30, name: 'Vel Sample SW', group: 'Key', key, id: 0x1f, min: 1, max: 127 },
    );
  }
  return p;
})();

// Table 8: name, header, 12 tone notes, 48 steps of 6 bytes from offset 32. Step/tone go in the message, not the id.
const ARP_PATTERN_PARAMS = (() => {
  const p = [
    { off: 0, len: 16, name: 'Name', group: 'Pattern', min: 0x20, max: 0x7f },
    { off: 16, bits: [0, 1], name: 'Octave Motion', group: 'Pattern', id: 0x01, min: 0, max: 3, values: { 0: 'Up', 1: 'Down', 2: 'Both', 3: 'Parallel' } },
    { off: 16, bits: [2, 3], name: 'Type', group: 'Pattern', id: 0x00, min: 0, max: 3, values: { 0: 'As Played', 1: 'As Played (Fill)', 2: 'Running Up', 3: 'Up&Down' } },
    { off: 16, bits: [4, 4], name: 'Tone Mode', group: 'Pattern', id: 0x03, min: 0, max: 1, values: { 0: 'Normal', 1: 'Fixed Note' } },
    { off: 16, bits: [5, 5], name: 'Fixed Note Mode', group: 'Pattern', id: 0x04, min: 0, max: 1, values: { 0: 'As Played', 1: 'All Tones' } },
    { off: 17, name: 'Length', group: 'Pattern', id: 0x02, min: 1, max: 48 },
  ];
  for (let tone = 0; tone < 12; tone++) p.push({ off: 20 + tone, name: 'Tone Note', group: 'Tone', tone, id: 0x05, min: 0, max: 127, values: 'C-1~G9' });
  for (let step = 0; step < 48; step++) {
    const b = 32 + step * 6;
    p.push(
      { off: b, name: 'Pitch Offset', group: 'Step', step, id: 0x06, min: -48, max: 48, signed: true },
      { off: b + 1, name: 'Gate', group: 'Step', step, id: 0x07, min: 0, max: 0x65, values: { 0: 'Off', 0x65: 'Legato' } },
      { off: b + 2, name: 'Velocity', group: 'Step', step, id: 0x08, min: 1, max: 127, values: { 0x80: 'Key' } },
      { off: b + 3, name: 'Flam', group: 'Step', step, id: 0x09, ...CENTS },
    );
    // ponytail: ids 0A~15 span bytes 36~37 without a per-tone mapping; read as 0x0A + tone (could also be storage order).
    for (let tone = 0; tone < 12; tone++)
      p.push({ off: b + (tone < 8 ? 5 : 4), bits: [tone & 7, tone & 7], name: 'Tone Enable', group: 'Step', step, tone, id: 0x0a + tone, min: 0, max: 1, values: { 0: 'Dis', 1: 'Ena' } });
  }
  return p;
})();

// Table 10: name, then 12 knob slots (1-A..4-C) of [MIDI channel, CC#].
const EXT_CONTROL_PARAMS = (() => {
  const p = [{ off: 0, len: 16, name: 'Name', group: 'Setup', min: 0x20, max: 0x7f }];
  for (let slot = 0; slot < 12; slot++) {
    const knob = 'Knob ' + ((slot % 4) + 1) + '-' + 'ABC'[slot >> 2];
    p.push(
      { off: 16 + slot * 2, name: knob + ' MIDI Channel', group: 'Knobs', slot, id: slot, min: 0, max: 0x10, values: { 0x10: 'Global Channel' } },
      { off: 17 + slot * 2, name: knob + ' CC#', group: 'Knobs', slot, id: 0x0c + slot, min: 0, max: 119, values: { 0xff: 'Off' } },
    );
  }
  return p;
})();

return [GLOBAL_PARAMS, GLOBAL_ARP_PARAMS, DRUMKIT_PARAMS, ARP_PATTERN_PARAMS, EXT_CONTROL_PARAMS];
})();

if (typeof module !== 'undefined') {
  module.exports = { GLOBAL_PARAMS, GLOBAL_ARP_PARAMS, DRUMKIT_PARAMS, ARP_PATTERN_PARAMS, EXT_CONTROL_PARAMS };
  if (require.main === module) {
    const fs = require('fs'), path = require('path'), { field, decode7, items } = require('./codec.js');
    const dumps = require('../scripts/local-dumps.js'), read = (f) => new Uint8Array(fs.readFileSync(path.join(dumps, f)));
    const real = (f) => (dumps ? items(read(f)).map((i) => i.data) : []);
    const assert = (ok, m) => { if (!ok) throw new Error(m); };
    const text = (d, f) => String.fromCharCode(...field(d, f)).trimEnd();
    const range = (r) => Array.from({ length: r[1] - r[0] + 1 }, (_, i) => r[0] + i);
    const sets = [ // [label, specs, size, items, reserved offsets]
      ['Global', GLOBAL_PARAMS, 850, dumps ? [decode7(read('global.syx').slice(6, -1))] : [], [3, 7, ...range([840, 849])]],
      ['Drum Kit', DRUMKIT_PARAMS, 4112, real('drumAll.syx'),
        range([0, 127]).flatMap((k) => [16, 27, 28, 39, 47].map((r) => k * 32 + r))],
      ['Arpeggio Pattern', ARP_PATTERN_PARAMS, 320, real('arpAll.syx'), [18, 19]],
      ['Ext.Control', EXT_CONTROL_PARAMS, 40, real('extctl.syx'), []],
    ];
    for (const [label, specs, size, data, reserved] of sets) {
      const used = new Uint8Array(size); // bit mask per byte
      for (const f of specs) {
        const n = f.len || f.bytes || 1;
        assert(f.off >= 0 && f.off + n <= size, `${label} ${f.name} @${f.off} outside item`);
        const mask = f.bits ? ((1 << (f.bits[1] + 1)) - 1) & ~((1 << f.bits[0]) - 1) : 0xff;
        for (let o = f.off; o < f.off + n; o++) { assert(!(used[o] & mask), `${label} ${f.name} @${o} overlaps`); used[o] |= mask; }
      }
      const gaps = range([0, size - 1]).filter((o) => !used[o]);
      assert(JSON.stringify(gaps) === JSON.stringify(reserved), `${label} unmapped bytes ${gaps} != reserved rows`);
      for (const [i, d] of data.entries()) {
        assert(d.length === size, `${label} ${i} is ${d.length} bytes`);
        for (const f of specs) {
          const v = field(d, f), ok = (x) => (x >= f.min && x <= f.max) || (typeof f.values === 'object' && x in f.values);
          assert(f.len ? v.every(ok) : ok(v), `${label} ${i} ${f.name} @${f.off} = ${f.len ? text(d, f) : v} outside ${f.min}..${f.max}`);
          if (f.name === 'Bus Select') assert(v in f.values, `${label} ${i} key ${f.key} bus ${v} not a listed value`);
        }
      }
      const pct = (100 * (size - gaps.length) / size).toFixed(1);
      console.log(`${label}: ${specs.length} fields, ${size - gaps.length}/${size} bytes mapped (${pct}%), ${data.length} items in range`);
    }
    assert(GLOBAL_PARAMS.find((f) => f.name === 'Combi Category Name').off === 584, 'combi categories at 584');
    if (!dumps) console.log('checks on real sounds skipped: no local dumps (see CONTRIBUTING.md)');
    else {
    const gd = sets[0][3][0], cat = (t, s) => text(gd, GLOBAL_PARAMS.find((f) => f.name === t + ' Category Name' && f.slot === s));
    assert([0, 1, 2].map((s) => cat('Program', s)).join('|') === 'Keyboard|Organ|Bell/Mallet', 'program category names');
    assert(text(sets[1][3][0], DRUMKIT_PARAMS[0]) === 'Standard Kit 1', 'kit 0 name');
    assert(text(sets[2][3][0], ARP_PATTERN_PARAMS[0]) === 'Syn-StepSawDown', 'pattern 0 name');
    assert(text(sets[3][3][0], EXT_CONTROL_PARAMS[0]) === 'Ext.Control00', 'ext setup 0 name');
    console.log(`Table 9 (Global arpeggiator): ${GLOBAL_ARP_PARAMS.length} parameter-change ids, not in any dump`);
    console.log('Program categories: ' + range([0, 15]).map((s) => cat('Program', s)).join(', '));
    console.log('Combi categories:   ' + range([0, 15]).map((s) => cat('Combi', s)).join(', '));
    console.log('Global: ' + GLOBAL_PARAMS.slice(0, 12).map((f) => {
      const v = field(gd, f); return `${f.name}=${typeof f.values === 'object' ? f.values[v] : v}`; }).join(', '));
    }
    console.log('params-global self-check passed');
  }
}
