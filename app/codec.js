// Korg X50 / microX SysEx helpers. Message shape recovered from "X50 Plug-In Editor.dll":
//   F0 42 3g 7A <func> ... F7      (g = global MIDI channel)
// Runs in the browser (globals) and in node (`node codec.js` runs the self-check).
'use strict';

const KORG = 0x42, MODEL = 0x7a;

// func code -> label, per Korg's X50/microX MIDI Implementation (function code list).
// 0x0D-0x34 are requests (0x11/0x1A/0x17 store the edit buffer), 0x40+ carry data, 0x21-0x26 are status replies.
const FUNC = {
  0x12: 'Mode request', 0x10: 'Current Program request', 0x19: 'Current Combi request', 0x16: 'Current Multi request',
  0x1c: 'Program request', 0x1d: 'Combi request', 0x18: 'Multi request', 0x0e: 'Global request',
  0x0d: 'Drum Kit request', 0x34: 'Arpeggio Pattern request', 0x1e: 'Ext.Control request', 0x0f: 'All request',
  0x11: 'Program write request', 0x1a: 'Combi write request', 0x17: 'Multi write request',
  0x40: 'Current Program', 0x49: 'Current Combi', 0x4a: 'Current Multi', 0x4c: 'Program', 0x4d: 'Combi',
  0x48: 'Multi', 0x51: 'Global', 0x52: 'Drum Kit', 0x69: 'Arpeggio Pattern', 0x6e: 'Ext.Control', 0x50: 'All',
  0x42: 'Mode data', 0x4e: 'Mode change', 0x41: 'Parameter change', 0x53: 'Drum Kit parameter change',
  0x6d: 'Arpeggio Pattern parameter change', 0x6f: 'Ext.Control parameter change',
  0x21: 'WRITE COMPLETED', 0x22: 'WRITE ERROR', 0x23: 'LOAD COMPLETED', 0x24: 'LOAD ERROR', 0x26: 'FORMAT ERROR',
};
// Reason byte of the error replies, per status code (the three lists differ).
// ponytail: Korg prints the "another type" code as 40 with no radix; the editor's code has 0x28 (= 40 decimal),
// so 0x28 is used and 0x40 is accepted too.
const OTHER = { 0x28: 'another type of error', 0x40: 'another type of error' };
const ERRORS = {
  0x26: { 0: 'data length is wrong', 1: 'function code not registered', ...OTHER },
  0x24: { 0: 'memory protected', 1: 'destination does not exist', 2: 'wrong mode', 3: 'memory overflow', ...OTHER },
  0x22: { 0: 'memory protected', 1: 'destination does not exist', 2: 'wrong mode', ...OTHER },
};
// Mode numbers used by 4E (mode change), 41 (parameter change) and 42 (mode data). 0x7F (demo) is only reported.
const MODES = { combiPlay: 0, combiEdit: 1, progPlay: 2, progEdit: 3, multi: 4, global: 6 };
const MODE_NAMES = { 0: 'Combi play', 1: 'Combi edit', 2: 'Prog play', 3: 'Prog edit', 4: 'Multi', 6: 'Global', 0x7f: 'Demo' };
const DUMPS = new Set([0x40, 0x49, 0x4a, 0x4c, 0x4d, 0x48, 0x51, 0x52, 0x69, 0x6e, 0x50]);

// hdr = message bytes before the packed data, size = raw bytes per item; the name is the item's first 16 bytes.
// All confirmed on hardware dumps: Program 444, Combi 544, Multi 1220 (x128), Drum Kit 4112 (x40),
// Arpeggio Pattern 320 (x251), Ext.Control 40 (x64). Global (0x51, 6-byte header, 850 raw) has no item name.
const ITEM = {
  0x40: { hdr: 6, size: 444 }, 0x4c: { hdr: 8, size: 444 }, 0x49: { hdr: 6, size: 544 }, 0x4d: { hdr: 8, size: 544 },
  0x48: { hdr: 8, size: 1220 }, 0x52: { hdr: 8, size: 4112 }, 0x69: { hdr: 8, size: 320 }, 0x6e: { hdr: 8, size: 40 },
};

