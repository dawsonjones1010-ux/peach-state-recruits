#!/usr/bin/env python3
"""Build the public See Real Features page from players.json.

Writes features/index.html with five completed Basic examples. Does not change
players.json, player pages or player assets.

    python3 tools/build_features.py
"""
import html
import json
import os

ROOT = os.path.abspath(os.environ.get("PSR_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE = "https://peachstaterecruits.com"
e = lambda t: html.escape(str(t if t is not None else ""), quote=True)

EXAMPLES = [
    {"id": "pitcher", "label": "Pitcher", "slug": "cross-rodriguez", "instagram": "https://www.instagram.com/p/Dg3eo_flDHr/"},
    {"id": "catcher", "label": "Catcher", "slug": "jud-witt", "instagram": "https://www.instagram.com/p/DgShy47Iewn/"},
    {"id": "infielder", "label": "Infielder", "slug": "caiden-oliver", "instagram": "https://www.instagram.com/p/DhO8u6uFO2Y/"},
    {"id": "shortstop", "label": "Shortstop / infielder", "slug": "beau-bryan", "instagram": "https://www.instagram.com/p/DgyfWtrlPse/"},
    {"id": "outfielder", "label": "Outfielder", "slug": "peike-franco-diaz", "instagram": "https://www.instagram.com/p/Dg7kmfPFI7t/"},
]

IG_ICON = (
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" '
    'stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'
    '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/>'
    '<circle cx="12" cy="12" r="4"/>'
    '<circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none"/>'
    "</svg>"
)


def report_paras(text):
    return [x.strip() for x in str(text or "").split("\n\n") if x.strip()]


def writeup_html(headline, report):
    paras = report_paras(report)
    html = f'<p class="feat-hl">{e(headline)}</p>' if headline else ""
    shown, rest = paras[:2], paras[2:]
    html += "".join(f"<p>{e(x)}</p>" for x in shown)
    if rest:
        html += '<details class="feat-more"><summary>Read full write-up</summary>'
        html += "".join(f"<p>{e(x)}</p>" for x in rest)
        html += "</details>"
    return html


def clip_count(player):
    videos = [v for v in (player.get("videos") or []) if (v or {}).get("url")]
    if videos:
        return len(videos)
    highlights = [h for h in (player.get("highlights") or []) if h]
    return len(highlights) or 1


def first_clip(player):
    videos = player.get("videos") or []
    for v in videos:
        url = (v or {}).get("url") or ""
        if url:
            path = url.split("peachstaterecruits.com", 1)[-1]
            return path if path.startswith("/") else "/" + path.lstrip("/")
    slug = player["slug"]
    return f"/videos/{slug}/clip1.mp4"


def mp4_size(path):
    """Read width and height from an MP4 tkhd box. Falls back to 720x720."""
    try:
        data = open(path, "rb").read()
    except OSError:
        return 720, 720
    i = 0
    while True:
        j = data.find(b"tkhd", i)
        if j < 0:
            return 720, 720
        start = j - 4
        if start < 0:
            i = j + 4
            continue
        version = data[j + 4]
        payload = start + 8
        # version 0: width/height at payload+76; version 1: +88, both 16.16 fixed
        off = 88 if version == 1 else 76
        if payload + off + 8 <= len(data):
            w = int.from_bytes(data[payload + off:payload + off + 4], "big") >> 16
            h = int.from_bytes(data[payload + off + 4:payload + off + 8], "big") >> 16
            if w > 0 and h > 0:
                return w, h
        i = j + 4


def poster_path(slug):
    # 640 is the smallest cover that stays sharp at 390 CSS px on a 2x phone.
    webp = os.path.join(ROOT, f"images/players/{slug}-640.webp")
    jpg = os.path.join(ROOT, f"images/players/{slug}-640.jpg")
    if os.path.exists(jpg):
        return f"/images/players/{slug}-640.jpg"
    if os.path.exists(webp):
        return f"/images/players/{slug}-640.webp"
    return f"/images/players/{slug}-480.jpg"


def card(ex, player, first=False):
    slug = player["slug"]
    name = player["name"]
    year = player.get("gradYear")
    school = player.get("school") or ""
    meta = " · ".join(x for x in [f"Class of {year}" if year else "", school] if x)
    clip = first_clip(player)
    vw, vh = mp4_size(os.path.join(ROOT, clip.lstrip("/")))
    poster = poster_path(slug)
    poster_attr = f'poster="{e(poster)}"' if first else f'data-poster="{e(poster)}"'
    n = clip_count(player)
    return f"""<article class="feat-card" id="{e(ex['id'])}">
  <p class="feat-pos">{e(ex['label'])}</p>
  <h2>{e(name)}</h2>
  <p class="feat-meta">{e(meta)}</p>
  <p class="feat-ig-post"><a href="{e(ex['instagram'])}" target="_blank" rel="noopener" data-track="guide_click" data-track-detail="features.ig.{e(slug)}">{IG_ICON}<span>View feature on Instagram</span></a></p>
  <figure class="feat-film">
    <video controls playsinline muted preload="none" {poster_attr} width="{vw}" height="{vh}" data-slug="{e(slug)}" aria-label="{e(name)} preview clip, 1 of {n}">
      <source src="{e(clip)}" type="video/mp4">
    </video>
    <figcaption>Preview clip (1 of {n}). <a href="/player/{e(slug)}/" data-track="guide_click" data-track-detail="features.profile.{e(slug)}">See all {n} clips on the full profile</a></figcaption>
  </figure>
  <div class="feat-write">
    <h3>Write-up</h3>
    {writeup_html(player.get("headline") or "", player.get("report") or "")}
  </div>
  <p class="feat-actions"><a class="btn btn-ink" href="/player/{e(slug)}/" data-track="guide_click" data-track-detail="features.profile.{e(slug)}">See {e(name)}'s full profile</a></p>
</article>"""


HEADER = r'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<base href="/">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>See Real Features | Peach State Recruits</title>
<meta name="description" content="See real completed Peach State Recruits features: highlight video, cover graphic, write-up and player profile for a pitcher, catcher, infielder, shortstop and outfielder.">
<link rel="canonical" href="https://peachstaterecruits.com/features/">
<meta property="og:url" content="https://peachstaterecruits.com/features/">
<meta property="og:type" content="website">
<meta property="og:title" content="See Real Features | Peach State Recruits">
<meta property="og:description" content="See real completed Peach State Recruits features: highlight video, cover graphic, write-up and player profile for a pitcher, catcher, infielder, shortstop and outfielder.">
<meta property="og:image" content="https://peachstaterecruits.com/images/og-features.jpg?v=1">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="See Real Features from Peach State Recruits, with completed player feature covers">
<link rel="icon" type="image/png" sizes="32x32" href="/favicon.png">
<link rel="icon" sizes="any" href="/favicon.ico">
<link rel="apple-touch-icon" href="/images/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png">
<meta name="theme-color" content="#0c162c">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap"><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'"><noscript><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;0,800;1,700;1,800&family=Barlow:wght@400;500;600;700&display=swap" rel="stylesheet"></noscript>
<link rel="stylesheet" href="/styles.css?v=124">
<link rel="stylesheet" href="/recruiting/rec.css?v=65">
<link rel="preload" as="image" href="/images/players/cross-rodriguez-640.jpg" fetchpriority="high">
<link rel="stylesheet" href="/features/features.css?v=5">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="See Real Features | Peach State Recruits">
<meta name="twitter:description" content="See real completed Peach State Recruits features: highlight video, cover graphic, write-up and player profile for a pitcher, catcher, infielder, shortstop and outfielder.">
<meta name="twitter:image" content="https://peachstaterecruits.com/images/og-features.jpg?v=1">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"Home","item":"https://peachstaterecruits.com/"},{"@type":"ListItem","position":2,"name":"See Real Features","item":"https://peachstaterecruits.com/features/"}]}</script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="nav">
  <div class="sn-bar">
    <a class="sn-logo" href="/" id="logo" aria-label="Peach State Recruits home" data-track="nav_click" data-track-detail="bar.logo"><img class="logo-mark" src="/images/logo-88.webp" alt="" width="44" height="44" decoding="async"><span>Peach State<br>Recruits</span></a>
    <nav class="sn-links" aria-label="Main">
      <a class="sn-link" href="/players.html" data-track="nav_click" data-track-detail="bar.players">Players</a>
      <a class="sn-link" href="/#packages" data-track="nav_click" data-track-detail="bar.packages">Packages</a>
      <details class="sn-tools"><summary class="sn-link">Free tools<svg class="sn-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></summary><div class="sn-drop"><ul><li><a href="/recruiting-roadmap.html" data-track="nav_click" data-track-detail="tools.start"><b>Start here</b><span>Getting recruited, step by step</span></a></li><li><a href="/find-my-level.html" data-track="nav_click" data-track-detail="tools.fml"><b>Find My Level</b><span>D1 to JUCO, from your numbers</span></a></li><li><a href="/colleges.html" data-track="nav_click" data-track-detail="tools.colleges"><b>College Finder</b><span>1,600+ programs by state and level</span></a></li><li><a href="/camps.html" data-track="nav_click" data-track-detail="tools.camps"><b>Camp Finder</b><span>Upcoming college camps</span></a></li><li><a href="/email-coach.html" data-track="nav_click" data-track-detail="tools.email"><b>Email Coach</b><span>A short first email to a coach</span></a></li><li><a href="/my-recruiting.html" data-track="nav_click" data-track-detail="tools.myrec"><b>My Recruiting</b><span>Your list, your emails, your plan</span></a></li></ul></div></details>
    </nav>
    <div class="sn-right">
      <a class="sn-login nav-login" href="/account.html" rel="nofollow" data-track="nav_click" data-track-detail="bar.login">Log in</a>
      <a class="sn-cta" href="/#packages" data-track="nav_click" data-track-detail="bar.get_featured">Get featured</a>
      <button class="sn-menu-btn" id="menuBtn" type="button" aria-expanded="false" aria-controls="mobileMenu" aria-label="Menu"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path class="sn-b1" d="M3 6h14"/><path class="sn-b2" d="M3 10h14"/><path class="sn-b3" d="M3 14h14"/></svg></button>
    </div>
  </div>
  <nav class="sn-menu" id="mobileMenu" aria-label="Mobile">
    <ul class="sn-menu-main"><li><a href="/players.html" data-track="nav_click" data-track-detail="menu.players">Players</a></li><li><a href="/#packages" data-track="nav_click" data-track-detail="menu.packages">Packages</a></li></ul>
    <p class="sn-menu-label">Free tools</p>
    <ul class="sn-menu-tools"><li><a href="/recruiting-roadmap.html" data-track="nav_click" data-track-detail="menu.start">Start here</a></li><li><a href="/find-my-level.html" data-track="nav_click" data-track-detail="menu.fml">Find My Level</a></li><li><a href="/colleges.html" data-track="nav_click" data-track-detail="menu.colleges">College Finder</a></li><li><a href="/camps.html" data-track="nav_click" data-track-detail="menu.camps">Camp Finder</a></li><li><a href="/email-coach.html" data-track="nav_click" data-track-detail="menu.email">Email Coach</a></li><li><a href="/my-recruiting.html" data-track="nav_click" data-track-detail="menu.myrec">My Recruiting</a></li></ul>
    <ul class="sn-menu-tools sn-menu-more"><li><a href="/faq/" data-track="nav_click" data-track-detail="menu.faq">FAQ</a></li><li><a href="/about.html" data-track="nav_click" data-track-detail="menu.about">About</a></li><li class="sn-menu-wide"><a href="/refer/" data-track="nav_click" data-track-detail="menu.refer">Refer a friend, earn $5</a></li></ul>
    <div class="sn-menu-foot"><a class="sn-cta sn-cta--block" href="/#packages" data-track="nav_click" data-track-detail="menu.get_featured">Get featured <span>from $25</span></a><a class="sn-menu-login mm-login" href="/account.html" rel="nofollow" data-track="nav_click" data-track-detail="menu.login">Log in</a></div>
  </nav>
