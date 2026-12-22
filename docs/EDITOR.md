# Parameter pages

The standalone renderer shows the Program, Combi and Multi parameter-table groups, including oscillator,
pitch, filter, amp, LFO, arpeggiator, effects, and Combi timbre or Multi track settings. Combi has eight
timbres; Multi has sixteen tracks. Values and labels come from the tables, not a complete recreation of
Korg's graphical editor. Effect parameter blocks are raw hex, not decoded effect controls.

Run `node scripts/serve.js` and open <http://localhost:8765/editor-preview.html> in Chrome. All items
are made up by `app/sample.js`, not X50 sounds. Select an item and
page; the live checkbox enables a **fake** message log. This page never requests MIDI access or sends MIDI.

![Editor, made-up data](screenshots/editor-desktop.png)

## Editing and integration

`renderEditor(el, { kind, data, timbre, live, onChange })` takes a decoded single item (`Uint8Array` of
444, 544 or 1220 bytes); `timbre` is a one-based timbre/track number. It retains a private copy for edits;
changing `data` identity or `kind` resets that copy. Controls are disabled unless `live` is true and an
`onChange` callback is supplied. Names, fields without a parameter ID, raw effect blocks, and the shared
Bank/Program parameter are always read-only. Other scalar IDs are enabled in the fake preview, subject to
table ranges and destination-dependent tone-adjust limits. The tables contain inferred and unverified
offsets and IDs; a shown control is not proof of hardware behavior.

Load `codec.js`, `params-program.js`, `params-combi.js`, `params-multi.js` and `editor.js` in that order.
The callback receives `{ mode, id, sub, value, message }`; mode is Program Edit 3, Combi Edit 1 or Multi 4.
The generated message uses MIDI channel 1 (zero-based channel 0); the integrating page must build a new
`paramChange` with its actual configured channel. It must ensure the corresponding sound and mode are
selected, and gate all edits beyond mixer volume/pan on the user's explicit choice. Do not send directly:
enqueue **one** `41` at a time through the existing `want` / `pump` queue and wait for `23` or `24` before
the next. After a dump wait 300 ms before the next request. Handle a NAK, timeout or sound change by
refreshing/reconciling the edit buffer; the renderer's private copy is not an acknowledgment or a cache
update. No memory writes or dump transmission are implemented here.

The main page loads the same renderer under **Editor** for Program, Combi and Multi.
Its controls are read-only by default. **Enable offline edits** changes the selected
loaded bank and marks it modified; **Live parameter edits — untested on a real
X50** is separately off by default. A live edit also modifies the offline bank,
and queues the edit-buffer change on the selected connected X50. A `24` or timeout
locks the transport until reload and resynchronization. Save the library explicitly.
The utility actions copy documented fields only and do not send MIDI.

`node app/editor.js` checks the model and byte encoding. To exercise the preview in headless Chrome,
serve `app` on port 18765 (for example `python -m http.server 18765 --bind 127.0.0.1 --directory app`) and
run `node scripts/editor-e2e.js`. Override `CHROME` or `EDITOR_URL` if needed.

## Manual hardware checks

Not yet tried on hardware. See the consolidated [owner checklist](MANUAL-TESTS.md)
and inspect `out/page.log` after a test.
