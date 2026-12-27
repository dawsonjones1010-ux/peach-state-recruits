#!/usr/bin/env python3
"""Static, crawlable roster breakdown pages: one per school with a roster breakdown graphic.

Writes (the rosters/ folder is generated; anything else in it is removed):
  rosters/index.html          hub: every school with a breakdown, by conference
  rosters/<slug>/index.html   one page per school: counts by class and position, the breakdown graphic,
                              coaches listed on the roster page, the official source, links to its conference
and links each school's line in the colleges.html program index (<!--seo:colleges-->) to its page.

Data: data/school-evidence/<slug>.txt (position + class per player, from the official roster, no names),
data/school-evidence-v1.json (season, source, coaches, which schools have a graphic) and data/programs.json.
Counts use each player's first-listed position, the same way the graphic does, so the page and the image agree.

Run after new breakdowns are published (tools/roster-post/README.md):   python3 tools/build_rosters.py
It also runs from tools/build_seo_static.py, which puts the pages in sitemap.xml with the list pages.
Run on its own, it rewrites the rosters/ entries of sitemap.xml in place.
"""
import html, json, os, re, shutil, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_seo_static as S

SITE = S.SITE
ROOT = S.ROOT
e = S.e
TEMPLATE = "college-baseball-recruiting-standards.html"   # header, footer and stylesheet versions come from here

SHORT = {
    "louisiana-state-university": "LSU", "university-of-mississippi": "Ole Miss",
    "university-of-north-carolina-at-chapel-hill": "North Carolina", "north-carolina-state-university": "NC State",
    "georgia-institute-of-technology": "Georgia Tech", "university-of-california-los-angeles": "UCLA",
    "university-of-southern-california": "USC", "university-of-california-berkeley": "Cal",
    "texas-christian-university": "TCU", "university-of-central-florida": "UCF",
    "university-of-texas-at-austin": "Texas", "university-of-alabama-at-birmingham": "UAB",
    "university-of-nevada-las-vegas": "UNLV", "university-of-nevada-reno": "Nevada",
    "university-of-maryland-college-park": "Maryland", "university-of-maryland-baltimore-county": "UMBC",
    "university-of-maryland-eastern-shore": "Maryland Eastern Shore", "university-of-massachusetts-amherst": "UMass",
    "university-of-massachusetts-lowell": "UMass Lowell", "university-of-illinois-urbana-champaign": "Illinois",
    "university-of-illinois-chicago": "UIC", "university-of-nebraska-lincoln": "Nebraska",
    "university-of-nebraska-omaha": "Omaha", "university-of-north-carolina-at-asheville": "UNC Asheville",
    "university-of-north-carolina-at-charlotte": "Charlotte", "university-of-tennessee-at-martin": "UT Martin",
    "university-of-texas-at-arlington": "UT Arlington", "university-of-texas-rio-grande-valley": "UTRGV",
    "university-of-arkansas-at-little-rock": "Little Rock", "university-of-louisiana-at-lafayette": "Louisiana",
    "university-of-louisiana-at-monroe": "ULM", "university-of-hawaii-at-manoa": "Hawaii",
    "university-of-wisconsin-milwaukee": "Milwaukee", "southern-illinois-university-edwardsville": "SIUE",
    "indiana-university-bloomington": "Indiana", "university-of-southern-mississippi": "Southern Miss",
    "university-of-connecticut": "UConn", "united-states-military-academy": "Army",
    "united-states-naval-academy": "Navy", "new-jersey-institute-of-technology": "NJIT",
    "virginia-commonwealth-university": "VCU", "virginia-military-institute": "VMI",
    "texas-a-and-m-university-corpus-christi": "Texas A&M-Corpus Christi",
    "north-carolina-a-and-t-state-university": "North Carolina A&T", "alabama-a-and-m-university": "Alabama A&M",
    "university-of-south-carolina-upstate": "USC Upstate", "university-of-the-incarnate-word": "Incarnate Word",
    "saint-mary-s-college-of-california": "Saint Mary's", "cal-poly-san-luis-obispo": "Cal Poly",
    "penn-state-university": "Penn State", "university-of-pennsylvania": "Penn",
    "miami-university": "Miami (Ohio)", "university-of-miami": "Miami",
    "florida-international-university": "FIU", "florida-atlantic-university": "FAU",
    "florida-gulf-coast-university": "FGCU", "middle-tennessee-state-university": "Middle Tennessee",
    "college-of-charleston": "Charleston", "boston-college": "Boston College", "the-citadel": "The Citadel",
}

