// Renders a 1200x630 link preview from an HTML source. Run from the repo root.
//   node tools/og/render-og.js                       -> tools/og/og-home.html to images/og-home.jpg
//   node tools/og/render-og.js <source.html> <out>   -> any source; .png output is PNG, anything else JPEG
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const fs = require('fs'), exe = '/opt/pw-browsers/chromium';
  const src = path.resolve(process.argv[2] || path.join(__dirname, 'og-home.html'));
  const out = path.resolve(process.argv[3] || path.join(__dirname, '../../images/og-home.jpg'));
  const png = /\.png$/i.test(out);
  const b = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {});
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto('file://' + src, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot(png ? { path: out, type: 'png' } : { path: out, type: 'jpeg', quality: 88 });
  await b.close();
})();