// All-data dump (0x50): 7-byte header, then one 7-in-8 stream of 838,034 raw bytes holding these sections
// back to back ([func, byte 6 of the matching single dump, raw length]). Ext.Control is not in it.
// Matched byte for byte against the separate Global/Drum/Arp/Combi/Program/Multi dumps of the same X50.
// ponytail: X50 layout only; the editor expects a microX All dump 0x10924 bytes larger, which this does not handle.
const ALL = [
  [0x51, -1, 850], [0x52, 0, 164480], [0x69, 0, 80320],
  [0x4d, 0x10, 69632], [0x4d, 0x11, 69632], [0x4d, 0x12, 69632],
  [0x4c, 0x10, 56832], [0x4c, 0x11, 56832], [0x4c, 0x12, 56832], [0x4c, 0x13, 56832],
  [0x48, 0, 156160],
];

const INQUIRY = [0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7];
const head = (ch, func) => [0xf0, KORG, 0x30 | (ch & 0x0f), MODEL, func];

// kind nibble: 0 = everything, 1 = one bank, 2 = one item (bank/num < 0 widen the scope, as the editor does).
function request(ch, func, bank = -1, num = -1) {
  if (func === 0x1c || func === 0x1d) {
    const kind = bank < 0 ? 0 : num < 0 ? 1 : 2;
    return [...head(ch, func), (kind << 4) | (bank < 0 ? 0 : bank & 0x0f), kind === 2 ? num & 0x7f : 0, 0, 0xf7];
  }
  if (func === 0x18 || func === 0x0d) return [...head(ch, func), num < 0 ? 0 : 1, num < 0 ? 0 : num & 0x7f, 0, 0xf7];
  // All and single-item forms confirmed on hardware. 1E: Korg prints the number in the next byte, but the X50 then answers item 0.
  if (func === 0x34) return [...head(ch, func), num < 0 ? 0 : 0x40, num < 0 ? 0 : (num >> 7) & 0x7f, num < 0 ? 0 : num & 0x7f, 0xf7];
  if (func === 0x1e) return [...head(ch, func), num < 0 ? 0 : 1, num < 0 ? 0 : num & 0x7f, 0, 0xf7];
  if (func === 0x12) return [...head(ch, func), 0xf7]; // the only request without a reserved byte
  return [...head(ch, func), 0, 0xf7]; // 0x10, 0x19, 0x16, 0x0e, 0x0f
}

const modeChange = (ch, mode) => [...head(ch, 0x4e), mode & 0x07, 0xf7];

// Store the edit buffer: kind 'prog' (11, bank 0-4), 'combi' (1A, bank 0-2) or 'multi' (17, no bank).
// The X50 answers 21 (write completed) or 22 (write error).
function writeRequest(ch, kind, bank, num) {
  const func = { prog: 0x11, combi: 0x1a, multi: 0x17 }[kind];
  return [...head(ch, func), kind === 'multi' ? 0 : bank & 0x07, num & 0x7f, 0xf7];
}

// Parameter values travel as 14-bit two's complement, high 7 bits first (-8192..8191).
const val14 = (v) => [(v >> 7) & 0x7f, v & 0x7f];
const unval14 = (hi, lo) => { const v = (hi << 7) | lo; return v & 0x2000 ? v - 0x4000 : v; };

// 41: F0 42 3g 7A 41 mode idHi idLo subHi subLo valHi valLo F7 (ids from the parameter tables).
function paramChange(ch, mode, id, sub, value) {
  return [...head(ch, 0x41), mode & 0x07, (id >> 7) & 0x7f, id & 0x7f, (sub >> 7) & 0x7f, sub & 0x7f, ...val14(value), 0xf7];
}
function parseParamChange(msg) {
  if (msg[4] !== 0x41 || msg.length !== 13) return null;
  return { channel: msg[2] & 0x0f, mode: msg[5], id: (msg[6] << 7) | msg[7], sub: (msg[8] << 7) | msg[9], value: unval14(msg[10], msg[11]) };
}