GROUPS = [("P", "Pitchers"), ("C", "Catchers"), ("IF", "Infielders"), ("OF", "Outfielders"), ("UT", "Utility")]
CLASSES = [(1, "Fr"), (2, "So"), (3, "Jr"), (4, "Sr")]


def short_name(slug, name):
    if slug in SHORT:
        return SHORT[slug]
    n = re.sub(r"^The ", "", name.strip())
    n = re.sub(r"^University of ", "", n)
    n = re.sub(r" (University|College)$", "", n)
    return n


def class_num(raw):
    """Same rules as recruiting/evidence.js classNum; grads and fifth/sixth years count with seniors."""
    c = re.sub(r"^R-?(?=FR|SO|JR|SR)", "", str(raw or "").upper().replace(".", "")).strip()
    if c in ("FR", "RS", "RF"):
        return 1
    if c == "SO":
        return 2
    if c == "JR":
        return 3
    if c in ("SR", "GR", "5TH", "FIFTHYEAR", "SIXTHYEAR") or c.startswith("SR(") or c.startswith("GRAD"):
        return 4
    return 0


def first_group(pos):
    t = re.split(r"[/|,]", str(pos or "").upper())[0].strip()
    if t in ("RHP", "LHP", "P", "RHPP"):
        return "P"
    if t == "C":
        return "C"
    if t in ("INF", "IF", "MIF", "MI", "MINF", "SS", "2B", "3B", "1B", "CIF"):
        return "IF"
    if t in ("OF", "LF", "CF", "RF", "COF"):
        return "OF"
    return "UT"


def count(slug):
    rows = []
    for line in open(os.path.join(ROOT, "data", "school-evidence", slug + ".txt"), encoding="utf-8"):
        l = line.strip()
        if l and not l.startswith("#"):
            m = re.match(r"^(\S+)\s+(\S+)$", l)
            if m:
                rows.append((m.group(1), m.group(2)))
    c = Counter((first_group(p), class_num(k)) for p, k in rows)
    first = [re.split(r"[/|,]", p.upper())[0].strip() for p, _ in rows]
    return {
        "players": len(rows),
        "cell": c,
        "group": {g: sum(v for (gg, _), v in c.items() if gg == g) for g, _ in GROUPS},
        "byclass": {n: sum(v for (_, k), v in c.items() if k == n) for n, _ in CLASSES},
        "lhp": sum(1 for t in first if t == "LHP"),
        "rhp": sum(1 for t in first if t in ("RHP", "RHPP")),
    }


def schools():
    ev = json.load(open(os.path.join(ROOT, "data", "school-evidence-v1.json"), encoding="utf-8"))["schools"]
    progs = {p["slug"]: p for p in json.load(open(os.path.join(ROOT, "data", "programs.json"), encoding="utf-8"))["programs"]}
    out = []
    for slug in sorted(ev):
        rec, p = ev[slug], progs.get(slug)
        if not p or not rec.get("breakdown") or p.get("record_status") == "hidden":
            continue
        if not os.path.exists(os.path.join(ROOT, rec["breakdown"] + ".jpg")):
            continue
        out.append({"slug": slug, "name": p["name"], "short": short_name(slug, p["name"]), "conference": p.get("conference") or "",
                    "state": p.get("state") or "", "city": p.get("city") or "", "level": p.get("level") or "",
                    "rec": rec, "n": count(slug)})
    return out


def shell():
    t = open(os.path.join(ROOT, TEMPLATE), encoding="utf-8").read()
    head = re.search(r'<header class="nav">.*?</header>', t, re.S).group(0).replace(' aria-current="page"', "").replace(" data-current", "")
    tail = re.search(r"<footer>.*</html>", t, re.S).group(0)
    fonts = re.search(r'<link rel="preload" as="style" href="https://fonts\.googleapis\.com[^\n]*', t).group(0)
    css = re.search(r'styles\.css\?v=(\d+)', t).group(1)
    rec = re.search(r'recruiting/rec\.css\?v=(\d+)', t).group(1)
    return head, tail, fonts, css, rec


def ld(d):
    return '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace("</", "<\\/") + "</script>"


def fmt_date(iso):
    try:
        import datetime as dt
        return dt.date.fromisoformat(iso).strftime("%b %-d, %Y")
    except (TypeError, ValueError):
        return ""