</header>
'''

FOOTER = r'''<footer>
  <div class="wrap">
    <div>
      <div class="logo" id="footLogo"><img class="logo-mark" src="/images/logo-88.webp" alt="" width="44" height="44" loading="lazy" decoding="async"><span class="logo-text"><b>Peach State</b> Recruits</span></div>
      <p>Player features, highlight videos and free recruiting tools.</p>
    </div>
    <div>
      <h2 class=ft-h>Recruiting tools</h2>
      <a href="/recruiting-roadmap.html">Start Here</a>
      <a href="/find-my-level.html">Find My Level</a>
      <a href="/colleges.html">College Finder</a>
      <a href="/camps.html">Camp Finder</a>
      <a href="/email-coach.html">Email Coach</a>
      <a href="/my-recruiting.html">My Recruiting</a>
    </div>
    <div>
      <h2 class=ft-h>Explore</h2>
      <a href="/#examples">Examples</a>
      <a href="/#packages">Packages</a>
      <a href="/baseball-player-features.html">Player features</a>
      <a href="/players.html">All players</a>
      <a href="/faq/">FAQ</a>
      <a href="/about.html">About us</a>
      <a href="/faq/">How a feature works</a>
      <a href="/account.html" rel="nofollow">Log in or create a free account</a>
    </div>
    <div>
      <h2 class=ft-h>Guides</h2>
      <a href="/baseball-recruiting-email-templates.html">Recruiting email templates</a>
      <a href="/college-baseball-recruiting-standards.html">Recruiting standards by position</a>
      <a href="/college-baseball-pitching-velocity.html">Pitching velocity by level</a>
      <a href="/baseball-recruiting-video.html">Recruiting video guide</a>
      <a href="/middle-school-baseball-recruiting.html">Middle school recruiting</a>
    </div>
    <div class="legal">
      <span id="copy"></span>
      <span><a href="/privacy.html">Privacy Policy</a> &middot; <a href="/terms.html">Terms</a></span>
      <span>We create player content and recruiting tools. We are not a recruiting agency and do not guarantee college interest, offers or scholarships. School and camp details can change. Always confirm on the official page.</span>
    </div>
  </div>
