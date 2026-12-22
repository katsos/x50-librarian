// Parameter pages over one decoded item. This module never opens MIDI or sends messages.
'use strict';
if (typeof module !== 'undefined') Object.assign(globalThis, require('./codec.js'), require('./params-program.js'),
  require('./params-combi.js'), require('./params-multi.js'));

const [renderEditor, editorRows, applyField, renderProgramOverview, applyProgramSelection] = (() => {
const TABLES = { prog: PROGRAM_PARAMS, combi: COMBI_PARAMS, multi: MULTI_PARAMS };
const MODES_EDIT = { prog: 3, combi: 1, multi: 4 };
const SIZES = { prog: 444, combi: 544, multi: 1220 };
// ponytail: table order follows dump offsets, not the editor's page order.
const rank = (g) => g === 'Name' ? 0 : g === 'Common' ? 1 : /^OSC \d$/.test(g) ? 2 :
  /Pitch/.test(g) ? 3 : /Filter/.test(g) ? 4 : /Amp|Output/.test(g) ? 5 : /LFO/.test(g) ? 6 :
  /^(Timbre|Track)/.test(g) ? 7 : /Arpeggiator/.test(g) ? 8 : /Insert Effect/.test(g) ? 9 : 10;
const show = (f, v) => typeof f.values === 'object' ? f.values[v] ?? v :
  f.values === 'cent' ? v + ' cent' : f.values === 'shown 1~8' ? v + 1 : v;
const isName = (f) => f.len && /name/i.test(f.name);
const isSwitch = (f) => f.bits && f.bits[0] === f.bits[1] && f.values &&
  ((f.values[0] === 'Off' && f.values[1] === 'On') || (f.values[0] === 'Dis' && f.values[1] === 'Ena'));
// ponytail: effect blocks and the shared bank/program parameter need special encodings, not scalar 41 values.
const editable = (f) => !!f.id && !f.len && !((f.timbre || f.track) && (f.name === 'Bank' || f.name === 'Program'));

function applyField(data, f, value) {
  if (!(data instanceof Uint8Array) || !Number.isInteger(f.off) || f.off < 0 ||
      f.off + (f.len || f.bytes || 1) > data.length) throw new RangeError('Field outside item');
  const out = data.slice();
  if (f.len) {
    if (!isName(f) || typeof value !== 'string' || value.length > f.len || /[^\x20-\x7e]/.test(value))
      throw new RangeError('Invalid name');
    out.set(Array.from(value.padEnd(f.len), (c) => c.charCodeAt(0)), f.off);
    return out;
  }
  const width = f.bits ? f.bits[1] - f.bits[0] + 1 : 8 * (f.bytes || 1);
  const lo = f.signed ? -(2 ** (width - 1)) : 0, hi = f.signed ? 2 ** (width - 1) - 1 : 2 ** width - 1;
  if (!Number.isInteger(value) || value < Math.max(lo, f.min ?? lo) || value > Math.min(hi, f.max ?? hi))
    throw new RangeError('Value outside field range');
  let encoded = value < 0 ? value + 2 ** width : value;
  if (f.bits) {
    const mask = (2 ** width - 1) << f.bits[0];
    let original = 0;
    for (let i = 0; i < (f.bytes || 1); i++)
      original |= data[f.off + i] << (8 * (f.le ? i : (f.bytes || 1) - i - 1));
    encoded = (original & ~mask) | (encoded << f.bits[0]);
  }
  for (let i = 0; i < (f.bytes || 1); i++) {
    const shift = 8 * (f.le ? i : (f.bytes || 1) - i - 1);
    out[f.off + i] = Math.floor(encoded / 2 ** shift) & 255;
  }
  return out;
}

function editorRows(kind, data, timbre = 1) {
  if (!TABLES[kind] || !(data instanceof Uint8Array) || data.length !== SIZES[kind]) throw new RangeError('Invalid item');
  if (!Number.isInteger(timbre) || timbre < 1 || timbre > (kind === 'multi' ? 16 : kind === 'combi' ? 8 : 1))
    throw new RangeError('Invalid timbre or track');
  const rows = {};
  for (const f of TABLES[kind]) {
    if ((f.timbre || f.track) && (f.timbre || f.track) !== timbre) continue;
    const group = f.group.replace(/^(Timbre|Track) \d+/, '$1');
    const raw = field(data, f);
    const value = f.len ? isName(f) ? String.fromCharCode(...raw).trimEnd() :
      Array.from(raw, (b) => b.toString(16).padStart(2, '0')).join(' ') : show(f, raw);
    (rows[group] ||= []).push({ spec: f, raw, value: String(value), editable: editable(f) });
  }
  return Object.fromEntries(Object.entries(rows).sort(([a], [b]) => rank(a) - rank(b)));
}

function applyProgramSelection(kind, data, timbre, bank, slot) {
  if (!['combi', 'multi'].includes(kind) || !Number.isInteger(bank) || bank < 0 || bank > 3)
    throw new RangeError('Invalid program bank');
  const rows = editorRows(kind, data, timbre)[kind === 'combi' ? 'Timbre' : 'Track'];
  const bankField = rows.find(r => r.spec.name === 'Bank').spec;
  const programField = rows.find(r => r.spec.name === 'Program').spec;
  return applyField(applyField(data, bankField, bank), programField, slot);
}

const states = new WeakMap();
function renderProgramOverview(el, jump) {
  const heading = document.createElement('h3');
  heading.textContent = 'Program overview';
  const text = document.createElement('p');
  text.textContent = 'Performance Editor controls are relative Play-mode adjustments, not stored absolute parameters. Their current values are unknown; live adjustment is unavailable.';
  const controls = document.createElement('div');
  controls.className = 'editor-overview';
  for (const f of PROGRAM_PLAY_PARAMS.filter(f => f.group === 'Performance Editor')) {
    const label = document.createElement('label'), input = document.createElement('input');
    label.textContent = f.name; input.type = 'text'; input.value = 'Unknown'; input.disabled = true;
    label.append(input); controls.append(label);
  }
  const links = document.createElement('div'); links.className = 'editor-overview';
  for (const [label, group] of [['Basic', 'Common'], ['Pitch', 'Pitch EG'], ['Filter', 'OSC 1 Filter EG'],
    ['Amp', 'OSC 1 Amp EG'], ['LFOs', 'OSC 1 LFO 1'], ['Arpeggiator', 'Arpeggiator'],
    ['Insert FX', 'Insert Effect'], ['Master FX', 'Master Effect']]) {
    if (!PROGRAM_PARAMS.some(f => f.group === group)) continue;
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.onclick = () => jump(group); links.append(b);
  }
  el.replaceChildren(heading, text, controls, links);
}

function renderEnvelope(panel, rows, state, options, rerender) {
  const specs = Object.fromEntries(rows.map(r => [r.spec.name, r.spec]));
  const amp = / Amp EG$/.test(state.tab);
  if (!amp && !/ Filter EG$/.test(state.tab)) return;
  const points = [
    { name: 'Start', level: 'Start Level' },
    { name: 'Attack', time: 'Attack Time', level: 'Attack Level' },
    { name: 'Break', time: 'Decay Time', level: 'Break Point Level' },
    { name: 'Sustain', time: 'Slope Time', level: 'Sustain Level' },
    { name: 'Release', time: 'Release Time', level: amp ? null : 'Release Level' },
  ];
  const wrap = document.createElement('div'), note = document.createElement('p');
  wrap.className = 'editor-envelope-wrap';
  note.textContent = 'Segment lengths show normalized Korg times (0–99) with minimum spacing, not seconds; the sustain hold is illustrative. Drag points or use arrow keys; edits are offline only.';
  if (points.some(p => [p.time, p.level].some(name => name &&
      (field(state.data, specs[name]) < specs[name].min || field(state.data, specs[name]) > specs[name].max))))
    note.textContent += ' Stored values outside their documented range are drawn at the nearest edge until edited.';
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.classList.add('editor-envelope'); svg.setAttribute('viewBox', '0 0 540 220');
  svg.setAttribute('aria-label', state.tab + ' envelope');
  const error = document.createElement('p'); error.setAttribute('role', 'alert');
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  // ponytail: minimum spacing keeps zero-time points draggable; the synth's time curve is unknown.
  const coords = (p, i, data) => {
    const level = p.level ? clamp(field(data, specs[p.level]), specs[p.level].min, specs[p.level].max) : 0;
    const lspec = specs[p.level] || { min: 0, max: 99 };
    const x = points.slice(1, i + 1).reduce((sum, point) =>
      sum + 12 + clamp(field(data, specs[point.time]), 0, 99) / 99 * 110, 20) + (i === 4 ? 20 : 0);
    return [x,
      190 - (level - lspec.min) / (lspec.max - lspec.min) * 160];
  };
  let draft = state.data;
  const line = document.createElementNS(ns, 'polyline'); line.setAttribute('class', 'editor-envelope-line'); svg.append(line);
  const circles = points.map(p => {
    const c = document.createElementNS(ns, 'circle'); c.setAttribute('r', '8');
    c.dataset.egPoint = p.name; c.setAttribute('role', 'button');
    c.setAttribute('tabindex', options.offline && typeof options.onChange === 'function' ? '0' : '-1');
    c.setAttribute('aria-disabled', !(options.offline && typeof options.onChange === 'function'));
    svg.append(c); return c;
  });
  function paint() {
    const positions = points.map((p, i) => coords(p, i, draft));
    positions.splice(4, 0, [positions[3][0] + 20, positions[3][1]]);
    line.setAttribute('points', positions.map(p => p.join(',')).join(' '));
    circles.forEach((c, i) => {
      const p = points[i], [x, y] = coords(p, i, draft);
      c.setAttribute('cx', x); c.setAttribute('cy', y);
      c.setAttribute('aria-label', `${p.name}: ${p.time ? p.time + ' ' + field(draft, specs[p.time]) + ', ' : ''}${p.level ? p.level + ' ' + field(draft, specs[p.level]) : 'fixed level 0'}`);
    });
  }
  function commit(focus) {
    try {
      if (draft.some((v, i) => v !== state.data[i])) {
        options.onChange({ data: draft, offlineOnly: true }); state.data = draft;
      }
      rerender(focus);
    } catch (e) { draft = state.data; paint(); error.textContent = e.message; }
  }
  circles.forEach((c, i) => {
    const p = points[i];
    if (!options.offline || typeof options.onChange !== 'function') return;
    c.onkeydown = e => {
      const name = e.key === 'ArrowLeft' || e.key === 'ArrowRight' ? p.time :
        e.key === 'ArrowUp' || e.key === 'ArrowDown' ? p.level : null;
      if (!name) return;
      e.preventDefault();
      const f = specs[name], delta = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1;
      draft = applyField(draft, f, clamp(field(draft, f) + delta, f.min, f.max)); commit(p.name);
    };
    c.onpointerdown = e => {
      if (e.button !== 0) return;
      e.preventDefault(); c.setPointerCapture(e.pointerId);
      const update = event => {
        const rect = svg.getBoundingClientRect(), x = (event.clientX - rect.left) * 540 / rect.width,
          y = (event.clientY - rect.top) * 220 / rect.height;
        if (p.time) {
          const f = specs[p.time], previous = coords(points[i - 1], i - 1, draft)[0] + (i === 4 ? 20 : 0);
          const v = Math.round((x - previous - 12) / 110 * 99);
          draft = applyField(draft, f, clamp(v, f.min, f.max));
        }
        if (p.level) {
          const f = specs[p.level], v = Math.round(f.min + (190 - y) / 160 * (f.max - f.min));
          draft = applyField(draft, f, clamp(v, f.min, f.max));
        }
        paint();
      };
      c.onpointermove = update;
      c.onpointerup = event => { update(event); c.onpointermove = c.onpointerup = c.onpointercancel = null; commit(p.name); };
      c.onpointercancel = () => { draft = state.data; paint(); c.onpointermove = c.onpointerup = c.onpointercancel = null; };
    };
  });
  paint(); wrap.append(note, svg, error); panel.append(wrap);
}

function renderEditor(el, options) {
  const { kind, data, live = false, onChange } = options;
  let state = states.get(el);
  if (!state || state.kind !== kind || state.source !== data) {
    const previous = state && state.kind === kind ? state : null;
    state = { kind, source: data, data: data.slice(), timbre: options.timbre ?? previous?.timbre ?? 1, tab: previous?.tab ?? null };
    states.set(el, state);
  } else if (options.timbre != null) state.timbre = options.timbre;
  const rows = editorRows(kind, state.data, state.timbre), groups = Object.keys(rows);
  if (options.page && groups.includes(options.page)) state.tab = options.page;
  options = { ...options, page: null };
  if (!groups.includes(state.tab)) state.tab = groups[0];
  const toolbar = document.createElement('div'), tabs = document.createElement('div'), panel = document.createElement('div');
  toolbar.className = 'editor-toolbar'; tabs.className = 'editor-tabs'; panel.className = 'editor-panel';
  tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Parameter pages');
  if (kind !== 'prog') {
    const label = document.createElement('label'), select = document.createElement('select');
    label.textContent = kind === 'combi' ? 'Timbre ' : 'Track ';
    for (let n = 1; n <= (kind === 'combi' ? 8 : 16); n++) {
      const option = document.createElement('option'); option.value = n; option.textContent = n; select.append(option);
    }
    select.value = state.timbre;
    select.onchange = () => { state.timbre = Number(select.value); renderEditor(el, { ...options, timbre: state.timbre }); };
    label.append(select); toolbar.append(label);
  }
  for (const group of groups) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = group;
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', group === state.tab);
    b.onclick = () => { state.tab = group; renderEditor(el, { ...options, timbre: state.timbre }); };
    tabs.append(b);
  }
  panel.setAttribute('role', 'tabpanel');
  if (kind === 'prog') renderEnvelope(panel, rows[state.tab], state, options, focus => {
    renderEditor(el, { ...options, page: null, timbre: state.timbre });
    if (focus) el.querySelector(`[data-eg-point="${focus}"]`)?.focus();
  });
  if (kind !== 'prog' && state.tab === (kind === 'combi' ? 'Timbre' : 'Track')) {
    const label = document.createElement('label'), select = document.createElement('select');
    const bank = rows[state.tab].find(r => r.spec.name === 'Bank'), program = rows[state.tab].find(r => r.spec.name === 'Program');
    label.textContent = 'Program picker (offline)';
    label.className = 'editor-program-picker';
    select.dataset.programPicker = '';
    const value = `${bank.raw}:${program.raw}`;
    const available = options.programs || [];
    if (!available.some(p => `${p.bank}:${p.slot}` === value)) {
      const stored = document.createElement('option'); stored.value = value;
      stored.textContent = `Stored bank ${bank.raw}, slot ${program.raw} (not loaded)`; select.append(stored);
    }
    for (const p of available) {
      const o = document.createElement('option'); o.value = `${p.bank}:${p.slot}`;
      o.textContent = `${'ABCD'[p.bank]}${String(p.slot).padStart(3, '0')} ${p.name}`; select.append(o);
    }
    select.value = value;
    select.disabled = !options.offline || !available.length || typeof onChange !== 'function';
    select.onchange = () => {
      try {
        const selected = available.find(p => `${p.bank}:${p.slot}` === select.value);
        if (!selected) throw new RangeError('Select a loaded program');
        const next = applyProgramSelection(kind, state.data, state.timbre, selected.bank, selected.slot);
        onChange({ data: next, offlineOnly: true }); state.data = next;
        renderEditor(el, { ...options, page: null, timbre: state.timbre });
      } catch (e) { select.setCustomValidity(e.message); select.reportValidity(); select.setCustomValidity(''); select.value = value; }
    };
    label.append(select); panel.append(label);
  }
  for (const row of rows[state.tab]) {
    const f = row.spec, label = document.createElement('label'), name = document.createElement('span');
    name.textContent = f.name; label.append(name);
    let input;
    if (f.len) {
      input = document.createElement('input'); input.type = 'text'; input.value = row.value;
    } else if (isSwitch(f)) {
      input = document.createElement('input'); input.type = 'checkbox'; input.checked = !!row.raw;
    } else if (typeof f.values === 'object') {
      input = document.createElement('select');
      for (let n = f.min; n <= f.max; n++) {
        const o = document.createElement('option'); o.value = n; o.textContent = String(show(f, n)); input.append(o);
      }
      if (row.raw < f.min || row.raw > f.max) {
        const o = document.createElement('option'); o.value = row.raw; o.textContent = row.value + ' (stored)'; input.append(o);
      }
      input.value = row.raw;
    } else {
      input = document.createElement('input'); input.type = 'number'; input.min = f.min; input.max = f.max;
      input.step = 1; input.value = row.raw;
    }
    input.disabled = !live || !row.editable || typeof onChange !== 'function';
    if (typeof f.values === 'string') input.title = f.values;
    input.onchange = () => {
      try {
        const v = input.type === 'checkbox' ? Number(input.checked) : input.value === '' ? NaN : Number(input.value);
        // Destination-specific tone-adjust ranges are narrower than the table's overall limits.
        if (/Tone adjust \d+ value/.test(f.name)) {
          const d = state.data[f.off - 2], max = d <= 15 || d === 18 || d === 19 ? 99 :
            d === 16 ? 199 : d === 17 || d === 21 || d === 22 ? 1200 : d === 20 ? 12 : d === 23 || d === 24 ? 1 : -1;
          if (Math.abs(v) > max) throw new RangeError('Value outside destination range');
        }
        const next = applyField(state.data, f, v), [id, sub] = f.id, mode = MODES_EDIT[kind];
        onChange({ mode, id, sub, value: v, field: f, data: next, message: paramChange(0, mode, id, sub, v) });
        state.data = next;
        renderEditor(el, { ...options, timbre: state.timbre });
      } catch (e) { input.setCustomValidity(e.message); input.reportValidity(); input.setCustomValidity(''); }
    };
    label.append(input); panel.append(label);
  }
  el.replaceChildren(toolbar, tabs, panel);
}
return [renderEditor, editorRows, applyField, renderProgramOverview, applyProgramSelection];
})();

