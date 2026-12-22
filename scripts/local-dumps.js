// Folder with a full set of .syx dumps read from your own X50, or null. Such dumps hold Korg's factory sounds, so
// they stay out of git; the self-checks that need real sounds are skipped without them.
// Set X50_DUMPS, or put the files in out/backup/. The file names are listed below and in CONTRIBUTING.md.
'use strict';
const fs = require('fs'), path = require('path');
const FILES = ['all', 'global', 'drumAll', 'arpAll', 'extctl', 'multiAll', 'combiA', 'combiB', 'combiC', 'progA', 'progB', 'progC', 'progD'];
const dir = process.env.X50_DUMPS || path.join(__dirname, '..', 'out', 'backup');
const missing = FILES.filter((f) => !fs.existsSync(path.join(dir, f + '.syx')));
if (process.env.X50_DUMPS && missing.length) throw new Error(`X50_DUMPS lacks: ${missing.join(', ')}`);
module.exports = missing.length ? null : dir;