STYLE = """<style>
.rb-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:22px 0 8px}
@media (min-width:760px){.rb-stats{grid-template-columns:repeat(4,minmax(0,1fr))}}
.rb-stat{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:14px 16px}
.rb-stat b{display:block;font-family:var(--display);font-size:34px;line-height:1;color:var(--text)}
.rb-stat span{display:block;margin-top:6px;font-size:14px;color:var(--text-2)}
.rb-img{display:block;max-width:540px;margin:14px 0 8px;border-radius:var(--r);overflow:hidden;border:1px solid var(--line)}
.rb-img img{display:block;width:100%;height:auto}
.rb-row{display:flex;flex-wrap:wrap;gap:10px;margin:14px 0 6px}
.rb-list{columns:15rem;column-gap:28px;padding-left:1.1em;line-height:1.9;margin:8px 0 18px}
.rb-small{font-size:14px;color:var(--text-2)}
.rb-page h2{margin-top:34px}
</style>"""


def page_shell(parts, path, title, desc, img, img_w, img_h, lds, main):
    head, tail, fonts, css, rec = parts
    url = f"{SITE}/{path}"
    og_img = f'<meta property="og:image" content="{e(img)}">' + (f'\n<meta property="og:image:width" content="{img_w}"><meta property="og:image:height" content="{img_h}">' if img_w else "")
    return f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Peach State Recruits">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(desc)}">
{og_img}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{e(img)}">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">
<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16.png">
<link rel="icon" sizes="any" href="/favicon.ico">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<meta name="theme-color" content="#0c162c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{fonts}
<link rel="stylesheet" href="styles.css?v={css}">
<link rel="stylesheet" href="recruiting/rec.css?v={rec}">
{STYLE}
{chr(10).join(ld(d) for d in lds)}
</head>
<body class="guide-page">
<a class="skip" href="/{path}#main">Skip to content</a>
{head}
{main}
{tail}'''


def plural(n, one, many=None):
    return f"{n} {one if n == 1 else (many or one + 's')}"


def school_text(s):
    n, season, sh = s["n"], s["rec"]["season"], s["short"]
    p, seniors = n["group"]["P"], n["byclass"][4]
    title = f"{sh} Baseball {season} Roster Breakdown | Peach State Recruits"
    if len(title) > 70:
        title = f"{sh} Baseball {season} Roster Breakdown"
    lefty = f" ({n['lhp']} lefties)" if n["lhp"] else ""
    desc = (f"{sh} baseball {season} roster breakdown: {n['players']} players, {p} pitchers{lefty}, "
            f"{seniors} seniors and grads. Class by position, from the official roster.")
    if len(desc) > 158:
        desc = f"{sh} baseball {season} roster breakdown: {n['players']} players, {p} pitchers, {seniors} seniors and grads, by position."
    return title, desc


def render_school(s, all_schools, parts):
    slug, n, rec, sh = s["slug"], s["n"], s["rec"], s["short"]
    season = rec["season"]
    path = f"rosters/{slug}/"
    url = f"{SITE}/{path}"
    title, desc = school_text(s)
    h1 = f"{sh} Baseball {season} Roster Breakdown"
    where = ", ".join(x for x in [s["city"], s["state"]] if x)
    eyebrow = " · ".join(x for x in [s["level"], s["conference"], where] if x)
    g = n["group"]
    parts_txt = [plural(g["P"], "pitcher"), plural(g["C"], "catcher"), plural(g["IF"], "infielder"), plural(g["OF"], "outfielder")]
    if g["UT"]:
        parts_txt.append(plural(g["UT"], "utility player"))
    seniors, fresh = n["byclass"][4], n["byclass"][1]
    lead = (f"{e(s['name'])} lists {n['players']} players on its official {season} baseball roster: "
            f"{e(', '.join(parts_txt[:-1]))} and {e(parts_txt[-1])}. "
            f"{plural(seniors, 'senior or grad student', 'seniors and grad students')} {'is' if seniors == 1 else 'are'} in their final season.")
    stats = [
        (n["players"], "Players listed"),
        (f"{n['rhp']}R · {n['lhp']}L", "Pitchers, right and left") if n["rhp"] + n["lhp"] == g["P"] else (g["P"], "Pitchers"),
        (seniors, "Seniors and grads"),
        (fresh, "Freshmen"),
    ]
    stat_html = "".join(f'<div class="rb-stat"><b>{e(v)}</b><span>{e(l)}</span></div>' for v, l in stats)
    rows = []
    for gk, gl in GROUPS:
        if gk == "UT" and not g["UT"]:
            continue
        cells = "".join(f"<td>{n['cell'][(gk, k)]}</td>" for k, _ in CLASSES)
        rows.append(f'<tr><th scope="row">{gl}</th>{cells}<td><b>{g[gk]}</b></td></tr>')
    rows.append(f'<tr><th scope="row">All</th>{"".join("<td><b>%d</b></td>" % n["byclass"][k] for k, _ in CLASSES)}<td><b>{n["players"]}</b></td></tr>')
    unknown = n["players"] - sum(n["byclass"].values())
    table = f'''<div class="guide-scroll" tabindex="0" role="region" aria-label="{e(sh)} {season} roster, class by position"><table class="guide-table guide-table--grid">
    <caption>{e(sh)} {season} roster, class by position</caption>
    <thead><tr><th scope="col">Position</th>{"".join(f'<th scope="col">{l}</th>' for _, l in CLASSES)}<th scope="col">Total</th></tr></thead>
    <tbody>
      {chr(10).join("      " + r if i else r for i, r in enumerate(rows))}
    </tbody>
  </table></div>
  <p class="guide-src">Each player counts once, at his first-listed position. Grad students count with seniors, redshirts in their class.{f" {plural(unknown, 'player')} with no class listed {'is' if unknown == 1 else 'are'} in the total only." if unknown else ""}</p>'''
    # Final-season players by position: what opens up after this season, going by class year.
    leaving = [(gl, n["cell"][(gk, 4)]) for gk, gl in GROUPS if n["cell"][(gk, 4)]]
    top = max((v for _, v in leaving), default=0)
    tied = [gl.lower() for gl, v in leaving if v == top]
    most = ""
    if seniors > 1 and top > 1 and len(tied) <= 2:
        most = f", the most of them {' and '.join(tied)} ({top}{' each' if len(tied) == 2 else ''})"
    meaning = (f"{plural(seniors, 'player is', 'players are')} in their final season in {season}{most}. "
               if seniors else f"No seniors or grad students are listed for {season}. ")
    src = e(rec["breakdown"])
    alt = f"{s['name']} {season} baseball roster breakdown: where players are from, high school and transfer origins, size and class by position, and final-season players."
    coaches = []
    hc, rc = rec.get("headCoach"), rec.get("recruitingCoach")
    if hc and hc.get("name"):
        coaches.append(f"<li>Head coach: <b>{e(hc['name'])}</b></li>")
    if rc and rc.get("name") and (not hc or rc["name"] != hc.get("name")):
        coaches.append(f"<li>Recruiting contact: <b>{e(rc['name'])}</b>, {e(rc.get('title') or '')}</li>")
    checked = fmt_date(rec.get("checked"))
    same = [o for o in all_schools if o["conference"] == s["conference"] and o["slug"] != slug and s["conference"]]
    same.sort(key=lambda o: o["short"].lower())
    conf_html = (f'<h2>More {e(s["conference"])} roster breakdowns</h2><nav class="lp-chips" aria-label="{e(s["conference"])} roster breakdowns">'
                 + "".join(f'<a class="lp-chip" href="rosters/{e(o["slug"])}/">{e(o["short"])}</a>' for o in same) + "</nav>") if same else ""
    main = f'''<main id="main" class="rb-page">