</footer>
<script src="/config.js?v=56"></script>
<script src="/shared.js?v=83"></script>
<script>document.getElementById("copy").textContent = "\u00a9 " + new Date().getFullYear() + " Peach State Recruits"; try { window.PSR.logoMark(window.PSR_CONFIG || {}); window.PSR.initNav(); window.PSR.applyCheckoutCopy(window.PSR_CONFIG || {}); } catch (e) {}</script>
<script>
(function () {
  var vids = document.querySelectorAll("video[data-poster]");
  function show(v) { if (!v.poster) v.poster = v.getAttribute("data-poster") || ""; }
  if (!("IntersectionObserver" in window)) { vids.forEach(show); return; }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { show(en.target); io.unobserve(en.target); } });
  }, { rootMargin: "240px 0px" });
  vids.forEach(function (v) { io.observe(v); });
})();
(function () {
  document.querySelectorAll(".feat-film video[data-slug]").forEach(function (v) {
    v.addEventListener("play", function () {
      try { window.PSR.track("guide_click", "features.play." + v.getAttribute("data-slug")); } catch (e) {}
    }, { once: true });
  });
})();
</script>
</body>
</html>
'''


def main():
    players = {p["slug"]: p for p in json.load(open(os.path.join(ROOT, "players.json"), encoding="utf-8"))}
    missing = [ex["slug"] for ex in EXAMPLES if ex["slug"] not in players]
    if missing:
        raise SystemExit("missing players: " + ", ".join(missing))
    jumps = "".join(
        f'<li><a href="/features/#{e(ex["id"])}" data-track="guide_click" data-track-detail="features.chip.{e(ex["id"])}">{e(ex["label"])}</a></li>'
        for ex in EXAMPLES
    )
    cards = "\n".join(card(ex, players[ex["slug"]], first=(i == 0)) for i, ex in enumerate(EXAMPLES))
    main_html = f'''<main id="main" class="rc-page feat-page">
