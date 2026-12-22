# Offline library operations and transfers

The offline library module and transfer engine are wired into the page. **No write sequence has been tried on the real X50.**
Nothing here grants permission to write: the user of the synth must explicitly approve each one.
The first write must be supervised and use a throwaway slot.

## Offline editing

Load `app/codec.js` before `app/library-ops.js`, or require the latter in Node. `X50LibraryOps.read(message)`
accepts canonical X50 Program/Combi bank dumps or an all-Multi dump. `rename(bank, index, name)`,
`initialise(bank, index, initialItem)`, `transfer(operation, source, from, destination, to)`, and
`moveToInitial(source, from, destination, to, initialItem)` return copies. `build(bank)` repacks a bank.
Use the same object for both banks when editing within a bank. Move shifts intervening slots within one bank;
across banks `moveToInitial` replaces the source with the explicitly supplied same-kind initial item.
An initial sound's bytes are not known from the protocol: do not substitute zeros.

Names use the **evidenced printable ASCII subset**, up to 16 characters, padded with spaces [HW].
The full device character set is not established. A bank is 128 whole items; malformed or noncanonical
packing is rejected. Rebuilding an unchanged valid dump is byte-identical.

## Transfer API and safety

Load `codec.js` before `transfer.js`, or require it in Node. Create `X50Transfer.create({send, channel, timeoutMs})`.
`send(message)` must be synchronous and return no promise. Route all incoming complete SysEx messages to
`feed(message)`; call `abort()` to stop. The caller must exclusively own and serialize the transport,
including the existing page queue, and must not run other requests or writes concurrently. The page blocks
new selection, mixer and read traffic while the engine owns the queue. Default timeout is 30 seconds; long All transfers may need
a longer timeout. Do not retry a failed engine: stop and resynchronize the connection, as late replies cannot
be correlated safely. Abort cannot retract a message already sent.

Call `run(targets, {confirmWrite: true})` after the user has approved the actual write. Each target is
`{kind: 'prog'|'combi', bank, num?, message}`; omit `num` for a bank. An All target is
`{kind: 'all', message}`. The message must be a complete canonical dump with the correct channel and
destination header; overlapping targets are refused. For a single sound, encode its raw bytes with
`codec.encode7` behind the single-item header listed below. No automatic remapping of references in Combis
is performed when Programs move.

The result contains `ok`, `error` and a list of targets with `name`, `state`, and `snapshot` (the read-back
SysEx or null). States are `not attempted`, `unknown` (a write was sent but its result is uncertain),
`acknowledged` (load ACK received, verification not completed or failed), and `verified` (read back equal).
Even an error reply does not prove that memory is unchanged. The page downloads the returned snapshots
automatically as `x50-before-transfer.syx` (Library → Save snapshot repeats it) and warns before the page is
closed while one was not downloaded. A timeout, abort or error poisons
the engine; use a fresh, resynchronized transport, inspect and compare memory before any recovery write.
Single-item snapshots can be saved but cannot yet be reopened by the page: independently save the containing
bank before a single-item test, then reopen that bank to recover the original slot if separately approved.

The mode and protect bits are read before any snapshots and rechecked immediately before each write.
All targets are snapshotted before the first write. Each request waits for its response; incoming and outgoing
dumps impose at least 300 ms before the next request. Read-back is byte-compared as raw data, including
unmapped bytes. A NAK, write error, format error, unexpected status, timeout, malformed reply, mismatch or
abort stops the sequence; later targets remain `not attempted`. This is not transactional: already sent data
cannot be rolled back automatically. Memory protection and read-back cannot protect against someone changing
the device concurrently. Do not use the synth or another MIDI client during a transfer.

## Message sequences and evidence

All messages use `F0 42 3g 7A ... F7`, where `g` is the global MIDI channel. Bytes below are hex.

1. `12` → `42` mode data; reject the relevant protect bit in byte 9 [DOC, HW read].
2. Read every destination: single `1C/1D 2b nn 00` → `4C/4D 00 2b nn`; bank `1C/1D 1b 00 00` →
   `4C/4D 00 1b 00`; All `0F 00` → `50 00 00`. Read requests for banks and All are [DOC, HW];
   single reads too [HW].
3. Before each write, repeat `12` → `42`. Send a single `4C/4D 00 2b nn`, a bank `4C/4D 00 1b 00`,
   or an All `50 00 00`, followed by packed data → `23` load completed. Single
   Program, single Combi and Program bank writes are [HW]; Combi bank and All are [DOC] only, **not hardware-tested**. This implementation does not send `11`, `1A` or `17`.
4. Repeat the matching read in step 2 and compare all decoded bytes with the intended payload.

For `24` load error and `22` write error, reasons are `00` memory protected, `01` destination absent,
`02` wrong mode, `28` other; `24 03` is memory overflow. `26` format error reasons: `00` wrong length,
`01` unregistered function, `28` other. The codec also accepts `40` for other. `21` is write completed,
but is unexpected for the direct dump loads used here. Error replies are decoded by the codec.

Transmit All sends one supplied All dump; restore passes a previously saved snapshot as the target message.
An All snapshot covers Global, drums, arpeggios, Combi A–C, Program A–D and Multis, **not Ext. Control**.
Protect checks cover Program, Combi, Multi, drums and arpeggios; no Global protect bit is documented.
A single Combi write survived a power-off; durability of the other writes and device-side mode requirements were
not checked separately. All writes so far were sent in Combi or Program Play mode.

On connection the page requests an All dump after the eleven section reads and keeps that exact message
separately from the editable library. Restore sends those original bytes; Transmit All builds a new All dump
from the eleven currently loaded sections. Both overwrite the full All scope above. Transfer controls require
a completed connection snapshot and successful initial reads.

Send bank, Restore and Transmit All are hidden until Library → "Allow bank and All writes" is ticked. The box
is off on every page load and is not stored; the handlers refuse while it is off. Tick it only after the
single-slot hardware test below has passed.

The confirmation dialog names the target and, compared with what the X50 is known to hold, shows the name now in the
slot and the name to be written (single sound), or how many slots differ and which (bank and All, first 20).
It warns when Program slots change, because Combis that use them are not remapped, and says when a .syx file
was opened after connecting. "Known to hold" means the read at connection plus every verified write since; edits
made on the synth's own panel after connecting are not seen. Cancel has the focus; Escape cancels.

After approval and before the first write of a connection, the page downloads the connection snapshot as
`x50-connection-snapshot.syx` (a complete All dump; Open reads it back). If the download cannot be started,
nothing is sent. The page cannot tell whether Chrome actually saved a started download (it may ask before
allowing several downloads); check the files. Engine timeouts are 60 s per request, 120 s for All writes
(not measured on hardware). A failure locks MIDI for the rest of the page session; save the pre-write snapshot,
then reload and resynchronize before inspecting memory. Closing the page loses both in-memory snapshots.

## Manual hardware tests

Single Program, single Combi and Program bank writes have been confirmed on an X50. Combi bank, Transmit All and
Restore have not. The status table and the procedure for the open tests are in [Manual tests](MANUAL-TESTS.md).

Fake-only checks: `node app/library-ops.js` and `node app/transfer.js`. They cannot establish how a
real device behaves.
