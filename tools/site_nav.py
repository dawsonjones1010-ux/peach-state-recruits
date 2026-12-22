#!/usr/bin/env python3
"""Single source for the site header (Dec 22): the same nav on every public page.

  Desktop: logo, Players, Packages, Free tools (a dropdown), Log in, Get featured.
  Phone:   logo on the left, the orange Get featured button and the menu button on the right.
           The menu holds Players, Packages, the free tools (Start here first), FAQ, About,
           Refer a friend, Get featured and Log in.

The dropdown is a <details> element, so it opens by tap, click and keyboard with no script;
shared.js adds closing on an outside tap, on Escape and when the other menu opens.
Every link is tagged nav_click "<place>.<item>" (place: bar, tools, menu); shared.js logs opening the
dropdown (bar.tools) and the phone menu (menu.open), not closing them. On the homepage the two
Get featured buttons keep their earlier tags, home_route feature_nav and feature_menu.

The logo keeps id="logo" and img.logo-mark: 97 pages' scripts call getElementById("logo") and PSR.logoMark().
Pages keep the exact opening tag <header class="nav">: tools/build_list_pages.py and tools/build_faq.py copy
the header from players.html and baseball-player-features.html, and tools/build_stubs.py copies player.html,
so those builders pick this header up on their own. tools/build_rec_pages.py calls site_header().

Run  python3 tools/site_nav.py  to rewrite the header on every page that carries the full nav.
Focused pages keep their logo-only header (upload, order, ad landing pages, account, admin, coach quote).
Styles: the "site-nav" block, identical in styles.css and home.css (tests/site-nav.test.js checks it).
"""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

TOOLS = [
    ("/recruiting-roadmap.html", "Start here", "Getting recruited, step by step", "start"),
    ("/find-my-level.html", "Find My Level", "D1 to JUCO, from your numbers", "fml"),
    ("/colleges.html", "College Finder", "1,600+ programs by state and level", "colleges"),
    ("/camps.html", "Camp Finder", "Upcoming college camps", "camps"),
    ("/email-coach.html", "Email Coach", "A short first email to a coach", "email"),
    ("/my-recruiting.html", "My Recruiting", "Your list, your emails, your plan", "myrec"),
]
TOOL_PATHS = {h.lstrip("/") for h, *_ in TOOLS}

CHEV = '<svg class="sn-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>'
BARS = ('<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true">'
        '<path class="sn-b1" d="M3 6h14"/><path class="sn-b2" d="M3 10h14"/><path class="sn-b3" d="M3 14h14"/></svg>')


