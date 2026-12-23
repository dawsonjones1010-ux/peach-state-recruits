#!/usr/bin/env python3
"""Article JSON-LD on the guide pages (Dec 23). Only what the page itself shows:
  headline       the page's H1, as plain text
  datePublished  the date (ET) of the commit that first added the file (today if it isn't committed yet)
  dateModified   the date its content last changed, from tools/page-dates.json (see build_seo_static.page_lastmod)
  author, publisher  Organization "Peach State Recruits", with the logo
Written as <script type="application/ld+json" id="ld-article"> just before </head>, replaced in place on every run.
A WebPage JSON-LD block on the same page that carries a dateModified gets the same date, so the two never disagree.
Run on its own (python3 tools/build_article_ld.py), and it runs after every sitemap build and guide build.
"""
import datetime as dt, html, json, os, re, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_seo_static as S

ROOT = S.ROOT
SITE = "https://peachstaterecruits.com"
PAGES = [
    "college-baseball-pitching-velocity.html",
    "baseball-recruiting-video.html",
    "how-to-get-my-son-seen-by-college-baseball-coaches.html",
    "recruiting-roadmap.html",
    "email-coach.html",
    "baseball-recruiting-email-templates.html",
    "college-baseball-recruiting-standards.html",
    "middle-school-baseball-recruiting.html",
]
ORG = {"@type": "Organization", "name": "Peach State Recruits", "url": SITE + "/"}
PUBLISHER = dict(ORG, logo={"@type": "ImageObject", "url": f"{SITE}/images/logo.png", "width": 482, "height": 482})
TAG_RE = re.compile(r'<script type="application/ld\+json" id="ld-article">.*?</script>\n?', re.S)


def first_published(fname):
    out = subprocess.run(["git", "log", "--diff-filter=A", "--follow", "--format=%cI", "--", fname],
                         cwd=ROOT, capture_output=True, text=True).stdout.split()
    return S.et_date(out[-1]) if out else dt.datetime.now(S.ET).date().isoformat()


def h1_text(page):
    m = re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", m.group(1)))).strip() if m else ""


def article(fname, page):
    canon = re.search(r'<link rel="canonical" href="([^"]+)">', page)
    url = canon.group(1) if canon else f"{SITE}/{fname}"
    pub = first_published(fname)
    mod = max(pub, S.page_lastmod(fname) or pub)
    return {"@context": "https://schema.org", "@type": "Article", "headline": h1_text(page),
            "mainEntityOfPage": {"@type": "WebPage", "@id": url}, "url": url,
            "datePublished": pub, "dateModified": mod, "author": ORG, "publisher": PUBLISHER}


def update(paths=None, verbose=False):
    done = []
    for fname in paths or PAGES:
        path = os.path.join(ROOT, fname)
        if fname not in PAGES or not os.path.exists(path):
            continue
        page = open(path, encoding="utf-8").read()
        ld = article(fname, page)
        assert ld["headline"] and len(ld["headline"]) <= 110, (fname, ld["headline"])
        tag = f'<script type="application/ld+json" id="ld-article">{json.dumps(ld, ensure_ascii=False)}</script>\n'
        new = TAG_RE.sub("", page).replace("</head>", tag + "</head>", 1)

        def sync(m):  # keep a WebPage block's dateModified equal to the Article's
            try:
                d = json.loads(m.group(2))
            except ValueError:
                return m.group(0)
            if isinstance(d, dict) and d.get("@type") == "WebPage" and "dateModified" in d and d["dateModified"] != ld["dateModified"]:
                d["dateModified"] = ld["dateModified"]
                return m.group(1) + json.dumps(d, ensure_ascii=False) + m.group(3)
            return m.group(0)
        new = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', sync, new, flags=re.S)
        if new != page:
            open(path, "w", encoding="utf-8").write(new)
        done.append((fname, ld["datePublished"], ld["dateModified"]))
    S.save_page_dates()
    if verbose:
        for f, p, m in done:
            print(f"article: {f} published {p}, modified {m}")
    return done


if __name__ == "__main__":
    update(sys.argv[1:] or None, verbose=True)