// 42 (reply to 12), 27 bytes: mode, then Global / Program / Combi / Multi / Ext.Control state blocks.
function parseMode(msg) {
  if (msg[4] !== 0x42 || msg.length !== 27) return null;
  const s1 = msg[7], s2 = msg[8], s3 = msg[9], bit = (b, n) => ((b >> n) & 1) === 1;
  return {
    channel: msg[2] & 0x0f, mode: msg[5], modeName: MODE_NAMES[msg[5]] || 'Mode ' + msg[5],
    prog: { bank: msg[11], num: msg[12] }, combi: { bank: msg[15], num: msg[16] },
    multi: { num: msg[20], controlTrack: msg[21] }, extControl: { on: msg[23] === 1, num: msg[24] },
    localControl: bit(s1, 0), midiClock: ['Internal', 'Ext-MIDI', 'Ext-USB', 'Auto'][(s1 >> 1) & 3],
    bankMap: bit(s1, 4) ? 'GM' : 'KORG', powerOnMemorize: bit(s1, 5), receiveExtRealtime: bit(s1, 6),
    enableProgramChange: bit(s2, 0), enableBankChange: bit(s2, 1), enableCombiChange: bit(s2, 2),
    enableAftertouch: bit(s2, 3), enableControlChange: bit(s2, 4), noteFilter: ['All', 'Even', 'Odd'][(s2 >> 5) & 3],
    protect: { prog: bit(s3, 0), combi: bit(s3, 1), multi: bit(s3, 2), drums: bit(s3, 3), arp: bit(s3, 4), extControl: bit(s3, 5) },
  };
}

// Korg 7-in-8 packing: one byte holding 7 MSBs (bit 0 = first byte), then up to 7 data bytes.
function decode7(src) {
  const out = [];
  for (let i = 0; i < src.length; i += 8) {
    const msb = src[i];
    for (let j = 1; j < 8 && i + j < src.length; j++) out.push(src[i + j] | (((msb >> (j - 1)) & 1) << 7));
  }
  return Uint8Array.from(out);
}
function encode7(src) {
  const out = [];
  for (let i = 0; i < src.length; i += 7) {
    const chunk = src.slice(i, i + 7);
    out.push(chunk.reduce((m, b, j) => m | ((b >> 7) << j), 0), ...Array.from(chunk, (b) => b & 0x7f));
  }
  return Uint8Array.from(out);
}

function parse(msg) {
  if (msg[0] !== 0xf0 || msg[msg.length - 1] !== 0xf7) return null;
  if (msg[1] === 0x7e && msg[3] === 0x06 && msg[4] === 0x02) {
    const ok = msg[5] === KORG && msg[6] === MODEL;
    return { kind: 'inquiry', ok, channel: msg[2] & 0x0f, label: ok ? (msg[8] === 9 ? 'microX' : 'X50') + ' found' : 'Other device' };
  }
  if (msg[1] !== KORG || msg[3] !== MODEL) return null;
  const func = msg[4];
  let label = FUNC[func] || 'Unknown 0x' + func.toString(16);
  if (ERRORS[func] && msg.length > 6) label += ` ${msg[5].toString(16).padStart(2, '0')}: ${ERRORS[func][msg[5]] || 'unknown reason'}`;
  if (func === 0x4e && msg.length > 6) label += ' to ' + (MODE_NAMES[msg[5]] || msg[5]);
  return { kind: DUMPS.has(func) ? 'dump' : 'status', func, channel: msg[2] & 0x0f, label, names: names(msg) };
}

// Bank select + program change for Program/Combi bank 0-4 (A-E). MSB 00 with Bank Map KORG, 3F with GM(2):
// under GM, MSB 00 means the GM bank G, which is not a Combi bank.
const programChange = (ch, bank, num, bankMap) =>
  [[0xb0 | ch, 0, bankMap === 'GM' ? 0x3f : 0], [0xb0 | ch, 32, bank & 0x7f], [0xc0 | ch, num & 0x7f]];

