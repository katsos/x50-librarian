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
