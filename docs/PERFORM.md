# Performance controls

![Performance preview](screenshots/performance.png)

This branch adds an 88-key A0–C8 keyboard with pointer drag/glissando, pitch bend, modulation, All Sound Off,
Local Control message builders, and an About helper. The main page exposes these through Performance and About;
all channel messages use the shared MIDI queue. The preview has a
fake send callback and a visible log; it never asks for MIDI access. Select A/B/C chooses which caller-supplied
CC mappings apply to the knobs; with no mappings all knobs are disabled. The arpeggiator switch and pattern
picker are disabled: their channel-message mappings are not established. This is not a complete implementation
of those controls.

The parameter tables show realtime select and arp switch/pattern parameter-change IDs, but `41` parameter
changes are explicitly outside this module's allowed messages. Knob B assignments vary by sound; C assignments
also have their own table. No mapping is inferred from these IDs. Pattern ranges also vary by table and mode;
no pattern numbers are sent. CC 122 (Local Control) is the standard MIDI channel message, but its effect and
persistence on the X50 are unconfirmed.

## Integration

Load `perform.js` as a classic script, provide a container, and copy/adapt the `.perform-*` styles from the
preview. `renderPerform(element, { send, channel })` takes a zero-based channel and a callback accepting an
array of MIDI bytes. Optionally supply `knobCC: { A: [cc1, cc2, cc3, cc4], B: [...], C: [...] }` using only
independently verified assignments for the active sound and mode. Omit a bank or use `null` for unavailable
knobs. Values must be integers 0–119; channel-mode CCs 120–127 are rejected. The mapping is copied when the
panel is created, so recreate it when the sound or assignments change. Selecting A/B/C is local to the panel
and does not change the synth's physical select state. This option does not establish that the CCs work on X50.
The function returns a cleanup function: call it before removing or rerendering the panel, changing
channels, or disconnecting, so active notes are released and the window listener is removed. `renderAbout(el,
version)` uses the version supplied by the application; there is no authoritative version yet.

Do not pass the callback straight to the physical port. The main page's queue
holds performance messages until a dump and its 300 ms recovery gap have completed,
preserves note-on/off ordering and surfaces disconnected/send failures. The module
itself does not access devices or send SysEx writes, dumps or `41` changes.

For opt-in Auto Local Control, read the current Local Control boolean and global channel from fresh mode data
first; do not assume the previous state. `localControlMessages(channel, initialLocalControl)` returns `start`
(CC 122 off) and `exit` (CC 122 restoring the captured state). Queue `start` only after a successful connection
and explicit user enablement. Queue `exit` on explicit disconnect while the same output remains available.
Browser shutdown, crashes, cable removal and port loss cannot guarantee delivery: warn the user and provide
manual recovery on the synth. Do not claim automatic restoration on browser exit until a reliable lifecycle has
been implemented and verified. Neither helper sends anything itself.

## Verification

Run `node app/perform.js` and `node scripts/perform-e2e.js` (Node 26 and Chrome; set `CHROME` to override its
Windows path). The E2E starts a temporary local server, drives real headless Chrome with a fake send, checks
the messages and disabled controls, and regenerates the screenshot. No actual MIDI device or real X50 was
used. The controls and MIDI mappings below remain unverified on hardware.

## Manual X50 checks

Not yet performed; see the consolidated [owner checklist](MANUAL-TESTS.md).
Local Control is manual only; there is no automatic restoration on browser exit.
