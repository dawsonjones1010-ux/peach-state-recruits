#!/usr/bin/env node
/* Compiles data/school-evidence/*.txt (one official roster per school) into data/school-evidence-v1.json.
   File format: #season YYYY / #checked YYYY-MM-DD / #url <official roster> / #coaches name|title;...
   then one line per player: "<position> <class>" (no names). Run after editing any roster file. */
"use strict";
const fs = require("fs"), path = require("path");
const E = require("../recruiting/evidence.js");
const dir = path.join(__dirname, "..", "data", "school-evidence");
const schools = {};
for (const f of fs.readdirSync(dir).filter(f => f.endsWith(".txt")).sort()) {
  const text = fs.readFileSync(path.join(dir, f), "utf8");
  const src = E.parseSource(text);
  const checked = (/^#checked\s+(\S+)/m.exec(text) || [])[1] || null;
  if (!src.season || !/^https:\/\//.test(src.url) || src.players.length < 20) { console.error("skip " + f + " (missing season/url or under 20 players)"); continue; }
  const slug = f.replace(/\.txt$/, "");
  const img = `images/roster-breakdowns/${slug}-${src.season}`;
  const breakdown = fs.existsSync(path.join(__dirname, "..", img + ".webp")) ? img : null;
  schools[slug] = Object.assign(E.summarize(src), { checked }, breakdown ? { breakdown } : {});
}
const out = { version: 1, note: "Counted from each school's official roster page. Departures are projections from class years.", schools };
fs.writeFileSync(path.join(__dirname, "..", "data", "school-evidence-v1.json"), JSON.stringify(out));
console.log(Object.keys(schools).length + " schools");