<section class="rc-intro">
  <div class="rc-wrap">
    <nav class="pf-crumbs lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="colleges.html">College Finder</a> / <a href="rosters/">Roster breakdowns</a> / <span>{e(sh)}</span></nav>
    <p class="rc-small" style="margin:0 0 6px;color:var(--on-ink-3)">{e(eyebrow)}</p>
    <h1>{e(h1)}</h1>
    <p>{lead}</p>
  </div>
</section>
<div class="rc-wrap rc-body">
  <div class="rb-stats">{stat_html}</div>

  <h2>Class by position</h2>
  {table}

  <h2>The full breakdown</h2>
  <p class="rb-small" style="margin:0">Where the players are from, how many came from high school or transferred, and size by position, from the official roster.</p>
  <a class="rb-img" href="{src}.jpg" target="_blank" rel="noopener"><picture><source type="image/webp" srcset="{src}.webp"><img src="{src}.jpg" width="1080" height="1350" loading="lazy" decoding="async" alt="{e(alt)}"></picture></a>
  <p class="rb-small"><a class="link" href="{src}.jpg" download data-track="evidence_view" data-track-detail="rosterpage:{e(slug[:28])}">Download the image</a></p>

  <h2>What it means if you're being recruited</h2>
  <p>{e(meaning)}Transfers, redshirts and the draft change these numbers, and only the staff knows how many players they plan to add in your class, so ask.</p>
  <div class="rb-row"><a class="btn btn-peach" href="colleges.html#school={e(slug)}" data-track="guide_click" data-track-detail="roster.finder">Check your class and position</a><a class="btn btn-line" href="find-my-level.html" data-track="guide_click" data-track-detail="roster.fml">Find your level free</a></div>
  {f'<h2>Coaches on the roster page</h2><ul>{"".join(coaches)}</ul>' if coaches else ""}
  <p class="guide-src">Source: <a href="{e(rec["url"])}" target="_blank" rel="noopener">official {season} {e(sh)} roster</a>{f", checked {e(checked)}" if checked else ""}. Rosters change during the year, so confirm on the school's site.</p>

  {conf_html}
  <p class="rb-small" style="margin-top:18px"><a class="link" href="rosters/">All {len(all_schools)} roster breakdowns</a> · <a class="link" href="/#packages" data-track="guide_click" data-track-detail="roster.get_featured">Get featured</a></p>
