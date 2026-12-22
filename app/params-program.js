// Korg X50 / microX Program parameters (444-byte program), from the MIDI Implementation, Table 1 and Table 6.
// Field specs for codec.js field(). Conventions:
//   off  = the table's "No." column (decimal byte offset).   id = "PARA No." (hex) as [paramId, subId].
//   DATA and PARA No. are hex in the document: Velocity 80/81 = 128/129, Gate 65 = 101, LFO waveform 14 = 20.
//   min/max and values keys are what field() returns, so signed fields have signed bounds (9D~63 -> -99..99).
// Runs in the browser (globals PROGRAM_PARAMS, PROGRAM_PLAY_PARAMS) and in node (`node params-program.js` self-checks).
'use strict';

const PROGRAM_PARAMS = (() => {
  const list = (a, from = 0) => Object.fromEntries(a.map((s, i) => [i + from, s]));
  const ONOFF = { min: 0, max: 1, values: { 0: 'Off', 1: 'On' } };
  const U99 = { min: 0, max: 99 }, U127 = { min: 0, max: 127 }, S99 = { min: -99, max: 99, signed: true };
  const KEY = { min: 0, max: 127, values: '00~7F : C-1~G9' };
  const DIR = { min: -1, max: 1, signed: true, values: { '-1': '-', 0: 'Off', 1: '+' } }; // 2-bit, FF:-
  const S64 = { min: -64, max: 63, signed: true };
  const AMS = { min: 0, max: 0x2a, values: list(['Off', 'Pitch EG', 'Filter EG', 'Amp EG', 'LFO 1', 'LFO 2', 'Flt KTrk +/+',
    'Flt KTrk +/-', 'Flt KTrk 0/+', 'Flt KTrk +/0', 'Amp KTrk +/+', 'Amp KTrk +/-', 'Amp KTrk 0/+', 'Amp KTrk +/0', 'Note Number',
    'Velocity', 'Poly After', 'After Touch', 'JS X', 'JS+Y:CC#01', 'JS-Y:CC#02', 'JS+Y & AT/2', 'JS-Y & AT/2', 'Pedal:CC#04',
    'Ribbon:CC#16', 'Slider:CC#18', 'KnobMod1:#17', 'KnobMod2:#19', 'KnobMod3:#20', 'KnobMod4:#21', 'KnobMod1 [+]', 'KnobMod2 [+]',
    'KnobMod3 [+]', 'KnobMod4 [+]', 'Damper:#64', 'Porta.SW:#65', 'Sostenuto:#66', 'Soft:CC#67', 'SW 1:CC#80', 'SW 2:CC#81',
    'Foot SW:#82', 'MIDI:CC#83', 'Tempo']) };
  const I7 = { min: -115, max: 115, signed: true, values: '8D~C3: -12.00~-1.20 (0.20), C4~CD: -1.00~-0.55 (0.05), ' +
    'CE~32: -0.50~+0.50 (0.01), 33~3C: +0.55~+1.00 (0.05), 3D~73: +1.20~+12.00 (0.20)' };
  const KNOB = { min: 0, max: 0x7c, values: { ...list(['Off', 'Knob Mod.1:CC#17', 'Knob Mod.2:CC#19', 'Knob Mod.3:CC#20',
    'Knob Mod.4:CC#21', 'Master Volume', 'Portamento Time:CC#05', 'Volume:CC#07', 'Post IFX Pan:CC#08', 'Pan:CC#10',
    'Expression:CC#11', 'FX Control 1:CC#12', 'FX Control 2:CC#13', 'LPF Cutoff:CC#74', 'Resonance/HPF:CC#71',
    'Filter EG Int.:CC#79', 'F/A Attack:CC#73', 'F/A Decay:CC#75', 'F/A Sustain:CC#70', 'F/A Release:CC#72',
    'Pitch LFO1 Spd:CC#76', 'Pitch LFO1 Dep:CC#77', 'Pitch LFO1 Dly:CC#78', 'SW 1 Mod.:CC#80', 'SW 2 Mod.:CC#81',
    'Foot Switch:CC#82', 'MIDI CC#83', 'MFX Send 1:CC#93', 'MFX Send 2:CC#91']),
    ...list(Array.from({ length: 96 }, (_, i) => 'MIDI CC#' + String(i).padStart(2, '0')), 0x1d) } };
  const SW = { min: 0, max: 5, values: list(['Off', 'SW 1/2 Mod:CC#80/CC#81', 'Porta SW', 'Octave Down', 'Octave Up', 'Pitch Bend Lock']) };
  const FXTYPE = { min: 0, max: 89, values: '00~59 : 0 No Effect ~ 89 Reverb - Gate (see MIDIFX.TXT)' };
  const EQG = { min: -36, max: 36, signed: true, values: 'DC~24 : -18.0~+18.0dB (0.5dB step)' };

  const P = [];
  let g;
  const f = (off, name, id, spec, more) => P.push({ off, name, group: g, ...(id && { id }), ...spec, ...more });
  // Copy the fields of one group to a repeat of it (offset and paramId shifted).
  const copy = (from, to, dOff, dId, keep = () => true) => P.filter((x) => x.group === from && keep(x))
    .forEach((x) => P.push({ ...x, off: x.off + dOff, group: to, ...(x.id && { id: [x.id[0] + dId, x.id[1]] }) }));

  g = 'Name';
  f(0, 'Program Name', null, { len: 16, min: 0x20, max: 0x7f });

  g = 'Insert Effect';
  f(16, 'IFX Parameters', [0x1f, 0x00], { len: 16 });
  f(32, 'Effect Type', [0x1e, 0x00], FXTYPE);
  f(33, 'On/Off', [0x1e, 0x01], ONOFF, { bits: [6, 6] });
  f(36, 'Pan', [0x1e, 0x02], U127, { values: '00~7F : L000~R127' });
  f(37, 'Bus Select', [0x1e, 0x03], { min: 0, max: 7, values: { 0: 'L/R', 1: '1', 2: '2', 5: '1/2', 7: 'Off' } });
  f(38, 'Send 1 Level', [0x1e, 0x04], U127);
  f(39, 'Send 2 Level', [0x1e, 0x05], U127);

  g = 'Master Effect';
  f(40, 'MFX1 Parameters', [0x21, 0x00], { len: 16 });
  f(56, 'MFX1 Effect Type', [0x20, 0x00], FXTYPE);
  f(57, 'MFX1 On/Off', [0x20, 0x02], ONOFF, { bits: [6, 6] });
  f(58, 'Riff No.', [0x00, 0x17], { min: 0, max: 383, bytes: 2 });
  f(60, 'MFX2 Parameters', [0x22, 0x00], { len: 16 });
  f(76, 'MFX2 Effect Type', [0x20, 0x01], FXTYPE);
  f(77, 'MFX2 On/Off', [0x20, 0x03], ONOFF, { bits: [6, 6] });
  f(78, 'Riff Transpose', [0x00, 0x18], { min: -24, max: 24, signed: true });
  f(79, 'Arp Length Control', [0x1c, 0x04], S64);
  f(80, 'MFX1 Return Level', [0x20, 0x04], U127);
  f(81, 'MFX2 Return Level', [0x20, 0x05], U127);
  f(82, 'MFX Chain Signal', [0x20, 0x08], { min: 0, max: 2, bits: [0, 1], values: { 0: 'LR Mix', 1: 'L Only', 2: 'R Only' } });
  f(82, 'MFX Chain Direction', [0x20, 0x07], { min: 0, max: 1, bits: [2, 2], values: { 0: 'MFX1 -> MFX2', 1: 'MFX2 -> MFX1' } });
  f(82, 'MFX Chain On/Off', [0x20, 0x06], ONOFF, { bits: [3, 3] });
  f(82, 'Octave Up/Down (microX)', [0x00, 0x1a], { min: -3, max: 3, signed: true, bits: [4, 7] });
  f(83, 'MFX Chain Level', [0x20, 0x09], U127);
  f(84, 'Master EQ Low Gain', [0x23, 0x00], EQG);
  f(85, 'Master EQ Mid Gain', [0x23, 0x01], EQG);
  f(86, 'Master EQ High Gain', [0x23, 0x02], EQG);
  f(87, 'Master EQ Low Fc', [0x23, 0x03], { min: 0, max: 49, values: '0:20Hz ~ 49:1.00kHz' });
  f(88, 'Master EQ Mid Fc', [0x23, 0x04], { min: 0, max: 97, values: '0:300Hz ~ 97:10.00kHz' });
  f(89, 'Master EQ High Fc', [0x23, 0x05], { min: 0, max: 195, values: '0:500Hz ~ 195:20.00kHz' });
  f(90, 'Master EQ Mid Q', [0x23, 0x06], { min: 0, max: 95, values: '0:0.5 ~ 95:10.0 (0.1 step)' });
  f(91, 'Master EQ Low DMod', [0x23, 0x07], { min: 0, max: 31, values: 'Off~Tempo (*1 in MIDIFX.TXT)' });
  f(92, 'Master EQ High DMod', [0x23, 0x08], { min: 0, max: 31, values: 'Off~Tempo (*1 in MIDIFX.TXT)' });
  f(94, 'Arp Gate Control', [0x1c, 0x02], S64);
  f(95, 'Arp Velocity Control', [0x1c, 0x03], S64);

  g = 'Arpeggiator';
  f(96, 'Tempo', [0x1c, 0x00], { min: 40, max: 240 });
  f(97, 'Switch', [0x1c, 0x01], ONOFF);
  f(98, 'Pattern No.', [0x1d, 0x00], { min: 0, max: 255, values: '00~04: P0~P4, then user 0~250' });
  f(99, 'Octave', [0x1d, 0x02], { min: 0, max: 3, bits: [0, 1], values: '00~03 : 1~4' });
  f(99, 'Resolution', [0x1d, 0x01], { min: 0, max: 5, bits: [2, 4], values: list(['16T', '16', '8T', '8', '4T', '4']) });
  f(100, 'Gate', [0x1d, 0x03], { min: 0, max: 101, values: '00~64 : 0~100%, 65 : Step' });
  f(101, 'Velocity', [0x1d, 0x04], { min: 1, max: 129, values: '01~7F : 1~127, 80 : Key, 81 : Step' });
  f(102, 'Swing', [0x1d, 0x05], { min: -100, max: 100, signed: true });
  ['Sort', 'Latch', 'Key Sync', 'Keyboard'].forEach((n, b) => f(103, n, [0x1d, 0x06 + b], ONOFF, { bits: [b, b] }));
  f(104, 'Top Key', [0x1d, 0x0a], KEY);
  f(105, 'Bottom Key', [0x1d, 0x0b], KEY);
  f(106, 'Top Velocity', [0x1d, 0x0c], { min: 1, max: 127 });
  f(107, 'Bottom Velocity', [0x1d, 0x0d], { min: 1, max: 127 });

  g = 'Common';
  f(108, 'Oscillator Mode', [0x00, 0x01], { min: 0, max: 2, bits: [0, 1], values: { 0: 'Single', 1: 'Double', 2: 'Drums' } });
  f(108, 'Assign', [0x00, 0x02], { min: 0, max: 1, bits: [2, 2], values: { 0: 'Poly', 1: 'Mono' } });
  f(108, 'Legato', [0x00, 0x03], ONOFF, { bits: [3, 3] });
  f(108, 'Priority', [0x00, 0x04], { min: 0, max: 2, bits: [4, 5], values: { 0: 'Low', 1: 'High', 2: 'Last' } });
  f(108, 'Single Trigger', [0x00, 0x05], ONOFF, { bits: [6, 6] });
  f(108, 'Hold', [0x00, 0x06], ONOFF, { bits: [7, 7] });
  f(109, 'Bus Select', [0x00, 0x07], { min: 0, max: 12, bits: [0, 6], values: { 0: 'L/R', 1: 'IFX', 6: '1', 7: '2', 10: '1/2', 12: 'Off' } });
  f(109, 'Use DKit Setting', [0x00, 0x08], ONOFF, { bits: [7, 7] });
  f(110, 'Category', null, { min: 0, max: 15 });
  f(111, 'Scale Type', [0x00, 0x09], { min: 0, max: 0x1a, values: { ...list(['Equal Temperament', 'Pure Major', 'Pure Minor',
    'Arabic', 'Pythagoras', 'Werkmeister', 'Kirnberger', 'Slendro', 'Pelog', 'Stretch', 'User All Notes Scale']),
    ...list(Array.from({ length: 16 }, (_, i) => 'User Octave Scale ' + String(i).padStart(2, '0')), 11) } });
  f(112, 'Scale Key', [0x00, 0x0a], { min: 0, max: 11, values: list(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']) });
  f(113, 'Random Intensity', [0x00, 0x0b], { min: 0, max: 7 });
  [[114, 1, 0x0c, 0x10, 0x0e], [115, 2, 0x0d, 0x11, 0x0f]].forEach(([o, n, a, t, s]) => {
    f(o, `SW ${n} Assign Type (X50)`, [0x00, a], SW, { bits: [0, 5] });
    f(o, `SW ${n} Toggle/Momentary (X50)`, [0x00, t], { min: 0, max: 1, bits: [6, 6], values: { 0: 'Toggle', 1: 'Momentary' } });
    f(o, `SW ${n} On/Off (X50)`, [0x00, s], ONOFF, { bits: [7, 7] });
  });
  f(116, 'Knob 1 Assign', [0x00, 0x12], KNOB, { bits: [0, 6] });
  f(116, 'Realtime Controls', [0x00, 0x16], { min: 0, max: 1, bits: [7, 7], values: { 0: 'A', 1: 'B' } });
  f(117, 'Knob 2 Assign', [0x00, 0x13], KNOB, { bits: [0, 6] });
  f(117, 'Realtime Controls MSB', [0x00, 0x19], { min: 0, max: 1, bits: [7, 7], values: { 0: 'A or B', 1: 'C' } });
  f(118, 'Knob 3 Assign', [0x00, 0x14], KNOB);
  f(119, 'Knob 4 Assign', [0x00, 0x15], KNOB);

  g = 'Pitch EG';
  f(120, 'Start Level', [0x01, 0x00], S99);
  f(121, 'Attack Time', [0x01, 0x01], U99);
  f(122, 'Attack Level', [0x01, 0x02], S99);
  f(123, 'Decay Time', [0x01, 0x03], U99);
  f(124, 'Release Time', [0x01, 0x04], U99);
  f(125, 'Release Level', [0x01, 0x05], S99);
  [[126, 'Level1', 0x08], [128, 'Level2', 0x0a], [130, 'Time', 0x06]].forEach(([o, n, s]) => {
    f(o, `AMS (${n})`, [0x01, s], AMS);
    f(o + 1, `Int by AMS (${n})`, [0x01, s + 1], S99);
  });
  f(132, 'Start (AMS Level1)', [0x01, 0x0e], DIR, { bits: [0, 1] });
  f(132, 'Attack (AMS Level1)', [0x01, 0x0f], DIR, { bits: [2, 3] });
  f(132, 'Start (AMS Level2)', [0x01, 0x10], DIR, { bits: [4, 5] });
  f(132, 'Attack (AMS Level2)', [0x01, 0x11], DIR, { bits: [6, 7] });
  f(133, 'Attack (AMS Time)', [0x01, 0x0c], DIR, { bits: [0, 1] });
  f(133, 'Decay (AMS Time)', [0x01, 0x0d], DIR, { bits: [2, 3] });

  // OSC 1 (134..287), written out with the table's offsets and IDs; OSC 2 is copied from it below.
  const SAMPLE = { min: 0, max: 469, bytes: 2, bits: [0, 13], values: 'X50 0000~01D5 : 0~469, microX 0000~0281 : 0~641' };
  g = 'OSC 1';
  [[134, 'High', 0x02], [138, 'Low', 0x07]].forEach(([o, n, s]) => {
    f(o, `${n} Start Offset`, [0x02, s], ONOFF, { bits: [7, 7] });
    f(o, `${n} Reverse`, [0x02, s + 1], ONOFF, { bits: [6, 6] });
    f(o, `${n} Sample No.`, [0x02, s - 1], SAMPLE);
    f(o + 3, `${n} Level`, [0x02, s + 2], U127);
  });
  f(142, 'Delay Start', [0x02, 0x0a], { min: 0, max: 0x61, values: '00~19: 0~50ms (2), 1A~28: 60~200 (10), 29~38: 250~1000 (50), 39~60: 1100~5000 (100), 61: KeyOff' });
  f(143, 'Vel M.Sample SW', [0x02, 0x0b], { min: 1, max: 127 });
  f(144, 'Vel Zone Bottom', [0x02, 0x0c], { min: 1, max: 127 });
  f(145, 'Vel Zone Top', [0x02, 0x0d], { min: 1, max: 127 });

  g = 'OSC 1 LFO 1';
  f(146, 'Waveform', [0x03, 0x00], { min: 0, max: 0x14, bits: [0, 4], values: list(['Triangle 0', 'Triangle 90', 'Triangle Random',
    'Saw 0', 'Saw 180', 'Square', 'Sine', 'Guitar', 'Exponential Triangle', 'Exponential Saw Down', 'Exponential Saw Up',
    'Step Triangle-4', 'Step Triangle-6', 'Step Saw-4', 'Step Saw-6', 'Random1 (S/H)', 'Random2 (S/H)', 'Random3 (S/H)',
    'Random4 (Vector)', 'Random5 (Vector)', 'Random6 (Vector)']) });
  f(146, 'Key Sync', [0x03, 0x01], ONOFF, { bits: [7, 7] });
  f(147, 'Frequency', [0x03, 0x02], U99);
  f(148, 'Offset', [0x03, 0x03], S99);
  f(149, 'Delay', [0x03, 0x04], U99);
  f(150, 'Fade', [0x03, 0x05], U99);
  f(151, 'MIDI/Tempo Sync', [0x03, 0x0a], ONOFF, { bits: [7, 7] });
  f(151, 'Sync Base Note', [0x03, 0x0b], { min: 0, max: 7, bits: [4, 6], values: list(['16', '8T', '8', '4T', '4', '2T', '2', '1']) });
  f(151, 'Times', [0x03, 0x0c], { min: 0, max: 15, bits: [0, 3], values: '00~0F : 01~16' });
  f(152, 'AMS (Freq1)', [0x03, 0x06], AMS);
  f(153, 'Int by AMS (Freq1)', [0x03, 0x07], S99);
  f(154, 'AMS (Freq2)', [0x03, 0x08], AMS);
  f(155, 'Int by AMS (Freq2)', [0x03, 0x09], S99);
  copy('OSC 1 LFO 1', 'OSC 1 LFO 2', 10, 1);

  g = 'OSC 1 Pitch';
  f(166, 'Octave', [0x05, 0x00], { min: -2, max: 1, signed: true, values: { '-2': "32'", '-1': "16'", 0: "8'", 1: "4'" } });
  f(167, 'Transpose', [0x05, 0x01], { min: -12, max: 12, signed: true });
  f(168, 'Tune', [0x05, 0x02], { min: -1200, max: 1200, signed: true, bytes: 2, values: 'cents' });
  f(170, 'AMS (Pitch)', [0x05, 0x03], AMS);
  f(171, 'Int by AMS (Pitch)', [0x05, 0x04], I7);
  f(172, 'Pitch Slope', [0x05, 0x05], { min: -10, max: 20, signed: true, values: 'F6~14 : -1.0~2.0' });
  f(173, 'Int by Pitch EG', [0x05, 0x06], I7);
  f(174, 'AMS (P.EG)', [0x05, 0x07], AMS);
  f(175, 'Int by AMS (P.EG)', [0x05, 0x08], I7);
  f(176, 'Int by LFO 1', [0x05, 0x09], I7);
  f(177, 'Int by LFO 2', [0x05, 0x0a], I7);
  f(178, 'Portamento', [0x05, 0x0b], { min: 0, max: 1, bits: [0, 0], values: { 0: 'Dis', 1: 'Ena' } });
  f(178, 'Portamento Fingered', [0x05, 0x0c], ONOFF, { bits: [1, 1] });
  f(179, 'Portamento Time', [0x05, 0x0d], U127);
  f(180, 'Pitch by JS(+X)', [0x05, 0x0e], { min: -60, max: 12, signed: true });
  f(181, 'Pitch by JS(-X)', [0x05, 0x0f], { min: -60, max: 12, signed: true });
  f(182, 'Pitch by Ribbon(X)', [0x05, 0x10], { min: -12, max: 12, signed: true });
  f(184, 'LFO1 Int by JS(+Y)', [0x05, 0x11], I7);
  f(185, 'LFO2 Int by JS(+Y)', [0x05, 0x12], I7);
  f(186, 'AMS (LFO1 Int)', [0x05, 0x13], AMS);
  f(187, 'Int by AMS (LFO1 Int)', [0x05, 0x14], I7);
  f(188, 'AMS (LFO2 Int)', [0x05, 0x15], AMS);
  f(189, 'Int by AMS (LFO2 Int)', [0x05, 0x16], I7);

  g = 'OSC 1 Filter';
  f(190, 'Type', [0x06, 0x00], { min: 0, max: 1, values: { 0: 'LPF+Reso', 1: 'LPF+HPF' } });
  f(191, 'Trim', [0x06, 0x01], U99);
  f(192, 'Resonance', [0x06, 0x02], U99);
  f(193, 'AMS (Reso)', [0x06, 0x03], AMS);
  f(194, 'Int by AMS (Reso)', [0x06, 0x04], S99);
  f(195, 'AMS (EG)', [0x06, 0x05], AMS);
  f(196, 'AMS (LFO1)', [0x06, 0x06], AMS);
  f(197, 'AMS (LFO2)', [0x06, 0x07], AMS);

  g = 'OSC 1 Filter A';
  f(198, 'Frequency', [0x07, 0x00], U99);
  f(199, 'Kbd Track Intensity', [0x07, 0x01], S99);
  f(200, 'AMS (Mod1)', [0x07, 0x02], AMS);
  f(201, 'Int by AMS (Mod1)', [0x07, 0x03], S99);
  f(202, 'AMS (Mod2)', [0x07, 0x04], AMS);
  f(203, 'Int by AMS (Mod2)', [0x07, 0x05], S99);
  ['EG Intensity', 'EG Velocity', 'Int by LFO 1', 'Int by LFO 2', 'LFO 1 by JS(-Y)', 'LFO 2 by JS(-Y)',
    'Int by AMS (EG)', 'Int by AMS (LFO1)', 'Int by AMS (LFO2)'].forEach((n, i) => f(204 + i, n, [0x07, 0x06 + i], S99));
  copy('OSC 1 Filter A', 'OSC 1 Filter B', 15, 1);

  g = 'OSC 1 Filter EG';
  ['Start Level', 'Attack Time', 'Attack Level', 'Decay Time', 'Break Point Level', 'Slope Time', 'Sustain Level',
    'Release Time', 'Release Level'].forEach((n, i) => f(228 + i, n, [0x09, i], i % 2 ? U99 : S99));
  [[237, 'Time1', 0x0f], [238, 'Time2', 0x13]].forEach(([o, t, s]) =>
    ['Attack', 'Decay', 'Slope', 'Release'].forEach((n, i) => f(o, `${n} (AMS ${t})`, [0x09, s + i], DIR, { bits: [2 * i, 2 * i + 1] })));
  ['Start', 'Attack', 'Break'].forEach((n, i) => f(239, `${n} (AMS Level)`, [0x09, 0x17 + i], DIR, { bits: [2 * i, 2 * i + 1] }));
  [[240, 'Time1'], [242, 'Time2'], [244, 'Level']].forEach(([o, n], i) => {
    f(o, `AMS (${n})`, [0x09, 0x09 + 2 * i], AMS);
    f(o + 1, `Int by AMS (${n})`, [0x09, 0x0a + 2 * i], S99);
  });

  g = 'OSC 1 Filter Kbd Track';
  f(246, 'Key Low', [0x0a, 0x00], KEY);
  f(247, 'Ramp Low', [0x0a, 0x01], S99);
  f(248, 'Key High', [0x0a, 0x02], KEY);
  f(249, 'Ramp High', [0x0a, 0x03], S99);

  g = 'OSC 1 Amp';
  f(250, 'Level', [0x0b, 0x00], U127);
  f(251, 'Int by Velocity', [0x0b, 0x01], S99);
  f(252, 'AMS', [0x0b, 0x02], AMS);
  f(253, 'Int by AMS', [0x0b, 0x03], S99);
  f(254, 'Int by LFO 1', [0x0b, 0x04], S99);
  f(255, 'Int by LFO 2', [0x0b, 0x05], S99);
  f(256, 'AMS (LFO1)', [0x0b, 0x06], AMS);
  f(257, 'Int by AMS (LFO1)', [0x0b, 0x07], S99);
  f(258, 'AMS (LFO2)', [0x0b, 0x08], AMS);
  f(259, 'Int by AMS (LFO2)', [0x0b, 0x09], S99);

  g = 'OSC 1 Amp EG';
  ['Start Level', 'Attack Time', 'Attack Level', 'Decay Time', 'Break Point Level', 'Slope Time', 'Sustain Level',
    'Release Time'].forEach((n, i) => f(260 + i, n, [0x0c, i], U99));
  [[268, 'Time1'], [270, 'Time2'], [272, 'Level']].forEach(([o, n], i) => {
    f(o, `AMS (${n})`, [0x0c, 0x08 + 2 * i], AMS);
    f(o + 1, `Int by AMS (${n})`, [0x0c, 0x09 + 2 * i], S99);
  });
  [[274, 'Time1', 0x0e], [275, 'Time2', 0x12]].forEach(([o, t, s]) =>
    ['Attack', 'Decay', 'Slope', 'Release'].forEach((n, i) => f(o, `${n} (AMS ${t})`, [0x0c, s + i], DIR, { bits: [2 * i, 2 * i + 1] })));
  ['Start', 'Attack', 'Break'].forEach((n, i) => f(276, `${n} (AMS Level)`, [0x0c, 0x16 + i], DIR, { bits: [2 * i, 2 * i + 1] }));

  g = 'OSC 1 Amp Kbd Track';
  f(278, 'Key Low', [0x0d, 0x00], KEY);
  f(279, 'Ramp Low', [0x0d, 0x01], S99);
  f(280, 'Key High', [0x0d, 0x02], KEY);
  f(281, 'Ramp High', [0x0d, 0x03], S99);

  g = 'OSC 1 Output';
  f(283, 'Pan', [0x0e, 0x00], U127, { bits: [0, 6], values: '00 : RND, 01~7F : L001~R127' });
  f(283, 'Use DKit Setting', [0x0e, 0x05], ONOFF, { bits: [7, 7] });
  f(284, 'AMS (Pan)', [0x0e, 0x01], AMS);
  f(285, 'Int by AMS (Pan)', [0x0e, 0x02], S99);
  f(286, 'Send 1 (to MFX1)', [0x0e, 0x03], U127);
  f(287, 'Send 2 (to MFX2)', [0x0e, 0x04], U127);

  // OSC 2 = OSC 1 + 154 bytes, paramId + 0x0D. Use DKit Setting is OSC 1 only.
  P.filter((x) => x.group.startsWith('OSC 1')).map((x) => x.group)
    .filter((x, i, a) => a.indexOf(x) === i)
    .forEach((grp) => copy(grp, grp.replace('OSC 1', 'OSC 2'), 154, 0x0d, (x) => x.name !== 'Use DKit Setting'));
  return P;
})();

// Table 6: parameter-change targets in Program Play mode (no dump offset; IDs overlap Table 1's but live in another mode).
const PROGRAM_PLAY_PARAMS = (() => {
  const ONOFF = { min: 0, max: 1, values: { 0: 'Off', 1: 'On' } };
  const BAL = { min: -10, max: 10, signed: true };
  const S64 = { min: -64, max: 63, signed: true };
  const r = (group, name, p, s, spec) => ({ name, group, id: [p, s], ...spec });
  return [
    r('Performance Editor', 'Octave', 0, 0, { min: -3, max: 3, signed: true }),
    r('Performance Editor', 'Pitch Stretch', 0, 1, { min: -12, max: 12, signed: true }),
    ...['OSC Balance', 'Amp Level', 'Attack Time', 'Decay Time', 'IFX Balance', 'MFX Balance']
      .map((n, i) => r('Performance Editor', n, 0, 2 + i, BAL)),
    r('Arpeggiator', 'Tempo', 1, 0, { min: 40, max: 240 }),
    r('Arpeggiator', 'Switch', 1, 1, ONOFF),
    r('Arpeggiator', 'Gate', 1, 2, S64),
    r('Arpeggiator', 'Velocity', 1, 3, S64),
    r('Arpeggiator', 'Length', 1, 4, S64),
    r('Arpeggiator', 'Pattern No.', 2, 0, { min: 0, max: 220, values: '00~04 : P000~P004, 05~DC : U000~U215' }),
    r('Arpeggiator', 'Resolution', 2, 1, { min: 0, max: 5, values: { 0: '16T', 1: '16', 2: '8T', 3: '8', 4: '4T', 5: '4' } }),
    r('Arpeggiator', 'Octave', 2, 2, { min: 0, max: 3, values: '00~03 : 1~4' }),
    ...['Sort', 'Latch', 'Key Sync', 'Keyboard'].map((n, i) => r('Arpeggiator', n, 2, 6 + i, ONOFF)),
    r('Switch', 'SW 1 On/Off', 3, 0, ONOFF),
    r('Switch', 'SW 2 On/Off', 3, 1, ONOFF),
    r('Switch', 'Realtime Controls', 3, 2, { min: 0, max: 1, values: { 0: 'A', 1: 'B' } }),
    r('Switch', 'Realtime Controls MSB', 3, 3, { min: 0, max: 1, values: { 0: 'A or B', 1: 'C' } }),
    r('Switch', 'Octave Up/Down (microX)', 3, 4, { min: -3, max: 3, signed: true }),
  ];
})();

if (typeof module !== 'undefined') {
  module.exports = { PROGRAM_PARAMS, PROGRAM_PLAY_PARAMS };
  if (require.main === module) {
    const fs = require('fs'), path = require('path');
    const { split, items, field } = require('./codec.js');
    const fail = (m) => { throw new Error(m); };
    const hex = (id) => id && id.map((x) => x.toString(16).padStart(2, '0')).join(',');
    // ponytail: on the X50 dumps, Low Sample No. is 0x0FFF (beyond 0~469) in 7 programs whose Vel M.Sample SW is 1,
    // i.e. the low sample is unused (0-based across A..D: OSC 1 in 191, 234, 297, 329, 339, 499; OSC 2 in those and 182).
    // Only that value is exempt.
    const EXEMPT = { 'OSC 1/Low Sample No.': [0x0fff], 'OSC 2/Low Sample No.': [0x0fff] };

    // Layout: in bounds, and no bit of any byte claimed twice (whole-byte fields claim all 8 bits).
    const used = new Uint8Array(444);
    for (const x of PROGRAM_PARAMS) {
      const n = x.len || x.bytes || 1, [lo, hi] = x.bits || [0, 8 * n - 1];
      if (x.off < 0 || x.off + n > 444) fail(`${x.group}/${x.name} out of range`);
      for (let b = lo; b <= hi; b++) {
        const o = x.off + (x.le || x.len ? b >> 3 : n - 1 - (b >> 3)), m = 1 << (b & 7);
        if (used[o] & m) fail(`${x.group}/${x.name} overlaps at byte ${o} bit ${b & 7}`);
        used[o] |= m;
      }
    }
    const covered = used.filter((m) => m).length;
    const reserved = [...used.keys()].filter((o) => !used[o]);

    // Repeated blocks land where the table says.
    const at = (grp, name) => PROGRAM_PARAMS.find((x) => x.group === grp && x.name === name) || fail('missing ' + grp + '/' + name);
    const anchors = [['OSC 1 LFO 2', 'Int by AMS (Freq2)', 165, '04,09'], ['OSC 1 LFO 2', 'Times', 161, '04,0c'],
      ['OSC 1 Filter B', 'Int by AMS (LFO2)', 227, '08,0e'], ['OSC 2', 'High Sample No.', 288, '0f,01'],
      ['OSC 2 Output', 'Send 2 (to MFX2)', 441, '1b,04'], ['OSC 2 LFO 2', 'Times', 315, '11,0c']];
    for (const [grp, n, off, id] of anchors) { const x = at(grp, n); if (x.off !== off || hex(x.id) !== id) fail(`${grp}/${n} at ${x.off} ${hex(x.id)}`); }

    // Real data: every program, every field within the documented range (or a listed value).
    const dumps = require('../scripts/local-dumps.js');
    if (!dumps) console.log('checks on real sounds skipped: no local dumps (see CONTRIBUTING.md)');
    const progs = !dumps ? [] : ['A', 'B', 'C', 'D'].flatMap((b) => split(fs.readFileSync(path.join(dumps, `prog${b}.syx`))).flatMap((m) => items(m)));
    if (dumps && progs.length !== 512) fail(`expected 512 programs, got ${progs.length}`);
    let checked = 0;
    progs.forEach((p, i) => {
      for (const o of [136, 140, 290, 294]) if (p.data[o] !== 0) fail(`program ${i}: "Fixed 0" byte ${o} = ${p.data[o]}`);
      for (const x of PROGRAM_PARAMS) {
        if (x.min === undefined) continue;
        const vs = x.len ? Array.from(field(p.data, x)) : [field(p.data, x)];
        for (const v of vs) {
          const ok = (v >= x.min && v <= x.max) || (x.values && typeof x.values === 'object' && v in x.values) ||
            (EXEMPT[`${x.group}/${x.name}`] || []).includes(v);
          if (!ok) fail(`program ${i} "${p.name}": ${x.group}/${x.name} @${x.off} = ${v}, outside ${x.min}..${x.max}`);
          checked++;
        }
      }
      // Sparse enums: only listed codes.
      for (const x of PROGRAM_PARAMS) if (x.values && typeof x.values === 'object' && !(field(p.data, x) in x.values))
        fail(`program ${i}: ${x.group}/${x.name} = ${field(p.data, x)} not a listed value`);
    });
    console.log(`${PROGRAM_PARAMS.length} program fields, ${PROGRAM_PLAY_PARAMS.length} play-mode params; ` +
      `${covered}/444 bytes described (undescribed: ${reserved.join(', ')}); ${progs.length} programs, ${checked} values in range`);
    console.log('program params self-check passed');
  }
}
