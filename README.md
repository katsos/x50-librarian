# X50 Librarian

A librarian and editor for the Korg X50 synthesizer that runs in the browser. It replaces the parts of Korg's old
X50 Editor that people miss most on current computers: browse and select sounds, back them up, reorganise them and
send them back. No installation, no build step, no dependencies.

Unofficial: not made, endorsed or supported by Korg. Korg and X50 are trademarks of Korg Inc.

![Organise sounds offline, shown with made-up data](docs/screenshots/organise-desktop.png)

## Before you trust it with your sounds

It can overwrite the synth's memory. **Save a full backup first** (Preferences → Library → Save).

| Tried on a real X50 | Never tried on a real synth |
|---|---|
| Connecting, reading all sounds, selecting in every mode | Transmit All and Restore (whole memory) |
| Volume faders in Combi and Multi | Sending a Combi bank |
| Sending one Program from the page; one Combi with a separate tool | Pan, mute and solo, other live edits, Performance page |
| Sending a whole Program bank | Anything on a microX |

The full list, with instructions for the open tests, is in [docs/MANUAL-TESTS.md](docs/MANUAL-TESTS.md). Bank and
whole-memory writes stay hidden until you switch them on. Every write asks first, downloads a backup, reads the
result back and compares it.

## Run it

You need [Node.js](https://nodejs.org) 22 or later and a Chromium browser (Chrome, Edge, Brave). Safari has no Web
MIDI.

```sh
node scripts/serve.js
```

Open `http://localhost:8765`, connect the X50 over USB, click the cog and allow MIDI. Loading everything takes about
35 seconds. On macOS the X50 needs no driver; this was checked on Apple Silicon with Brave.

The page also writes its MIDI log to `out/page.log`, which is useful for bug reports. Nothing leaves your computer.

## What it does

- Program, Combi, Multi and Global modes that follow the synth and drive it, with search and categories
- Combi and Multi mixer: live volume, pan, mute and solo
- Full backup to one `.syx` file, and opening it again without the synth
- Rename, copy, move and swap sounds offline, then send single sounds or banks
- Offline editing of Programs, Combis, Multis, Global, Drum Kits and Arpeggio Patterns
- Comparison of two backups

## Tests

```sh
for f in app/*.js; do node "$f" || break; done
node scripts/e2e.js
```

The first line runs the self-check of every module. The second drives a headless browser against a fake X50; set
`CHROME_BIN` if yours is not found. Neither touches MIDI.

## Where things are

| Path | What |
|---|---|
| `app/index.html` | The page: UI, request queue, mixer, transfers |
| `app/codec.js` | SysEx messages and 7-bit packing |
| `app/backup.js`, `app/library-ops.js`, `app/transfer.js` | Backup files, offline organising, safe writes |
| `app/params-*.js` | Parameter tables for every kind of sound |
| `app/editor.js`, `app/global*.js`, `app/perform.js`, `app/compare.js` | The other pages |
| [X50-REVERSE-ENGINEERING.md](X50-REVERSE-ENGINEERING.md) | The protocol, with a confidence mark on every claim |
| [guide/index.html](guide/index.html) | The same protocol as a readable reference page |
| [docs/OPEN-TASKS.md](docs/OPEN-TASKS.md) | What to work on next |

Want to help? Read [CONTRIBUTING.md](CONTRIBUTING.md). The original author is parting with the X50 used here, so
people who own one are especially welcome.

## License

[MIT](LICENSE). It covers the code and documents in this repository, not Korg's software, sounds or trademarks.

If this is useful to you, and especially if you earn money with it, please consider
[sponsoring the author](https://github.com/sponsors/katsos).
