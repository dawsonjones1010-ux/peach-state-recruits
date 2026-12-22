// Dec 22 SEO batch 1: two new guides, a direct $25 order on the guide pages, the Find My Level example card,
// roadmap film checklist and class links, and the Email Coach example. Source checks only (no browser).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const BASIC = "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00";
const SITE = "https://peachstaterecruits.com/";
const NEW = ["college-baseball-pitching-velocity.html", "baseball-recruiting-video.html"];
const decode = s => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const ACTIONS = JSON.parse((read("shared.js").match(/const ACTIONS = (\[[^\]]+\]);/) || [])[1]);

test("new guide pages: title, description, canonical, sitemap, deploy list, nightly sitemap list and llms.txt", () => {
  const sitemap = read("sitemap.xml"), yml = read(".github/workflows/pages.yml"), core = read("tools/build_seo_static.py"), llms = read("llms.txt");
  for (const f of NEW) {
    const html = read(f);
    const title = (html.match(/<title>([^<]+)<\/title>/) || [])[1] || "";
    assert.ok(title.length >= 30 && title.length <= 65, `${f} title length ${title.length}`);
    assert.match(html, /<meta name="description" content="[^"]{80,170}">/, f);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}${f}">`), f);
    assert.match(sitemap, new RegExp(`<loc>${SITE}${f}</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`), f);
    assert.match(yml, new RegExp(`SITE_FILES="[^"]*\\b${f.replace(".", "\\.")}\\b`), f);
    assert.ok(core.includes(`"${f}"`), `${f} in build_seo_static CORE`);
    assert.ok(llms.includes(SITE + f), `${f} in llms.txt`);
    assert.doesNotMatch(html, /noindex/, f);
  }
});

test("FAQ schema on the new guides matches the visible questions and answers", () => {
  for (const f of NEW) {
    const html = read(f);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));
    const faq = ld.find(x => x["@type"] === "FAQPage");
    assert.ok(faq && faq.mainEntity.length >= 4, f);
    const text = decode(html);
    for (const q of faq.mainEntity) {
      assert.ok(text.includes(`<h3>${q.name}</h3>`), `${f}: question shown: ${q.name}`);
      assert.ok(text.includes(`<p>${q.acceptedAnswer.text}</p>`), `${f}: answer shown: ${q.name}`);
    }
  }
});

test("velocity page: the NCSA table up top, Rapsodo averages, sources, Find My Level as the main action", () => {
  const html = read("college-baseball-pitching-velocity.html");
  const top = html.slice(html.indexOf("<main"), html.indexOf("What college pitchers average"));
  for (const row of [/NCAA Division I<\/th><td>84 mph consistently, up to 95\+ mph/, /NCAA Division II<\/th><td>82 to 90\+ mph/, /NCAA Division III<\/th><td>77 to 82 mph/, /NAIA<\/th><td>77 to 82 mph/, /Junior college \(JUCO\)<\/th><td>80 mph consistently/]) assert.match(top, row);
  assert.match(top, /guidelines, not requirements/);
  assert.match(top, /href="https:\/\/www\.ncsasports\.org\/baseball\/recruiting-guidelines"/);
  assert.match(top, /href="find-my-level\.html" data-track="guide_click" data-track-detail="velocity\.fml"/);
  assert.match(html, /<b>85 mph<\/b>[^<]*right-handers and <b>83 mph<\/b> for\s+left-handers/);
  assert.match(html, /href="https:\/\/rapsodo\.com\/blogs\/baseball\/college-pitching-averages-and-how-to-reach-them"/);
});

test("video page: 2 to 5 minutes, best first, tripod about 5 feet, each position, coach film vs feature, $25 order", () => {
  const html = read("baseball-recruiting-video.html");
  assert.match(html, /2 to 5 minutes/);
  assert.match(html, /best clips first/);
  assert.match(html, /tripod about 5 feet/);
  for (const p of ["Pitchers", "Catchers", "Infielders", "Outfielders", "Hitters"]) assert.match(html, new RegExp(`<h3>${p}</h3>`));
  assert.match(html, /Coach film vs a social feature/);
  assert.match(html, new RegExp(`href="${BASIC}" data-pkg="basic" data-buy-src="video_guide"`));
});

test("features page: first screen offer with the real example, direct Basic order and Send to a parent", () => {
  const html = read("baseball-player-features.html");
  assert.match(html, /<title>Get Featured \| Baseball Highlight Video Editing &amp; Player Spotlight<\/title>/);
  const hero = html.slice(html.indexOf('<section class="rc-intro lp-hero">'), html.indexOf('<div class="rc-wrap rc-body lp-body">'));
  assert.match(hero, /<h1>Get featured on Peach State Recruits<\/h1>/);
  assert.match(hero, /Your clips, edited and shared\. \$25 once\./);
  assert.match(hero, /beck-hoover-480\.webp/);
  assert.match(hero, new RegExp(`href="${BASIC}" data-pkg="basic" data-buy-src="features_top"`));
  assert.match(hero, /data-share-parent data-share-text="[^"]*\$25 once[^"]*"/);
  assert.match(hero, /href="mailto:\?subject=/); // works without JavaScript
  assert.doesNotMatch(hero, /href="\/#packages"/);
});

test("parent guide: the same example, direct Basic order and share", () => {
  const html = read("how-to-get-my-son-seen-by-college-baseball-coaches.html");
  assert.match(html, /<div class="lp-offer son-offer">/);
  assert.match(html, new RegExp(`href="${BASIC}" data-pkg="basic" data-buy-src="son_guide"`));
  assert.match(html, /data-share-parent[^>]*data-track-detail="parent\.son_guide"/);
  assert.doesNotMatch(html, /<a class="btn btn-peach" href="\/#packages">See packages<\/a>/);
});

test("Find My Level card: a real feature cover by position and the Basic order through the handle step", () => {
  const js = read("estimator/getfeatured.js");
  assert.match(js, /data-buy-src="fml_result"/);
  assert.match(js, /data-pkg="\$\{esc\(pk\.id\)\}"/);
  assert.match(js, /get featured like \$\{esc\(ex\.name\)\}, \$\{esc\(price\)\} once\./);
  for (const slug of [...js.matchAll(/slug: "([a-z-]+)"/g)].map(m => m[1])) {
    assert.ok(fs.existsSync(path.join(root, "player", slug, "index.html")), `${slug} profile`);
    for (const ext of ["webp", "jpg"]) assert.ok(fs.existsSync(path.join(root, "images/players", `${slug}-640.${ext}`)), `${slug} ${ext}`);
  }
  assert.match(read("find-my-level.html"), /estimator\/getfeatured\.js\?v=7/);
});

test("roadmap: film checklist at #video, #camp and #timeline targets, class jump links, $25 order", () => {
  const html = read("recruiting-roadmap.html");
  assert.match(html, /<section class="rm-film" id="video"/);
  assert.match(html, /id="camp"/);
  assert.match(html, /id="timeline"/);
  for (const y of [2027, 2028, 2029, 2030]) assert.match(html, new RegExp(`aria-label="Class of ${y} timeline"`));
  for (const id of ["tl-senior", "tl-junior", "tl-early"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(html, new RegExp(`href="${BASIC}" data-pkg="basic" data-buy-src="roadmap"`));
});

test("Email Coach: a full sample email above the writer, the film link tip and a $25 order", () => {
  const html = read("email-coach.html");
  const ex = html.indexOf('id="example"'), app = html.indexOf('id="emailApp"');
  assert.ok(ex > 0 && ex < app, "example comes before the writer");
  assert.match(html, /<b>Subject:<\/b> 2028 C\/OF/);
  assert.match(html, /sample player/);
  assert.match(html, /Film link tip:/);
  assert.match(html, new RegExp(`href="${BASIC}" data-pkg="basic" data-buy-src="email_coach"`));
});

test("every tracking tag on these pages is an allowed action, and guide_click is allowed in the database", () => {
  assert.ok(ACTIONS.includes("guide_click"));
  assert.match(read("supabase/migrations/20261222_guide_click.sql"), /'guide_click'/);
  for (const f of [...NEW, "baseball-player-features.html", "how-to-get-my-son-seen-by-college-baseball-coaches.html", "recruiting-roadmap.html", "email-coach.html"]) {
    for (const m of read(f).matchAll(/data-track="([a-z_]+)"/g)) assert.ok(ACTIONS.includes(m[1]), `${f}: ${m[1]}`);
  }
});

test("rules: no preview-before-pay wording, no subscription offer, Stripe links unchanged on the new pages", () => {
  for (const f of [...NEW, "baseball-player-features.html", "how-to-get-my-son-seen-by-college-baseball-coaches.html", "recruiting-roadmap.html", "email-coach.html"]) {
    const t = read(f).replace(/<script[\s\S]*?<\/script>/g, "");
    assert.doesNotMatch(t, /preview (it )?before you pay|see it before you pay/i, f);
    assert.doesNotMatch(t, /subscribe|subscription plan|per month/i, f);
    for (const m of t.matchAll(/https:\/\/buy\.stripe\.com\/[A-Za-z0-9]+/g)) {
      assert.ok(["https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00", "https://buy.stripe.com/bJefZ92Ry9OSdqq0cwf7i01", "https://buy.stripe.com/00w9AL63Ke582LM0cwf7i02"].includes(m[0]), `${f}: ${m[0]}`);
    }
  }
});
