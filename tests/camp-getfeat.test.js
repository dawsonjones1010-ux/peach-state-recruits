// Dec 23: Camp Finder's one "Get featured" block inside the camp list (recruiting/camps.js). Source checks, plus the
// placement and link logic run on its own (no browser): after the 3rd camp, after the last when fewer, none at 0.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const BASIC = "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00";
const src = read("recruiting/camps.js");

function load(config) {
  const code = src.slice(src.indexOf("  const FEAT_AFTER"), src.indexOf("  // Phones: a first batch"));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const ctx = { esc, window: { PSR_CONFIG: config, PSR: { checkoutEnabled: c => !!c.checkoutEnabled } } };
  vm.runInNewContext(code + "\nthis.featBlock = featBlock; this.withFeat = withFeat;", ctx);
  return ctx;
}
const CONFIG = { checkoutEnabled: true, paymentLinks: { basic: BASIC }, packages: [{ id: "basic", price: 25 }] };
const cards = n => Array.from({ length: n }, (_, i) => `<article>${i}</article>`);
const order = html => [...html.matchAll(/<article>(\d+)<\/article>|<aside class="rc-panel rc-getfeat/g)].map(m => (m[1] != null ? +m[1] : "F"));

test("one block, after the 3rd camp; after the last when fewer; none at 0 results", () => {
  const { withFeat } = load(CONFIG);
  assert.deepEqual(order(withFeat(cards(20))).slice(0, 5), [0, 1, 2, "F", 3]);
  assert.equal(order(withFeat(cards(40))).filter(x => x === "F").length, 1, "still one after Show more");
  assert.deepEqual(order(withFeat(cards(3))), [0, 1, 2, "F"]);
  assert.deepEqual(order(withFeat(cards(2))), [0, 1, "F"]);
  assert.deepEqual(order(withFeat(cards(1))), [0, "F"]);
  assert.equal(withFeat([]), "");
});

test("copy, cover and the $25 Basic checkout step (package_click basic.camp_finder); /#packages when checkout is off", () => {
  const html = load(CONFIG).featBlock();
  assert.match(html, /<h3 id="campFeatH">Going to a camp\? Get featured first\.<\/h3>/);
  assert.match(html, /<p>Coaches see a lot of players in one day\. Your feature puts your best clips, a cover graphic and a scout-style write-up on Instagram and your own player page, so they can look you up after\. Baseball only\.<\/p>/);
  assert.match(html, new RegExp(`<a class="btn btn-peach" href="${BASIC}" data-pkg="basic" data-buy-src="camp_finder" target="_blank" rel="noopener">Get featured, \\$25</a>`));
  assert.match(html, /<source type="image\/webp" srcset="\/images\/players\/collin-vaughan-480\.webp"><img src="\/images\/players\/collin-vaughan-480\.jpg" alt="Collin Vaughan feature cover"/);
  assert.doesNotMatch(html, /<a\s[^>]*>\s*<picture/, "the cover is not a link");
  assert.match(html, /^<aside class="rc-panel rc-getfeat no-print"/, "an aside, so Show more still counts camp cards by .rc-list > article");
  assert.doesNotMatch(html, /preview|discount|% off|save \$|guarantee|offer/i);
  for (const off of [{ ...CONFIG, checkoutEnabled: false }, { ...CONFIG, paymentLinks: {} }]) {
    const h = load(off).featBlock();
    assert.match(h, /<a class="btn btn-peach" href="\/#packages">Get featured, \$25<\/a>/);
    assert.doesNotMatch(h, /buy\.stripe\.com|data-buy-src/);
  }
});

test("wired into render(), new camps.js and rec.css versions, phone bar steps aside for the Stripe link", () => {
  assert.match(src, /<div class="rc-list">\$\{withFeat\(res\.slice\(0, shown\)\.map\(card\)\)\}/);
  const page = read("camps.html");
  assert.match(page, /<script src="recruiting\/camps\.js\?v=57"><\/script>/);
  assert.match(page, /recruiting\/rec\.css\?v=64/);
  assert.doesNotMatch(page, /rc-getfeat|Going to a camp\?/, "the static SEO list is unchanged");
  assert.match(read("recruiting/rec.css"), /\.rc-body \.rc-panel\.rc-getfeat\{padding:/);
  assert.ok(read("shared.js").includes("a[href*='buy.stripe.com']"), "the phone bar hides while any Stripe link is on screen");
  for (const f of ["index.html", "player/collin-vaughan/index.html"]) assert.doesNotMatch(read(f), /camp_finder|rc-getfeat/, f);
});
