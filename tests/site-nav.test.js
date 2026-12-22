// Dec 22: one site header on every public page (tools/site_nav.py), the phone buy bar everywhere but player profiles,
// light motion with a reduced-motion fallback, and one brand look (Barlow + Barlow Condensed) on the profiles, the
// players directory and the free tools. Source checks only (no browser).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(root, f), "utf8");

function pages(dir = root, out = []) {
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "tools", "tests"].includes(d.name)) continue;
    const p = path.join(dir, d.name);
    if (d.isDirectory()) pages(p, out);
    else if (d.name.endsWith(".html")) out.push(path.relative(root, p).split(path.sep).join("/"));
  }
  return out;
}
const header = s => (s.match(/<header class="nav">[\s\S]*?<\/header>/) || [""])[0];
// Logo-only headers on purpose: checkout and upload steps, ad landing pages, account and admin screens.
const FOCUSED = ["account.html", "admin.html", "coach-quote.html", "upload/index.html", "upload/pro/index.html", "lp/feature/index.html", "lp/find-my-level/index.html"];

test("every public page carries the shared header, exactly as tools/site_nav.py writes it", () => {
  const py = `import sys, json; sys.path.insert(0, "tools"); import site_nav
out = {}
for rel in json.loads(sys.argv[1]):
    s = open(rel, encoding="utf-8").read()
    m = site_nav.BLOCK.search(s)
    if not m or not site_nav.FULL.search(m.group(0)): out[rel] = None; continue
    p = site_nav.page_path(rel)
    cur = "" if p.startswith("player/") or p == "player.html" else p
    ind = __import__("re").match(r"[ \\t]*", m.group(0)).group(0)
    out[rel] = m.group(0) == site_nav.site_header(current=cur, home=(p == "index.html"), indent=ind)
print(json.dumps(out))`;
  const all = pages().filter(f => /<header class="nav">/.test(read(f)));
  const res = JSON.parse(execFileSync("python3", ["-c", py, JSON.stringify(all)], { cwd: root }).toString());
  const full = Object.keys(res).filter(k => res[k] !== null);
  assert.ok(full.length >= 100, `${full.length} pages with the full header`);
  for (const f of full) assert.equal(res[f], true, `${f}: header matches site_header()`);
  assert.deepEqual(Object.keys(res).filter(k => res[k] === null).sort(), [...FOCUSED].sort());
  // The builders that copy a header copy it from pages that carry this one.
  for (const f of ["players.html", "player.html", "baseball-player-features.html"]) assert.match(header(read(f)), /class="sn-bar"/, f);
  assert.match(read("tools/build_rec_pages.py"), /from site_nav import site_header/);
});

test("the header: logo, Players, Packages, a Free tools dropdown, Log in, Get featured; the phone menu has the full set; all tagged", () => {
  const h = header(read("colleges.html"));
  assert.match(h, /<a class="sn-logo" href="\/" id="logo"[^>]*><img class="logo-mark"/); // 97 pages' scripts use #logo
  const bar = h.slice(0, h.indexOf('<nav class="sn-menu"'));
  const tools = [...bar.matchAll(/<li><a href="([^"]+)"[^>]*data-track-detail="tools\.[a-z]+"><b>([^<]+)<\/b>/g)].map(m => m[2]);
  assert.deepEqual(tools, ["Start here", "Find My Level", "College Finder", "Camp Finder", "Email Coach", "My Recruiting"]);
  assert.match(bar, /<details class="sn-tools" data-current><summary class="sn-link">Free tools/);
  assert.match(bar, /href="\/colleges.html" aria-current="page"/);
  const menu = h.slice(h.indexOf('<nav class="sn-menu"'));
  // Phone menu, in order: Players, Packages, the six free tools, FAQ, About, Refer a friend, Get featured, Log in. No empty rows.
  const items = [...menu.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1].replace(/<[^>]+>/g, "").trim());
  assert.deepEqual(items, ["Players", "Packages", "Start here", "Find My Level", "College Finder", "Camp Finder", "Email Coach", "My Recruiting", "FAQ", "About", "Refer a friend, earn $5", "Get featured from $25", "Log in"]);
  assert.doesNotMatch(menu, /<li>\s*<\/li>|<ul[^>]*>\s*<\/ul>|<hr/);
  assert.match(menu, /href="\/faq\/" data-track="nav_click" data-track-detail="menu\.faq"/);
  assert.match(menu, /href="\/about\.html" data-track="nav_click" data-track-detail="menu\.about"/);
  assert.match(menu, /<li class="sn-menu-wide"><a href="\/refer\/" data-track="nav_click" data-track-detail="menu\.refer">Refer a friend, earn \$5<\/a><\/li>/);
  assert.match(menu, /href="\/recruiting-roadmap\.html" data-track="nav_click" data-track-detail="menu\.start"/);
  // Every link in the header is tagged.
  for (const a of h.match(/<a [^>]*>/g)) assert.match(a, /data-track="(nav_click|home_route)"/, a);
  assert.match(read("shared.js"), /"guide_click", "nav_click"\]/);
  assert.match(read("supabase/migrations/20261222_nav_click.sql"), /'guide_click','nav_click'/);
  // Profiles: no aria-current, and the header's Get featured is the only order prompt.
  const ph = header(read("player.html"));
  assert.doesNotMatch(ph, /aria-current|data-current/);
  assert.match(ph, /<a class="sn-cta" href="\/#packages" data-track="nav_click" data-track-detail="bar.get_featured">Get featured<\/a>/);
});

