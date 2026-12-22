# Contributing

Pick something from [docs/OPEN-TASKS.md](docs/OPEN-TASKS.md), or open an issue. Many tasks need no synth.

## Rules

- **Never add Korg's material:** no factory sounds (`.syx` dumps), DLL, decompiled code or documents. Describe what you
  learned in your own words. `.gitignore` already blocks the usual files.
- **Nothing may write to the synth without the user's approval on screen.** Writes go through `runTransfer` in
  `app/index.html`, which confirms, backs up, reads back and compares.
- Send requests through the queue (`want` / `pump`). The X50 ignores a request that arrives right after a dump, so the
  page waits 300 ms. Parameter changes go one at a time, each waiting for `23` or `24`.
- No dependencies and no build step. Each module in `app/` runs its own self-check with `node app/<name>.js`.
- `ponytail:` in a comment marks a deliberate shortcut or an unconfirmed assumption.
- Contributions are accepted under the project's [MIT license](LICENSE).
- Say in the pull request what you tried on a real X50 or microX, and what you did not.

## Checks on real sounds

Some self-checks also verify the parameter tables against real sounds. They are skipped unless you have dumps from your
own X50. Put them in `out/backup/`, or in a folder named by `X50_DUMPS`, with these names:

`all` `global` `drumAll` `arpAll` `extctl` `multiAll` `combiA` `combiB` `combiC` `progA` `progB` `progC` `progD`, each
ending in `.syx`

They are the unmodified replies to the requests in section 4 of [the protocol notes](X50-REVERSE-ENGINEERING.md). A few
checks compare with the factory contents (for example Combi A000 "StereophonicKeys") and fail on an X50 whose sounds
were changed.

## Trying things on a synth

Follow [docs/MANUAL-TESTS.md](docs/MANUAL-TESTS.md). Back up first, use a slot that does not matter, and stop at the
first unexpected result. When you confirm something, update the table there and the matching mark in the protocol notes.

## Reporting a bug

Include the operating system, browser version, X50 or microX, what you did, and the relevant lines of `out/page.log`.
Sound names appear in the log; do not attach `.syx` files of factory sounds.