// Every item in a dump as { name, data } (data = the item's raw 8-bit bytes).
function items(msg) {
  const it = ITEM[msg[4]];
  if (!it) return [];
  const data = decode7(msg.slice(it.hdr, msg.length - 1));
  const out = [];
  for (let o = 0; o + it.size <= data.length; o += it.size)
    out.push({ name: String.fromCharCode(...data.slice(o, o + 16)).replace(/[^\x20-\x7e]/g, '?').trimEnd(), data: data.slice(o, o + it.size) });
  return out;
}
const names = (msg) => items(msg).map((i) => i.name);

// Cut an All-data dump into the separate dump messages it is made of (same bytes the X50 sends for each).
function splitAll(msg) {
  const data = decode7(msg.slice(7, msg.length - 1));
  let o = 0;
  return ALL.map(([func, b6, len]) => {
    const h = b6 < 0 ? [...head(msg[2], func), 0] : [...head(msg[2], func), 0, b6, 0];
    const m = Uint8Array.from([...h, ...encode7(data.slice(o, o + len)), 0xf7]);
    o += len;
    return m;
  });
}

// The 8 timbres of a Combi (544 raw bytes), or n = 16 tracks of a Multi (1220): 28-byte records from offset 128.
// Located by matching Combi A000 "StereophonicKeys" against the original editor's screen; Multi per Korg TABLE 3.
// ponytail: only program, bank, volume, pan are mapped; pan 0 = RND is from one sample (timbre 3 of A000).
function timbres(data, n = 8) {
  return Array.from({ length: n }, (_, i) => {
    const o = 128 + i * 28;
    return { num: data[o], bank: data[o + 1], volume: data[o + 5], pan: data[o + 11] };
  });
}
// Category 0-15: Program byte 110, Combi byte 118 bits 0-3 (bits 4-7 are 0 in all 384 X50 combis).
const category = (kind, data) => data[kind === 'prog' ? 110 : 118] & 0x0f;
// The 16 category names from a Global dump (0x51: 6-byte header, 850 raw; Program names at 328, Combi at 584,
// 16 chars each); "Category 00".."15" without one.
function categoryNames(kind, globalMsg) {
  const g = globalMsg && decode7(globalMsg.slice(6, globalMsg.length - 1)), o = kind === 'prog' ? 328 : 584;
  return Array.from({ length: 16 }, (_, i) => (g && String.fromCharCode(...g.slice(o + 16 * i, o + 16 * i + 16)).replace(/[^\x20-\x7e]/g, '?').trim()) ||
    'Category ' + String(i).padStart(2, '0'));
}
const panText = (p) => (p === 0 ? 'RND' : (p < 64 ? 'L' : p > 64 ? 'R' : 'C') + String(p).padStart(3, '0'));

// Read one parameter out of an item's raw bytes. The params-*.js tables are lists of these field specs:
//   { off, name, group, id: [paramId, subId], min, max, values }  plus optionally
//   bits: [lo, hi]  part of the byte      bytes: n  n-byte number, big-endian unless le: true
//   signed: true    two's complement      len: n    raw byte block (names, effect blocks)
function field(data, f) {
  if (f.len) return data.slice(f.off, f.off + f.len);
  let v = 0, w = 8 * (f.bytes || 1);
  for (let i = 0; i < (f.bytes || 1); i++) v |= data[f.off + i] << (8 * (f.le ? i : (f.bytes || 1) - 1 - i));
  if (f.bits) { w = f.bits[1] - f.bits[0] + 1; v = (v >> f.bits[0]) & ((1 << w) - 1); }
  return f.signed && v >> (w - 1) ? v - (1 << w) : v;
}

// Split a .syx blob into complete F0..F7 messages.
function split(bytes) {
  const out = [];
  for (let i = 0, s = -1; i < bytes.length; i++) {
    if (bytes[i] === 0xf0) s = i;
    else if (bytes[i] === 0xf7 && s >= 0) { out.push(bytes.slice(s, i + 1)); s = -1; }
  }
  return out;
}

