# Offline compare and utility operations

These modules are wired into the main page's Compare and Editor views. They never access MIDI
or write the X50. The preview also loads files locally in the browser.

![Comparison of two synthetic libraries](screenshots/compare-preview.png)

## Compare

Run `node scripts/serve.js` and open `http://localhost:8765/compare-preview.html`. Pick two `.syx` files and
click **Compare files**. Identical means every raw byte matches in the same slot. A move means an exact raw
byte match at another slot of the same kind; same-slot exact matches are consumed first, then moves, then
remaining same-slot differences, then unmatched slots. Duplicate sounds are matched deterministically, not
identified by name. A changed sound moved to another slot cannot be identified as a move.

Changes list the named fields and raw values from the parameter tables, including indices for repeated
fields. Byte blocks are hex; differences in unmapped bits are listed by byte offset. Effect block bytes
are not decoded into effect-specific parameter names. The Global octave scale ordering and arpeggio tone
bit ordering retain the existing tables' unverified assumptions.

The parser accepts complete X50 All, Global, Program, Combi, Multi, Drum Kit, Arpeggio Pattern and Ext.Control
all/bank dumps, Program/Combi single dumps, and current Program/Combi/Multi edit-buffer dumps. It rejects
unknown single-item Multi/Drum/Arp/Ext headers, malformed lengths, duplicate slots, non-dump messages and
microX All dumps rather than guessing. Current edit buffers have the separate slot `Edit buffer`. An All dump
includes Global and the documented X50 sections, but not Ext.Control.

To integrate, load `codec.js`, all four `params-*.js` scripts, then `compare.js` in the same page. Call
`LibraryCompare.parseLibrary(Uint8Array)` for a file or pass decoded arrays of
`{kind, slot, name, data: Uint8Array}` directly to `LibraryCompare.compare(left, right)`. Kinds are `prog`,
`combi`, `multi`, `global`, `drum`, `arp`, `ext`. Each result has `status`, `left`, `right`, `parameters`
and `unknown`. A parameter has `group`, `name`, `indices`, `left` and `right`; byte-block values are arrays.
Never insert item names or parameter values into HTML without escaping.

## Utility operations

Load the Program, Combi and Multi parameter tables, followed by `utility-ops.js`. Methods return a new
`Uint8Array`; neither input is modified. Use the result as an **offline draft**, not a MIDI message.

| Method | Scope |
|---|---|
| `copyOscillator(source, destination, from, to)` | Program OSC 1/2 documented paired fields |
| `swapOscillators(data)` | Program OSC 1 and 2 documented paired fields |
| `copyInsertEffect(kind, source, destination)` | Program, Combi or Multi IFX documented fields |
| `copyMasterEffect(kind, source, destination, from, to)` | Program, Combi or Multi MFX 1/2 documented fields |
| `swapMasterEffects(kind, data)` | MFX 1 and 2 within one item |
| `copyArpeggiator(kind, source, destination, from, to)` | Program arp 1, Combi/Multi arp A=1 or B=2 |

`kind` is `prog`, `combi` or `multi`, and both items must have that kind's exact decoded size. Invalid inputs
throw. The integration must choose source and destination explicitly and update its draft with the returned
array; it must not send data as a side effect. Cross-kind copies are not supported.

Only documented fields and bits are copied: unknown/reserved bits are preserved. OSC 1's drum-kit setting
has no OSC 2 counterpart and is preserved. IFX copies its documented parameters and output settings;
MFX copies the selected effect's parameters, type, switch, return and (where present) control channel, not
the shared chain or EQ. Arp copies the selected pattern settings and zones, not shared tempo, switches,
knob controls or timbre assignments. These scopes are explicit because full utility-command semantics and
complete block boundaries are not established. **Multi Copy From Combination is omitted**: Combi and Multi
status/channel semantics differ and the full conversion is not documented. Do not copy entire ranges to
approximate it.

## Verification and manual checks

- `node app/compare.js` and `node app/utility-ops.js`: synthetic self-checks.
- `node scripts/compare-e2e.js`: headless Chrome selects synthetic SysEx files, verifies all five categories,
  parameter and move details, and invalid-file reporting; it regenerates the screenshot above.
- Local ignored factory Program A, Combi A, Multi and All dumps were parsed and compared to themselves;
  none of their bytes were added to tests or git.
- No real X50 test or MIDI operation was performed. You can compare known backups offline and inspect
  the result now. After a later, separately approved supervised write to a disposable slot, you should
  check whether copied oscillator, IFX, MFX and arpeggiator settings sound as expected. No write is approved
  by this document.
