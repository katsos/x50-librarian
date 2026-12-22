# What the original X50 Editor does, and where we stand

Inventory of every function of Korg's X50 Editor, set against this app. Written in our own words.
Last updated 2026-12-09.

**Sources**

- Korg's Editor / Plug-In Editor manual (installed with the editor). Its page 25, "Utility commands", did not
  survive our text extraction, so the command list below was taken from the menu names inside the editor's DLL.
- Tab and control names inside the editor's DLL.
- Korg's MIDI Implementation (parameter tables, already encoded in `app/params-*.js`).
- Screenshots of the MULTI and GLOBAL pages.

**Not read yet:** the X50 Operation Guide and Parameter Guide. Korg's site asks you to accept a licence before the
download, so they have to be downloaded by hand. Until then the per-parameter meaning (value ranges as shown on
screen, effect parameter names) is marked *needs Parameter Guide*.

**Status**

| Mark | Meaning |
|---|---|
| done | on `main` |
| done* | on `main`, not yet tried on the real X50 |
| partly | some of it on `main` |
| building | on a branch or open PR, not merged |
| missing | not started |
| out | will not be built |

**What it needs from the synth** (this decides which approval each item needs)

| Mark | Meaning |
|---|---|
| R | only reads from the X50, or selects a sound |
| L | changes the sound being played (edit buffer, parameter change `41`). Nothing is stored |
| W | overwrites the X50's memory |
| – | no synth needed |

Approved so far: R everywhere, L for mixer volume and pan (Combi; the Multi mixer was merged with the same controls). No W has ever been sent.

---

## 1. Whole-window functions

| Function | Original editor | Needs | Us |
|---|---|---|---|
| Find the X50, pick MIDI ports | Software Setup: MIDI input / output | R | done (Preferences → MIDI, with auto-find) |
| Sync at start-up | Reads everything, shows a progress dialog | R | building: 11 sections plus an All snapshot with a progress bar |
| Mode buttons | COMBI, PROG, MULTI, GLOBAL | R | done*: all four, and a button also changes the mode on the X50 |
| Browser | Full-size sound list, OK loads the choice | R | done as a permanent side list; a click selects at once |
| Small Browser | Compact list beside the edit page | R | same list |
| Search by name | not in the original | – | done (across all loaded banks) |
| Bank Select view | List by bank | R | done (bank keys A B C D GM) |
| Category Select view | List by category | R | done* (BANK / CATEGORY toggle, names from Global) |
| Name display | Current program / combi / multi name | R | done |
| On-screen keyboard | 88 keys, pitch-bend and mod wheels, glissando by dragging | L | building: Performance page, fake-tested only |
| Realtime controls | SELECT A / B / C and knobs 1–4 | L | building: selector and controls exist; knobs disabled without independently supplied mappings |
| Arpeggiator switch and pattern picker | On/Off, pattern menu on the Play page | L | building: displayed disabled; mappings unconfirmed |
| Follow the synth | Panel changes show in the editor | R | done for Combi volume and pan; done* for the rest of selection |
| All Sound Off | Utility menu | L | building: Performance page, fake-tested only |
| Auto Local Control | Sets Local Control at start, restores it at exit | L | partly: manual on/off only; automatic switching and restoration are not implemented |
| Save Default | Stores Software Setup as the start-up default | – | done in effect (ports are remembered) |
| Restore Data | Sends back the snapshot taken at start-up | W | building: exact connection All snapshot, fake-tested only |
| Total Recall | Stores the data inside a DAW song | – | out (no plug-in version) |
| Plug-in hosting (VST / AU / RTAS) | The Plug-In Editor | – | out |
| About | Version box | – | building: About view |

## 2. Files

| Function | Original editor | Needs | Us |
|---|---|---|---|
| Load | One program, a bank, or everything (`.X1prog`, `.Xbankprog`, `.Xall`) | – | missing; formats not decoded |
| Save | Same file types | – | missing; formats not decoded |
| Import | Triton-family / KARMA `.PCG`, with conversion | – | missing; format not decoded |
| Export | `.PCG` for Triton-family / KARMA | – | missing |
| Open `.syx` | not in the original | – | building: validated sections / All dump, including offline reopen |
| Save library as `.syx` | not in the original | – | building: loaded sections, with an explicit warning when incomplete; preserves Ext.Control if present |

## 3. Transfer commands (Utility menu)

| Command | Needs | Us |
|---|---|---|
| Receive All | R | done* (Preferences → Library → Read everything) |
| Receive Prog (bank) / Receive 1 Prog | R | done, automatic |
| Receive Combi (bank) / Receive 1 Combi | R | done, automatic |
| Receive Multi / Receive 1 Multi | R | all Multis: done, automatic; single: missing |
| Receive Global Data | R | done, automatic |
| Receive Drum Kit | R | building: automatic all-kit read and read-only view |
| Receive Arpeggio Pattern | R | building: automatic all-pattern read and read-only view |
| Receive ExtControl Data | R | out (microX only; the X50 answers but has no such feature) |
| Transmit All | W | building: confirmed All dump, fake-tested only |
| Transmit Prog / Transmit 1 Prog | W | building: bank and single, fake-tested only |
| Transmit Combi / Transmit 1 Combi | W | building: bank and single, fake-tested only |
| Transmit Multi / Transmit 1 Multi | W | missing |
| Transmit Global Data, Drum Kit, Arpeggio Pattern | W | missing |

