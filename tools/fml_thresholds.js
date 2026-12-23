// Prints Find My Level's comparison marks as JSON: {position: {level: {tool: {thr, unit, metric, est, source}}}}.
// Same data and merge order as the live tool (estimator/config.js + estimator/ui.js): v1.0, then the v1.2 fills,
// then the v1.3 NextCommit October 2026 update. tools/build_guides.py reads it for the standards guide.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const L = require(path.join(ROOT, "estimator/logic.js"));
const R = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const data = L.withUpdates(L.withFills(R("level-benchmarks-v1.0.json"), R("level-benchmarks-v1.2-fills.json")), R("level-benchmarks-v1.3-nc2026.json"));
const out = {};
for (const pos of ["C", "1B", "3B", "2B", "SS", "LF", "CF", "RF"]) {
  out[pos] = {};
  const read = L.positionRead(data, { primary: pos, throws: "R", metrics: {}, meta: {}, methods: {} }, pos);
  for (const c of read.categories) {
    out[pos][c.key] = {};
    for (const [k, t] of Object.entries(c.tools)) {
      if (t.threshold == null) continue;
      out[pos][c.key][k] = { thr: t.threshold, unit: t.unit, metric: t.metric, est: !!t.estimated, source: t.source };
    }
  }
}
process.stdout.write(JSON.stringify(out));
