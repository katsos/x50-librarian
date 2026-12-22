# Manual tests on a real synth

Read [Transfers](TRANSFERS.md) before any write, and inspect `out/page.log` after testing.

## What has been tried on a real X50

Last session: 2026-12-22, macOS on Apple Silicon, page in Brave (Chromium 159). Each write was read back and
compared byte for byte, then undone; the full All dump at the end equalled the one taken before.

| Check | Status |
|---|---|
| Connect, full sync, automatic connection snapshot | Done |
| Program / Combi / Multi / Global buttons, list clicks, arrow keys, search across banks | Done |
| Volume faders in Combi and Multi; reselecting a Combi discards the change | Done |
| Send sound: Program | Done, from the page (D127) |
| Send sound: Combi | Done with a separate tool (C127; also survived a power-off), not from the page |
| Send bank: Program | Done, from the page (bank D) |
| Way back: opening the page's own downloads and sending from them | Done, for a Program and a Program bank |
| **Transmit All and Restore** | **Open: step 9** |
| Send bank: Combi | Open: step 8 |
| Pan, mute, solo, fader double-click, category view | Open: step 2 |
| Save button, comparing Drum Kit / Arpeggio / Global pages with the synth's screen | Open: step 3 |
| Performance page, live edits in the Editor | Open: steps 5 and 10 |
| microX | Never tried |

If you do one of the open checks, please report the X50 or microX, operating system, browser version, result and
the relevant lines of `out/page.log`. Do not attach `.syx` files of factory sounds: they are Korg's.

**Permission:** reads and sound selection are approved. Mixer volume and pan are
approved as edit-buffer changes. Every memory write requires explicit approval in
the conversation, including each recovery write. Live parameters beyond volume
and pan require separate approval. Stop on a timeout, error or unexpected result.
Never use an irreplaceable sound as a test target.

1. **Connection and selection.** Close other MIDI applications, connect the X50,
   open the app in Chrome, allow MIDI and wait for synchronization. Expect the log
   to show completed `0D` and `34` reads without timeouts. Select Multi
   and Global; select a Multi, then search for a Program or Combi in another bank,
   select it, and try Up/Down in the list. Expect the X50 to follow each mode and
   selection. Undo: reselect the original mode and sound on the synth.
2. **Mixer.** Select a disposable Combi, move one volume and pan control, double-click
   the fader and pan to reset, and turn pan on the synth. Expect the intended timbre
   to respond and the app to follow the synth. Repeat volume and pan on a disposable
   Multi and check the intended track.
   Undo: reselect the original sound to discard edit-buffer changes.
3. **Read-only library and backup.** Wait for Drum Kit and Arpeggio Pattern reads,
   open Global → Drum Kits and Arpeggio Patterns and compare names and values with
   the synth. In Preferences → Library choose Save after all eleven sections have
   loaded; expect a full backup message. Disconnect MIDI, reopen the saved `.syx`
   in a fresh session and compare names and Global settings. Try a truncated
   **copy** and expect an error with the existing library unchanged. Undo: reopen
   the saved good file; no synth write is needed.
   With MIDI disconnected, enable **Global offline edits** and change master tune,
   a category name, a Drum Kit name and key field, and an Arpeggio Pattern name
   and step field. Exercise kit/key and pattern/step copies on a disposable file.
   Save to a new `.syx`, reopen it in a fresh session and check the changes and
   untouched items. Keep the original backup separately. No synth connection,
   transfer, live edit or write is needed or authorized for this check.
4. **Legacy specimens, offline.** With the original editor disconnected from the
   synth, save two unchanged files and one file with only a known Program name
   changed for each of `.X1prog`, `.Xbankprog` and `.Xall`. Record editor version,
   model, bank, slot, names and save options; provide shareable corresponding
   SysEx if available. Supply a labelled older `.Xall` and model-identified PCG
   examples and expected contents where available. Expect identifiable before/after
   specimens, not successful import: formats remain undecoded. Undo: discard the
   offline editor changes without saving to the synth. See
   [legacy formats](LEGACY-FORMATS.md) for specimen details.
5. **Performance panel, after approval.** Open Performance; play and release a key,
   drag across keys, move pitch bend to both extremes and release, move modulation,
   then click All Sound Off. Expect the correct channel, bend to return to center,
   the sound to stop and no stuck notes. Return modulation to zero. Test the manual
   Local Control off/on buttons only with a known initial state
   and a manual way to restore it; its X50 behavior is unconfirmed. Undo: use All
   Sound Off and restore Local Control on the synth if necessary. Unmapped knobs and
   arpeggiator controls must remain disabled.
6. **First supervised write — separate approval required.** Save the full bank
   containing a throwaway Program slot independently, check Program memory protect
   is off and do not touch the synth during transfer. Select a known source Program,
   set the throwaway bank and slot in Organise, and click Copy. Select that target
   slot, then use Preferences → Library → Send sound, confirming the named target.
   Expect `23` and a matching read-back. Undo only after renewed approval: reopen
   the saved bank, select the original slot, send it back and verify read-back.
7. **Single Combi — separate approval required.** Independently save its bank, check
   Combi memory protect is off, and use Organise → Copy to copy a known Combi to a
   throwaway slot. Select the target and use Library → Send sound. Expect `23` and matching read-back.
   Undo only after renewed approval by reopening the saved bank and sending the
   original slot back; verify it.