## 4. Write and organise

The Write dialogs ask for three things: category, new name, destination.

| Command | Needs | Us |
|---|---|---|
| Write Program | W | missing |
| Write Combination | W | missing |
| Write Multi | W | missing |
| Write Global Setting | W | missing |
| Write Drum Kits | W | missing |
| Write Arpeggio Patterns | W | missing |
| Rename (program, combi, multi through Write; Drum Kit; Arpeggio Pattern) | W | building: offline only |
| Copy a sound to another slot (Write to a new destination) | W | building: Program, Combi, Multi, Drum Kit and Arpeggio Pattern offline only |
| Reorder / swap slots, edit a bank offline | W to apply | building: Program, Combi and Multi offline only |
| Compare two libraries or files | – | building: loaded library vs file or two files; byte and documented-field differences |

## 5. Program mode

Pages as named in the editor. Parameter tables for all of them exist in `app/params-program.js`.

| Page | What is on it | Needs | Us |
|---|---|---|---|
| Play | Performance Editor (8 sliders: octave, pitch stretch, OSC balance, amp level, attack, decay, IFX balance, MFX balance), overview with page jump, arpeggiator | L | building: overview links to parameter pages; eight relative Play controls show unknown and remain disabled; separate performance panel |
| Basic | Oscillator mode (single / double / drums), voice assign, multisample high / low with velocity switch, drum kit choice, scale | L | building: table-based Editor |
| Pitch | Tune, bend range, pitch EG, portamento, pitch modulation | L | building: table-based Editor |
| Filter | Type (LPF resonant / LPF+HPF), cutoff, resonance, filter EG, keyboard track, modulation | L | building: table-based Editor |
| Amp | Level, pan, amp EG, keyboard track, modulation, for Amp 1 and Amp 2 | L | building: table-based Editor |
| LFOs | OSC1 and OSC2, LFO 1 and 2: wave, frequency, fade, sync | L | building: table-based Editor |
| Arpeggiator | Pattern, resolution, octave, gate, velocity, swing, sort, latch, key sync, keyboard, scan zone | L | building: table-based Editor |
| Controller setup | SW1 / SW2 assign and mode, Knob 1–4 B assign | L | building: table-based Editor |
| Insert FX | Effect choice, on/off, bus routing, sends, effect parameters | L | partly: table-based fields; effect parameter decoding *needs Parameter Guide* |
| Master FX | MFX 1, MFX 2, routing, return levels, Master EQ | L | partly: table-based fields; effect parameter decoding *needs Parameter Guide* |
| Utility | Copy Oscillator, Swap Oscillator, Copy Insert Effect, Copy / Swap Master Effect, Copy Arpeggiator | – | building: offline documented-field operations |
| EG graphics | Drag the envelope points with the mouse | – | building: offline Filter and Amp EG for both oscillators; pointer and keyboard; normalized 0–99 times, not seconds; Pitch EG remains table-only |

The Editor is read-only by default. Offline edits modify the loaded bank; live edits
are off by default and are untested on a real X50 beyond mixer volume.

## 6. Combination mode

8 timbres. Tables in `app/params-combi.js`.

| Page | What is on it | Needs | Us |
|---|---|---|---|
| Play / Mixer | Per timbre: program, pan, volume | L | done: program name, pan, fader, plus mute and solo (ours, done by volume) |
| Change a timbre's program | Program picker per timbre | – | building: offline Editor picker for the selected timbre, using loaded Program A–D names; unknown banks preserved until explicitly replaced |
| Timbre parameters | Status (INT / Off / EXT / EX2), MIDI channel, bank for EXT, OSC select, force OSC mode, portamento, transpose, detune, bend range, delay, scale | L | building: table-based per-timbre Editor |
| Key zone / Velocity zone | Top and bottom key and velocity, slopes | L | building: table-based per-timbre Editor |
| MIDI filter | Per timbre: program change, aftertouch, damper, portamento switch, joystick, ribbon, knobs, foot, other controllers | L | building: table-based per-timbre Editor |
| Arpeggiator | Arp A and B, timbre assignment, scan zones | L | building: table-based Editor |
| Insert FX | Bus per timbre, sends, drum-kit IFX patch, effect | L | partly: table fields; effect parameters raw |
| Master FX | MFX 1 / 2, routing, Master EQ | L | partly: table fields; effect parameters raw |
| Utility | Copy Insert Effect, Copy / Swap Master Effect, Copy Arpeggiator, Drum Kit IFX Patch | – | partly: offline IFX, MFX and arp copies; Drum Kit IFX Patch missing |