</div>
</main>'''
    crumbs = [("Home", f"{SITE}/"), ("College Finder", f"{SITE}/colleges.html"), ("Roster breakdowns", f"{SITE}/rosters/"), (sh, url)]
    team = {"@type": "SportsTeam", "name": f"{s['name']} baseball", "sport": "Baseball", "url": rec["url"]}
    if hc and hc.get("name"):
        team["coach"] = {"@type": "Person", "name": hc["name"]}
    lds = [
        {"@context": "https://schema.org", "@type": "WebPage", "name": h1, "url": url, "description": desc,
         "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"},
         "primaryImageOfPage": {"@type": "ImageObject", "url": f"{SITE}/{rec['breakdown']}.jpg", "width": 1080, "height": 1350},
         "about": team},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": t, "item": u} for i, (t, u) in enumerate(crumbs)]},
    ]
    return page_shell(parts, path, title, desc, f"{SITE}/{rec['breakdown']}.jpg", 1080, 1350, lds, main)


def render_hub(all_schools, parts):
    path = "rosters/"
    url = f"{SITE}/{path}"
    seasons = Counter(s["rec"]["season"] for s in all_schools)
    season = seasons.most_common(1)[0][0]
    title = f"College Baseball Roster Breakdowns {season}: {len(all_schools)} D1 Programs"
    desc = (f"Free {season} roster breakdowns for {len(all_schools)} Division I baseball programs: class by position, "
            f"pitchers, seniors and grads, from each official roster.")
    by_conf = {}
    for s in all_schools:
        by_conf.setdefault(s["conference"] or "Other", []).append(s)
    order = sorted(by_conf, key=lambda c: (-len(by_conf[c]), c))
    jump = "".join(f'<a class="lp-chip" href="rosters/#{e(re.sub(r"[^a-z0-9]+", "-", c.lower()).strip("-"))}">{e(c)}</a>' for c in order)
    blocks = []
    for c in order:
        cid = re.sub(r"[^a-z0-9]+", "-", c.lower()).strip("-")
        lis = "".join(f'<li><a href="rosters/{e(s["slug"])}/">{e(s["short"])}</a> <small class="rb-small">{s["n"]["players"]} players</small></li>'
                      for s in sorted(by_conf[c], key=lambda s: s["short"].lower()))
        blocks.append(f'<h2 id="{e(cid)}">{e(c)} <small class="rb-small">({len(by_conf[c])})</small></h2><ul class="rb-list">{lis}</ul>')
    main = f'''<main id="main" class="rb-page">
<section class="rc-intro">
  <div class="rc-wrap">
    <nav class="pf-crumbs lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="colleges.html">College Finder</a> / <span>Roster breakdowns</span></nav>
    <h1>College Baseball Roster Breakdowns</h1>
    <p>{len(all_schools)} Division I programs, each counted from its official {season} roster: players by class and position, right- and left-handed pitchers, and who is in their final season.</p>
  </div>
