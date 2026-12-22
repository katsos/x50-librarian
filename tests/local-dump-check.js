// Optional local comparison of an X50 All dump with separately captured sections. No MIDI is used.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const { decode7 } = require('../app/codec.js'), { readBackup, writeBackup } = require('../app/backup.js');
const dir = process.argv[2] || require('../scripts/local-dumps.js');
if (!dir) { console.log('skipped: no local dumps (see CONTRIBUTING.md)'); process.exit(); }
const read = (name) => fs.readFileSync(path.join(dir, name));
const names = ['global.syx', 'drumAll.syx', 'arpAll.syx', 'combiA.syx', 'combiB.syx', 'combiC.syx',
  'progA.syx', 'progB.syx', 'progC.syx', 'progD.syx', 'multiAll.syx'];
const parts = readBackup(read('all.syx'));
assert.strictEqual(parts.length, names.length);
for (let i = 0; i < names.length; i++) {
  const separate = readBackup(read(names[i]))[0], header = parts[i][4] === 0x51 ? 6 : 8;
  assert.deepStrictEqual(decode7(parts[i].slice(header, -1)), decode7(separate.slice(header, -1)), names[i]);
}
const ext = read('extctl.syx'), saved = writeBackup([...parts, ext]);
assert.deepStrictEqual(writeBackup(readBackup(saved)), saved);
console.log('11 sections match separate local dumps; Ext.Control save/reopen is byte-identical.');
