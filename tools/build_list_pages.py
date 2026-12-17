#!/usr/bin/env python3
"""Static, crawlable list pages built from the published players.

Writes (all under players/, which this script owns; anything else in players/ is removed):
  players/index.html                          hub: every class and position, with counts
  players/class-of-YYYY/index.html            one page per class with at least MIN_CLASS players
  players/<group>/index.html                  pitchers, catchers, infielders, outfielders (all classes)
  players/class-of-YYYY/<group>/index.html    class + position pages with at least MIN_COMBO players
and the "Browse by class and position" chips on players.html (<!--seo:browse-->).
Pages and the sitemap entries come from the same player list as tools/build_stubs.py, so they are
regenerated whenever that runs:   python3 tools/build_stubs.py
Standalone (reads the same player source as build_stubs):   python3 tools/build_list_pages.py

Thin pages are never written: a class or position with too few players is simply not linked. Players
who play two ways appear on both position pages. Instagram list posts can link straight to the URLs.
"""
import datetime as dt, html, json, os, re, shutil, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_seo_static as S

MIN_CLASS = 2   # a class page needs at least this many players
MIN_COMBO = 3   # a class + position page needs at least this many players
SITE = S.SITE
e = S.e

# slug -> (plural label, singular, position tokens that count)
GROUPS = {
    "pitchers":    ("Pitchers",    "pitcher",    {"P", "RHP", "LHP"}),
    "catchers":    ("Catchers",    "catcher",    {"C"}),
    "infielders":  ("Infielders",  "infielder",  {"1B", "2B", "3B", "SS", "MIF", "INF", "IF", "UTL", "UTIL", "UT"}),
    "outfielders": ("Outfielders", "outfielder", {"OF", "LF", "CF", "RF"}),
}


def pos_tokens(p):
    return {t.strip().upper() for t in re.split(r"[/,|]+", str(p.get("position") or "")) if t.strip()}


def in_group(p, g):
    return bool(pos_tokens(p) & GROUPS[g][2])


def usable(players):
    return [p for p in players if re.fullmatch(r"[\w-]+", p.get("slug") or "") and p.get("name")]


def plan(players):
    """Every page to write: (path, kind, class_year, group, players)."""
    pl = usable(players)
    years = sorted({int(p["gradYear"]) for p in pl if str(p.get("gradYear") or "").isdigit()})
    pages = []
    for y in years:
        yp = [p for p in pl if str(p.get("gradYear")) == str(y)]
        if len(yp) >= MIN_CLASS:
            pages.append((f"players/class-of-{y}/", "class", y, None, yp))
            for g in GROUPS:
                gp = [p for p in yp if in_group(p, g)]
                if len(gp) >= MIN_COMBO:
                    pages.append((f"players/class-of-{y}/{g}/", "combo", y, g, gp))
    for g in GROUPS:
        gp = [p for p in pl if in_group(p, g)]
        if len(gp) >= MIN_COMBO:
            pages.append((f"players/{g}/", "group", None, g, gp))
    return pl, pages


def page_text(kind, y, g, n):
    """(title, meta description, h1, eyebrow, intro line)"""
    if kind == "class":
        cls = f"Class of {y}"
        return (f"{cls} Baseball Players | Peach State Recruits",
                f"{n} {cls} baseball players featured by Peach State Recruits. See each player's film, metrics and scouting report, by position.",
                f"{cls} baseball players", cls,
                f"{n} {cls} baseball players featured by Peach State Recruits. Open a profile for film, metrics and a coach-ready scouting report.")
    if kind == "combo":
        cls, lab = f"Class of {y}", GROUPS[g][0]
        return (f"{cls} Baseball {lab} | Peach State Recruits",
                f"{n} {cls} baseball {lab.lower()} featured by Peach State Recruits. Film, metrics and a scouting report for every player.",
                f"{cls} {lab.lower()}", f"{cls} · {lab}",
                f"{n} {cls} baseball {lab.lower()} featured by Peach State Recruits. Every profile has film, metrics and a scouting report.")
    lab = GROUPS[g][0]
    return (f"Featured Baseball {lab} | Peach State Recruits",
            f"{n} baseball {lab.lower()} featured by Peach State Recruits across every class. Film, metrics and a scouting report for each player.",
            f"Baseball {lab.lower()}", lab,
            f"{n} baseball {lab.lower()} featured by Peach State Recruits, from every class. Open a profile for film, metrics and a scouting report.")


def chips(items, current=None):
    cur = ' aria-current="page"'
    return "".join(f'<a class="lp-chip"{cur if href == current else ""} href="{e(href)}">{e(label)}</a>' for label, href in items)