</section>
<div class="rc-wrap rc-body">
  <p class="guide-cta"><a class="btn btn-peach" href="find-my-level.html" data-track="guide_click" data-track-detail="rosters.fml">Find your level free</a></p>
  <h2>Jump to a conference</h2>
  <nav class="lp-chips" aria-label="Conferences">{jump}</nav>
  {"".join(blocks)}
  <p class="guide-src">Every number comes from the school's official roster page. Rosters change during the year, so confirm on the school's site. Looking for a school that isn't here? <a href="colleges.html">Search all 1,600+ programs in the College Finder</a>.</p>
</div>
</main>'''
    items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/rosters/{s['slug']}/", "name": f"{s['short']} baseball roster breakdown"}
             for i, s in enumerate(sorted(all_schools, key=lambda s: s["short"].lower()))]
    lds = [
        {"@context": "https://schema.org", "@type": "CollectionPage", "name": "College baseball roster breakdowns", "url": url, "description": desc,
         "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"},
         "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}},
        {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
            {"@type": "ListItem", "position": 2, "name": "College Finder", "item": SITE + "/colleges.html"},
            {"@type": "ListItem", "position": 3, "name": "Roster breakdowns", "item": url}]},
    ]
    return page_shell(parts, path, title, desc, f"{SITE}/images/share.jpg?v=12", None, None, lds, main)


def link_colleges(all_schools):
    """Add a roster page link after each matching school in colleges.html's program index. Idempotent."""
    f = os.path.join(ROOT, "colleges.html")
    t = open(f, encoding="utf-8").read()
    t = re.sub(r' <a class="seo-rb" href="rosters/[^"]*">[^<]*</a>', "", t)
    n = 0
    for s in all_schools:
        name = re.escape(e(s["name"]))
        pat = re.compile(r'(<li>(?:<a [^>]*>)?' + name + r'(?:</a>)? <small>NCAA D1[^<]*</small>)')
        t, k = pat.subn(lambda m: m.group(1) + f' <a class="seo-rb" href="rosters/{s["slug"]}/">{s["rec"]["season"]} roster breakdown</a>', t, count=1)
        n += k
    open(f, "w", encoding="utf-8").write(t)
    return n


def build(verbose=True):
    """Write the hub and every school page. Returns [(path, lastmod)] for the sitemap (lastmod filled by the sitemap)."""
    all_schools = schools()
    if not all_schools:
        return []
    parts = shell()
    root = os.path.join(ROOT, "rosters")
    keep = set()
    out = [("rosters/", "")]
    os.makedirs(root, exist_ok=True)
    with open(os.path.join(root, "index.html"), "w", encoding="utf-8") as fh:
        fh.write(render_hub(all_schools, parts))
    for s in all_schools:
        keep.add(s["slug"])
        d = os.path.join(root, s["slug"])
        os.makedirs(d, exist_ok=True)
        with open(os.path.join(d, "index.html"), "w", encoding="utf-8") as fh:
            fh.write(render_school(s, all_schools, parts))
        out.append((f"rosters/{s['slug']}/", s["rec"].get("checked") or ""))
    for d in os.listdir(root):   # schools that lost their breakdown
        if os.path.isdir(os.path.join(root, d)) and d not in keep:
            shutil.rmtree(os.path.join(root, d))
    linked = link_colleges(all_schools)
    if verbose:
        print(f"roster pages: {len(all_schools)} schools + hub; {linked} linked in colleges.html")
    return out


def patch_sitemap(pages):
    """Standalone run: replace the rosters/ entries in sitemap.xml, placed before the first player page."""
    f = os.path.join(ROOT, "sitemap.xml")
    xml = open(f, encoding="utf-8").read()
    xml = re.sub(r"  <url><loc>[^<]*/rosters/[^<]*</loc>(<lastmod>[^<]*</lastmod>)?</url>\n", "", xml)
    rows = []
    for path, lm in pages:
        lm = max(lm or "", S.page_lastmod(path + "index.html"))
        rows.append(f"  <url><loc>{SITE}/{path}</loc>{f'<lastmod>{lm}</lastmod>' if lm else ''}</url>\n")
    i = xml.find(f"  <url><loc>{SITE}/player/")
    if i < 0:
        i = xml.rfind("</urlset>")
    xml = xml[:i] + "".join(rows) + xml[i:]
    open(f, "w", encoding="utf-8").write(xml)
    S.save_page_dates()
    return len(rows)


if __name__ == "__main__":
    os.chdir(ROOT)
    pages = build()
    print(f"sitemap: {patch_sitemap(pages)} roster entries")
