// Global page: Global dump (51) and read-only System settings from mode data (42).
// Nothing here sends anything to the X50. Runs in the browser (after codec.js and params-global.js) and in node
// (`node app/global.js` runs a synthetic self-check).
'use strict';
if (typeof module !== 'undefined') Object.assign(globalThis, require('./codec.js'), require('./params-global.js'));

// One scope so only renderGlobal and globalRows become browser globals.
const [renderGlobal, globalRows] = (() => {
const TABS = ['Basic', 'System MIDI', 'Category Name', 'User Scale'];
const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const onOff = (b) => (b ? 'On' : 'Off');
const show = (f, v) => (typeof f.values === 'object' ? f.values[v] ?? v : f.values === 'cent' ? v + ' cent' : f.values === 'shown 1~8' ? v + 1 : v);
const text = (d, f) => String.fromCharCode(...field(d, f)).trimEnd();

// tab name -> [[section, [[name, value], ...]], ...]. data = the 850 raw Global bytes (or null), synth = parseMode().
function globalRows(data, synth) {
  const P = GLOBAL_PARAMS, group = (g) => P.filter((f) => f.group === g).map((f) => [f.name, String(show(f, field(data, f)))]);
  const cents = (fs) => fs.map((f) => String(field(data, f)).padStart(3)).join(' ').padEnd(47); // the short G9 row stays in the columns
  // System settings are not in the Global dump: Korg puts them in the mode data's Global block.
  const sys = synth && [
    ['MIDI', [['MIDI Channel', String(synth.channel + 1)], ['Local Control', onOff(synth.localControl)], ['MIDI Clock', synth.midiClock],
      ['Bank Map', synth.bankMap === 'GM' ? 'GM(2)' : 'KORG'], ['Receive Ext. Realtime Commands', onOff(synth.receiveExtRealtime)],
      ['Power On Mode', synth.powerOnMemorize ? 'Memorize' : 'Reset']]],
    ['MIDI Filter', [['Program Change', synth.enableProgramChange], ['Bank Change', synth.enableBankChange],
      ['Combination Change', synth.enableCombiChange], ['Aftertouch', synth.enableAftertouch], ['Control Change', synth.enableControlChange]]
      .map(([n, b]) => [n, b ? 'Enabled' : 'Disabled']).concat([['Note Filter', synth.noteFilter]])],
    ['Memory Protect', [['Program', 'prog'], ['Combination', 'combi'], ['Multi', 'multi'], ['Drum Kit', 'drums'],
      ['Arpeggio Pattern', 'arp'], ['Ext. Control', 'extControl']].map(([n, k]) => [n, onOff(synth.protect[k])])],
  ];
  if (!data) return { 'System MIDI': sys };
  const keys = P.filter((f) => f.name === 'User All-Notes Scale');
  return {
    Basic: [['Global', group('Global')], ['Controllers', group('Controllers')]],
    'System MIDI': sys,
    'Category Name': ['Program', 'Combi'].map((t) => [t === 'Combi' ? 'Combination' : t,
      P.filter((f) => f.name === t + ' Category Name').map((f) => [String(f.slot).padStart(2, '0'), text(data, f)])]),
    // ponytail: 12 values per row, not one row per note; 320 rows would bury the page. Octave order unverified (params-global.js).
    'User Scale': [
      ['User Octave Scale, cents: ' + NOTES.join(' '), Array.from({ length: 16 }, (_, s) =>
        ['Scale ' + (s + 1), cents(P.filter((f) => f.name === 'User Octave Scale' && f.scale === s))])],
      ['User All-Notes Scale, cents', Array.from({ length: 11 }, (_, o) => {
        const row = keys.slice(o * 12, o * 12 + 12);
        return [`C${o - 1} – ${NOTES[row.length - 1]}${o - 1}`, cents(row)];
      })],
    ],
  };
}

let tab = 0, last = null;
function control(f, raw, onChange, label) {
  const wrap = document.createElement('span'), error = document.createElement('span');
  const choices = typeof f.values === 'object' || f.values === 'shown 1~8';
  const input = document.createElement(choices ? 'select' : 'input');
  input.setAttribute('aria-label', label);
  if (f.len) {
    input.type = 'text'; input.value = raw;
  } else if (choices) {
    for (let n = f.min; n <= f.max; n++) {
      if (typeof f.values === 'object' && !Object.prototype.hasOwnProperty.call(f.values, n)) continue;
      const option = document.createElement('option');
      option.value = String(n); option.textContent = String(show(f, n)); input.append(option);
    }
    if (raw < f.min || raw > f.max || (typeof f.values === 'object' && !Object.prototype.hasOwnProperty.call(f.values, raw))) {
      const option = document.createElement('option');
      option.value = String(raw); option.textContent = String(raw) + ' (unsupported stored value)';
      option.disabled = true; input.append(option);
    }
    input.value = String(raw);
  } else {
    input.type = 'number'; input.min = f.min; input.max = f.max; input.step = 1; input.value = raw;
  }
  input.disabled = typeof onChange !== 'function';
  error.setAttribute('role', 'alert');
  function validate() {
    const value = f.len ? input.value : input.value === '' ? NaN : Number(input.value);
    const invalid = f.len ? value.length > f.len || /[^\x20-\x7e]/.test(value) :
      !Number.isInteger(value) || value < f.min || value > f.max ||
      (typeof f.values === 'object' && !Object.prototype.hasOwnProperty.call(f.values, value));
    if (invalid) throw new RangeError(f.len ? `Use up to ${f.len} printable ASCII characters` : `Unsupported value for ${f.name}`);
    return value;
  }
  function report(message) {
    error.textContent = message;
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
  try { validate(); } catch (e) { report(e.message); }
  input.onchange = () => {
    try { const value = validate(); onChange(f, value); report(''); }
    catch (e) { report(e.message || String(e)); }
  };
  wrap.append(input, error);
  return wrap;
}
// el gets its own tablist (built once, so a focused tab keeps focus across renders) and a panel rebuilt on each call.
// Editable changes are reported as (GLOBAL_PARAMS field, raw string or integer); the caller owns the data.
function renderGlobal(el, msg, synth, options = {}) {
  last = [el, msg, synth, options];
  if (!el.firstChild) {
    el.innerHTML = '<div role="tablist" aria-label="Global pages"></div><div role="tabpanel" id="globalPanel" class="glob"></div>';
    el.firstChild.append(...TABS.map((name, i) => {
      const b = document.createElement('button');
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'globalPanel'); b.id = 'globalTab' + i; b.textContent = name;
      b.onclick = () => { tab = i; renderGlobal(...last); };
      return b;
    }));
  }
  for (const [i, b] of Array.from(el.firstChild.children).entries()) b.setAttribute('aria-selected', i === tab);
  const data = msg && decode7(msg.slice(6, msg.length - 1));
  const panel = el.lastChild, sections = globalRows(data, synth)[TABS[tab]];
  panel.setAttribute('aria-labelledby', 'globalTab' + tab);
  if (!sections) {
    panel.textContent = tab === 1 ? 'Not read yet: these come from the X50\'s mode data. Connect the X50 (⚙).'
      : 'Global not read yet: connect the X50 or open a .syx file (⚙).';
    return;
  }
  panel.replaceChildren(...sections.flatMap(([title, rows]) => {
    const h = document.createElement('h3'), dl = document.createElement('dl');
    h.textContent = title;
    dl.append(...rows.map(([n, v]) => {
      const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
      dt.textContent = n;
      let f;
      if (options.editable && tab === 0)
        f = GLOBAL_PARAMS.find((p) => p.group === title && p.name === n);
      if (options.editable && tab === 2)
        f = GLOBAL_PARAMS.find((p) => p.name === (title === 'Program' ? 'Program' : 'Combi') + ' Category Name' && p.slot === Number(n));
      if (f) dd.append(control(f, f.len ? String.fromCharCode(...field(data, f)).replace(/ +$/, '') : field(data, f), options.onChange,
        tab === 2 ? title + ' category ' + n : n));
      else dd.textContent = v;
      d.append(dt, dd);
      return d;
    }));
    return [h, dl];
  }));
}
return [renderGlobal, globalRows];
})();