def shell():
    """The site header and footer, copied from players.html so the menu never drifts."""
    t = open(os.path.join(S.ROOT, "players.html"), encoding="utf-8").read()
    head = re.search(r"<header class=\"nav\">.*?</header>", t, re.S).group(0).replace(' aria-current="page"', "")
    foot = re.search(r"<footer>.*?</footer>", t, re.S).group(0)
    # players.html omits Examples/Packages (already in its hero CTA). List pages still need those links.
    if 'href="/#examples"' not in foot:
        foot = foot.replace(
            "<h2 class=ft-h>Explore</h2>\n",
            "<h2 class=ft-h>Explore</h2>\n      <a href=\"/#examples\">Examples</a>\n      <a href=\"/#packages\">Packages</a>\n",
            1,
        )
    css = re.search(r'styles\.css\?v=(\d+)', t).group(1)
    sjs = re.search(r'shared\.js\?v=(\d+)', t).group(1)
    cjs = re.search(r'config\.js\?v=(\d+)', t).group(1)
    return head, foot, css, sjs, cjs


def nav_chips(pl, pages, cur_path):
    classes = [(f"Class of {y}", f"players/class-of-{y}/") for (path, k, y, g, _) in pages if k == "class"]
    groups = [(GROUPS[g][0], f"players/{g}/") for (path, k, y, g, _) in pages if k == "group"]
    return classes, groups


def render(path, kind, y, g, plist, pl, pages, shell_parts, lastmod):
    head, foot, css, sjs, cjs = shell_parts
    title, desc, h1, eyebrow, intro = page_text(kind, y, g, len(plist))
    url = f"{SITE}/{path}"
    classes, groups = nav_chips(pl, pages, path)
    if kind == "class":
        more = [(GROUPS[gg][0], f"players/class-of-{y}/{gg}/") for (pp, k, yy, gg, _) in pages if k == "combo" and yy == y]
        sections = [("Browse this class by position", more), ("Other classes", [c for c in classes if c[1] != path])]
    elif kind == "combo":
        sections = [(f"More Class of {y} players", [(f"Class of {y}", f"players/class-of-{y}/")] + [(GROUPS[gg][0], f"players/class-of-{y}/{gg}/") for (pp, k, yy, gg, _) in pages if k == "combo" and yy == y and gg != g]),
                    (f"All {GROUPS[g][0].lower()}", [(f"All classes", f"players/{g}/")])]
    else:
        sections = [("Browse by class", classes), ("Other positions", [x for x in groups if x[1] != path])]
    sec_html = "".join(f'<h2 class="lp-h">{e(t)}</h2><nav class="lp-chips" aria-label="{e(t)}">{chips(items, path)}</nav>' for t, items in sections if items)
    crumbs = [("Home", "index.html"), ("Players", "players.html")]
    if kind in ("class", "combo"):
        crumbs.append((f"Class of {y}", f"players/class-of-{y}/"))
    if kind == "group":
        crumbs.append((GROUPS[g][0], path))
    if kind == "combo":
        crumbs.append((GROUPS[g][0], path))
    crumb_html = " / ".join(f'<a href="{e(h)}">{e(t)}</a>' if i < len(crumbs) - 1 else f"<span>{e(t)}</span>" for i, (t, h) in enumerate(crumbs))
    ld_items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/player/{p['slug']}/", "name": p["name"]} for i, p in enumerate(plist)]
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": h1.capitalize() if kind != "class" else h1, "url": url, "description": desc,
          "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"},
          "mainEntity": {"@type": "ItemList", "numberOfItems": len(plist), "itemListElement": ld_items}}
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": t, "item": f"{SITE}/{h if h != 'index.html' else ''}"} for i, (t, h) in enumerate(crumbs)]}
    js = lambda d: '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace("</", "<\\/") + "</script>"
    cards = "".join(S.player_card(p, i) for i, p in enumerate(plist))
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:site_name" content="Peach State Recruits">
<meta property="og:image" content="{SITE}/images/share.jpg?v=12">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{SITE}/images/share.jpg?v=12">
{js(ld)}
{js(bc)}
<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">
<link rel="icon" sizes="any" href="/favicon.ico">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<meta name="theme-color" content="#0c162c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:ital,wght@0,600;0,700;1,800&family=Inter:wght@400;500;600;700;800&display=swap"><link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:ital,wght@0,600;0,700;1,800&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'"><noscript><link href="https://fonts.googleapis.com/css2?family=Anton&family=Barlow+Condensed:ital,wght@0,600;0,700;1,800&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet"></noscript>
<link rel="stylesheet" href="styles.css?v={css}">
</head>
<body>
<a class="skip" href="/{path}#main">Skip to content</a>
{head}
<main id="main">
<section class="players-page lp-page" aria-labelledby="lpTitle">
  <div class="wrap">
    <nav class="lp-crumbs" aria-label="Breadcrumb">{crumb_html}</nav>
    <div class="head">
      <span class="eyebrow">{e(eyebrow)}</span>
      <h1 id="lpTitle">{e(h1)}</h1>
      <p class="lead">{e(intro)}</p>
    </div>
    <div class="samples" data-more="24">{cards}
    </div>
    {sec_html}
    <p class="lp-note">Find My Level is free: <a class="link" href="find-my-level.html">see where your own metrics fit, from D1 to JUCO</a>.</p>
  </div>
