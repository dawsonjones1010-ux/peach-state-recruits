// Dec 21 funnel fixes: the $25 Basic order is on the first screen of the homepage and of every player profile,
// and the homepage "Get featured" taps are counted again (home_route), as they were before the Dec 11 redesign.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const BASIC = "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00";

test("homepage: one main hero button, Get featured $25, opens the Basic order step; Pro and Elite are a link", () => {
  const html = read("index.html");
  const copy = html.slice(html.indexOf('<div class="hero-copy">'), html.indexOf('<div class="feats"'));
  assert.ok(copy.length > 0, "hero copy found");
  assert.match(copy, new RegExp(`<a class="btn btn--primary btn--lg" href="${BASIC}" data-pkg="basic" data-buy-src="home_top" rel="noopener" data-track="home_route" data-track-detail="feature">Get featured, <span class="btn-price">\\$25</span></a>`));
  // Dec 23: the small link opens one real $25 feature (Collin Vaughan) instead of "See Pro and Elite"; Find your level stays beside it
  assert.match(copy, /<p class="hero-more"><a href="player\/collin-vaughan\/" data-track="home_route" data-track-detail="example_hero">See a finished feature<\/a><a href="find-my-level.html" data-track="home_route" data-track-detail="fml">Find your level free<\/a><\/p>/);
  assert.doesNotMatch(copy, /See Pro and Elite/);
  assert.match(html, /id="plan-pro"/); // Pro and Elite stay in Packages
  assert.match(html, /id="plan-elite"/);
  assert.doesNotMatch(html, /hero-offer/); // the separate Basic row is gone
  assert.equal(html.split('data-buy-src="home_top"').length - 1, 1);
});

test("homepage: every Get featured link is tracked as home_route", () => {
  const html = read("index.html");
  for (const d of ["feature", "fml", "example_hero", "feature_nav", "feature_menu", "feature_bar", "feature_closing"]) assert.match(html, new RegExp(`data-track="home_route" data-track-detail="${d}"`), d);
  assert.match(read("shared.js"), /"home_route"/);
});

test("player profiles carry no order boxes (players share them), in player.html and every built profile", () => {
  const files = ["player.html", ...fs.readdirSync(path.join(root, "player"), { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(root, "player", d.name, "index.html")))
    .map(d => `player/${d.name}/index.html`)];
  assert.ok(files.length > 10);
  for (const f of files) {
    const html = read(f);
    assert.doesNotMatch(html, /class="pf-topbuy|class="cta-mini pf-buy|Get your player featured like|Compare packages/, f);
    assert.doesNotMatch(html, /\$\{topBuy\}|\$\{buyCard\}|player_top|player_card/, f);
    assert.doesNotMatch(html, /p-sticky|stickyBuy|player_sticky|has-psticky/, f); // no phone Order bar either (Dec 22)
    assert.match(html, /let ownerView = false;/, f); // the owner still sees "Share your page"
  }
});
