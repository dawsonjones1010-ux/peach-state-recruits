#!/usr/bin/env python3
"""Team pages and the team / club package page.

Writes (teams/ is owned by this script; stale team folders are removed):
  teams/index.html          Team or club package: bulk team pricing is available, DM @peachstaterecruits.
                            No team price or discount number is shown; the owner sets the price.
  teams/<slug>/index.html   one page per team with at least MIN_TEAM featured players, listing them.
A team is the exact "Club or travel team" text on the players' own public profiles (case and spacing ignored).
A page only groups players already featured on their own; it does not say the team is a partner.

Runs inside tools/build_stubs.py (through build_seo_static), or alone:  python3 tools/build_teams.py
"""
import html, json, os, re, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_seo_static as S
import build_list_pages as LP

MIN_TEAM = 2
CSS_MIN = 85
SITE = S.SITE
IG_DM = "https://ig.me/m/peachstaterecruits"
e = lambda t: html.escape(str(t if t is not None else ""), quote=True)


def norm(t):
    return re.sub(r"\s+", " ", str(t or "")).strip()


def slugify(t):
    s = re.sub(r"[^a-z0-9]+", "-", norm(t).lower()).strip("-")
    return s[:60].strip("-")


def plan(players):
    groups = {}
    for p in players:
        name = norm(p.get("team"))
        if not name or re.fullmatch(r"(none|n/?a|na|tbd|-)", name, re.I):
            continue
        groups.setdefault(name.lower(), []).append(p)
    teams = []
    for key, plist in groups.items():
        if len(plist) < MIN_TEAM:
            continue
        names = [norm(p.get("team")) for p in plist]
        name = max(set(names), key=names.count)  # the most common spelling
        slug = slugify(name)
        if not slug:
            continue
        plist = sorted(plist, key=lambda p: (-(int(p.get("gradYear") or 0) and 1), p.get("gradYear") or 9999, p["name"]))
        teams.append({"name": name, "slug": slug, "players": plist})
    return sorted(teams, key=lambda t: (-len(t["players"]), t["name"].lower()))


PACKAGE_HTML = f'''<section class="tm-pkg" id="team-package" aria-labelledby="tmPkgTitle">
      <span class="eyebrow">Teams and clubs</span>
      <h2 id="tmPkgTitle">Team or club package</h2>
      <p>Have several players on one team or club? Bulk team pricing is available. Every player gets featured individually, and the team gets its own page on our site that lists its featured players.</p>
      <p>To get pricing, DM <a class="link" href="{IG_DM}" target="_blank" rel="noopener">@peachstaterecruits</a> on Instagram with your team name, age group and how many players.</p>
      <p class="tm-pkg-cta"><a class="btn btn-peach btn-lg" href="{IG_DM}" target="_blank" rel="noopener" data-track="package_click" data-track-detail="team">DM @peachstaterecruits</a><a class="btn btn-line btn-lg" href="/#packages">Single-player packages</a></p>
    </section>'''


