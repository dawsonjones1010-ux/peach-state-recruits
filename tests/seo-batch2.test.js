// Dec 23 SEO batch 2: profile titles and descriptions, three new guides (email templates, recruiting standards
// by position, middle school), cross-links, footer, llms.txt and sitemap lastmod by content. Source checks only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");
const exists = f => fs.existsSync(path.join(root, f));
const SITE = "https://peachstaterecruits.com/";
const BASIC = "https://buy.stripe.com/28E5kvbo47GKdqq7EYf7i00";
const decode = s => s.replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const meta = (html, re) => decode((html.match(re) || [])[1] || "");
const sitemap = read("sitemap.xml");
const profiles = [...sitemap.matchAll(/\/player\/([\w-]+)\//g)].map(m => m[1]);
const GUIDES = {
  "baseball-recruiting-email-templates.html": "College Baseball Recruiting Email Templates (Copy and Paste)",
  "college-baseball-recruiting-standards.html": "College Baseball Recruiting Standards by Position: Exit Velo, 60 Time, Pop Time",
  "middle-school-baseball-recruiting.html": "Middle School Baseball Recruiting: What to Do Before High School",
};

test("profiles: 'Baseball Highlights' titles; descriptions in the new shape, 158 characters at most; og and twitter match", () => {
  assert.ok(profiles.length >= 60, "profiles in the sitemap");
  let coach = 0;
  for (const slug of profiles) {
    const html = read(`player/${slug}/index.html`);
    const title = meta(html, /<title>([^<]*)<\/title>/), desc = meta(html, /<meta name="description" content="([^"]*)"/);
    assert.match(title, /^.+ \| (\d{4} )?([A-Z0-9]+(\/[A-Z0-9]+)? )?Baseball Highlights \| Peach State Recruits$/, slug + ": " + title);
    assert.ok(title.length <= 75, `${slug} title ${title.length}`);
    assert.doesNotMatch(html, /Baseball Profile/, slug);
    assert.ok(desc.length <= 158, `${slug} description ${desc.length}`);
    assert.match(desc, /^Watch .+'s baseball highlight film\. /, slug + ": " + desc);
    assert.match(desc, /(Coach summary and scouting report|Scouting report)\.$/, slug);
    if (/Coach summary/.test(desc)) coach++;
    assert.equal(meta(html, /<meta property="og:title" content="([^"]*)"/), title, slug);
    assert.equal(meta(html, /<meta name="twitter:title" content="([^"]*)"/), title, slug);
    assert.equal(meta(html, /<meta property="og:description" content="([^"]*)"/), desc, slug);
    assert.equal(meta(html, /<meta name="twitter:description" content="([^"]*)"/), desc, slug);
    // Profiles stay free of order buttons and ads.
    assert.doesNotMatch(html, /buy\.stripe\.com|data-buy-src|class="buybar/, slug);
  }
  assert.ok(coach > 40, "most profiles have a coach summary");
  const p = read("player.html"); // the generic template sets the same shapes in the browser
  assert.match(p, /concat\("Baseball Highlights"\)/);
  assert.match(p, /`Watch \$\{p\.name\}'s baseball highlight film\.`/);
});

test("the description drops the location first, then 'Coach summary and', then the second number", () => {
  // Lengthen the school name step by step and record which parts survive: they must drop in that order.
  const out = execFileSync("python3", ["-c", `
import sys, json; sys.path.insert(0, "tools"); import build_stubs as B
seen = []
for n in range(1, 150):
    p = {"name": "Al Fox", "gradYear": 2029, "position": "SS/RHP", "school": "S" * n, "location": "Macon, GA",
         "coachReport": "x", "metrics": [{"label": "Exit velo", "value": "91"}, {"label": "60", "value": "6.9"}]}
    d = B.search_description(p)
    assert len(d) <= 158, d
    state = ["Macon, GA" in d, "Coach summary and" in d, "6.9 sec" in d]
    if not seen or seen[-1] != state: seen.append(state)
print(json.dumps(seen))`], { cwd: root }).toString();
  assert.deepEqual(JSON.parse(out).slice(0, 4), [[true, true, true], [false, true, true], [false, false, true], [false, false, false]]);
});

test("new guides: title, description, canonical, sitemap, deploy list, sitemap core list, llms.txt, footer", () => {
  const yml = read(".github/workflows/pages.yml"), core = read("tools/build_seo_static.py"), llms = read("llms.txt");
  for (const [f, want] of Object.entries(GUIDES)) {
    const html = read(f);
    assert.equal(meta(html, /<title>([^<]*)<\/title>/), want, f);
    const desc = meta(html, /<meta name="description" content="([^"]*)"/);
    assert.ok(desc.length >= 100 && desc.length <= 158, `${f} description ${desc.length}`);
    assert.match(html, new RegExp(`<link rel="canonical" href="${SITE}${f}">`), f);
    assert.equal(meta(html, /<meta property="og:title" content="([^"]*)"/), want);
    assert.equal(meta(html, /<meta name="twitter:description" content="([^"]*)"/), desc);
    assert.match(sitemap, new RegExp(`<loc>${SITE}${f}</loc><lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`), f);
    assert.match(yml, new RegExp(`SITE_FILES="[^"]*\\b${f.replace(".", "\\.")}\\b`), f);
    assert.ok(core.includes(`"${f}"`), `${f} in build_seo_static CORE`);
    assert.ok(llms.includes(SITE + f), `${f} in llms.txt`);
    assert.doesNotMatch(html, /noindex/, f);
    assert.match(html, /<body class="guide-page">/);
    assert.match(html, /<h2 class=ft-h>Guides<\/h2>/, `${f} footer`);
    // Baseball only, pay first: the one order link is the $25 Basic, and nothing offers a preview before paying.
    assert.deepEqual([...html.matchAll(/href="(https:\/\/buy\.stripe\.com\/[^"]+)"/g)].map(m => m[1]), [BASIC], f);
    assert.match(html, /You pay, send your clips, and approve it before it posts\./);
    assert.doesNotMatch(decode(html), /preview (it )?before (you )?pay|free preview|we guarantee|guaranteed (an? )?(offer|scholarship|roster)/i, f);
    assert.doesNotMatch(decode(html), /\bsoftball\b|\bfootball\b|\bbasketball\b|gymnastics/i, f);
    // Every link a reader acts on inside the article is tagged.
    const body = html.slice(html.indexOf('<div class="rc-wrap rc-body">'), html.indexOf("</main>"));
    for (const m of body.matchAll(/<a href="([^"#][^"]*\.html[^"]*)"([^>]*)>/g)) assert.match(m[2], /data-track="guide_click" data-track-detail="[a-z_]+\.[a-z_]+"/, `${f}: ${m[1]}`);
  }
});

test("FAQ schema on the new guides matches the visible questions and answers", () => {
  for (const f of Object.keys(GUIDES)) {
    const html = read(f);
    const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(m => JSON.parse(m[1]));
    const faq = ld.find(x => x["@type"] === "FAQPage");
    assert.ok(faq && faq.mainEntity.length >= 4, f);
    const text = decode(html).replace(/<[^>]+>/g, s => (/^<\/?(h3|p)>$/.test(s) ? s : ""));
    for (const q of faq.mainEntity) {
      assert.ok(text.includes(`<h3>${q.name}</h3>`), `${f}: question shown: ${q.name}`);
      assert.ok(text.includes(`<p>${q.acceptedAnswer.text}</p>`), `${f}: answer shown: ${q.name}`);
    }
    assert.ok(ld.some(x => x["@type"] === "BreadcrumbList"), f);
  }
});

test("email templates: subject formula with a labeled example, 5 templates under 150 words with Copy, PBR signature, Aug 1 rule", () => {
  const html = read("baseball-recruiting-email-templates.html"), text = decode(html);
  assert.match(text, /Example, for a made-up player: <b>2029 RHP \| Jake Miller \| 84 FB \| Example HS, GA<\/b>/);
  const tpls = [...html.matchAll(/<pre class="tpl-text" id="tpl-(\w+)-text">([\s\S]*?)<\/pre>/g)];
  assert.deepEqual(tpls.map(m => m[1]), ["first", "camp", "update", "reply", "thanks"]);
  for (const [, key, raw] of tpls) {
    const t = decode(raw);
    assert.ok(t.split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length < 150, `${key} under 150 words`);
    assert.match(t, /^Subject: /, key);
    assert.match(t, /peachstaterecruits\.com\/player\/\[your-name\]\//, `${key}: film link is the player's profile`);
    assert.match(html, new RegExp(`<button class="btn btn-ghost tpl-copy" type="button" data-copy="tpl-${key}-text" data-track="guide_click" data-track-detail="templates\\.copy_${key}">Copy</button>`));
  }
  assert.match(html, /navigator\.clipboard/);
  for (const item of ["Name", "High school", "Grad year", "Email address", "Phone number"]) assert.match(html, new RegExp(`<li>${item}</li>`));
  assert.match(html, /href="https:\/\/www\.prepbaseballreport\.com\/news\/PBR\/Recruiting-Essentials-Making-Contact-with-Email-2061389457"/);
  assert.match(html, /<b>August 1 before junior year<\/b>/);
  assert.match(html, /href="https:\/\/www\.ncsasports\.org\/baseball\/recruiting-rules-calendar"/);
  assert.match(html, /href="email-coach\.html" data-track="guide_click" data-track-detail="templates\.email_coach"/);
  assert.match(html, /href="colleges\.html" data-track="guide_click" data-track-detail="templates\.colleges"/);
});

test("standards: every table cell is Find My Level's own mark, with est. rows labeled and sources cited", () => {
  const marks = JSON.parse(execFileSync("node", ["tools/fml_thresholds.js"], { cwd: root }).toString());
  const html = read("college-baseball-recruiting-standards.html");
  const tables = [...html.matchAll(/<table class="guide-table guide-table--grid">([\s\S]*?)<\/table>/g)].map(m => m[1]);
  assert.equal(tables.length, 3);
  const GROUP = { "C": "C", "1B/3B": "1B", "1B": "1B", "3B": "3B", "2B/SS": "SS", "OF": "CF", "1B/3B IF velo": "3B", "2B/SS IF velo": "2B", "OF velo": "RF", "C pop time": "C" };
  const LEVEL = { "Power 4 D1": ["p4"], "Mid-major D1": ["mid"], "Lower D1": ["low"], "D2": ["d2"], "D3": ["d3"], "NAIA": ["naia"], "D3 / NAIA": ["d3", "naia"], "JUCO": ["juco"] };
  const TOOL = ["hitting", "running", "throwing"];
  let checked = 0;
  tables.forEach((t, i) => {
    const heads = [...t.match(/<thead>([\s\S]*?)<\/thead>/)[1].matchAll(/<th scope="col">([^<]*)<\/th>/g)].map(m => m[1]).slice(1);
    for (const row of t.matchAll(/<tr><th scope="row">([^<]*)<\/th>(.*?)<\/tr>/g)) {
      const label = row[1].replace(" (est.)", ""), cells = [...row[2].matchAll(/<td>([^<]*)<\/td>/g)].map(m => m[1]);
      assert.ok(LEVEL[label], label);
      cells.forEach((c, j) => {
        for (const lv of LEVEL[label]) {
          const want = marks[GROUP[heads[j]]][lv][TOOL[i]];
          assert.equal(parseFloat(c), want.thr, `${heads[j]} ${label} ${TOOL[i]}`);
          if (want.est) assert.match(row[1], /\(est\.\)/, `${label} marked estimated`);
          checked++;
        }
      });
    }
  });
  assert.ok(checked >= 90, `checked ${checked} cells`);
  for (const lv of ["Power 4 D1", "Mid-major D1", "Lower D1 (est.)", "D2", "JUCO (est.)"]) assert.ok(html.includes(`<th scope="row">${lv}</th>`), lv);
  assert.match(html, /href="https:\/\/www\.nextcommit\.ai\/blog\/how-to-get-recruited-for-college-baseball"/);
  assert.match(html, /href="https:\/\/www\.prepbaseballreport\.com\/news\/IN\/data-dive---new-age--early-recruiting"/);
  assert.match(html, /href="college-baseball-pitching-velocity\.html" data-track="guide_click" data-track-detail="standards\.velocity"/);
  assert.match(html, /<a class="btn btn-peach" href="find-my-level\.html" data-track="guide_click" data-track-detail="standards\.fml">/);
});

test("middle school: contact rules by level, core courses from 9th grade, a comparison table, hands off to the roadmap", () => {
  const html = read("middle-school-baseball-recruiting.html"), text = decode(html);
  assert.match(html, /<tr><th scope="row">NCAA Division I<\/th><td>August 1 before junior year<\/td><td>September 1 of junior year<\/td><\/tr>/);
  assert.match(html, /<tr><th scope="row">NCAA Division II<\/th><td>Any time<\/td><td>June 15 after sophomore year<\/td><\/tr>/);
  for (const lv of ["NCAA Division III", "NAIA", "Junior college"]) assert.ok(html.includes(`<th scope="row">${lv}</th>`), lv);
  assert.match(text, /9th grade, when NCAA core courses start to count/);
  assert.match(text, /only if your high school lists it as an approved core course and it's on your high school transcript with a grade and credit/);
  assert.match(html, /href="https:\/\/www\.ncaa\.org\/sports\/2014\/10\/6\/core-courses"/);
  assert.match(html, /href="https:\/\/www\.ncsasports\.org\/baseball\/recruiting-rules-calendar"/);
  for (const h of ["6th and 7th grade", "8th grade", "Summer before 9th grade"]) assert.ok(html.includes(`<h3>${h}</h3>`), h);
  assert.match(html, /<caption>What changes when you start high school<\/caption>/);
  assert.match(html, /<a class="btn btn-peach" href="recruiting-roadmap\.html" data-track="guide_click" data-track-detail="middle\.roadmap">/);
  assert.match(html, /<a class="btn btn-peach" href="find-my-level\.html" data-track="guide_click" data-track-detail="middle\.fml">/);
});

test("cross-links: related guides, Find My Level, roadmap, Email Coach and every full footer link the new guides", () => {
  const links = {
    "find-my-level.html": ["college-baseball-recruiting-standards.html", "baseball-recruiting-email-templates.html"],
    "how-to-get-my-son-seen-by-college-baseball-coaches.html": Object.keys(GUIDES),
    "recruiting-roadmap.html": Object.keys(GUIDES),
    "email-coach.html": ["baseball-recruiting-email-templates.html"],
    "college-baseball-pitching-velocity.html": ["college-baseball-recruiting-standards.html"],
    "baseball-recruiting-video.html": ["college-baseball-recruiting-standards.html", "baseball-recruiting-email-templates.html"],
    "index.html": Object.keys(GUIDES),
  };
  for (const [f, want] of Object.entries(links)) for (const g of want) assert.ok(read(f).includes(`href="${g}"`), `${f} -> ${g}`);
  for (const f of ["about.html", "faq/index.html", "players/index.html", "colleges.html", "camps.html"]) {
    const foot = read(f).match(/<footer[\s\S]*?<\/footer>/)[0];
    for (const g of Object.keys(GUIDES)) assert.ok(foot.includes(`href="/${g}"`), `${f} footer -> ${g}`);
  }
});

test("sitemap: new pages in, clark-chase out, lastmod by content (not one date for all)", () => {
  for (const f of Object.keys(GUIDES)) assert.ok(sitemap.includes(`<loc>${SITE}${f}</loc>`), f);
  assert.doesNotMatch(sitemap, /clark-chase/);
  const dates = [...sitemap.matchAll(/<lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod>/g)].map(m => m[1]);
  assert.equal(dates.length, (sitemap.match(/<url>/g) || []).length, "every URL has a lastmod");
  const core = [...sitemap.matchAll(/<loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].filter(m => !/\/player\//.test(m[1])).map(m => m[2]);
  assert.ok(new Set(core).size >= 4, `pages carry their own dates (${[...new Set(core)].join(", ")})`);
  const pd = JSON.parse(read("tools/page-dates.json"));
  for (const f of ["about.html", "index.html", ...Object.keys(GUIDES)]) assert.match(pd[f].date, /^\d{4}-\d{2}-\d{2}$/, f);
  // A stylesheet version bump, the header or the footer doesn't change a page's content date.
  const out = execFileSync("python3", ["-c", `
import sys; sys.path.insert(0, "tools"); import build_seo_static as S
a = open("about.html").read()
b = a.replace("styles.css?v=", "styles.css?v=9").replace("</footer>", "<a href='/x'>x</a></footer>")
c = a.replace("</main>", "<p>new</p></main>")
print(S.content_key(a) == S.content_key(b), S.content_key(a) == S.content_key(c))`], { cwd: root }).toString().trim();
  assert.equal(out, "True False");
});

test("homepage title and H1 unchanged by batch 2", () => {
  const home = read("index.html");
  assert.equal(meta(home, /<title>([^<]*)<\/title>/), "Peach State Recruits | Baseball features and free recruiting tools");
  assert.match(home, /<h1 id="hero-title"><span class="hero-brand">Peach State Recruits<\/span><span>Get your<\/span><span>game seen<\/span><\/h1>/);
});
