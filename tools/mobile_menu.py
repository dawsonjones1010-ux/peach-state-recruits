#!/usr/bin/env python3
"""Single source for the phone menu (#mobileMenu), so every page has the same links.

Used by tools/build_rec_pages.py when it writes colleges/camps/my-recruiting/admin-recruiting.
For every other page run:  python3 tools/mobile_menu.py
It rewrites the #mobileMenu block in every .html file that has one.
Only the phone menu changes; the desktop nav and footer are left alone.
"""
import os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAIN = [("players.html", "Players"), ("/#packages", "Packages"), ("find-my-level.html", "Find my level"),
        ("/faq/", "FAQ"), ("about.html", "About")]
TOOLS = [("recruiting-roadmap.html", "Start here"), ("colleges.html", "College finder"), ("camps.html", "Camp finder"),
         ("email-coach.html", "Email coach"), ("my-recruiting.html", "My recruiting")]

def mobile_menu(indent="  ", absolute=False):
    """Compact phone menu: five main links, the free tools in two columns, then Get featured and Log in.
    Fits one phone screen without scrolling. absolute=True for pages in subfolders (faq/, preview/)."""
    fix = (lambda h: h if h.startswith("/") else "/" + h) if absolute else (lambda h: h)
    i2 = indent + "  "
    li = lambda links: "".join(f'<li><a href="{fix(h)}">{t}</a></li>' for h, t in links)
    return "\n".join([
        f'{indent}<nav class="mobile-menu mm-compact" id="mobileMenu" aria-label="Mobile">',
        f'{i2}<ul class="mm-main">{li(MAIN)}</ul>',
        f'{i2}<p class="mm-label">Free tools</p>',
        f'{i2}<ul class="mm-tools">{li(TOOLS)}</ul>',
        f'{i2}<div class="mm-foot"><a class="btn btn-peach btn-block" href="/#packages">Get featured <span class="mm-price">from $25</span></a>'
        f'<a class="mm-login" href="{fix("account.html")}" rel="nofollow">Player log in</a></div>',
        f'{indent}</nav>'])

BLOCK = re.compile(r'[ \t]*<nav class="mobile-menu" id="mobileMenu"[^>]*>.*?</nav>', re.S)

def apply(path):
    s = open(path, encoding="utf-8").read()
    if os.path.basename(path) == "index.html" and not BLOCK.search(s):
        return  # current homepage has its own phone menu (#menu)
    assert len(BLOCK.findall(s)) == 1, path
    m = BLOCK.search(s)
    absolute = bool(re.search(r'href="/(players|recruiting-roadmap)\.html"', m.group(0)))
    indent = re.match(r"[ \t]*", m.group(0)).group(0)
    s2 = BLOCK.sub(lambda _: mobile_menu(indent=indent, absolute=absolute), s)
    open(path, "w", encoding="utf-8").write(s2)
    return s2 != s

if __name__ == "__main__":
    # Every page that carries #mobileMenu (the homepage has its own #menu).
    n = 0
    for d, dirs, files in os.walk(ROOT):
        dirs[:] = [x for x in dirs if x not in ("node_modules", ".git")]
        for f in files:
            if f.endswith(".html"):
                path = os.path.join(d, f)
                if 'id="mobileMenu"' in open(path, encoding="utf-8").read() and apply(path):
                    n += 1
    print(f"updated {n} pages")