<section class="rc-intro">
  <div class="rc-wrap">
    <nav class="pf-crumbs lp-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span>See Real Features</span></nav>
    <h1>See Real Features</h1>
    <p>Real completed features from players we already posted.</p>
    <div class="feat-price">
      <p>Features start at $25: Instagram collab post, highlight video, cover graphic, write-up and player profile.</p>
      <a class="btn btn-peach btn-sm" href="/#packages" data-track="guide_click" data-track-detail="features.get_featured">Get featured</a>
    </div>
    <ul class="feat-jumps" aria-label="Jump to a position">{jumps}</ul>
  </div>
</section>
<div class="rc-wrap rc-body">
  <div class="feat-list">
{cards}
  </div>
  <section class="feat-cta" aria-labelledby="ctaT">
    <h2 id="ctaT">Get your own feature</h2>
    <p>A Basic feature is $25 once and includes an Instagram collab post on @peachstaterecruits, highlight video, cover graphic, write-up and player profile.</p>
    <a class="btn btn-peach" href="/#packages" data-track="guide_click" data-track-detail="features.get_own">Get your own feature</a>
    <div><a class="feat-ig" href="https://www.instagram.com/peachstaterecruits/" target="_blank" rel="noopener">Instagram @peachstaterecruits</a></div>
  </section>
</div>
</main>
'''
    out = os.path.join(ROOT, "features", "index.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(HEADER + main_html + FOOTER)
    print("wrote", os.path.relpath(out, ROOT))


if __name__ == "__main__":
    main()
