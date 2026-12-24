// Release package for the system this runs on: the page, the server, this Node.js binary and a launcher, in
// dist/<name>/. Prints <name>. Run: node scripts/package.js v1.0.0
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), win = process.platform === 'win32';
const os = { win32: 'windows', darwin: 'macos' }[process.platform], version = process.argv[2];
if (!os || !/^[\w.-]+$/.test(version || '')) throw new Error('Usage, on Windows or macOS: node scripts/package.js <version>');
const name = `x50-librarian-${version}-${os}-${process.arch}`, out = path.join(root, 'dist', name);
const nodeDir = path.dirname(process.execPath);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'scripts'), { recursive: true });
fs.cpSync(path.join(root, 'app'), path.join(out, 'app'), { recursive: true });
for (const f of ['scripts/serve.js', 'LICENSE']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.copyFileSync(process.execPath, path.join(out, win ? 'node.exe' : 'node'));
fs.copyFileSync(path.join(nodeDir, win ? 'LICENSE' : '../LICENSE'), path.join(out, 'LICENSE-node'));
if (win) fs.writeFileSync(path.join(out, 'Start X50 Librarian.cmd'),
  ['@echo off', 'cd /d "%~dp0"', 'node.exe scripts\\serve.js --open', 'if errorlevel 1 pause', ''].join('\r\n'));
else fs.writeFileSync(path.join(out, 'Start X50 Librarian.command'),
  '#!/bin/sh\ncd "$(dirname "$0")" && exec ./node scripts/serve.js --open\n', { mode: 0o755 });
console.log(name);
