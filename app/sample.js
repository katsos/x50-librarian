// Made-up Program / Combi / Multi items for previews and self-checks. Every field sits at the value nearest to zero that
// Korg's tables allow; these are not real sounds and must not be sent to a synth.
'use strict';
if (typeof module !== 'undefined') Object.assign(globalThis, require('./editor.js'));

function sampleItem(kind, name) {
  const table = { prog: PROGRAM_PARAMS, combi: COMBI_PARAMS, multi: MULTI_PARAMS }[kind];
  let data = new Uint8Array({ prog: 444, combi: 544, multi: 1220 }[kind]);
  for (const f of table) {
    if (f.off === undefined) continue;
    if (f.len) { if (/name/i.test(f.name)) data = applyField(data, f, f.off === 0 ? name : ''); continue; }
    const part = f.timbre || f.track, value = f.name === 'Volume' && part ? (part === 3 ? 84 : 127) : 0;
    data = applyField(data, f, Math.min(Math.max(value, f.min ?? value), f.max ?? value));
  }
  return { name, data };
}
if (typeof module !== 'undefined') module.exports = { sampleItem };
