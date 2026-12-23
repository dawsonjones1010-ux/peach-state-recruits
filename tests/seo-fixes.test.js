// Dec 23 SEO fixes: IndexNow on deploy, "/" for home links, one async Google Fonts load, Article JSON-LD on the guides.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

// Published HTML: what pages.yml copies (top-level files and the public folders), never tools/ or tests/.
const yml = read(".github/workflows/pages.yml");
const FILES = yml.match(/SITE_FILES="([^"]+)"/)[1].split(/\s+/).filter(f => f.endsWith(".html"));
const DIRS = yml.match(/SITE_DIRS="([^"]+)"/)[1].split(/\s+/);
const walk = d => fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap(x => x.isDirectory() ? walk(`${d}/${x.name}`) : x.name.endsWith(".html") ? [`${d}/${x.name}`] : []) : [];
const PUBLISHED = [...FILES, ...DIRS.flatMap(walk)];
const GUIDES = ["college-baseball-pitching-velocity.html", "baseball-recruiting-video.html", "how-to-get-my-son-seen-by-college-baseball-coaches.html",
  "recruiting-roadmap.html", "email-coach.html", "baseball-recruiting-email-templates.html", "college-baseball-recruiting-standards.html", "middle-school-baseball-recruiting.html"];
const lds = html => [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
const text = s => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

test("IndexNow runs after deploy-pages on pushes only, can't fail the deploy, and compares this push's trees", () => {
  const steps = yml.slice(yml.indexOf("steps:"));
  assert.match(steps, /- uses: actions\/checkout@v\d+\n\s+with:\n(\s+#.*\n)?\s+fetch-depth: 0\n\s+filter: blob:none/);
  const ping = steps.slice(steps.indexOf("- name: Ping IndexNow"));
  assert.ok(steps.indexOf("uses: actions/deploy-pages") < steps.indexOf("- name: Ping IndexNow"), "after deploy-pages");
  assert.match(ping, /if: github\.event_name == 'push'/);
  assert.match(ping, /continue-on-error: true/);
  assert.match(ping, /BEFORE: \$\{\{ github\.event\.before \}\}/);
  assert.match(ping, /run: python3 tools\/indexnow_changed\.py "\$BEFORE" "\$AFTER" \|\| true/);
  const run = (...a) => execFileSync("python3", ["tools/indexnow_changed.py", ...a], { cwd: root }).toString();
  assert.match(run("0".repeat(40), "HEAD"), /no earlier commit to compare with/);
  // A known push (the Camp Finder block): only sitemap pages are sent, never upload/ or account pages.
  const out = run("8444e810", "1d5dcfa2", "--dry-run");
  assert.match(out, /changed \.html files in 8444e81\.\.1d5dcfa, \d+ in the sitemap/);
  assert.match(out, /\n  https:\/\/peachstaterecruits\.com\/camps\.html\n/);
  assert.doesNotMatch(out, /upload\/|order-details|admin|privacy|preview\//);
});

test("home links are \"/\" and \"/#...\", never index.html, in pages and in the builders", () => {
  for (const f of PUBLISHED) assert.doesNotMatch(read(f), /href="(\.\.\/)*\/?index\.html/, f);
  for (const f of ["tools/build_list_pages.py", "tools/build_teams.py", "tools/build_faq.py", "tools/build_guides.py"])
    assert.doesNotMatch(read(f), /\("Home", "index\.html"\)|href="\/?index\.html/, f);
  assert.match(read("players/pitchers/index.html"), /<nav class="lp-crumbs" aria-label="Breadcrumb"><a href="\/">Home<\/a>/);
  const bc = lds(read("teams/index.html")).find(x => x["@type"] === "BreadcrumbList");
  assert.equal(bc.itemListElement[0].item, "https://peachstaterecruits.com/");
});

test("Google Fonts: preload plus one async stylesheet, a noscript fallback, and no render-blocking copy", () => {
  let n = 0;
  for (const f of PUBLISHED) {
    const html = read(f);
    if (!html.includes("fonts.googleapis.com/css2")) continue;
    n++;
    const outside = html.replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
    const links = outside.match(/<link[^>]*fonts\.googleapis\.com\/css2[^>]*>/g) || [];
    assert.equal(links.filter(l => /rel="preload"/.test(l)).length, 1, `${f} preload`);
    assert.equal(links.filter(l => /rel="stylesheet"/.test(l) && /media="print" onload="this\.media='all'"/.test(l)).length, 1, `${f} async copy`);
    assert.equal(links.filter(l => /rel="stylesheet"/.test(l) && !/media="print"/.test(l)).length, 0, `${f} blocking copy`);
    assert.match(html, /<noscript><link href="https:\/\/fonts\.googleapis\.com\/css2[^"]+" rel="stylesheet"><\/noscript>/, `${f} noscript`);
  }
  assert.ok(n > 100, `${n} pages checked`);
});

test("Article JSON-LD on the 8 guides: H1 headline, first-commit and content dates, Peach State Recruits as author and publisher", () => {
  const dates = JSON.parse(read("tools/page-dates.json"));
  const pub = JSON.parse(execFileSync("python3", ["-c", `
import sys, json; sys.path.insert(0, "tools"); import build_article_ld as A
print(json.dumps({f: A.first_published(f) for f in A.PAGES}))`], { cwd: root }).toString());
  assert.deepEqual(Object.keys(pub).sort(), [...GUIDES].sort());
  for (const f of GUIDES) {
    const html = read(f), ld = lds(html);
    const a = ld.filter(x => x["@type"] === "Article");
    assert.equal(a.length, 1, f);
    const [art] = a;
    assert.equal(art.headline, text(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]), `${f} headline is the H1`);
    assert.equal(art.datePublished, pub[f], `${f} datePublished`);
    assert.equal(art.dateModified, dates[f].date >= pub[f] ? dates[f].date : pub[f], `${f} dateModified`);
    assert.equal(art.url, html.match(/<link rel="canonical" href="([^"]+)">/)[1]);
    for (const who of [art.author, art.publisher]) assert.deepEqual([who["@type"], who.name, who.url], ["Organization", "Peach State Recruits", "https://peachstaterecruits.com/"]);
    assert.equal(art.publisher.logo.url, "https://peachstaterecruits.com/images/logo.png");
    assert.ok(fs.existsSync(path.join(root, "images/logo.png")));
    assert.deepEqual(Object.keys(art).sort(), ["@context", "@type", "author", "dateModified", "datePublished", "headline", "mainEntityOfPage", "publisher", "url"]);
    const wp = ld.find(x => x["@type"] === "WebPage" && x.dateModified);
    if (wp) assert.equal(wp.dateModified, art.dateModified, `${f} WebPage and Article agree`);
    assert.ok(html.indexOf('id="ld-article"') < html.indexOf("</head>"), "in the head");
  }
  for (const f of PUBLISHED.filter(f => !GUIDES.includes(f))) assert.doesNotMatch(read(f), /id="ld-article"/, f);
});

test("every JSON-LD block on every published page parses", () => {
  let n = 0;
  for (const f of PUBLISHED) for (const m of read(f).matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    assert.doesNotThrow(() => JSON.parse(m[1]), f); n++;
  }
  assert.ok(n > 200, `${n} blocks`);
});

test("homepage title and H1 unchanged", () => {
  const home = read("index.html");
  assert.match(home, /<title>Peach State Recruits \| Baseball features and free recruiting tools<\/title>/);
  assert.match(home, /<h1 id="hero-title"><span class="hero-brand">Peach State Recruits<\/span><span>Get your<\/span><span>game seen<\/span><\/h1>/);
});