def site_header(current="", home=False, indent=""):
    """The <header class="nav"> block. current: the page path ("players.html", "colleges.html") for aria-current.
    home=True on the homepage: Packages is an in-page link and Get featured keeps its home_route tags."""
    cur = current.lstrip("/")
    pk = "#packages" if home else "/#packages"
    here = lambda path: ' aria-current="page"' if cur == path else ""
    tag = lambda d: f' data-track="nav_click" data-track-detail="{d}"'
    feat_bar = ' data-track="home_route" data-track-detail="feature_nav"' if home else tag("bar.get_featured")
    feat_menu = ' data-track="home_route" data-track-detail="feature_menu"' if home else tag("menu.get_featured")
    on_tool = cur in TOOL_PATHS
    tools = "".join(
        f'<li><a href="{h}"{here(h.lstrip("/"))}{tag("tools." + k)}><b>{t}</b><span>{d}</span></a></li>' for h, t, d, k in TOOLS)
    mtools = "".join(f'<li><a href="{h}"{here(h.lstrip("/"))}{tag("menu." + k)}>{t}</a></li>' for h, t, d, k in TOOLS)
    i1, i2, i3 = indent + "  ", indent + "    ", indent + "      "
    return "\n".join([
        f'{indent}<header class="nav">',
        f'{i1}<div class="sn-bar">',
        f'{i2}<a class="sn-logo" href="/" id="logo" aria-label="Peach State Recruits home"{tag("bar.logo")}><img class="logo-mark" src="/images/logo-88.webp" alt="" width="44" height="44" decoding="async"><span>Peach State<br>Recruits</span></a>',
        f'{i2}<nav class="sn-links" aria-label="Main">',
        f'{i3}<a class="sn-link" href="/players.html"{here("players.html")}{tag("bar.players")}>Players</a>',
        f'{i3}<a class="sn-link" href="{pk}"{tag("bar.packages")}>Packages</a>',
        f'{i3}<details class="sn-tools"{" data-current" if on_tool else ""}><summary class="sn-link">Free tools{CHEV}</summary>'
        f'<div class="sn-drop"><ul>{tools}</ul></div></details>',
        f'{i2}</nav>',
        f'{i2}<div class="sn-right">',
        f'{i3}<a class="sn-login nav-login" href="/account.html" rel="nofollow"{tag("bar.login")}>Log in</a>',
        f'{i3}<a class="sn-cta" href="{pk}"{feat_bar}>Get featured</a>',
        f'{i3}<button class="sn-menu-btn" id="menuBtn" type="button" aria-expanded="false" aria-controls="mobileMenu" aria-label="Menu">{BARS}</button>',
        f'{i2}</div>',
        f'{i1}</div>',
        f'{i1}<nav class="sn-menu" id="mobileMenu" aria-label="Mobile">',
        f'{i2}<ul class="sn-menu-main"><li><a href="/players.html"{here("players.html")}{tag("menu.players")}>Players</a></li>'
        f'<li><a href="{pk}"{tag("menu.packages")}>Packages</a></li></ul>',
        f'{i2}<p class="sn-menu-label">Free tools</p>',
        f'{i2}<ul class="sn-menu-tools">{mtools}</ul>',
        f'{i2}<ul class="sn-menu-tools sn-menu-more"><li><a href="/faq/"{here("faq/")}{tag("menu.faq")}>FAQ</a></li>'
        f'<li><a href="/about.html"{here("about.html")}{tag("menu.about")}>About</a></li>'
        f'<li class="sn-menu-wide"><a href="/refer/"{here("refer/")}{tag("menu.refer")}>Refer a friend, earn $5</a></li></ul>',
        f'{i2}<div class="sn-menu-foot"><a class="sn-cta sn-cta--block" href="{pk}"{feat_menu}>Get featured <span>from $25</span></a>'
        f'<a class="sn-menu-login mm-login" href="/account.html" rel="nofollow"{tag("menu.login")}>Log in</a></div>',
        f'{i1}</nav>',
        f'{indent}</header>'])


BLOCK = re.compile(r'[ \t]*<header class="nav">.*?</header>', re.S)
FULL = re.compile(r'class="(nav-links|sn-links)"')


def page_path(path):
    rel = os.path.relpath(path, ROOT).replace(os.sep, "/")
    return rel[:-len("index.html")] if rel.endswith("/index.html") else rel


def apply(path):
    s = open(path, encoding="utf-8").read()
    m = BLOCK.search(s)
    if not m or not FULL.search(m.group(0)):
        return False  # no header, or a focused logo-only header
    rel = page_path(path)
    home = rel == "index.html"
    # Player profiles share player.html's header: no aria-current there.
    current = "" if rel.startswith("player/") or rel == "player.html" else rel
    indent = re.match(r"[ \t]*", m.group(0)).group(0)
    s2 = s[:m.start()] + site_header(current=current, home=home, indent=indent) + s[m.end():]
    if s2 != s:
        open(path, "w", encoding="utf-8").write(s2)
    return s2 != s


if __name__ == "__main__":
    n = 0
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in ("node_modules", ".git", "tools", "tests")]
        for f in files:
            if f.endswith(".html") and apply(os.path.join(d, f)):
                n += 1
    print(f"updated {n} pages")