if (typeof module !== 'undefined') {
  module.exports = { renderGlobal, globalRows };
  if (require.main === module) {
    const assert = require('assert');
    class Element {
      constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.value = ''; this.textContent = ''; }
      set innerHTML(_) { this.children = [new Element('div'), new Element('div')]; }
      set textContent(value) { this._text = value; this.children = []; }
      get textContent() { return this._text; }
      get firstChild() { return this.children[0]; }
      get lastChild() { return this.children[this.children.length - 1]; }
      append(...children) { this.children.push(...children); }
      replaceChildren(...children) { this.children = children; }
      setAttribute(name, value) { this.attributes[name] = String(value); }
    }
    globalThis.document = { createElement: (tag) => new Element(tag) };
    const data = new Uint8Array(850); data.fill(32, 328, 840); data[2] = 3; data[4] = 0xc0;
    const msg = Uint8Array.from([0xf0, 0x42, 0x30, 0x7a, 0x51, 0, ...encode7(data), 0xf7]);
    const rows = globalRows(data, null);
    assert.strictEqual(rows.Basic[0][1].find(([n]) => n === 'Velocity Curve')[1], '4');
    assert.strictEqual(rows['User Scale'][1][1].at(-1)[0], 'C9 – G9');
    const synth = { channel: 0, localControl: true, midiClock: 'Auto', bankMap: 'GM', protect: {} };
    const el = new Element('main'), changes = [], click = (i) => el.firstChild.children[i].onclick();
    const find = (label) => {
      const walk = (node) => node.attributes['aria-label'] === label ? node :
        node.children.map(walk).find(Boolean);
      return walk(el.lastChild);
    };
    renderGlobal(el, msg, null);
    assert.strictEqual(find('Master Tune'), undefined);
    renderGlobal(el, msg, synth, { editable: true, onChange: (f, v) => changes.push([f, v]) });
    const tune = find('Master Tune'), curve = find('Velocity Curve'), multi = find('Multi Mode');
    tune.value = '-50'; tune.onchange();
    assert.deepStrictEqual(changes.pop(), [GLOBAL_PARAMS.find((f) => f.name === 'Master Tune'), -50]);
    tune.value = '51'; tune.onchange();
    assert.strictEqual(tune.attributes['aria-invalid'], 'true'); assert.strictEqual(changes.length, 0);
    tune.value = ''; tune.onchange(); tune.value = '1.5'; tune.onchange(); assert.strictEqual(changes.length, 0);
    curve.value = '7'; curve.onchange(); assert.strictEqual(changes.pop()[1], 7);
    assert.strictEqual(multi.value, '3'); assert.strictEqual(multi.attributes['aria-invalid'], 'true');
    multi.onchange(); assert.strictEqual(changes.length, 0);
    multi.value = '1'; multi.onchange(); assert.strictEqual(changes.pop()[1], 1);
    click(1); assert.strictEqual(find('Master Tune'), undefined);
    assert.strictEqual(el.lastChild.children[1].children[0].lastChild.textContent, '1');
    click(2);
    const category = find('Program category 02');
    category.value = 'Keys'; category.onchange();
    assert.deepStrictEqual(changes.pop(), [GLOBAL_PARAMS.find((f) => f.name === 'Program Category Name' && f.slot === 2), 'Keys']);
    category.value = 'é'; category.onchange(); assert.strictEqual(category.attributes['aria-invalid'], 'true');
    category.value = '12345678901234567'; category.onchange(); assert.strictEqual(changes.length, 0);
    click(3); assert.strictEqual(find('Program category 02'), undefined);
    click(0);
    renderGlobal(el, msg, null, { editable: true, onChange: () => { throw new Error('Rejected'); } });
    const rejected = find('Master Tune'); rejected.value = '2'; rejected.onchange();
    assert.strictEqual(rejected.attributes['aria-invalid'], 'true');
    assert.strictEqual(el.lastChild.children[1].children[0].lastChild.lastChild.lastChild.textContent, 'Rejected');
    renderGlobal(el, msg, null, { editable: true });
    assert.strictEqual(find('Master Tune').disabled, true);
    console.log('global self-check passed');
  }
}
