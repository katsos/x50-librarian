// Offline edits for documented Global, Drum Kit and Arpeggio Pattern fields. Never sends MIDI.
'use strict';

(function (root) {
  const tables = typeof module !== 'undefined'
    ? {
        global: require('./params-global.js').GLOBAL_PARAMS,
        drumKit: require('./params-global.js').DRUMKIT_PARAMS,
        arpPattern: require('./params-global.js').ARP_PATTERN_PARAMS,
      }
    : { global: GLOBAL_PARAMS, drumKit: DRUMKIT_PARAMS, arpPattern: ARP_PATTERN_PARAMS };
  const sizes = { global: 850, drumKit: 4112, arpPattern: 320 };
  const keySize = 32, keyOffset = 16, stepSize = 6, stepOffset = 32;

  function check(kind, data) {
    if (!tables[kind] || !(data instanceof Uint8Array) || data.length !== sizes[kind])
      throw new RangeError('Expected a decoded ' + kind + ' item of ' + sizes[kind] + ' bytes');
  }

  function editableField(kind, f) {
    if (!tables[kind].includes(f)) return false;
    // ponytail: tone-bit ids 0A–15 have an unverified storage order; Global scale octave order is unconfirmed.
    return f.name !== 'Tone Enable' && f.group !== 'User Scale';
  }

  function findField(kind, name, selectors = {}) {
    if (!tables[kind] || typeof name !== 'string' || !selectors || typeof selectors !== 'object')
      throw new TypeError('Invalid field selector');
    const keys = Object.keys(selectors);
    if (keys.some((key) => !['key', 'step', 'tone', 'scale', 'note', 'slot'].includes(key)))
      throw new TypeError('Unsupported field selector');
    const matches = tables[kind].filter((f) => f.name === name &&
      keys.every((key) => f[key] === selectors[key]));
    if (matches.length !== 1 || !editableField(kind, matches[0]))
      throw new RangeError(matches.length ? 'Field is ambiguous or not safely editable' : 'Unknown or unsupported field');
    return matches[0];
  }

  function resolveField(kind, selector) {
    if (typeof selector === 'string') return findField(kind, selector);
    if (selector && typeof selector === 'object' && editableField(kind, selector)) return selector;
    if (selector && typeof selector === 'object' && typeof selector.name === 'string') {
      const { name, ...selectors } = selector;
      return findField(kind, name, selectors);
    }
    throw new RangeError('Field is not a documented editable field');
  }

  function setField(data, kind, selector, value) {
    check(kind, data);
    const f = resolveField(kind, selector);
    const widthBytes = f.len || f.bytes || 1;
    if (!Number.isInteger(f.off) || f.off < 0 || f.off + widthBytes > data.length)
      throw new RangeError('Field outside item');
    const out = data.slice();
    if (f.len) {
      if (typeof value !== 'string' || value.length > f.len || /[^\x20-\x7e]/.test(value))
        throw new RangeError('Invalid name');
      out.set(Array.from(value.padEnd(f.len), (ch) => ch.charCodeAt(0)), f.off);
      return out;
    }

    const width = f.bits ? f.bits[1] - f.bits[0] + 1 : 8 * widthBytes;
    const min = f.signed ? -(2 ** (width - 1)) : 0;
    const max = f.signed ? 2 ** (width - 1) - 1 : 2 ** width - 1;
    const inValues = f.values && typeof f.values === 'object' &&
      Object.prototype.hasOwnProperty.call(f.values, value);
    if (f.name === 'Bus Select' && !inValues) throw new RangeError('Reserved Bus Select value');
    if (!Number.isInteger(value) || (value < Math.max(min, f.min == null ? min : f.min) ||
        value > Math.min(max, f.max == null ? max : f.max)) && !inValues)
      throw new RangeError('Value outside field range');

    let encoded = value < 0 ? value + 2 ** width : value;
    if (f.bits) {
      const shift = f.bits[0], mask = (2 ** width - 1) << shift;
      let original = 0;
      for (let i = 0; i < widthBytes; i++)
        original |= data[f.off + i] << (8 * (f.le ? i : widthBytes - i - 1));
      encoded = (original & ~mask) | (encoded << shift);
    }
    for (let i = 0; i < widthBytes; i++) {
      const shift = 8 * (f.le ? i : widthBytes - i - 1);
      out[f.off + i] = Math.floor(encoded / 2 ** shift) & 255;
    }
    return out;
  }

  function setName(data, kind, value) {
    if (kind !== 'drumKit' && kind !== 'arpPattern')
      throw new RangeError('Names are supported for Drum Kits and Arpeggio Patterns');
    return setField(data, kind, 'Name', value);
  }

  function setCategoryName(data, category, slot, value) {
    if (category !== 'program' && category !== 'combi')
      throw new RangeError('Category must be program or combi');
    if (!Number.isInteger(slot) || slot < 0 || slot > 15) throw new RangeError('Invalid category slot');
    return setField(data, 'global', { name: category === 'program' ? 'Program Category Name' : 'Combi Category Name', slot }, value);
  }

  function copyItem(kind, source, destination) {
    check(kind, source); check(kind, destination);
    return source.slice();
  }

  function checkIndex(index, count, label) {
    if (!Number.isInteger(index) || index < 0 || index >= count) throw new RangeError('Invalid ' + label);
  }

  function copyKey(source, destination, fromKey, toKey) {
    check('drumKit', source); check('drumKit', destination);
    checkIndex(fromKey, 128, 'source key');
    checkIndex(toKey, 128, 'destination key');
    const out = destination.slice(), from = keyOffset + fromKey * keySize, to = keyOffset + toKey * keySize;
    out.set(source.slice(from, from + keySize), to);
    return out;
  }

  function copyStep(source, destination, fromStep, toStep) {
    check('arpPattern', source); check('arpPattern', destination);
    checkIndex(fromStep, 48, 'source step');
    checkIndex(toStep, 48, 'destination step');
    const out = destination.slice(), from = stepOffset + fromStep * stepSize, to = stepOffset + toStep * stepSize;
    out.set(source.slice(from, from + stepSize), to);
    return out;
  }

  function selfTest() {
    const assert = (ok, message) => { if (!ok) throw new Error(message); };
    const equal = (a, b, message) => assert(a.length === b.length && a.every((v, i) => v === b[i]), message);
    const throws = (fn, message) => {
      let didThrow = false;
      try { fn(); } catch (_) { didThrow = true; }
      assert(didThrow, message);
    };
    const bytes = (length, seed) => Uint8Array.from({ length }, (_, i) => (seed + i * 37) & 255);

    const global = bytes(850, 17);
    const tune = setField(global, 'global', 'Master Tune', -50);
    assert(tune[0] === 206 && global[0] === 17 && tune[1] === global[1], 'signed Global field and source preservation');
    equal(setField(global, 'global', tables.global.find((f) => f.name === 'Master Tune'), -50),
      tune, 'actual table field spec accepted');
    const renamedCategory = setCategoryName(global, 'program', 3, 'Keys');
    assert(String.fromCharCode(...renamedCategory.slice(328 + 3 * 16, 328 + 4 * 16)) === 'Keys            ', 'category name padding');
    throws(() => setField(global, 'global', { name: 'User Octave Scale', scale: 0, note: 0 }, 1), 'scale ordering must remain unsupported');

    const kit = bytes(4112, 29), kitTarget = bytes(4112, 91);
    const keyCopy = copyKey(kit, kitTarget, 2, 7), keyFrom = 16 + 2 * 32, keyTo = 16 + 7 * 32;
    equal(keyCopy.slice(keyTo, keyTo + 32), kit.slice(keyFrom, keyFrom + 32), 'whole key copy preserves its raw record');
    assert(keyCopy[0] === kitTarget[0] && kitTarget[keyTo] !== keyCopy[keyTo], 'key copy leaves inputs and other bytes unchanged');
    const namedKit = setName(kitTarget, 'drumKit', 'Offline Kit');
    assert(String.fromCharCode(...namedKit.slice(0, 16)) === 'Offline Kit     ', 'kit name edit');
    const bus = tables.drumKit.find((f) => f.name === 'Bus Select' && f.key === 7);
    assert(setField(kit, 'drumKit', bus, 12)[bus.off] === 12, 'documented Bus Select value accepted');
    throws(() => setField(kit, 'drumKit', bus, 2), 'reserved Bus Select value rejected');

    const pattern = bytes(320, 43), patternTarget = bytes(320, 113);
    const type = setField(pattern, 'arpPattern', { name: 'Type' }, 2);
    assert((type[16] & 0x0c) === 8 && (type[16] & 0x33) === (pattern[16] & 0x33), 'pattern documented bitfield preserves neighboring bits');
    const stepCopy = copyStep(pattern, patternTarget, 3, 9), stepFrom = 32 + 3 * 6, stepTo = 32 + 9 * 6;
    equal(stepCopy.slice(stepTo, stepTo + 6), pattern.slice(stepFrom, stepFrom + 6), 'whole step raw copy');
    assert(stepCopy[stepTo - 1] === patternTarget[stepTo - 1], 'step copy does not alter adjacent steps');
    const patternCopy = copyItem('arpPattern', pattern, patternTarget);
    equal(patternCopy, pattern, 'whole pattern copy preserves every byte');
    assert(patternCopy !== pattern && patternTarget[0] !== patternCopy[0], 'whole copy returns an independent result');
    throws(() => setField(pattern, 'arpPattern', { name: 'Tone Enable', step: 0, tone: 0 }, 1), 'unverified tone mapping must remain unsupported');
    throws(() => copyStep(pattern, patternTarget, 48, 0), 'step bounds');
    throws(() => setField(pattern, 'arpPattern', { name: 'Length' }, 49), 'field range');
    throws(() => setName(pattern, 'arpPattern', 'Name longer than sixteen'), 'name length');
    throws(() => setField(new Uint8Array(319), 'arpPattern', { name: 'Length' }, 1), 'item size');
    return 'global-edit self-check passed';
  }

  const api = { findField, setField, setName, setCategoryName, copyKit: (source, destination) => copyItem('drumKit', source, destination),
    copyPattern: (source, destination) => copyItem('arpPattern', source, destination), copyKey, copyStep, selfTest };
  root.X50GlobalEdit = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);

if (typeof module !== 'undefined' && require.main === module) console.log(module.exports.selfTest());