function selfTest() {
  const eq = (a, b, m) => { if (JSON.stringify(Array.from(a)) !== JSON.stringify(Array.from(b))) throw new Error(m); };
  const raw = Uint8Array.from({ length: 444 }, (_, i) => (i * 37) & 0xff);
  const enc = encode7(raw);
  eq([enc.length], [508], 'encoded program length');
  if (enc.some((b) => b > 0x7f)) throw new Error('8-bit byte in SysEx data');
  eq(decode7(enc), raw, 'round trip');
  eq(request(0, 0x1c, 1, 5), [0xf0, 0x42, 0x30, 0x7a, 0x1c, 0x21, 5, 0, 0xf7], 'single program request');
  eq(request(2, 0x1c, 1), [0xf0, 0x42, 0x32, 0x7a, 0x1c, 0x11, 0, 0, 0xf7], 'bank request');
  eq(request(0, 0x10), [0xf0, 0x42, 0x30, 0x7a, 0x10, 0, 0xf7], 'current program request');
  const prog = new Uint8Array(444); prog.set(Array.from('InitlProgramA000', (c) => c.charCodeAt(0)));
  const msg = Uint8Array.from([...head(0, 0x40), 0, ...encode7(prog), 0xf7]);
  eq([msg.length], [515], 'current program message length matches the editor (0x203)');
  eq(parse(msg).names, ['InitlProgramA000'], 'name');
  eq([split(Uint8Array.from([1, ...msg, 2, ...INQUIRY])).length], [2], 'split');
  const combi = new Uint8Array(544); combi.set([100, 2, 0, 0, 0, 84, 0, 0, 0, 0, 0, 0], 128 + 2 * 28);
  eq([JSON.stringify(timbres(combi)[2])], ['{"num":100,"bank":2,"volume":84,"pan":0}'], 'timbre 3');
  const multi = new Uint8Array(1220); multi.set([7, 5, 0, 0, 0, 99, 0, 0, 0, 0, 0, 30], 128 + 15 * 28);
  eq([timbres(multi, 16).length, JSON.stringify(timbres(multi, 16)[15])], [16, '{"num":7,"bank":5,"volume":99,"pan":30}'], 'multi track 16');
  eq([panText(0), panText(64), panText(1), panText(127)], ['RND', 'C064', 'L001', 'R127'], 'pan text');
  eq(request(0, 0x34), [0xf0, 0x42, 0x30, 0x7a, 0x34, 0, 0, 0, 0xf7], 'all arpeggio patterns request');
  eq(request(0, 0x34, -1, 250), [0xf0, 0x42, 0x30, 0x7a, 0x34, 0x40, 1, 0x7a, 0xf7], 'single arpeggio pattern request');
  eq(request(0, 0x1e), [0xf0, 0x42, 0x30, 0x7a, 0x1e, 0, 0, 0, 0xf7], 'all ext.control request');
  eq(request(0, 0x1e, -1, 63), [0xf0, 0x42, 0x30, 0x7a, 0x1e, 1, 63, 0, 0xf7], 'single ext.control request');
  const named = (size, n, nm) => { const d = new Uint8Array(size * n); for (let i = 0; i < n; i++) d.set(Array.from((nm + i).padEnd(16), (c) => c.charCodeAt(0)), i * size); return d; };
  for (const [func, size, n] of [[0x48, 1220, 2], [0x52, 4112, 2], [0x69, 320, 251], [0x6e, 40, 64]]) {
    const m = Uint8Array.from([...head(0, func), 0, 0, 0, ...encode7(named(size, n, 'Item')), 0xf7]);
    eq([items(m).length, items(m)[1].name], [n, 'Item1'], 'names of 0x' + func.toString(16));
  }
  const allRaw = new Uint8Array(ALL.reduce((s, a) => s + a[2], 0));
  eq([allRaw.length], [838034], 'all-data raw length');
  allRaw.set(Array.from('LastMulti'.padEnd(16), (c) => c.charCodeAt(0)), allRaw.length - 156160 + 1220 * 127);
  const all = Uint8Array.from([...head(0, 0x50), 0, 0, ...encode7(allRaw), 0xf7]);
  eq([all.length], [957762], 'all-data message length matches the editor (0xE9D42)');
  const parts = splitAll(all);
  eq(parts.map((m) => m.length), [979, 187987, 91804, 79589, 79589, 79589, 64960, 64960, 64960, 64960, 178478], 'all-data sections');
  eq([items(parts[10])[127].name, parts[6][6]], ['LastMulti', 0x10], 'all-data multi 127 / program bank A');
  const fd = Uint8Array.from([0x12, 0xfe, 0b01000101]);
  eq([field(fd, { off: 0, bytes: 2 }), field(fd, { off: 0, bytes: 2, le: true }), field(fd, { off: 1, signed: true }),
    field(fd, { off: 2, bits: [6, 6] }), field(fd, { off: 2, bits: [0, 2] }), field(fd, { off: 2, bits: [0, 2], signed: true })],
  [0x12fe, 0xfe12, -2, 1, 5, -3], 'field');
  eq(request(0, 0x12), [0xf0, 0x42, 0x30, 0x7a, 0x12, 0xf7], 'mode request has no reserved byte');
  eq(request(0, 0x16), [0xf0, 0x42, 0x30, 0x7a, 0x16, 0, 0xf7], 'current multi request');
  eq(modeChange(0, MODES.combiPlay), [0xf0, 0x42, 0x30, 0x7a, 0x4e, 0, 0xf7], 'mode change combi play');
  eq(modeChange(15, MODES.global), [0xf0, 0x42, 0x3f, 0x7a, 0x4e, 6, 0xf7], 'mode change global, ch 16');
  eq(writeRequest(0, 'prog', 3, 127), [0xf0, 0x42, 0x30, 0x7a, 0x11, 3, 127, 0xf7], 'program write D127');
  eq(writeRequest(0, 'combi', 2, 5), [0xf0, 0x42, 0x30, 0x7a, 0x1a, 2, 5, 0xf7], 'combi write C005');
  eq(writeRequest(0, 'multi', 9, 64), [0xf0, 0x42, 0x30, 0x7a, 0x17, 0, 64, 0xf7], 'multi write 064');
  eq([-1, 128, -8192, 8191, 0, 5].map((v) => val14(v)), [[0x7f, 0x7f], [1, 0], [0x40, 0], [0x3f, 0x7f], [0, 0], [0, 5]], '*19 value format');
  for (const v of [-8192, -129, -1, 0, 1, 127, 128, 8191]) eq([unval14(...val14(v))], [v], '*19 round trip ' + v);
  const pc = paramChange(1, MODES.progEdit, 10, 2, -3);
  eq(pc, [0xf0, 0x42, 0x31, 0x7a, 0x41, 3, 0, 10, 0, 2, 0x7f, 0x7d, 0xf7], 'parameter change');
  eq([JSON.stringify(parseParamChange(pc))], ['{"channel":1,"mode":3,"id":10,"sub":2,"value":-3}'], 'parameter change parse');
  const cap = [0xf0, 0x42, 0x30, 0x7a, 0x42, 0x00, 0x06, 0x57, 0x1f, 0x00, 0x02, 0, 0, 0, 0, 0, 0x00, 0, 0x04, 0, 0, 0, 0x21, 0, 0, 0, 0xf7];
  const md = parseMode(cap);
  eq([md.mode, md.modeName, md.prog.bank, md.prog.num, md.combi.bank, md.combi.num, md.multi.num, md.extControl.on],
    [0, 'Combi play', 0, 0, 0, 0, 0, false], 'mode data: real capture');
  eq([md.localControl, md.midiClock, md.bankMap, md.powerOnMemorize, md.receiveExtRealtime],
    [true, 'Auto', 'GM', false, true], 'mode data: setting byte 1 (0x57)');
  eq([md.enableProgramChange, md.enableBankChange, md.enableCombiChange, md.enableAftertouch, md.enableControlChange, md.noteFilter],
    [true, true, true, true, true, 'All'], 'mode data: setting byte 2 (0x1F)');
  eq([Object.values(md.protect).some(Boolean)], [false], 'mode data: nothing protected');
  const cap3 = cap.slice(); cap3[16] = 3;
  eq([parseMode(cap3).combi.num, parseMode(cap3).combi.bank, parseMode(cap3).mode], [3, 0, 0], 'mode data after Program Change 3 (Combi A003)');
  eq([parse(Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x24, 0x01, 0xf7])).label], ['LOAD ERROR 01: destination does not exist'], 'load error label');
  eq([parse(Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x26, 0x00, 0xf7])).label], ['FORMAT ERROR 00: data length is wrong'], 'format error label');
  eq([parse(Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x22, 0x28, 0xf7])).label], ['WRITE ERROR 28: another type of error'], 'write error label');
  eq([parse(Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x23, 0xf7])).label], ['LOAD COMPLETED'], 'ack label');
  eq(programChange(0, 2, 3, 'KORG').flat(), [0xb0, 0, 0, 0xb0, 32, 2, 0xc0, 3], 'bank select KORG map');
  eq(programChange(1, 1, 7, 'GM').flat(), [0xb1, 0, 0x3f, 0xb1, 32, 1, 0xc1, 7], 'bank select GM map');
  eq([categoryNames('combi', null)[15], category('combi', Uint8Array.from({ length: 544 }, () => 0x3b))], ['Category 15', 11], 'category fallback / low nibble');
  return 'codec self-check passed';
}

