# Open tasks

Most useful first. Each one is meant to be its own pull request.

## Needs an X50

1. **Whole-memory write: Transmit All and Restore.** Never tried. Step-by-step
   [procedure](MANUAL-TESTS.md#full-memory-write-test-open). Risky: use a synth whose contents you can lose.
2. **Combi bank write.** Program banks work. Step 8 of the [manual tests](MANUAL-TESTS.md).
3. **Pan, mute, solo, fader double-click and category view.** Quick, writes nothing to memory. Step 2.
4. **Live parameter edits in the Editor.** Only volume is confirmed. Step 10.
5. **Performance page:** keyboard, pitch bend, modulation, Local Control. Step 5. The knob and arpeggiator controls are
   disabled because their mappings are unknown.
6. **Order of tone bits in Arpeggio Patterns and of octave scales in Global.** Change one value on the panel, dump,
   compare. See the `ponytail:` notes in `app/params-global.js`.
7. **Write requests `11`, `1A`, `17`** (store the edit buffer), and writes of single Multis, Drum Kits and Arpeggio Patterns.

## Needs a microX

8. **microX support.** The inquiry reply differs and its All dump should be 0x10924 bytes larger. Nothing has been tried.

## Needs Korg's original editor

9. **File formats `.X1prog`, `.Xbankprog`, `.Xall` and `.PCG`.** What is known and which specimens would help:
   [LEGACY-FORMATS.md](LEGACY-FORMATS.md).

## Needs only a browser

10. **Reopen single-sound snapshots.** The page downloads one before each write but Open accepts only whole banks. The reply
    layout is known: section 10b of [the protocol notes](../X50-REVERSE-ENGINEERING.md).
11. **Stale hint.** "Read the Program banks too to see program names in the strips" stays visible after the names have loaded.
    Good first task.
12. **Effect parameter names.** Effects are shown as raw bytes; the names are in Korg's published Parameter Guide.
13. **Send a single Multi.** Multis edited offline can only be sent with Transmit All today.
14. **Host the page as a static site,** so nobody needs Node. The only server feature used is the optional log.
