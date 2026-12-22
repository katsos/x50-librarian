# Working rules for coding agents

Read `README.md`, `CONTRIBUTING.md` and `X50-REVERSE-ENGINEERING.md` (protocol) before changing anything.

## Safety with the synth

- **Never send anything that writes to the synth's memory** (dumps, write requests `11` / `1A` / `17`) without the
  user's explicit go-ahead in the conversation. What has been tried on hardware is in `docs/MANUAL-TESTS.md`; each new
  kind of write starts as a supervised test on a slot that does not matter.
- Read requests and selection (mode change `4E`, bank select, program change, Song Select) are fine.
- Live parameter changes (`41`, edit buffer only) other than mixer volume and pan need asking first.
- Timing rules found on hardware: wait 300 ms after a dump before the next request; send parameter changes one
  at a time and wait for `23` / `24`. All requests go through the queue in `app/index.html` (`want` / `pump`).

## How to work

- Every change goes through a pull request.
- Minimal code, no dependencies, no build step. Mark deliberate shortcuts with a `// ponytail:` comment and keep
  one runnable self-check per module.
- Test page logic with a fake `midi` object, and say clearly what was not tried on a real synth.
- Korg's DLL, decompiled code, documents and factory sounds stay out of git. Write about them in your own words.