## 7. Multi mode

16 tracks. Tables in `app/params-multi.js`. Song Select picks the multi.

| Page | What is on it | Needs | Us |
|---|---|---|---|
| Play / Mixer | 16 tracks (two banks of 8 with a track shift switch): program, pan, volume | L | done*: list, select (mode change + Song Select), 16 strips with live volume, pan, mute, solo. Track ids 1–16 are from Korg's table, not yet confirmed on hardware |
| Change a track's program | Program picker per track | – | building: offline Editor picker for the selected track using loaded Program A–D names; unknown banks preserved until explicitly replaced |
| Track parameters, zones, MIDI filter, arpeggiator, IFX, MFX | Same set as a Combi timbre, per track | L | building: table-based per-track Editor; effect parameters raw |
| Utility | Copy From Combination, effect copies | – | partly: offline IFX/MFX/arp copies; Copy From Combination missing |

## 8. Global mode

Tables in `app/params-global.js`.

| Page | What is on it | Needs | Us |
|---|---|---|---|
| Software Setup | MIDI ports, Auto Local Control, Total Recall, Import / Export | – | ports done; rest see sections 1–2 |
| Basic | Master tune, key transpose, velocity curve, convert position, auto arpeggiator, memory protect | W (global is stored) | building: documented dump fields editable offline; memory protect remains mode data, read-only |
| MIDI | Global channel, local control, clock, filters for program change / bank / aftertouch / exclusive, Bank Map | W | done, read-only (from the mode data) |
| Foot / Controller | Foot switch and pedal assign, damper and foot switch polarity | W | building: offline edits on the Basic tab |
| User Scale | 16 octave scales and one all-notes scale; Copy Scale | W | shown read-only; octave order unconfirmed |
| Category Name | Program and Combi category names | W | building: offline editing, used by the Category view |
| Drum Kit | Per key: high / low drum sample, velocity switch, tune, level, pan, exclusive group, bus, sends; Copy Drum Kit, Copy Key Setup, Rename | W | building: documented fields, rename, whole-kit and whole-key copy offline |
| Arpeggio Pattern | Type, length, octave motion, fixed note, tone grid per step, pitch, gate, velocity, flam; Copy / Insert / Delete Step, Copy Pattern, Rename | W | building: documented fields, rename, whole-pattern and whole-step copy offline; tone grid and insert/delete remain unverified |
| Ext. Control | Controller sets | – | out (microX only) |

## 9. Things we have that the original does not

- Runs in the browser on Mac and Windows; nothing to install.
- Automatic background loading with pacing found on the real X50; instant list from a local cache.
- `.syx` open and save.
- Mute and solo in the Combi mixer.
- Up / Down keys step through the list.
- A MIDI log.

## 10. Open questions that affect the plan

1. **No write has been tested.** Everything marked W waits for one supervised test on a slot you do not care about.
2. **Live editing beyond the mixer** needs your go-ahead (it only touches the sound being played, but it is more than volume and pan).
3. **Start-up load:** seven bank dumps (about 8 s, list usable after 1 s) or one All dump (about 15 s, nothing usable until it ends).
4. **Korg's own file formats and PCG** are not decoded. Supporting them is a separate reverse-engineering job.
5. **Operation Guide and Parameter Guide** still to be read; effect parameter names and on-screen value texts depend on them.

## 11. Roadmap (decided 2026-12-08: librarian first)

Each step is its own pull request.

1. ~~Category view and search in the Program and Combi lists (R).~~ Done (PR 19).
2. Multi, Global, Drum Kit and Arpeggio Pattern in the library, shown read-only (R). Done.
3. Full backup to one file and open it again offline (–). Done.
4. One supervised write test on a slot that does not matter (W). Done 2026-12-22.
5. Rename, copy, move and swap sounds; send single sounds and banks (W). Done; confirmed on hardware for single sounds and a Program bank.
6. Restore the snapshot taken at connection; Transmit All (W). Built, never tried on hardware: see the [full-memory write test](MANUAL-TESTS.md#full-memory-write-test-open).
7. Table-based edit pages, performance and Compare are integrated and fake-tested;
   the untested live setting remains off and needs approval beyond mixer volume/pan.
8. Offline Global / Drum Kit / Arpeggio editing is building; legacy format specimens,
   Copy From Combination, effect parameter decoding, and unverified rhythm operations remain future work.

## 12. To check on the real X50

What has been confirmed and what is still open is kept in one place: the table in [Manual tests](MANUAL-TESTS.md).

### Backup format

An All dump is decoded into its eleven X50 section dumps when opened; raw section data is preserved, rather
than the original All message framing. Unsupported message types, unknown single-item ranges, malformed
framing, invalid lengths and duplicate sections are rejected before the library changes. microX All and
other unverified microX shapes are not supported; an Ext.Control `6E` section is retained if present.
