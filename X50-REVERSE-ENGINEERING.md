# Korg X50 — reverse-engineering notes

Everything recovered so far from the original X50 Editor, from a real X50 over USB, and from Korg's own
"X50/microX MIDI Implementation" (v1.0, March 2006, not included here).
Last updated 2026-12-08 (full backup read from the X50 into `out\backup\*.syx`; MIDI Implementation checked in).

The full parameter tables (Program, Combi, Multi, Global, Drum Kit, Arpeggio Pattern, Ext. Control, with
parameter-change IDs) live in `app\params-*.js`, written separately from the MIDI Implementation's tables.

Confidence marks used below:

- **[DOC]** stated by Korg's MIDI Implementation
- **[HW]** confirmed on the real X50 (where both apply, both marks are given)
- **[CODE]** read from the decompiled editor, not yet tried on hardware
- **[GUESS]** inferred from one sample or from Korg convention

---

## 1. The original software

| Item | Value |
|---|---|
| `X50 Editor.exe` | v1.0.3, 32-bit, ATL, MSVC 7.1. A thin standalone VST2 host, no editor logic of its own |
| Real editor | `C:\Program Files (x86)\Common Files\KORG\Plug-Ins\VST\X50 Plug-In Editor.dll`, v1.0.5.0, ~4 MB, VST2 export `main` |
| Internal namespace | `X41X0` — code is shared with the microX editor |
| Libraries inside | WinMM (MIDI), GDI+, libpng, zlib 1.2.3 |
| Registry | `HKCU\Software\KORG\X50 Editor` |
| File types it handles | `.X1prog`, `.Xbankprog`, `.Xall`, `.PCG` (formats not decoded) |
| USB identity | `VID_0944 & PID_0106` |
| Windows MIDI ports | input `X50`; outputs `X50` (also MMDEVAPI endpoints `X50 _ SOUND`, `X50 _ KEYBOARD`) |

Windows MIDI ports are exclusive: only one program can hold the X50 port. A second one gets WinMM error 7 from `midiInOpen`.

---

## 2. SysEx message shape

```
F0 42 3g 7A <func> ... F7
```

| Byte | Meaning |
|---|---|
| `42` | Korg |
| `3g` | `g` = global MIDI channel (0–15) |
| `7A` | model ID, X50 and microX share it |
| `<func>` | function code, tables below |

### Device Inquiry [HW]

```
send   F0 7E 7F 06 01 F7
reply  F0 7E 0g 06 02 42 7A 00 01 00 01 00 05 0F F7
```

Reply byte 8: `01` = X50, `09` = microX [DOC]. Bytes 10–13 are major, minor, release and build number [DOC]; this X50 reports 1.0.5 build 15. The inquiry may be sent on the global channel or on `7F` (any channel) [DOC].

---

## 3. Function codes

### Requests (computer → X50)

Every request below is listed by Korg [DOC]; the Status column adds what was also seen on hardware. A failed request is answered with `24` (load error) instead of the data.

