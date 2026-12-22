# Screenshots

Captured in headless Chrome with generated data and a
fake MIDI device. The names and parameter values are synthetic, not an X50 capture.

| Page | 1440 × 1000 | 390 × 844 |
|---|---|---|
| Drum Kit | ![Drum Kit desktop](drum-kit-desktop.png) | ![Drum Kit narrow](drum-kit-narrow.png) |
| Arpeggio Pattern | ![Arpeggio Pattern desktop](arpeggio-pattern-desktop.png) | ![Arpeggio Pattern narrow](arpeggio-pattern-narrow.png) |
| Organise offline | ![Organise desktop](organise-desktop.png) | ![Organise narrow](organise-narrow.png) |
| Confirm overwrite | ![Confirm desktop](confirm-desktop.png) | ![Confirm narrow](confirm-narrow.png) |
| Editor | ![Editor desktop](editor-desktop.png) | ![Editor narrow](editor-narrow.png) |
| Performance | ![Performance desktop](performance-desktop.png) | ![Performance narrow](performance-narrow.png) |
| Compare | ![Compare desktop](compare-desktop.png) | ![Compare narrow](compare-narrow.png) |
| About | ![About desktop](about-desktop.png) | ![About narrow](about-narrow.png) |

The editor envelope and Track 16 Program picker use generated bank data and fake MIDI, not a real X50.
The shown envelope and track fields are initialized to valid synthetic values; unrelated fixture bytes are patterned.

| Page | 1440 × 1000 | 390 × 844 |
|---|---|---|
| Amp envelope | ![Envelope desktop](editor-envelope-desktop.png) | ![Envelope narrow](editor-envelope-narrow.png) |
| Program picker | ![Picker desktop](editor-program-picker-desktop.png) | ![Picker narrow](editor-program-picker-narrow.png) |

Regenerate only these four images without overwriting the older screenshots:

```sh
node tests/chrome-e2e.test.js --screenshots docs/screenshots --editor-screenshots-only
```

Offline Global editing with generated data (no X50 connection):

| Page | 1440 × 1000 | 390 × 844 |
|---|---|---|
| Global settings | ![Global desktop](global-settings-offline-desktop.png) | ![Global narrow](global-settings-offline-narrow.png) |
| Drum Kit | ![Drum Kit editing desktop](global-drums-offline-desktop.png) | ![Drum Kit editing narrow](global-drums-offline-narrow.png) |
| Arpeggio Pattern | ![Arpeggio editing desktop](global-arpeggio-offline-desktop.png) | ![Arpeggio editing narrow](global-arpeggio-offline-narrow.png) |