if (typeof module !== 'undefined') {
  module.exports = { request, parse, split, splitAll, items, timbres, panText, field, encode7, decode7, selfTest, INQUIRY, FUNC,
    MODES, MODE_NAMES, ERRORS, modeChange, writeRequest, paramChange, parseParamChange, parseMode, programChange, val14, unval14,
    category, categoryNames };
  if (require.main === module) {
    console.log(selfTest());
    const dumps = require('../scripts/local-dumps.js');
    if (!dumps) console.log('checks on real sounds skipped: no local dumps (see CONTRIBUTING.md)');
    else {
    // Categories on real X50 data: banks A named with the Global dump.
    const fs = require('fs'), path = require('path'), rd = (f) => fs.readFileSync(path.join(dumps, f));
    const g = rd('global.syx'), cat = (kind, f, nums) => {
      const it = items(rd(f)), n = categoryNames(kind, g);
      return nums.map((i) => it[i].name + ': ' + n[category(kind, it[i].data)]);
    };
    const got = [...cat('prog', 'progA.syx', [0, 1, 3, 4, 5, 6, 7]), ...cat('combi', 'combiA.syx', [0, 9, 10, 11])];
    const want = ['Portamento Pad: SlowSynth', 'StereoPiano mf/f: Keyboard', 'Session Strings: Strings', 'Mashed Kit: Drums',
      'HardPulse Bass: Bass', 'Session Brass: Brass', 'Jazz Organ 1: Organ',
      'StereophonicKeys: Keyboard', 'Trumpets&Strings: Orchestral', 'Analog 101: Synth', 'Triton Voices: Pads'];
    if (JSON.stringify(got) !== JSON.stringify(want)) throw new Error('categories: ' + got.join(', '));
    console.log('category check passed: ' + got.join(', '));
    // Multi tracks of the real backup agree with Korg's TABLE 3 field offsets (params-multi.js).
    const { MULTI_PARAMS } = require('./params-multi.js');
    const multis = items(rd('multiAll.syx'));
    const get = (d, t, name) => field(d, MULTI_PARAMS.find((f) => f.track === t && f.name === name));
    for (const mu of multis) timbres(mu.data, 16).forEach((v, i) => {
      const want = ['Program', 'Bank', 'Volume', 'Pan'].map((nm) => get(mu.data, i + 1, nm));
      if ([v.num, v.bank, v.volume, v.pan].join() !== want.join()) throw new Error(mu.name + ' track ' + (i + 1));
    });
    console.log(`multi tracks match TABLE 3 in all ${multis.length} multis`);
    }
  }
}
