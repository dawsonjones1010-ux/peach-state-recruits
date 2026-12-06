// Bakes the homepage hero cover into index.html as an early image preload (run at deploy, and safe to run by hand).
// Same pick as shared.js recentFromPlayers(): the first active baseball player in players.json shown on home with a cover.
// A Player of the Week chosen later in the database still wins on the page; this only gets the likely image started early.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const idxPath = path.join(ROOT, "index.html");
let players = [];
try { players = JSON.parse(fs.readFileSync(path.join(ROOT, "players.json"), "utf8")); } catch (e) { console.log("hero_preload: no players.json, skipped"); process.exit(0); }
const p = players.find(x => x && x.active !== false && /baseball/i.test(x.sport || "baseball") && x.showOnHome && x.coverImage);
let tag = "";
if (p) {
  const m = String(p.coverImage).match(/^((?:images\/players\/|images\/)[\w-]+)\.jpe?g$/i);
  const href = m ? m[1] + "-480.jpg" : String(p.coverImage);
  if (/^(images\/|https:\/\/)/.test(href)) tag = `<link rel="preload" as="image" href="${href.replace(/"/g, "")}" fetchpriority="high">`;
}
let html = fs.readFileSync(idxPath, "utf8");
const re = /<!--hero-preload-->[\s\S]*?<!--\/hero-preload-->/;
if (!re.test(html)) { console.log("hero_preload: markers missing, skipped"); process.exit(0); }
html = html.replace(re, `<!--hero-preload-->${tag}<!--/hero-preload-->`);
fs.writeFileSync(idxPath, html);
console.log("hero_preload:", tag || "(none)");