if (typeof module !== 'undefined') {
  module.exports = { renderEditor, editorRows, applyField, renderProgramOverview, applyProgramSelection };
  if (require.main === module) {
    const assert = require('assert'), { sampleItem } = require('./sample.js');
    const prog = sampleItem('prog', 'Sample').data, combi = sampleItem('combi', 'Sample').data;
    assert(editorRows('prog', prog).Common.length > 0);
    assert.strictEqual(editorRows('combi', combi, 3).Timbre.find((r) => r.spec.name === 'Volume').raw, 84);
    assert.strictEqual(editorRows('multi', new Uint8Array(1220), 16).Track[0].spec.track, 16);
    for (const [f, v] of [[{ off: 0, bits: [2, 4], min: 0, max: 7 }, 5],
      [{ off: 0, bits: [2, 3], signed: true, min: -2, max: 1 }, -1],
      [{ off: 0, bits: [0, 13], bytes: 2, min: 0, max: 469 }, 300],
      [{ off: 0, bytes: 2, signed: true, min: -1200, max: 1200 }, -1200],
      [{ off: 0, bytes: 2, le: true, min: 0, max: 65535 }, 0x1234],
      [{ off: 0, len: 4, name: 'Name' }, 'Ab']]) {
      const d = applyField(Uint8Array.from([0xa3, 0xff, 0, 0]), f, v);
      assert.deepStrictEqual(f.len ? String.fromCharCode(...field(d, f)).trimEnd() : field(d, f), v);
      if (f.bits && !f.bytes) assert.strictEqual(d[0] & ~(7 << 2), 0xa3 & ~(7 << 2));
      if (f.bits && f.bytes) assert.strictEqual(d[0] & 0xc0, 0x80);
    }
    assert.throws(() => applyField(new Uint8Array(2), { off: 0, min: 0, max: 10 }, 11), RangeError);
    for (const [kind, size, target] of [['combi', 544, 3], ['multi', 1220, 16]]) {
      const before = new Uint8Array(size).fill(0xa5), offset = 128 + (target - 1) * 28;
      const after = applyProgramSelection(kind, before, target, 3, 127);
      assert.strictEqual(after[offset], 127); assert.strictEqual(after[offset + 1], 3);
      assert(after.every((v, i) => i === offset || i === offset + 1 || v === before[i]));
      assert.throws(() => applyProgramSelection(kind, before, target, 4, 0), RangeError);
      assert.throws(() => applyProgramSelection(kind, before, target, 0, 128), RangeError);
      assert.strictEqual(before[offset + 1], 0xa5);
    }
    for (const group of ['OSC 1 Filter EG', 'OSC 2 Filter EG', 'OSC 1 Amp EG', 'OSC 2 Amp EG']) {
      const before = new Uint8Array(444).fill(0xa5);
      const row = editorRows('prog', before)[group].find(r => r.spec.name === 'Attack Time');
      const after = applyField(before, row.spec, 42);
      assert.strictEqual(field(after, row.spec), 42);
      assert(after.every((v, i) => i === row.spec.off || v === before[i]));
    }
    assert.deepStrictEqual(paramChange(0, 1, 1, 2, -1), [240, 66, 48, 122, 65, 1, 0, 1, 0, 2, 127, 127, 247]);
    assert.deepStrictEqual(paramChange(0, 3, 0, 1, 128).slice(10, 12), [1, 0]);
    assert.deepStrictEqual(paramChange(0, 4, 16, 1, -8192).slice(10, 12), [64, 0]);
    console.log('editor self-check passed');
  }
}
