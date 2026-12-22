// Performance panel. The caller supplies send(bytes); this module never accesses MIDI devices.
'use strict';
const [renderPerform, localControlMessages, renderAbout] = (() => {
  const byte = (value, max, name) => {
    if (!Number.isInteger(value) || value < 0 || value > max) throw new RangeError(name);
    return value;
  };
  const channelByte = (channel) => byte(channel, 15, 'channel');
  const cc = (channel, number, value) => [0xb0 | channelByte(channel), byte(number, 127, 'CC'), byte(value, 127, 'value')];
  // MIDI Local Control is CC 122; X50 response and persistence are unconfirmed.
  function localControlMessages(channel, initialLocalControl) {
    channelByte(channel);
    if (typeof initialLocalControl !== 'boolean') throw new TypeError('initialLocalControl must be known');
    return { start: cc(channel, 122, 0), exit: cc(channel, 122, initialLocalControl ? 127 : 0) };
  }
  function renderAbout(el, version) {
    el.replaceChildren();
    const heading = document.createElement('h2'), text = document.createElement('p');
    heading.textContent = 'About X50 Librarian';
    text.textContent = 'Version: ' + (version || 'not specified');
    el.append(heading, text);
  }
  function renderPerform(el, { send, channel = 0, knobCC = {} }) {
    if (typeof send !== 'function') throw new TypeError('send must be a function');
    channelByte(channel);
    if (!knobCC || typeof knobCC !== 'object' || Array.isArray(knobCC)) throw new TypeError('knobCC must be a bank map');
    const mappings = Object.create(null);
    for (const [bank, values] of Object.entries(knobCC)) {
      if (!['A', 'B', 'C'].includes(bank) || !Array.isArray(values) || values.length !== 4)
        throw new TypeError('knobCC banks must contain four entries');
      mappings[bank] = Array.from(values, value => value === null ? null : byte(value, 119, 'knob CC'));
    }
    el.replaceChildren();
    const section = document.createElement('section');
    section.className = 'perform';
    section.innerHTML = `<h2>Performance</h2>
      <div class="perform-controls">
        <label>Pitch bend <input data-control="bend" type="range" min="0" max="16383" value="8192"></label>
        <label>Modulation <input data-control="mod" type="range" min="0" max="127" value="0"></label>
        <button type="button" data-control="panic">All Sound Off</button>
      </div>
      <div class="perform-controls"><label>Realtime select
        <select data-control="bank"><option>A</option><option>B</option><option>C</option></select></label>
        <span data-control="mapping-status"></span>
      </div>
      <div class="perform-controls" data-control="knobs"></div>
      <div class="perform-controls"><label><input type="checkbox" disabled> Arpeggiator on/off</label>
        <label>Pattern <select disabled><option>Mapping unconfirmed</option></select></label>
        <span>Arpeggiator channel-message mapping unconfirmed.</span>
      </div>
      <p>Keyboard A0–C8 (MIDI 21–108); drag to play. Velocity 100.</p>
      <div class="perform-scroll"><div class="perform-keys" aria-label="On-screen keyboard"></div></div>`;
    const controls = section.querySelector('[data-control="knobs"]');
    const bank = section.querySelector('[data-control="bank"]');
    const mappingStatus = section.querySelector('[data-control="mapping-status"]');
    const knobs = [];
    for (let i = 1; i <= 4; i++) {
      const label = document.createElement('label');
      label.textContent = 'Knob ' + i + ' ';
      const input = document.createElement('input');
      input.type = 'range'; input.min = 0; input.max = 127; input.value = 64;
      input.addEventListener('input', () => {
        const mapping = mappings[bank.value];
        if (mapping && mapping[i - 1] !== null) send(cc(channel, mapping[i - 1], Number(input.value)));
      });
      knobs.push(input);
      label.append(input); controls.append(label);
    }
    const showBank = () => {
      const mapping = mappings[bank.value];
      knobs.forEach((input, i) => { input.disabled = !mapping || mapping[i] === null; });
      mappingStatus.textContent = mapping && mapping.some(value => value !== null)
        ? 'Caller-supplied CC mappings; X50 behavior unconfirmed.'
        : 'No CC mappings supplied; knobs unavailable.';
    };
    bank.addEventListener('change', showBank);
    showBank();
    const bend = section.querySelector('[data-control="bend"]');
    bend.addEventListener('input', () => {
      const n = Number(bend.value);
      send([0xe0 | channel, n & 127, n >> 7]);
    });
    const centerBend = () => {
      if (bend.value !== '8192') { bend.value = '8192'; send([0xe0 | channel, 0, 64]); }
    };
    bend.addEventListener('change', centerBend);
    bend.addEventListener('pointercancel', centerBend);
    section.querySelector('[data-control="mod"]').addEventListener('input', (e) => send(cc(channel, 1, Number(e.target.value))));
    section.querySelector('[data-control="panic"]').addEventListener('click', () => {
      releaseAll();
      send(cc(channel, 120, 0));
    });
    const keyboard = section.querySelector('.perform-keys'), active = new Map(), counts = new Map();
    const noteOn = (pointer, note) => {
      if (active.get(pointer) === note) return;
      noteOff(pointer);
      active.set(pointer, note);
      const count = counts.get(note) || 0;
      counts.set(note, count + 1);
      if (!count) {
        keyboard.querySelector(`[data-note="${note}"]`).classList.add('pressed');
        send([0x90 | channel, note, 100]);
      }
    };
    const noteOff = (pointer) => {
      const note = active.get(pointer);
      if (note === undefined) return;
      active.delete(pointer);
      if (note === null) return;
      const count = counts.get(note) - 1;
      if (count) counts.set(note, count);
      else {
        counts.delete(note);
        keyboard.querySelector(`[data-note="${note}"]`).classList.remove('pressed');
        send([0x80 | channel, note, 0]);
      }
    };
    function releaseAll() { for (const pointer of [...active.keys()]) noteOff(pointer); }
    // ponytail: fixed piano velocity; touch pressure is not consistently available.
    for (let note = 21; note <= 108; note++) {
      const key = document.createElement('button');
      key.type = 'button'; key.dataset.note = note;
      key.className = 'perform-key ' + ([1, 3, 6, 8, 10].includes(note % 12) ? 'black' : 'white');
      key.setAttribute('aria-label', 'MIDI note ' + note);
      keyboard.append(key);
    }
    keyboard.addEventListener('pointerdown', (event) => {
      const key = event.target.closest('[data-note]');
      if (!key || event.button !== 0) return;
      event.preventDefault(); keyboard.setPointerCapture(event.pointerId);
      noteOn(event.pointerId, Number(key.dataset.note));
    });
    keyboard.addEventListener('pointermove', (event) => {
      if (!active.has(event.pointerId)) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      const key = target && target.closest('[data-note]');
      if (key && keyboard.contains(key)) noteOn(event.pointerId, Number(key.dataset.note));
      else { noteOff(event.pointerId); active.set(event.pointerId, null); }
    });
    keyboard.addEventListener('pointerup', (event) => noteOff(event.pointerId));
    keyboard.addEventListener('pointercancel', (event) => noteOff(event.pointerId));
    keyboard.addEventListener('lostpointercapture', (event) => noteOff(event.pointerId));
    keyboard.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      const key = event.target.closest('[data-note]');
      if (!key) return;
      event.preventDefault();
      noteOn('keyboard', Number(key.dataset.note));
    });
    keyboard.addEventListener('keyup', (event) => {
      if (event.key === ' ' || event.key === 'Enter') { event.preventDefault(); noteOff('keyboard'); }
    });
    keyboard.addEventListener('focusout', () => noteOff('keyboard'));
    const blur = () => { releaseAll(); centerBend(); };
    window.addEventListener('blur', blur);
    el.append(section);
    return () => { blur(); window.removeEventListener('blur', blur); section.remove(); };
  }
  return [renderPerform, localControlMessages, renderAbout];
})();

if (typeof module !== 'undefined') {
  module.exports = { renderPerform, localControlMessages, renderAbout };
  if (require.main === module) {
    const assert = require('assert');
    assert.deepStrictEqual(localControlMessages(3, true), { start: [0xb3, 122, 0], exit: [0xb3, 122, 127] });
    assert.deepStrictEqual(localControlMessages(15, false).exit, [0xbf, 122, 0]);
    assert.throws(() => localControlMessages(16, true), RangeError);
    assert.throws(() => localControlMessages(0, undefined), TypeError);
    console.log('perform self-check passed');
  }
}
