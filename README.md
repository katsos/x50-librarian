# X50 Librarian

**Korg's X50 editor stopped working on Macs with macOS 10.15 Catalina. This one runs on current macOS, Apple Silicon
included, and on Windows.**

A librarian and editor for the X50 synthesizer that runs in the browser: browse and select sounds, back them up,
reorganise them and send them back. No plug-in, no build step, no dependencies.

Unofficial: not made, endorsed or supported by Korg. Korg and X50 are trademarks of Korg Inc.

![Organise sounds offline, shown with made-up data](docs/screenshots/organise-desktop.png)

## Why not Korg's own editor?

| | Korg X50 Editor | X50 Librarian |
|---|---|---|
| macOS | Up to 10.14 Mojave. Korg lists it among the products that [will not work with Catalina](https://www.korg.com/us/news/2019/0911/) (10.15); the program is 32-bit only | 13 Ventura or later, the minimum for current Chrome |
| Windows | Last official support: [Windows 8.1](http://www.korg.com.br/compatwin10), 32-bit and 64-bit. It may still run on newer versions | 10 or later, the minimum for current Chrome |
| Inside a 64-bit DAW | Korg says the plug-in does not work there | Not a plug-in; runs in the browser next to the DAW |
| Last update | [2015 for Windows](https://www.korg.com/us/support/download/software/1/232/1394/), [2019 for Mac](https://www.korg.com/us/support/download/software/1/232/1395/) | Open source, maintained by its community |

Tried with a real X50 on an Apple Silicon Mac (macOS 15, Brave) and on 64-bit Windows (Chrome). Intel Macs and Linux
have not been tried. Korg's editor still does things this one does not, and can work as a plug-in in a 32-bit DAW.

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
35 seconds. On macOS the X50 needs no driver. On Windows 11 24H2 or
later, Korg says [not to use its USB-MIDI driver](https://www.korg.com/us/support/download/driver/1/285/3541/); the
X50 has not been tried there without it.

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
