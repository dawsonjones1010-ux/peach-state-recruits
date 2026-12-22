// Dec 22 trim: the homepage and the features page sell like a visual product. A five-item nav, one hero button,
// a swipeable row of real covers, one proof strip, three steps, package cards with pictures of what you get,
// a compact free-tools row, four FAQ accordions and a short close. Source checks only (no browser).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const LINKS = {
  basic: "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00",
  pro: "https://buy.stripe.com/bJefZ92Ry9OSdqq0cwf7i01",
  elite: "https://buy.stripe.com/00w9AL63Ke582LM0cwf7i02"
};
const PRICES = { basic: "25", pro: "49.99", elite: "99.99" };
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(read("config.js"), ctx);
const C = ctx.window.PSR_CONFIG;
const html = read("index.html");
const section = id => { const i = html.indexOf(`id="${id}"`); return html.slice(i, html.indexOf("</section>", i)); };
const decode = s => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const exists = rel => fs.existsSync(path.join(root, rel));

test("nav: the shared site header, with the homepage's own Get featured tags; the footer keeps every link", () => {
  const nav = html.slice(html.indexOf('<header class="nav">'), html.indexOf("</header>"));
  const main = nav.match(/<nav class="sn-links"[^>]*>([\s\S]*?)<\/nav>/)[1];
  assert.deepEqual([...main.matchAll(/<a class="sn-link" href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map(m => [m[1], m[2]]), [["/players.html", "Players"], ["#packages", "Packages"]]);
  assert.match(main, /<summary class="sn-link">Free tools/);
  assert.match(nav, /class="sn-login nav-login" href="\/account.html"[^>]*>Log in</);
  assert.match(nav, /<a class="sn-cta" href="#packages" data-track="home_route" data-track-detail="feature_nav">Get featured</);
  const menu = nav.slice(nav.indexOf('<nav class="sn-menu"'));
  assert.deepEqual([...menu.matchAll(/<ul class="sn-menu-main">(.*?)<\/ul>/g)][0][1].match(/>([^<]+)<\/a>/g).map(x => x.slice(1, -4)), ["Players", "Packages"]);
  assert.match(menu, /data-track="home_route" data-track-detail="feature_menu">Get featured/);
  assert.match(menu, /href="\/account.html"[^>]*>Log in</);
  // Everything that left the nav is in the footer
  const foot = html.slice(html.indexOf('<footer class="footer">'));
  for (const h of ["find-my-level.html", "colleges.html", "camps.html", "email-coach.html", "recruiting-roadmap.html", "my-recruiting.html", "faq/", "about.html", "refer/", "baseball-recruiting-video.html", "college-baseball-pitching-velocity.html", "how-to-get-my-son-seen-by-college-baseball-coaches.html"]) {
    assert.ok(foot.includes(`href="${h}"`), `footer links ${h}`);
  }
});

test("hero: the headline, one line, one $25 button, three small points and two small links", () => {
  const hero = section("hero-title");
  assert.match(hero, /<span>Get your<\/span><span>game seen<\/span><\/h1>/);
  assert.match(hero, /<p class="hero-sub">Send your clips\. Get a finished feature\. \$25 once\.<\/p>/);
  assert.equal((hero.match(/class="btn /g) || []).length, 1, "one button in the hero");
  assert.match(hero, new RegExp(`href="${LINKS.basic}" data-pkg="basic" data-buy-src="home_top"`));
  const points = [...hero.match(/<ul class="hero-points">([\s\S]*?)<\/ul>/)[1].matchAll(/<\/svg>([^<]+)<\/li>/g)].map(m => m[1]);
  assert.deepEqual(points, ["Ready within an hour of your clips", "You approve it before it posts", "No subscription"]);
  assert.match(hero, /href="find-my-level.html" data-track="home_route" data-track-detail="fml">Find your level free</);
});

test("hero row: real covers that open each player's feature, and the files exist", () => {
  const row = html.match(/<ul class="feats-row" id="featsRow">([\s\S]*?)<\/ul>/)[1];
  const items = [...row.matchAll(/<a class="feat" href="player\/([a-z-]+)\/" data-track="home_route" data-track-detail="example"><span class="feat-img"><img src="(images\/players\/[a-z-]+-480\.webp)"/g)];
  assert.ok(items.length >= 6, `${items.length} covers`);
  for (const [, slug, img] of items) {
    assert.ok(exists(`player/${slug}/index.html`), `${slug} profile`);
    assert.ok(exists(img), img);
  }
});

test("one proof strip with existing claims only", () => {
  const proof = html.match(/<ul class="proof"[^>]*>([\s\S]*?)<\/ul>/)[1];
  assert.deepEqual([...proof.matchAll(/<b>([^<]+)<\/b>/g)].map(m => m[1]), ["500+", "12K+", "5M+"]);
  assert.doesNotMatch(html, /class="linescore"/);
});

test("how it works: three steps", () => {
  const steps = [...section("how").matchAll(/<li><b>([^<]+)<\/b>/g)].map(m => m[1]);
  assert.deepEqual(steps, ["Pay $25", "Send clips", "Approve, it posts"]);
});

test("package cards: pictures of what you get, same prices, Stripe links and contents, details folded", () => {
  const pk = section("packages");
  for (const p of C.packages) {
    const card = pk.slice(pk.indexOf(`id="plan-${p.id}"`), pk.indexOf("</article>", pk.indexOf(`id="plan-${p.id}"`)));
    assert.ok(card.length > 0, p.id);
    assert.match(card, new RegExp(`<p class="pk-price">\\$${PRICES[p.id].replace(".", "\\.")}<small>one time</small></p>`), p.id);
    assert.match(card, new RegExp(`href="${LINKS[p.id]}" data-pkg="${p.id}"`), p.id);
    assert.match(card, /<ul class="pk-shots" aria-label="What you get">/);
    assert.ok((card.match(/class="pk-shot[ "]/g) || []).length >= 2, `${p.id} shows its pictures`); // Pro's 16:9 video frame spans two tiles
    assert.match(card, /<details class="plan-more"><summary>What’s included/);
    for (const f of [p.clips, ...p.features]) assert.ok(decode(card).includes(`<span>${f}</span>`), `${p.id}: ${f}`);
    for (const m of card.matchAll(/srcset="([^"]+)"/g)) assert.ok(exists(m[1]), m[1]);
    for (const m of card.matchAll(/<img src="([^"]+)"/g)) assert.ok(exists(m[1]), m[1]);
  }
  assert.match(pk, /Collab post/);
  assert.match(pk, /Profile page/);
  assert.match(pk, /60–90 sec coach video/);
  assert.match(pk, /Recruiting PDF/);
  assert.match(pk, /Schedule graphic/);
  assert.match(pk, /href="\/order\/"/); // already paid? finish your order
});

test("free tools: one compact row, and their pages stay in the sitemap", () => {
  const free = section("free");
  for (const h of ["find-my-level.html", "colleges.html", "camps.html", "email-coach.html", "how-to-get-my-son-seen-by-college-baseball-coaches.html"]) assert.ok(free.includes(`href="${h}"`), h);
  assert.doesNotMatch(html, /<form class="qs"/); // the quiz lives on its own page now
  const sitemap = read("sitemap.xml");
  for (const u of ["find-my-level.html", "colleges.html", "camps.html", "email-coach.html", "recruiting-roadmap.html"]) assert.ok(sitemap.includes(`https://peachstaterecruits.com/${u}`), u);
});

test("FAQ: four accordions, and the FAQ schema matches them word for word", () => {
  const faq = section("faq");
  const qa = [...faq.matchAll(/<details><summary>([\s\S]*?)<svg[\s\S]*?<\/summary><p>([\s\S]*?)<\/p><\/details>/g)].map(m => [decode(m[1]), decode(m[2])]);
  assert.equal(qa.length, 4);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1])).find(x => x["@type"] === "FAQPage");
  assert.deepEqual(ld.mainEntity.map(q => [q.name, q.acceptedAnswer.text]), qa);
});

test("short close, and the rules: no preview-before-pay, no subscription offer, no ads on profiles", () => {
  const close = section("closing");
  assert.match(close, new RegExp(`href="${LINKS.basic}" data-pkg="basic" data-buy-src="home_closing" rel="noopener" data-track="home_route" data-track-detail="feature_closing"`));
  for (const f of ["index.html", "baseball-player-features.html"]) {
    const t = read(f).replace(/<script[\s\S]*?<\/script>/g, "");
    assert.doesNotMatch(t, /preview (it )?before you pay|see it before you pay/i, f);
    assert.doesNotMatch(t, /subscribe|per month|monthly/i, f);
    for (const m of t.matchAll(/https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+/g)) assert.ok(Object.values(LINKS).includes(m[0]), `${f}: ${m[0]}`);
  }
  assert.doesNotMatch(read("player.html"), /data-pkg=|buy\.stripe\.com/);
});

test("features page: the same picture cards, Beck Hoover by the price, Send to a parent, FAQ", () => {
  const lp = read("baseball-player-features.html");
  const hero = lp.slice(lp.indexOf('<section class="rc-intro lp-hero">'), lp.indexOf('<div class="rc-wrap rc-body lp-body">'));
  assert.match(hero, /beck-hoover-480\.webp/);
  assert.match(hero, new RegExp(`href="${LINKS.basic}" data-pkg="basic" data-buy-src="features_top"`));
  assert.match(hero, /data-share-parent/);
  const grid = lp.slice(lp.indexOf('<div class="pricing pk-grid" id="pricing">'), lp.indexOf("<!--/pricing-->"));
  for (const p of C.packages) {
    assert.match(grid, new RegExp(`<article class="pk[^"]*" id="plan-${p.id}"`));
    assert.match(grid, new RegExp(`href="${LINKS[p.id]}" data-pkg="${p.id}"`));
  }
  assert.equal((grid.match(/<ul class="pk-shots"/g) || []).length, 3);
  assert.match(lp, /<h2 id="pkT">Packages and prices<\/h2>/); // #pkT links and the Offer schema point here
  assert.match(lp, /<h2 id="fqT">Common questions<\/h2>/);
  assert.equal((lp.match(/<h3>[^<]+\?<\/h3><p>/g) || []).length, 3);
});