</section>
<section class="closing dark" aria-labelledby="closeTitle">
  <div class="wrap">
    <h2 id="closeTitle">Want a feature like these?</h2>
    <p class="lead">Packages start at $25. Message us on Instagram to order.</p>
    <div class="hero-cta"><a class="btn btn-peach btn-lg" href="/#packages">See packages</a><a class="btn btn-line btn-lg" href="players.html">All players</a></div>
  </div>
</section>
</main>
{foot}
<script src="config.js?v={cjs}"></script>
<script src="shared.js?v={sjs}"></script>
<script>
(function () {{
  const C = window.PSR_CONFIG, PSR = window.PSR, {{ esc }} = PSR;
  PSR.initNav();
  document.getElementById("logo").insertAdjacentHTML("afterbegin", PSR.logoMark(C));
  document.getElementById("footLogo").insertAdjacentHTML("afterbegin", PSR.logoMark(C));
  const accts = [[C.instagram, "Features"], [C.instagramHQ, "HQ"]].filter(a => a[0]);
  const social = accts.map(([h, l]) => `<a href="https://instagram.com/${{esc(h)}}" target="_blank" rel="noopener">${{esc(l)}}: @${{esc(h)}}</a>`);
  if (C.email) social.push(`<a href="mailto:${{esc(C.email)}}">${{esc(C.email)}}</a>`);
  document.getElementById("footSocial").innerHTML = social.join("");
  document.getElementById("copy").textContent = `© ${{new Date().getFullYear()}} Peach State Recruits`;
}})();
</script>
</body>
</html>
'''


def S_school(p):
    s = str(p.get("school") or "").strip()
    return (s if s.lower() not in {"none", "n/a", "na", "tbd", "-"} else "") or str(p.get("team") or "").strip()


def render_hub(pl, pages, shell_parts):
    head, foot, css, sjs, cjs = shell_parts
    classes = [(y, len(pp)) for (path, k, y, g, pp) in pages if k == "class"]
    title = "Players by Class and Position | Peach State Recruits"
    desc = f"Browse the {len(pl)} baseball players featured by Peach State Recruits by graduation class and position: pitchers, catchers, infielders and outfielders."
    url = f"{SITE}/players/"
    blocks = []
    for (path, k, y, g, pp) in pages:
        if k != "class":
            continue
        combos = [(GROUPS[gg][0], f"players/class-of-{y}/{gg}/", len(cp)) for (pth, kk, yy, gg, cp) in pages if kk == "combo" and yy == y]
        blocks.append(f'<li><a class="lp-big" href="{path}"><b>Class of {y}</b><span>{len(pp)} players</span></a>'
                      + (f'<nav class="lp-chips" aria-label="Class of {y} by position">{chips([(f"{l} ({n})", h) for l, h, n in combos])}</nav>' if combos else "") + "</li>")
    groups = [(f"{GROUPS[g][0]} ({len(pp)})", path) for (path, k, y, g, pp) in pages if k == "group"]
    n_class = len(classes)
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Baseball players by class and position", "url": url, "description": desc,
          "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"}}
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Players", "item": SITE + "/players.html"},
        {"@type": "ListItem", "position": 3, "name": "By class and position", "item": url}]}
    js = lambda d: '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace("</", "<\\/") + "</script>"
    body = render("players/", "group", None, "pitchers", pl[:1], pl, pages, shell_parts, "")  # reuse the page shell, then swap the main block
    # Every profile as a plain link, by class (crawlers reach each player from this hub in one hop)
    by_year = {}
    for p in sorted(pl, key=lambda p: (p.get("name") or "").lower()):
        y = str(p.get("gradYear") or "")
        by_year.setdefault(y if y.isdigit() else "", []).append(p)
    def plink(p):
        meta = ", ".join(x for x in [re.sub(r"\s*/\s*", "/", str(p.get("position") or "").strip()), S_school(p)] if x)
        return f'<li><a href="player/{e(p["slug"])}/">{e(p["name"])}</a>' + (f' <small>{e(meta)}</small>' if meta else "") + "</li>"
    ul = 'style="columns:17rem;column-gap:32px;margin:6px 0 22px;padding-left:1.1em;line-height:1.85"'
    every = "".join(
        f'<h3 style="font-size:17px;margin:18px 0 0">{"Class of " + y if y else "Class not listed"}</h3><ul {ul}>{"".join(plink(p) for p in by_year[y])}</ul>'
        for y in sorted(by_year, key=lambda y: y or "9999"))
    main = f'''<main id="main">
