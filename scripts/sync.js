// Runs the Instagram sync from GitHub Actions (the site is hosted on GitHub Pages, which has no server).
// Usage: node scripts/sync.js [--full] [--refresh]
process.env.CRON_SECRET = process.env.CRON_SECRET || "github-actions";
const sync = require("../api/sync-instagram.js");
const refresh = require("../api/refresh-tokens.js");

function call(handler, query = {}) {
  return new Promise((resolve) => {
    const req = { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` }, query };
    const res = { statusCode: 200, setHeader() {}, end(body) { resolve({ status: this.statusCode, body: JSON.parse(body || "{}") }); } };
    handler(req, res);
  });
}

(async () => {
  const args = process.argv.slice(2);
  if (args.includes("--refresh")) {
    const r = await call(refresh);
    console.log("Token refresh:", JSON.stringify(r.body, null, 2));
  }
  const s = await call(sync, args.includes("--full") ? { full: "1" } : {});
  console.log("Sync:", JSON.stringify(s.body, null, 2));
  if (s.status >= 400) process.exit(1);
})();