test("nav styles: the same site-nav block in styles.css and home.css, with a reduced-motion fallback", () => {
  const block = f => { const s = read(f); return s.slice(s.indexOf("/* site-nav:start"), s.indexOf("/* site-nav:end */")); };
  const a = block("styles.css");
  assert.ok(a.length > 2000);
  assert.equal(a, block("home.css"));
  assert.match(a, /@media \(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(a, /transition:\s*all|transition:all/);
  assert.match(a, /\.nav :focus-visible/);
});

test("phone buy bar: every page but the player profiles (and the private and checkout pages); steps aside at the footer", () => {
  const js = read("shared.js");
  const skip = js.match(/if \((\/\^.*?\/)\.test\(path\)\) return;/)[1];
  const re = eval(skip);
  for (const p of ["/player/collin-vaughan/", "/player.html", "/", "/account.html", "/upload/"]) assert.ok(re.test(p), `no bar on ${p}`);
  for (const p of ["/players.html", "/find-my-level.html", "/colleges.html", "/camps.html", "/email-coach.html", "/my-recruiting.html", "/recruiting-roadmap.html", "/faq/", "/players/class-of-2027/"]) assert.ok(!re.test(p), `bar on ${p}`);
  assert.match(js, /a\[href\*='buy\.stripe\.com'\], footer, \.footer"/);
  assert.match(js, /data-pkg="basic" data-buy-src="site_bar"/);
  assert.match(js, /\.sn-menu\.open/);
  // The homepage's own bar hides only while an order button is on screen.
  assert.match(read("index.html"), /\['\.hero-cta','#packages \.pk \.btn','#closing','\.footer'\]/);
});

test("motion: scroll-in for blocks below the first screen only, transform and opacity, off for reduced motion", () => {
  const js = read("shared.js");
  const fn = js.slice(js.indexOf("function scrollMotion()"), js.indexOf("scrollMotion();", js.indexOf("function scrollMotion()")));
  assert.match(fn, /if \(reducedMotion\(\) \|\| !\("IntersectionObserver" in window\)\) return;/);
  assert.match(fn, /getBoundingClientRect\(\)\.top > fold/);
  assert.match(fn, /\.sn-rv\{opacity:0;transform:translateY\(12px\)\}/);
  for (const t of fn.match(/transition:[^;}]*/g)) {
    const props = t.slice(11).replace(/\([^)]*\)/g, "").split(",").map(x => x.trim().split(/\s+/)[0]);
    if (props[0] === "none!important") continue;
    for (const p of props) assert.ok(["opacity", "transform"].includes(p), `${t}: ${p}`);
  }
});

test("one brand look: Barlow and Barlow Condensed everywhere, no Anton or Inter left, headings and labels like the homepage", () => {
  const bad = pages().filter(f => /family=(Anton|Inter)\b/.test(read(f)));
  assert.deepEqual(bad, []);
  for (const f of ["tools/build_faq.py", "tools/build_list_pages.py", "tools/build_rec_pages.py", "tools/build_teams.py"]) assert.doesNotMatch(read(f), /family=(Anton|Inter)\b/, f);
  const css = read("styles.css");
  assert.match(css, /--body:"Barlow",system-ui/);
  assert.match(css, /--display:"Barlow Condensed","Arial Narrow",sans-serif;/);
  const brand = css.slice(css.indexOf("/* brand:start"), css.indexOf("/* brand:end */"));
  assert.match(brand, /h1,h2,h3,h4,\.disp\{font-family:var\(--display\);font-weight:800;font-style:italic;text-transform:uppercase/);
  assert.match(brand, /\.eyebrow\{[^}]*letter-spacing:0;text-transform:none/);
  assert.match(brand, /\.btn\{border-radius:4px\}/);
  // Anton had one weight, so older rules ask for 400 or upright: display lines take the homepage's heavy italic instead,
  // and headings the tools set in the body face stay upright (that face's italic is not loaded).
  assert.match(brand, /html body :is\(\.lvl-q,[^)]*\.pf-keys\.keys b,\.pc-class,\.pc-stats b[^)]*\)\{font-weight:800;font-style:italic\}/);
  assert.match(brand, /html body :is\(\.pro-actions h4,[^)]*\.rc-card h3[^)]*\)\{font-style:normal\}/);
  assert.match(read("find-my-level.html"), /<p class="lvl-eyebrow">Find My Level\. Your tools, your options, your next move\.<\/p>/);
});
