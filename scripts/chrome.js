// Path of a Chromium browser for the headless tests: CHROME_BIN (or CHROME), else the usual places.
'use strict';
const fs = require('fs');
module.exports = function findChrome() {
  const chrome = [process.env.CHROME_BIN, process.env.CHROME,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((file) => file && fs.existsSync(file));
  if (!chrome) throw new Error('Chrome not found; set CHROME_BIN to a Chrome executable.');
  return chrome;
};
// Delete a temporary profile. Chrome's helper processes can still write to it just after the main one exits.
module.exports.removeProfile = async (dir) => {
  for (let i = 0; i < 20; i++) {
    try { return fs.rmSync(dir, { recursive: true, force: true }); } catch { await new Promise((r) => setTimeout(r, 250)); }
  }
  console.warn('Temporary profile left behind: ' + dir);
};