| Code | Request | Reply | Status |
|---|---|---|---|
| `12` | Mode and state | `42` | [DOC] [HW] |
| `10` | Current Program (edit buffer) | `40` | [DOC] [HW] |
| `19` | Current Combi (edit buffer) | `49` | [DOC] [HW] |
| `16` | Current Multi (edit buffer) | `4A` | [DOC] |
| `1C` | Program (all / bank / single) | `4C` | [DOC], [HW] bank |
| `1D` | Combi (all / bank / single) | `4D` | [DOC], [HW] bank |
| `18` | Multi (all / single) | `48` | [DOC], [HW] all |
| `0E` | Global | `51` | [DOC], [HW] reply |
| `0D` | Drum Kit (all / single) | `52` | [DOC], [HW] all |
| `34` | Arpeggio Pattern (all / single) | `69` | [DOC], [HW] all |
| `1E` | Ext. Control (all / single) | `6E` | [DOC], [HW] all (Korg's text names `6F` as the reply; the X50 sent `6E`) |
| `0F` | All data | `50` | [DOC] [HW] |
| `11` | Program write: store the Program edit buffer to bank/number | `21` / `22` | [DOC] |
| `1A` | Combi write: store the Combi edit buffer to bank/number | `21` / `22` | [DOC] |
| `17` | Multi write: store the current Multi to a number | `21` / `22` | [DOC] |

### Request layouts [DOC]

| Requests | Layout |
|---|---|
| `12` | `F0 42 3g 7A 12 F7` (no reserved byte) [HW] |
| `10`, `19`, `16`, `0E`, `0F` | `F0 42 3g 7A <func> 00 F7` [HW for 10, 19, 0F] |
| `1C`, `1D` | `F0 42 3g 7A <func> <kind<<4 \| bank> <num> 00 F7` |
| `18`, `0D` | `F0 42 3g 7A <func> <0 = all, 1 = one> <num> 00 F7` (all form `00 00 00` [HW]) |
| `34` | `F0 42 3g 7A 34 <0 = all, 40 = one> <num >> 7> <num & 7F> F7` (all form `00 00 00` [HW]) |
| `1E` | `F0 42 3g 7A 1E <0 = all, 1 = one> <num> 00 F7` [HW]. Korg documents `00 <num>`, but the X50 then answers item 0 |
| `11` | `F0 42 3g 7A 11 <bank 0–4> <num> F7` |
| `1A` | `F0 42 3g 7A 1A <bank 0–2> <num> F7` |
| `17` | `F0 42 3g 7A 17 00 <num> F7` |

Ranges [DOC]: Program bank 0–4 = A–E (E only on microX), Combi bank 0–2 = A–C, Multi 0–127, Drum Kit 0–39, Arpeggio Pattern 0–250, Ext. Control 0–63. Builders in `app\codec.js`: `request`, `writeRequest`, `modeChange`, `paramChange`.

The 7-byte form `F0 42 30 7A 34 00 F7` is answered with format error `26` [HW]. The 7-byte `1E 00 F7` was rejected too [HW]; its reply code was not recorded. Both need the 9-byte form.

`kind`: 0 = everything, 1 = one bank, 2 = one item. `bank`: 0 = A, 1 = B, 2 = C, 3 = D. The bank dumps come back with byte 6 = `10`, `11`, `12`, `13` for A–D [HW]. The X50 has Combi banks A–C only: asking for Combi bank D returns `F0 42 30 7A 24 01 F7`, load error "destination does not exist" [HW].

Examples [HW]:

```
F0 42 30 7A 1C 10 00 00 F7   Program bank A  -> 64,960-byte reply
F0 42 30 7A 1D 10 00 00 F7   Combi bank A    -> 79,589-byte reply
F0 42 30 7A 1C 21 05 00 F7   single Program B005 [CODE]
F0 42 30 7A 18 00 00 00 F7   all Multis            -> 178,478-byte reply
F0 42 30 7A 0D 00 00 00 F7   all Drum Kits         -> 187,987-byte reply
F0 42 30 7A 34 00 00 00 F7   all Arpeggio Patterns -> 91,804-byte reply
F0 42 30 7A 1E 00 00 00 F7   all Ext. Controls     -> 2,935-byte reply
F0 42 30 7A 0F 00 F7         All data              -> 957,762-byte reply
```

### Data messages (either direction) [DOC]

The X50 accepts every message in this table except `42` (transmit only) and answers `23` (load completed) or `24` (load error) [DOC].

| Code | Content | Status |
|---|---|---|
| `40` | Current Program. Also sent by the X50 when the Program edit page is entered | [DOC], [HW] received |
| `49` | Current Combi. Also sent when the Combi number is changed on the panel | [DOC], [HW] received |
| `4A` | Current Multi. Also sent when the Multi number is changed on the panel | [DOC] |
| `4C` | Program dump | [DOC], [HW] received |
| `4D` | Combi dump | [DOC], [HW] received |
| `48` | Multi dump | [DOC], [HW] received |
| `51` | Global | [DOC], [HW] received |
| `52` | Drum Kit | [DOC], [HW] received |
| `69` | Arpeggio Pattern | [DOC], [HW] received |
| `6E` | Ext. Control | [DOC], [HW] received |
| `50` | All data | [DOC], [HW] received |
| `42` | Mode and state data, reply to `12` only (section 9) | [DOC] [HW] |
| `4E` | Mode change, also sent by the X50 when the mode is changed on the panel | [DOC] |
| `41` | Parameter change (Program, Combi, Multi, Global arpeggiator), also sent when a value is edited on the panel | [DOC] |
| `53` | Drum Kit parameter change | [DOC] |
| `6D` | Arpeggio Pattern parameter change | [DOC] |
| `6F` | Ext. Control parameter change | [DOC] |

### Mode numbers [DOC]

`0` Combi Play, `1` Combi Edit, `2` Prog Play, `3` Prog Edit, `4` Multi, `6` Global; `7F` (Demo) appears only in mode data. Used by `4E`, `41` and `42`.

Mode change: `F0 42 3g 7A 4E <mode> F7`.

### Parameter change layouts [DOC]

```
41  F0 42 3g 7A 41 <mode> 00 <param id> 00 <sub id> <value hi> <value lo> F7
53  F0 42 3g 7A 53 <kit 0-39> <index 0-127> 00 <param> <value hi> <value lo> F7
6D  F0 42 3g 7A 6D 00 <pattern >> 7> <pattern & 7F> <step 0-47> <tone 0-11> <param> 00 <value hi> <value lo> F7
6F  F0 42 3g 7A 6F <setup 0-63> 00 <param> <value hi> <value lo> F7
```

Parameter and sub IDs come from Korg's parameter tables (`app\params-*.js`). Note that `6D` puts the parameter number in the first of its two bytes.

Value format: the value is a 16-bit signed number whose top three bits all equal the sign, so it fits in 14 bits; it is sent as 14-bit two's complement, high 7 bits first. Range −8192…8191. Examples: `−1` → `7F 7F`, `128` → `01 00`, `−8192` → `40 00`. `codec.js`: `paramChange`, `parseParamChange`.

### Status replies (X50 → computer) [DOC]

| Code | Meaning | Reason byte | Status |
|---|---|---|---|
| `21` | Write completed | none | [DOC] |
| `22` | Write error | yes | [DOC] |
| `23` | Load completed (ACK) | none | [DOC] |
| `24` | Load error (NAK) | yes | [DOC], [HW] `F0 42 30 7A 24 01 F7` for Combi bank D |
| `26` | MIDI-in format error | yes | [DOC], [HW] for the 7-byte `34` request |

Reason bytes [DOC]; each status code has its own list:

| Reason | `26` format error | `24` load error | `22` write error |
|---|---|---|---|
| `00` | data length is wrong | memory protected | memory protected |
| `01` | function code not registered | destination does not exist ([HW]) | destination does not exist |
| `02` | | wrong mode | wrong mode |
| `03` | | memory overflow | |
| `28` | another type of error | another type of error | another type of error |

Korg prints the last code as "40" without saying hex or decimal; the editor's code uses `28` hex, which is 40 decimal, so it is taken as `28` [CODE]. `codec.js` accepts both.

---

## 4. Dump headers

| Dump | Header | Length |
|---|---|---|
| Current Program / Combi | `F0 42 3g 7A <func> 00` | 6 bytes |
| Program / Combi bank or single | `F0 42 3g 7A <func> 00 <kind<<4 \| bank> <num>` | 8 bytes |
| Global `51` | `F0 42 3g 7A 51 00` | 6 bytes [HW] |
| Multi `48`, Drum Kit `52`, Arpeggio `69`, Ext. Control `6E`, all items | `F0 42 3g 7A <func> 00 00 00` | 8 bytes [HW] |
| All data `50` | `F0 42 3g 7A 50 00 00` | 7 bytes [HW] |

The header lengths were found by which offset makes the packed data decode to clean names; they agree with the header lengths the editor passes with each expected reply size (7 for All, 6 for Global and current Multi, 8 for Multi, Drum Kit, Arpeggio and Ext. Control) [CODE]. What bytes 5–7 hold in a single-item Multi/Drum/Arp/Ext dump is not known.

Byte 5 is `00` from an X50 [HW]; Korg defines it as the model flag in the Program (`4C`) and All (`50`) dumps, 1 = microX [DOC]; the editor writes `01` there for microX [CODE]. Packed data follows the header and runs up to the closing `F7`.

---

## 5. Data packing [HW]

Korg 7-in-8: every 7 data bytes travel as 8 MIDI bytes. The first byte of each group carries the top bits (bit 0 = first data byte's top bit, bit 1 = second, …), followed by the 7 bytes with their top bit cleared. A final short group has fewer data bytes.

Reference implementation with a self-check: `app\codec.js` (`decode7`, `encode7`).

---

## 6. Sizes

| Item | Raw bytes | Message bytes | Status |
|---|---|---|---|
| One Program | 444 | 515 as current-Program message | [HW] |
| Program bank (128) | 56,832 | 64,960 | [HW] |
| One Combi | 544 | 629 as current-Combi message | [HW] |
| Combi bank (128) | 69,632 | 79,589 | [HW] |
| One Multi | 1,220 | 1,402 (0x57A) current Multi, 1,404 single [CODE]; both give 1,220 raw | [HW] raw size |
| All Multis (128) | 156,160 | 178,478 | [HW] |
| One Drum Kit | 4,112 | 4,709 single [CODE] | [HW] raw size |
| All Drum Kits (40) | 164,480 | 187,987 | [HW] |
| One Arpeggio Pattern | 320 | 375 (0x177) single [CODE] | [HW] raw size |
| All Arpeggio Patterns (251) | 80,320 | 91,804 (editor: 0x177 + 0x16525) | [HW] |
| One Ext. Control | 40 | 55 (0x37) single [CODE] | [HW] raw size |
| All Ext. Controls (64) | 2,560 | 2,935 (editor: 0x37 + 0xB40) | [HW] |
| Global | 850 | 979 (0x3D3) | [HW] |
| All data | 838,034 | 957,762 (0xE9D42) | [HW] |

The editor expects an All dump 0x10924 bytes larger when a byte of its device object equals 9 [CODE]; that this is the inquiry's microX code (byte 8 = 09) is [GUESS].

---

## 7. Program data (444 bytes)

| Offset | Length | Field | Status |
|---|---|---|---|
| 0 | 16 | Name, ASCII, space padded | [HW] |
| 16–443 | | Not mapped | |

---

## 8. Combi data (544 bytes)

| Offset | Length | Field | Status |
|---|---|---|---|
| 0 | 16 | Name, ASCII, space padded | [HW] |
| 96 | 1 | Tempo? (holds 98 where the old editor shows 098) | [GUESS], one sample |
| 128 | 8 × 28 | Timbre records 1–8 | [HW] |
| 352–543 | | Repeating 4-byte pattern, not mapped | |
| everything else | | Not mapped | |

Somewhere in the unmapped part: category, arpeggiator on/off, arp A/B pattern, resolution, octave, sort, latch, effects.

### Timbre record (28 bytes)

| Offset | Field | Values | Status |
|---|---|---|---|
| +0 | Program number | 0–127 | [HW] |
| +1 | Program bank | 0 = A, 1 = B, 2 = C | [HW] |
| +2 | Unknown | seen `10`, `01`, `02`, `30` | |
| +5 | Volume | 0–127 | [HW] |
| +11 | Pan | 0 = RND, 1–63 = L, 64 = C064, 65–127 = R | 64 [HW]; RND from one sample; L/R [GUESS] |
| rest | Unknown | | |

Verified against the old editor's screen for Combi A000 "StereophonicKeys": programs A:001, C:003, C:100, A:020, B:000, B:001, A:000, A:000; volumes 127, 100, 84, 101, 127, 127, 127, 127; timbre 3 pan RND, others C064.

Timbre 1 of that Combi, raw:

```
01 00 10 00 00 7f e7 00 00 00 00 40 00 00 5b 68 02 ff f0 00 ff 7f 00 00 7f 01 00 00
```

---

## 8a. Multi, Drum Kit, Arpeggio Pattern, Ext. Control, Global

Each dump is a plain array of fixed-size items with no gaps or trailer [HW]. Names are 16 bytes ASCII, space padded, at offset 0 of every item [HW]. Nothing else in these items is mapped.

| Dump | Items | Item size | Name | First names read from the X50 |
|---|---|---|---|---|
| Multi `48` | 128 | 1,220 | 0–15 | Pop/Ballade, Rock/Metal Rock, R & B, Jazz … InitialMulti127 |
| Drum Kit `52` | 40 | 4,112 | 0–15 | Standard Kit 1, Standard Kit 2, Standard Kit 3, Processed Kit … Drumkit39 |
| Arpeggio Pattern `69` | 251 | 320 | 0–15 | Syn-StepSawDown, Syn-Dittos, Syn-Route+UpDown … Dr-Arabic Perc 4 |
| Ext. Control `6E` | 64 | 40 | 0–15 | Ext.Control00 … Ext.Control63 |

Multi: in all 128 Multis, offsets 960–1215 hold 16 × 16-byte ASCII strings that read as track names ("Drums", "Bass", … "TRACK 16"; "Track 01" … in the initial Multis) [HW]. That string n belongs to track n is [GUESS].

Global (850 raw bytes) has no name of its own [HW]. It holds two tables of 16 × 16-byte ASCII strings:

| Offset | Content | Status |
|---|---|---|
| 0–327 | Bytes 2–6 are `03 02 3A 00 07`, all other bytes zero on this X50; not mapped | |
| 328–583 | Keyboard, Organ, Bell/Mallet, Strings, Vocal/Airy, Brass, Woodwind/Reed, Guitar/Plucked, Bass, SlowSynth, FastSynth, LeadSynth, MotionSynth, SE, Hit/Arpg, Drums | [HW] strings; Program category names [GUESS] |
| 584–839 | Keyboard, Organ, Bell/Mallet/Perc, Strings, BrassReed, Orchestral, World, Guitar/Plucked, Pads, Motion Synth, Synth, LeadSplits, BassSplits, Complex & SE, User, Ds/Hits | [HW] strings; Combi category names [GUESS] |
| 840–849 | `7F 00 00 00 0C 7F 7F 00 00 0C`, not mapped | |

## 8b. All-data dump (`50`) layout [HW]

After the 7-byte header the whole dump is one continuous 7-in-8 stream of 838,034 raw bytes. It is the separate dumps' raw data back to back, with no gaps or extra bytes. Each section matched the separately read dump byte for byte; re-packing a section with its own header gives exactly the separate dump file.

| Raw offset | End | Length | Section |
|---|---|---|---|
| 0 | 850 | 850 | Global |
| 850 | 165,330 | 164,480 | Drum Kits (40) |
| 165,330 | 245,650 | 80,320 | Arpeggio Patterns (251) |
| 245,650 | 315,282 | 69,632 | Combi bank A |
| 315,282 | 384,914 | 69,632 | Combi bank B |
| 384,914 | 454,546 | 69,632 | Combi bank C |
| 454,546 | 511,378 | 56,832 | Program bank A |
| 511,378 | 568,210 | 56,832 | Program bank B |
| 568,210 | 625,042 | 56,832 | Program bank C |
| 625,042 | 681,874 | 56,832 | Program bank D |
| 681,874 | 838,034 | 156,160 | Multis (128) |

Ext. Control is not part of the All dump. Section starts are not on 7-byte boundaries (850 mod 7 = 3), so a section cannot be cut out of the packed message: decode the whole stream first (`splitAll` in `app\codec.js`).

---

## 9. Mode and state data (`42`) [DOC] [HW]

Reply to `12`, 27 bytes. Captured in Combi mode [HW]:

```
F0 42 30 7A 42 00 06 57 1F 00 02 00 00 00 00 00 00 00 04 00 00 00 21 00 00 00 F7
```

| Byte | Meaning [DOC] | Capture |
|---|---|---|
| 5 | Mode (section 3, mode numbers) | `00` Combi Play [HW] |
| 6 | `06` marker: Global block follows | |
| 7 | Setting 1: bit 0 Local Control, bits 1–2 MIDI Clock (Internal / Ext-MIDI / Ext-USB / Auto), bit 4 Bank Map (0 KORG, 1 GM(2)), bit 5 Power On Mode (Reset / Memorize), bit 6 Receive Ext. Realtime Commands | `57`: Local On, Clock Auto, **Bank Map GM(2)**, Power On Reset, Ext. Realtime On [DOC] [HW] |
| 8 | Setting 2: bit 0 Enable Program Change, 1 Enable Bank Change, 2 Enable Combination Change, 3 Enable Aftertouch, 4 Enable Control Change, bits 5–6 Note Filter (All / Even / Odd) | `1F`: all enabled, Note Filter All [DOC] [HW] |
| 9 | Setting 3, memory protect (1 = protected): bit 0 Program, 1 Combi, 2 Multi, 3 Drums, 4 Arpeggio Pattern, 5 Ext. Control | `00`: nothing protected [DOC] [HW] |
| 10 | `02` marker: Program block | |
| 11, 12, 13 | Current Program bank (0–4), number, reserved | A000 |
| 14 | `00` marker: Combi block | |
| 15, 16, 17 | Current Combi bank (0–2), number, reserved | A000 |
| 18 | `04` marker: Multi block | |
| 19, 20, 21 | reserved, current Multi, control track | 000, track 0 |
| 22 | `21` marker: Ext. Control block | |
| 23, 24, 25 | Ext. Control off/on, current setup, reserved | off, 00 |

Byte 16 went from `00` to `03` after Program Change 3, matching Combi A003 [HW]. `parseMode` in `app\codec.js` decodes all of this and is checked against both captures.

---

## 10. Channel messages

Program Change on the global channel selects a Combi when the X50 is in Combi mode: `C0 03` moved it from A000 to A003 "Wonkaville" [HW]. No SysEx is sent back for it [HW]. Program Change, Bank Select and the other controllers are only received when the matching Enable switch in Global is on (setting 2 above) [DOC]. The X50 also sends Bank Select + Program Change on the global channel when a Program or Combi is picked on its panel [DOC].

Bank Select [DOC] (CC0 = MSB, CC32 = LSB, then Program Change 0–127):

| Bank | Bank Map KORG | Bank Map GM(2) |
|---|---|---|
| Program / Combi A–C, Program D (E on microX) | `00`, `00`–`04` | `3F`, `00`–`04` |
| G (GM programs 001–128) | `79 00` (also `38 00`) | `79 00`, `00 00`, `38 00` |
| g(d) (GM drums) | `78 00` (also `3E 00`) | `78 00`, `3E 00` |

The bank numbers are the same as in the SysEx requests. With Bank Map GM(2), `CC0 = 00` selects the GM bank G, not bank A; the X50 used here is set to GM(2) (byte 7 above), so its banks A–D need `CC0 = 3F` [DOC] [HW setting]. The librarian reads the map from mode data before sending a bank select.

Tried on the X50 (2026-12-08) [HW]: in Combi Play, `B0 00 3F B0 20 01 C0 05` selected Combi B005. `B0 00 00 B0 20 02 C0 07` then changed only the number (B007), the bank did not move. Mode change `4E 02` was answered with `23` and put the synth in Prog Play, where `B0 00 3F B0 20 03 C0 0A` selected Program D010. `4E 00` returned it to Combi Play. The same sequence sent by the librarian page from Chrome (Web MIDI) was confirmed by the user on the same day: selecting a preset on the page changes it on the synth.

---

## 10a. Timing and flow control [HW]

Measured on the X50 over USB from the librarian page in Chrome (2026-12-08), from its own log
(`scripts/serve.js` collects it in `out/page.log`).

| What | Measured |
|---|---|
| Program bank dump (`1C 1b` → `4C`, 64,960 bytes on the wire) | 1.02 s from request to complete message (30 samples, 1.018–1.023 s) |
| Combi bank dump (`1D 1b` → `4D`, 79,589 bytes) | 1.24 s (18 samples, 1.240–1.250 s) |
| That is about 64 kB/s, so an All dump (`0F` → `50`, 957,762 bytes) should take about 15 s | estimate, not timed |
| All Multis dump (`18 00 00 00` → `48`, 178,478 bytes) | 2.75 s (1 sample) |
| Global dump (`0E` → `51`, 979 bytes) | 38 ms (1 sample) |
| Answer to a parameter change (`41` → `23`) | 2 ms on average, 18 ms at most (540 samples) |

The X50 sends `4E mm` when the mode is changed on its panel (seen: `4E 06` Global, `4E 04` Multi). It did not change mode by itself when only a dump was requested.

Rules the librarian follows because of what the synth did:

- **Leave a gap after a dump.** A request sent in the same millisecond the previous dump finished got no answer
  at all, every time; the same request 5 s later was answered normally. With 300 ms between the end of one dump
  and the next request, 7 requests gave 7 dumps in every session. 300 ms is a value that works, not the
  measured minimum.
- **One parameter change at a time.** A burst of `41` messages a few ms apart was not answered (6 pan messages in
  120 ms: no `23`; 4 volume messages: 3 answers). Sending one, waiting for its `23` / `24`, then sending the
  newest value: every message answered, for volume and for pan.
- A selection (Bank Select + Program Change) is held back until the dump in flight has arrived. Whether a
  Program Change really disturbs a dump was not established; the first dump that went missing turned out to be
  the gap rule above.

Parameter change in Combi Play, both directions:

- Computer → X50: `41 00 00 0n 00 02 00 vv` sets timbre n+1 volume, `41 00 00 0n 00 01 00 vv` its pan
  (01–7F = L001–R127, 40 = centre). The X50 answers `23`. Only the edit buffer changes; selecting the Combi
  again restores the stored values.
- X50 → computer: turning volume or pan of a timbre on the panel sends the very same message, one per step
  (about every 30 ms while a value is being turned).
- The X50 has no mute or solo parameter (Table 5); the librarian mutes with volume 0.
## 10b. Other findings from the librarian sessions

Selection and modes

- A Multi is selected with Song Select `F3 nn`, which the X50 takes in Multi mode only [DOC]. The librarian sends `4E 04`, waits up to 300 ms for `23`, then `F3 nn`. Not yet confirmed on hardware; if the X50 needs longer than 300 ms the Song Select is lost.
- The X50 sends `4E mm` when its mode is changed on the panel [HW: `4E 06`, `4E 04`]. Whether it obeys `4E 04` / `4E 06` from the computer is not confirmed (`4E 00` / `4E 02` are [HW]).
- The X50 has Combi banks A–C only: a Combi bank D request is answered with LOAD ERROR 01 (destination does not exist) [HW].

Requests now confirmed on hardware

- All Multis `18 00 00 00` → `48` (178,478 bytes, 128 items of 1220 raw bytes) [HW].
- Global `0E` → `51` (979 bytes on the wire, 6-byte header, 850 raw bytes) [HW].
- Parameter change `41` in Combi Play for timbre volume (`n,02`) and pan (`n,01`), timbres n = 0–7, answered with `23`; the X50 sends the same message when the value is changed on its panel [HW].

Layouts

- Multi track record: 28 bytes from offset 128, 16 tracks; program +0, bank +1, volume +5, pan +11. Checked against Korg's table over all 128 Multis of the backup [DOC + data].
- Multi parameter-change ids number tracks 1–16 (mode byte 4), while Combi Play numbers timbres 0–7 [HW]. Korg's Combi Edit table (mode 1) is 1-based too; the librarian treats incoming mode-1 messages as 0-based, which may be off by one.
- A timbre's / track's program bank byte is 0–6: A, B, C, D, E, G, g(d). The two GM banks count programs 001–128 [DOC].
- Category: Program byte 110 (0–15); Combi byte 118 bits 0–3 [DOC; in the backup every value 0–15 occurs and the names fit the sounds]. The 16 + 16 category names are in the Global data at 328 and 584, 16 characters each [DOC + data].
- System MIDI settings (global channel, Local Control, MIDI clock, Bank Map, filters, memory protect) are not in the Global dump; they come in the mode data `42` [DOC + HW].
- User scales in Global: assumed 16 octave scales of 12 notes, then one all-notes scale. All zero on this X50, so the order is unconfirmed [GUESS].

The original editor

- Utility menu commands, read from the menu names in the editor DLL: Load, Save, Import, Export, Receive All, Transmit All, Receive / Transmit for Prog, 1 Prog, Combi, 1 Combi, Multi, 1 Multi, Global Data, Drum Kit, Arpeggio Pattern, ExtControl Data; Write Program / Combination / Multi / Global Setting / Drum Kits / Arpeggio Patterns / Ext.Control Setups; Copy Oscillator, Swap Oscillator, Copy Insert Effect, Copy / Swap Master Effect, Copy Arpeggiator, Copy From Combination, Drum Kit IFX Patch, Copy Scale, Copy Drum Kit, Copy Key Setup, Rename Drum Kit / Arpeggio Pattern / Ext.Control Setup, Copy Arpeggio Pattern, Copy / Insert / Delete Step, Save Default, Restore Data, All Sound Off [CODE]. The page-by-page inventory is in `docs/FUNCTIONALITY.md`.
- Write dialogs have three steps: select category, new name, choose destination [CODE].
- At start-up the editor shows "synchronizing…" with a percentage. The string sits near function `0x100778B0`; what it requests during the sync (one All dump or item by item) was **not** determined [CODE].
- "Restore Data" sends back the snapshot the editor took at start-up (editor manual).
- Page 25 of the editor manual (Utility commands) has not been read, nor have Korg's Operation Guide and Parameter Guide.

Environment

- Web MIDI with SysEx works in desktop Chrome only. On Windows, Chrome holds the X50 port exclusively, so the native tester (`scripts/Midi.cs`) fails with error 7 while the page is open.
- macOS has not been tried.

---

## 10b. Confirmed on hardware, 2026-12-22

Done over CoreMIDI on an Apple Silicon Mac, with a separate tool and not with the page.

- macOS needs no Korg driver. The ports are `X50 KEYBOARD` (input) and `X50 SOUND` (output) [HW]
- All dump: 957,762 bytes in 14.7 s; its eleven sections equal the separate dumps [HW]
- Single-item requests return the same bytes as the item in the full dump, after an 8-byte header [HW]. Bytes 5–7 of the reply:

| Reply | Bytes 5–7 |
|---|---|
| Program `4C`, Combi `4D` | `00`, `20 + bank`, number |
| Multi `48`, Drum Kit `52`, Ext. Control `6E` | `01`, number, `00` |
| Arpeggio Pattern `69` | `40`, number >> 7, number & 7F |

- `16` returns the current Multi (`4A`, 1,402 bytes, 6-byte header) [HW]
- Mode changes `4E` to Program, Combi, Multi and Global are obeyed and answered with `23` in 5–136 ms [HW]
- Song Select `F3 nn` in Multi mode selects Multi nn; no reply is sent [HW]
- **Single Program write:** a `4C` dump with bytes 5–7 `00 23 7F` (Program D127), sent in Combi Play mode with memory protect off, is answered with `23` in 320 ms and reads back byte for byte. The original was written back the same way, and a full All dump afterwards equalled the one taken before [HW].
- **Single Combi write:** a `4D` dump with bytes 5–7 `00 22 7F` (Combi C127), same conditions, is answered with `23` in about 245 ms and reads back byte for byte. It was still there after switching the X50 off and on, so `23` followed by a matching read-back means the sound is stored. Restored afterwards; the full All dump again equalled the first one [HW]
- **The page itself, in Brave on macOS (Chromium 159):** full sync (eleven sections in about 20 s, the All dump by 35 s), Program / Combi / Multi / Global modes, list clicks, arrow keys, search across banks, and Combi and Multi volume faders all did what they should, each checked by a separate read of the X50. Multi tracks in `41` count from 1: ids 2 and 3 moved tracks 2 and 3 [HW]
- **Send sound in the page:** wrote Program D127, verified it, and restored it from the downloaded connection snapshot; the All dump afterwards equalled the first one [HW]
- **Program bank write, with Send bank in the page:** a 64,960-byte `4C` dump with bytes 5–7 `00 13 00` (bank D) is answered with `23` about 1.1 s after sending starts, and all 128 Programs read back byte for byte. The bank was restored from the page's own pre-write file; the All dump afterwards equalled the first one [HW]
- The X50 sends Active Sensing continuously, so silence on the port cannot be used as a timeout [HW]

---

## 11. Not known yet

Documented by Korg [DOC] but not exercised on hardware:

- Writes other than single Program, single Combi and Program bank dumps: Combi bank, Multi, Global, Drum Kit, Arpeggio, Ext. Control and All dumps, write requests `11` / `1A` / `17`
- Parameter changes other than Combi Play volume and pan (`41` in other modes and for other parameters, `53` / `6D` / `6F`)

Not known at all:

- The original file formats (`.X1prog`, `.Xbankprog`, `.Xall`, `.PCG`); only error handlers near `0x1007E868–0x1007ED11` were seen; later evidence is in `docs/LEGACY-FORMATS.md`
- What the original editor requests during its start-up sync
- The shortest safe gap after a dump (300 ms works; less was not tried), and whether a Program Change disturbs a dump in flight
- Effect parameter names and on-screen value texts (need Korg's Parameter Guide)

---

## 12. How this was found

Korg's editor plug-in was read with Ghidra, the results were checked against Korg's published MIDI Implementation, and
then tried on a real X50. The plug-in, the decompiled code, Korg's documents and the captured sounds are not in this
repository. `scripts/DumpProto.java` and `DumpRange.java` are the Ghidra scripts and `scripts/Midi.cs` is a small
Windows SysEx tester.