8. **Bank — separate approval required.** Independently save an approved disposable
   Program or Combi bank, check its protect bit is off, open the desired bank file,
   select that bank and use Library → Send bank. Expect the
   confirmation to name the whole bank, `23` and matching bank read-back. Undo only
   after renewed approval by reopening and sending the saved bank; verify it.
9. **Transmit All and Restore: open, never tried.** See
   [Full-memory write test](#full-memory-write-test-open) below.
10. **Other live parameter edits, after separate approval for each
    parameter.** Select a disposable Program, Combi or Multi, open Editor and enable the clearly
    labelled untested live setting, and change one approved parameter. Expect one
    `41` followed by `23` or `24` before another is sent, and verify the intended
    control on the X50. The loaded bank is also modified offline: undo that separately
    by reopening the saved bank. Reselect the original sound to discard the edit buffer,
    then turn the setting off.
    Stop on a `24`, timeout or unexpected result.

On any failed write, save the pre-write snapshot before reloading. Resynchronize,
read and compare the affected memory before considering recovery; a failure does
not prove memory was unchanged. Single-item snapshots cannot yet be reopened in
the app, so keep the independent bank backup.

## Graphical editors — offline only

Disconnect MIDI and open a saved library in Chrome. On Program Play, check that the
eight relative Performance Editor values say Unknown and that page links open the
named Editor sections. Enable offline edits (leave live edits off); drag Filter and
Amp EG points for both oscillators, then use arrow keys on a focused point. Confirm
the corresponding table fields change, and save and reopen the `.syx` to check
the values persist. The horizontal segments represent normalized 0–99 Korg time
units with minimum spacing, not seconds; Pitch EG is table-only.
The sustain hold in the graphic is illustrative, not a stored time.

With Program banks loaded, choose a Combi timbre and a Multi track in Editor and
pick a named Program in each. Save and reopen the `.syx` and confirm each target
retains its selected bank and slot and other timbres or tracks remain unchanged.
An unloaded or unknown bank must remain displayed as stored until deliberately
replaced. Disable offline edits and confirm the graphics and picker cannot edit.
These checks do not require a synth or authorize any live edit or write.

## Full-memory write test (open)

Nobody has tried this. It is the riskiest check in the project, and it needs an X50 whose contents you can
afford to lose.

**What it proves:** that Transmit All and Restore work, so a complete backup can be put back on a synth.

**The risk:** each of the two writes is one 957,762-byte message (`50`) that replaces Global, all Drum Kits,
Arpeggio Patterns, Combi banks A–C, Program banks A–D and all Multis. Ext. Control is not included. If a write is
interrupted, any of them may be damaged. Programs and Combis can be put back with writes that are already proven.
Multis, Drum Kits, Arpeggio Patterns and Global have no proven way back except another full write. Find out how to
do a factory reset, and what it restores, before you start.

**Unknown until someone tries:** whether the X50 accepts the message at all, how long it takes to answer (the read
takes 14.7 s; the page waits 120 s, which is a guess), whether a browser sends a message this large in one piece,
and whether the synth has to be in a particular mode.

**Before you start**

1. Use steady power and a USB cable straight into the computer. Turn off sleep and close other MIDI programs.
2. Open the page, allow MIDI and wait until synchronization has finished.
3. In Preferences → Library, choose Save. Copy the file to a second drive. Reopen it in a fresh browser session
   without the synth and check that the names look right.
4. Turn memory protect off in Global on the synth for Programs, Combis, Multis, Drum Kits and Arpeggio Patterns.
   Reload the page and let it synchronize again.
5. Do step 6 (single Program) first. Do not continue unless it passes.

**The test**

1. Pick a Program slot that does not matter. On the X50 used so far, D127 was an empty "Init.Program". Select a
   Program you will recognise, set that slot as destination in Organise and choose Copy.
2. In Preferences → Library, tick "Allow bank and All writes" and choose Transmit All.
3. Read the confirmation. It must say that exactly **1** slot differs and name your slot. If it says anything
   else, choose Cancel and find out why.
4. Approve. Check that `x50-connection-snapshot.syx` (957,762 bytes) was downloaded. Do not touch the synth, the
   cable or the page until the status says "Verified" or reports a problem. The page reads everything back and
   compares every byte.
5. Choose Restore. The confirmation must again show 1 slot, now going back to the original name. Approve and wait
   for "Verified".
6. Switch the X50 off and on, reload the page, let it synchronize and save another backup. It must be identical
   to the one from the preparation, for example with `cmp before.syx after.syx`.

**If something goes wrong**

- Do not switch the synth off while it still shows activity, and do not send again straight away. Memory may be
  partly changed even after an error, and the page locks MIDI on purpose.
- Keep `x50-connection-snapshot.syx`, `x50-before-transfer.syx` and `out/page.log`.
- Reload the page, let it synchronize and Save. Then load that file and your backup as the two sides of Compare to
  see what changed.
- Restore Programs one bank at a time and Combis one sound at a time from the backup. Use another full write or a
  factory reset only for what is left.

**When it passes,** update the table above, section 10b and section 11 of
[the protocol notes](../X50-REVERSE-ENGINEERING.md), the measured time beside `TRANSFER_TIMEOUT` in
`app/index.html`, and the warnings in the Library page and the confirmation window.