<section class="players-page lp-page" aria-labelledby="lpTitle">
  <div class="wrap">
    <nav class="lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="players.html">Players</a> / <span>By class and position</span></nav>
    <div class="head">
      <span class="eyebrow">Browse players</span>
      <h1 id="lpTitle">Baseball players by class and position</h1>
      <p class="lead">{len(pl)} baseball players featured by Peach State Recruits across {n_class} graduation classes. Pick a class or a position to open every profile, with film, metrics and a scouting report.</p>
    </div>
    <h2 class="lp-h">By position</h2>
    <nav class="lp-chips" aria-label="By position">{chips(groups)}</nav>
    <h2 class="lp-h">By class</h2>
    <ul class="lp-classes">{"".join(blocks)}</ul>
    <h2 class="lp-h" id="every-player">Every player</h2>
    {every}
    <p class="lp-note">Want to search by name or school? <a class="link" href="players.html">Open the full player finder</a>.</p>
  </div>
</section>
</main>'''
    body = re.sub(r"<main id=\"main\">.*?</main>", lambda m: main, body, count=1, flags=re.S)
    body = re.sub(r"<title>.*?</title>", lambda m: f"<title>{e(title)}</title>", body, count=1)
    body = re.sub(r'(<meta name="description" content=")[^"]*"', lambda m: m.group(1) + e(desc) + '"', body, count=1)
    body = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{url}">', body, count=1)
    body = re.sub(r'(<meta property="og:title" content=")[^"]*"', lambda m: m.group(1) + e(title) + '"', body, count=1)
    body = re.sub(r'(<meta property="og:description" content=")[^"]*"', lambda m: m.group(1) + e(desc) + '"', body, count=1)
    body = re.sub(r'(<meta property="og:url" content=")[^"]*"', lambda m: m.group(1) + url + '"', body, count=1)
    body = re.sub(r'(<meta name="twitter:title" content=")[^"]*"', lambda m: m.group(1) + e(title) + '"', body, count=1)
    body = re.sub(r'(<meta name="twitter:description" content=")[^"]*"', lambda m: m.group(1) + e(desc) + '"', body, count=1)
    body = re.sub(r'<script type="application/ld\+json">.*?</script>\n<script type="application/ld\+json">.*?</script>', lambda m: js(ld) + "\n" + js(bc), body, count=1, flags=re.S)
    return body


def build(players, verbose=True):
    """Write every list page and the players.html chips. Returns [(path, lastmod)] for the sitemap."""
    pl, pages = plan(players)
    if not pl:
        return []
    parts = shell()
    root = os.path.join(S.ROOT, "players")
    keep = {"players/"}
    out = []
    for (path, kind, y, g, plist) in pages:
        keep.add(path)
        lm = max([S.et_date(p.get("updated")) for p in plist] + [""])
        html_ = render(path, kind, y, g, plist, pl, pages, parts, lm)
        os.makedirs(os.path.join(S.ROOT, path), exist_ok=True)
        with open(os.path.join(S.ROOT, path, "index.html"), "w", encoding="utf-8") as f:
            f.write(html_)
        out.append((path, lm))
    os.makedirs(root, exist_ok=True)
    with open(os.path.join(root, "index.html"), "w", encoding="utf-8") as f:
        f.write(render_hub(pl, pages, parts))
    out.insert(0, ("players/", max([S.et_date(p.get("updated")) for p in pl] + [""])))
    # Remove list pages that no longer qualify (the players/ folder is generated)
    for dirpath, dirnames, filenames in os.walk(root, topdown=False):
        rel = os.path.relpath(dirpath, S.ROOT).replace(os.sep, "/") + "/"
        if rel not in keep:
            if "index.html" in filenames:
                os.remove(os.path.join(dirpath, "index.html"))
            try:
                os.rmdir(dirpath)
            except OSError:
                pass
    # Browse chips on players.html
    classes = [(f"Class of {y}", path) for (path, k, y, g, _) in pages if k == "class"]
    groups = [(GROUPS[g][0], path) for (path, k, y, g, _) in pages if k == "group"]
    # Class and position chips were removed from players.html; the All classes and
    # All positions dropdowns filter the same directory. Leave the browse block empty
    # so a nightly rebuild does not put the chips back.
    S.write_block("players.html", "browse", "\n")
    if verbose:
        print(f"list pages: {len(out)} (hub, {sum(1 for p in pages if p[1] == 'class')} classes, {sum(1 for p in pages if p[1] == 'group')} positions, {sum(1 for p in pages if p[1] == 'combo')} class + position)")
    return out


if __name__ == "__main__":
    import build_stubs
    os.chdir(S.ROOT)
    build(build_stubs.load_players())
