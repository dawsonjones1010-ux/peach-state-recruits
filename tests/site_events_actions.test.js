// Every action the browser may send (shared.js ACTIONS) must be allowed by the newest site_events_action_check migration.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
test("shared.js ACTIONS are all allowed by the latest site_events action check", () => {
  const shared = fs.readFileSync(path.join(root, "shared.js"), "utf8");
  const actions = JSON.parse(/const ACTIONS = (\[[^\]]*\]);/.exec(shared)[1]);
  const dir = path.join(root, "supabase", "migrations");
  const files = fs.readdirSync(dir).filter(f => fs.readFileSync(path.join(dir, f), "utf8").includes("site_events_action_check")).sort();
  const sql = fs.readFileSync(path.join(dir, files[files.length - 1]), "utf8");
  const allowed = new Set([...sql.matchAll(/'([a-z_]+)'/g)].map(m => m[1]));
  const missing = actions.filter(a => !allowed.has(a));
  assert.deepStrictEqual(missing, [], "actions missing from " + files[files.length - 1]);
});
