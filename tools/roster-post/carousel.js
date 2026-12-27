// Daily roster carousel (4 slides, 1080x1350) in the Peach State house style. Thin wrapper: the drawing is done by carousel.py (Pillow, no browser),
// so the daily routine's existing command keeps working:
//   node carousel.js post.json [post.png] outdir   ->  outdir/slide-1.png .. slide-4.png and outdir/carousel.json
// post.png is no longer used as a slide (slide 2 is drawn fresh); the argument is accepted so older commands still work.
// Finds carousel.py next to this file, or in the repo (PSR_TOOLS, the repo next to PSR_LOGO, or /home/claude/live/repo).
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const a = process.argv.slice(2);
if (!a.length) { console.error('usage: node carousel.js post.json [post.png] outdir'); process.exit(2); }
const post = a[0], out = a.length >= 3 ? a[2] : (a[1] && !/\.png$/i.test(a[1]) ? a[1] : 'carousel');
const cands = [path.join(__dirname, 'carousel.py'), process.env.PSR_TOOLS && path.join(process.env.PSR_TOOLS, 'roster-post', 'carousel.py'),
  process.env.PSR_LOGO && path.join(path.dirname(process.env.PSR_LOGO), '..', 'tools', 'roster-post', 'carousel.py'),
  '/home/claude/live/repo/tools/roster-post/carousel.py'].filter(Boolean);
const py = cands.find(f => fs.existsSync(f) && fs.existsSync(path.join(path.dirname(f), '..', 'design', 'psr_style.py')));
if (!py) { console.error('carousel.py (with tools/design/psr_style.py) not found; set PSR_TOOLS to the repo tools folder'); process.exit(1); }
const env = Object.assign({}, process.env, { PSR_TOOLS: process.env.PSR_TOOLS || path.resolve(path.dirname(py), '..') });
const r = spawnSync('python3', ['-I', py, post, out], { stdio: 'inherit', env });
process.exit(r.status === null ? 1 : r.status);
