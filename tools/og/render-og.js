// Renders tools/og/og-home.html to images/og-home.jpg (1200x630). Run from the repo root: node tools/og/render-og.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const fs = require('fs'), exe = '/opt/pw-browsers/chromium';
  const b = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(__dirname, 'og-home.html'), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: path.resolve(__dirname, '../../images/og-home.jpg'), type: 'jpeg', quality: 88 });
  await b.close();
})();
