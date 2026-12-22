// Run all Chrome checks with synthetic data. No real MIDI device is opened.
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const app = path.join(root, 'app');
const editorFiles = new Set(['editor-preview.html', 'editor.js', 'codec.js', 'params-program.js',
  'params-combi.js', 'params-multi.js', 'sample.js']);
const server = http.createServer((req, res) => {
  const name = req.url.slice(1);
  if (!editorFiles.has(name)) { res.writeHead(404).end(); return; }
  const type = name.endsWith('.html') ? 'text/html' : name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
  fs.readFile(path.join(app, name), (err, data) => {
    if (err) { res.writeHead(500).end(err.message); return; }
    res.writeHead(200, { 'Content-Type': type }); res.end(data);
  });
});
function run(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code, signal) => code === 0 ? resolve() :
      reject(new Error(`${args.join(' ')} failed (${signal || code})`)));
  });
}
(async () => {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  try {
    const env = { ...process.env, EDITOR_URL: `http://127.0.0.1:${server.address().port}/editor-preview.html`,
      X50_E2E_NO_SCREENSHOTS: '1' };
    for (const args of [['--test', 'tests/chrome-e2e.test.js'], ['scripts/editor-e2e.js'],
      ['scripts/perform-e2e.js'], ['scripts/compare-e2e.js']]) await run(args, env);
  } finally { server.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
