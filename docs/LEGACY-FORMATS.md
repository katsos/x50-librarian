# Legacy file formats: evidence and remaining work

## Status

No `.X1prog`, `.Xbankprog`, `.Xall`, or Triton-family / KARMA `.PCG` import
or export is implemented. No compatible variant can be specified yet.
These extensions must not be used for raw SysEx or for a
best-effort conversion presented as a successful import.

For integration planning only, a proposed module boundary is
`parseLegacy(bytes, { format, model }) -> document` and
`serializeLegacy(document, { format, model }) -> Uint8Array`, with
`format` one of `X1prog`, `Xbankprog`, `Xall`, or `PCG` and `model` an
explicit source model on import or destination model on export. Both functions
would throw for unsupported variants, malformed input, or unrepresentable
data; a document would retain any supported opaque fields needed for lossless
serialization. This is a proposal, not an implemented or validated API; the
document shape and conversion policy depend on the missing evidence and shared
library integration.

The existing X50 SysEx captures and `app/codec.js` establish the MIDI dump
format, not the editor's file containers. In particular, the `50` All-data
dump is not evidence that an `.Xall` file has the same layout. The protocol
notes explicitly identify all four file formats as undecoded.

## Evidence checked

- `README.md`, `docs/FUNCTIONALITY.md` sections 2, 10-12,
  `X50-REVERSE-ENGINEERING.md`, `app/codec.js`, `guide/index.html`, and the
  workspace file inventory. The available `.syx` captures are MIDI dumps;
  no files with the four requested legacy extensions were found.
- [Korg's X50/microX Editor manual](https://cdn.korg.com/us/support/download/files/c7d0f475857150beef986389a5d966e6.pdf?response-content-disposition=inline;response-content-type=application/pdf),
  as indexed by web search, describes PCG import and export and states that
  differences between instruments can cause parameters to be modified,
  defaulted, or deleted. That is evidence of possible loss, not a byte-level
  specification or a list of supported conversions. The manual text itself
  was not independently retrieved in this investigation.
- [Korg's X50 editor release page](https://www.korg.com/jp/support/download/software/1/214/574/)
  has a licence gate; no licence was accepted or software downloaded. Search
  indexing of that page indicates that loading `.Xall` files from older editor
  versions has been addressed in a release. This suggests version differences,
  but does not establish their layouts or compatibility.
- [Triton PCG to VST](https://github.com/justedni/triton_pcg_to_vst) describes
  conversion from Triton-family PCG to Triton plug-in patches, not conversion
  to or from X50 data. Its description does not establish X50 compatibility;
  its GPL-licensed implementation was not copied.

This note was written against main commit `03a9136`.

## Specimens and checks needed

Use the original editor offline, with no synthesizer connection and no memory
write. Supply only data you may share; do not commit Korg factory sounds
or proprietary documents. Keep original files and editor version information.

1. For each of `.X1prog`, `.Xbankprog`, and `.Xall`, save two files from the
   same editor version and unchanged state, then a third after changing only
   a known Program name in the editor's offline data. Record the original and
   changed names, bank and slot, save options, editor version, and model.
   Include the corresponding known-good SysEx or raw Program data if available.
   This gives a controlled comparison, not proof of every field.
2. Provide an older-version `.Xall` and its editor version if available; do
   not assume it shares the current version's structure. Separately label
   any microX specimen rather than treating it as X50 data.
3. For each target Triton-family / KARMA model to support, provide legally
   shareable, model-identified PCG examples and independently known expected
   contents. Where possible, supply controlled before/after examples with one
   known change, plus the original editor's corresponding X50 import and PCG
   export results, including the choices and editor version. A model-specific
   format and parameter conversion specification, including defaulted,
   discarded, and unmappable fields, would also be useful.
4. With permission to use suitable non-proprietary test data, verify the
   implementation against independent files in both directions. Test
   truncated, malformed, unknown-version, and unsupported-model files, and
   confirm unknown data is preserved or rejected, never silently dropped.
   Any unavoidable conversion loss must be identified before the user accepts
   an import or export.

Do not use the installed Korg application or its binaries as an automated
test target under this assignment. No synth, browser MIDI session, or manual
hardware test was performed.