def page(path, title, desc, h1, eyebrow, intro, body, crumbs, ld_extra, parts):
    head, foot, css, sjs, cjs = parts
    css = str(max(int(css), CSS_MIN))  # team styles arrived in styles.css v85
    url = f"{SITE}/{path}"
    crumb_html = " / ".join(f'<a href="{e(h)}">{e(t)}</a>' if i < len(crumbs) - 1 else f"<span>{e(t)}</span>" for i, (t, h) in enumerate(crumbs))
    bc = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": i + 1, "name": t, "item": f"{SITE}/{h if h != 'index.html' else ''}"} for i, (t, h) in enumerate(crumbs)]}
    js = lambda d: '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False).replace("</", "<\\/") + "</script>"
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
{js(ld_extra)}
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
<section class="players-page lp-page tm-page" aria-labelledby="lpTitle">
  <div class="wrap">
    <nav class="lp-crumbs" aria-label="Breadcrumb">{crumb_html}</nav>
    <div class="head">
      <span class="eyebrow">{e(eyebrow)}</span>
      <h1 id="lpTitle">{e(h1)}</h1>
      <p class="lead">{e(intro)}</p>
    </div>
    {body}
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
  const fs = document.getElementById("footSocial"); if (fs) fs.innerHTML = social.join("");
  const cp = document.getElementById("copy"); if (cp) cp.textContent = `© ${{new Date().getFullYear()}} Peach State Recruits`;
  document.querySelectorAll("[data-track]").forEach(a => a.addEventListener("click", () => {{ try {{ PSR.track(a.dataset.track, a.dataset.trackDetail || ""); }} catch (_) {{}} }}));
}})();
</script>
</body>
</html>
'''


def team_page(t, parts):
    n = len(t["players"])
    path = f"teams/{t['slug']}/"
    title = f"{t['name']} featured players | Peach State Recruits"
    desc = f"{n} {t['name']} baseball players featured by Peach State Recruits. Open a profile for film, metrics and a scouting report."
    cards = "".join(S.player_card(p, i) for i, p in enumerate(t["players"]))
    body = f'''<div class="samples">{cards}
    </div>
    <p class="lp-note tm-note">Players are listed here because their own public profiles name {e(t['name'])} as their club or travel team. Peach State Recruits is a media brand and isn't affiliated with this team. A player or family can ask us to change or remove a listing at any time by messaging <a class="link" href="{IG_DM}" target="_blank" rel="noopener">@peachstaterecruits</a>.</p>
    {PACKAGE_HTML}'''
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": f"{t['name']} featured players", "url": f"{SITE}/{path}", "description": desc,
          "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"},
          "mainEntity": {"@type": "ItemList", "numberOfItems": n, "itemListElement": [
              {"@type": "ListItem", "position": i + 1, "url": f"{SITE}/player/{p['slug']}/", "name": p["name"]} for i, p in enumerate(t["players"])]}}
    crumbs = [("Home", "index.html"), ("Teams", "teams/"), (t["name"], path)]
    return path, page(path, title, desc, t["name"], "Team page", f"{n} players from {t['name']} featured by Peach State Recruits.", body, crumbs, ld, parts)


def hub_page(teams, parts):
    path = "teams/"
    title = "Team and club packages for baseball | Peach State Recruits"
    desc = "Bulk team pricing for baseball teams and clubs: every player featured individually, plus a team page listing its featured players. DM @peachstaterecruits for pricing."
    lst = "".join(f'<li><a href="teams/{e(t["slug"])}/"><b>{e(t["name"])}</b><span>{len(t["players"])} featured players</span></a></li>' for t in teams)
    body = f'''{PACKAGE_HTML}
    <h2 class="lp-h">Team pages</h2>
    {f'<ul class="tm-list">{lst}</ul>' if teams else '<p class="lp-note">Team pages appear here once a team has at least two featured players.</p>'}
    <p class="lp-note">A team page lists players whose own public profiles name that club or travel team. It doesn't mean the team is a partner.</p>'''
    ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": "Team and club packages", "url": f"{SITE}/{path}", "description": desc,
          "isPartOf": {"@type": "WebSite", "name": "Peach State Recruits", "url": SITE + "/"}}
    crumbs = [("Home", "index.html"), ("Teams", path)]
    return path, page(path, title, desc, "Team and club packages", "Teams", "Get your whole team or club featured, with a team page that links every player's profile.", body, crumbs, ld, parts)


def build(players, verbose=True):
    """Write teams/ and return [(path, lastmod)] for the sitemap."""
    teams = plan(players)
    parts = LP.shell()
    root = os.path.join(S.ROOT, "teams")
    os.makedirs(root, exist_ok=True)
    out, keep = [], {"teams"}
    for t in teams:
        path, h = team_page(t, parts)
        os.makedirs(os.path.join(S.ROOT, path), exist_ok=True)
        open(os.path.join(S.ROOT, path, "index.html"), "w", encoding="utf-8").write(h)
        keep.add(path.rstrip("/"))
        out.append((path, max([S.et_date(p.get("updated")) for p in t["players"]] + [""])))
    path, h = hub_page(teams, parts)
    open(os.path.join(root, "index.html"), "w", encoding="utf-8").write(h)
    out.insert(0, (path, max([lm for _, lm in out] + [""])))
    for d in os.listdir(root):
        full = os.path.join(root, d)
        if os.path.isdir(full) and f"teams/{d}" not in keep:
            for f in os.listdir(full):
                os.remove(os.path.join(full, f))
            os.rmdir(full)
    if verbose:
        print(f"team pages: {len(teams)} ({', '.join(t['name'] + ' ' + str(len(t['players'])) for t in teams)})")
    return out


if __name__ == "__main__":
    import build_stubs
    os.chdir(S.ROOT)
    build(build_stubs.load_players())
