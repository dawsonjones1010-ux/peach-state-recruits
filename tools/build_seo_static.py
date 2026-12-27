#!/usr/bin/env python3
"""Bake crawler-readable HTML into the static pages, so search engines see real links and content
without running JavaScript. The page scripts still replace or enhance these blocks on load.

Writes (between <!--seo:NAME--> ... <!--/seo:NAME--> markers):
  players.html  every published player as a plain <a href="player/<slug>/"> card   (seo:players)
  index.html    3 featured examples in "See the finished work"                      (seo:examples)
  camps.html    upcoming camps from the live camps table                            (seo:camps)
  colleges.html level counts + every program by state, linked to its athletics site (seo:colleges)
  sitemap.xml   core pages + the players/ list pages + every player, each with <lastmod>
  players/      class and position list pages (tools/build_list_pages.py, called from build())
  rosters/      one page per school roster breakdown + a hub (tools/build_rosters.py, called from build())

Run on its own (python3 tools/build_seo_static.py) or via tools/build_stubs.py, which calls build().
Data comes from Supabase with the public anon key (published / non-hidden rows only). If a source
can't be reached, that block is left exactly as it was, so a failed fetch never empties a page.
"""
import datetime as dt, html, json, os, re, subprocess, sys, urllib.request
from zoneinfo import ZoneInfo

ROOT = os.path.abspath(os.environ.get("PSR_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SITE = "https://peachstaterecruits.com"
ET = ZoneInfo("America/New_York")
CORE = ["", "players.html", "find-my-level.html", "recruiting-roadmap.html", "colleges.html", "camps.html",
        "email-coach.html", "baseball-player-features.html", "faq/", "about.html", "features/",
        "how-to-get-my-son-seen-by-college-baseball-coaches.html", "college-baseball-pitching-velocity.html",
        "baseball-recruiting-video.html", "baseball-recruiting-email-templates.html", "college-baseball-recruiting-standards.html",
        "middle-school-baseball-recruiting.html"]
CORE_FILE = {"": "index.html", "faq/": "faq/index.html", "features/": "features/index.html"}

e = lambda t: html.escape(str(t if t is not None else ""), quote=True)


def cfg(key):
    m = re.search(key + r':\s*"([^"]*)"', open(os.path.join(ROOT, "config.js"), encoding="utf-8").read())
    return m.group(1) if m else ""


# Homepage featured-examples slugs, kept in config.js so the nightly bake matches the live page.
DEFAULT_HOMEPAGE_EXAMPLES = ["chase-doyle", "cj-castillo", "andrew-campon"]


def homepage_example_slugs():
    raw = open(os.path.join(ROOT, "config.js"), encoding="utf-8").read()
    m = re.search(r"homepageExamples\s*:\s*\[(.*?)\]", raw, re.S)
    if not m:
        return list(DEFAULT_HOMEPAGE_EXAMPLES)
    slugs = [x.lower() for x in re.findall(r'["\']([\w-]+)["\']', m.group(1))]
    return slugs or list(DEFAULT_HOMEPAGE_EXAMPLES)



def rest(path, page=1000):
    """GET a PostgREST path with the anon key, following pages past the 1,000-row cap."""
    url, key = cfg("supabaseUrl"), cfg("supabaseAnonKey")
    if not (url and key):
        raise RuntimeError("no Supabase config")
    out, start = [], 0
    while True:
        req = urllib.request.Request(f"{url}/rest/v1/{path}", headers={
            "apikey": key, "Authorization": f"Bearer {key}", "Range-Unit": "items", "Range": f"{start}-{start + page - 1}"})
        rows = json.load(urllib.request.urlopen(req, timeout=30))
        out += rows
        if len(rows) < page:
            return out
        start += page


def replace_block(text, name, inner):
    a, b = f"<!--seo:{name}-->", f"<!--/seo:{name}-->"
    i, j = text.find(a), text.find(b)
    if i < 0 or j < 0:
        raise RuntimeError(f"marker missing: {a}")
    return text[:i + len(a)] + inner + text[j:]


def write_block(fname, name, inner):
    p = os.path.join(ROOT, fname)
    t = open(p, encoding="utf-8").read()
    n = replace_block(t, name, inner)
    if n != t:
        open(p, "w", encoding="utf-8").write(n)
        return True
    return False


# ---------------------------------------------------------------- dates
def et_date(iso):
    """'2026-11-29T21:16:55+00:00' -> '2026-11-29' in Eastern time ('' if missing)."""
    if not iso:
        return ""
    try:
        d = dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
        if d.tzinfo is None:
            return d.date().isoformat()
        return d.astimezone(ET).date().isoformat()
    except ValueError:
        return str(iso)[:10]


def et_datetime(iso):
    """Full ISO datetime with the Eastern offset, e.g. 2026-11-28T20:54:17-05:00."""
    if not iso:
        return ""
    try:
        d = dt.datetime.fromisoformat(str(iso).replace("Z", "+00:00"))
    except ValueError:
        return ""
    if d.tzinfo is None:
        d = d.replace(tzinfo=ET)
    return d.astimezone(ET).replace(microsecond=0).isoformat()


def file_lastmod(fname):
    """Date this file last changed in any way: today if it has uncommitted edits, else its last commit (ET)."""
    try:
        dirty = subprocess.run(["git", "status", "--porcelain", "--", fname], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        if dirty:
            return dt.datetime.now(ET).date().isoformat()
        ts = subprocess.run(["git", "log", "-1", "--format=%cI", "--", fname], cwd=ROOT, capture_output=True, text=True).stdout.strip()
        return et_date(ts) if ts else ""
    except Exception:
        return ""


# ---------------------------------------------------------------- content lastmod (Dec 23)
# A sitewide change (a stylesheet version bump, the header or the footer) touches every page but changes none
# of their content, so the commit date alone gave every page the same <lastmod>. The sitemap now uses the
# date a page's content last changed: its <title>, description and <main>, with ?v= version numbers ignored.
# tools/page-dates.json remembers {page: {key, date}}; a new key is dated from git history (the commit
# that first had that content), or today if the change isn't committed yet.
PAGE_DATES = os.path.join(ROOT, "tools", "page-dates.json")
_dates = None


def content_key(text):
    """Hash of what a reader or a search engine sees as the page's content."""
    import hashlib
    parts = [m.group(1) if m else "" for m in (
        re.search(r"<title>(.*?)</title>", text, re.S),
        re.search(r'<meta name="description" content="([^"]*)"', text),
        re.search(r"(<main\b.*?</main>)", text, re.S))]
    if not parts[2]:  # no <main>: the body without its header and footer
        body = re.search(r"<body\b.*?</body>", text, re.S)
        b = body.group(0) if body else text
        parts[2] = re.sub(r"<header\b.*?</header>|<footer\b.*?</footer>", "", b, flags=re.S)
    norm = re.sub(r"\?v=\d+", "", "\n".join(parts))
    norm = re.sub(r'href="(?:\.\./)*/?index\.html(#[^"]*)?"', r'href="/\1"', norm)  # "index.html" and "/" are the same home link
    norm = re.sub(r"\s+", " ", norm).strip()
    return hashlib.sha1(norm.encode("utf-8")).hexdigest()[:16]


def _git(*args, text_out=True):
    r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True)
    return r.stdout.decode("utf-8", "replace") if text_out else r.stdout


def history_date(fname, key):
    """ET date of the oldest commit in the newest unbroken run of commits whose version of fname has this key."""
    log = [ln.split(" ", 1) for ln in _git("log", "--format=%H %cI", "--", fname).split("\n") if ln.strip()]
    found = ""
    for sha, when in log:
        blob = _git("show", f"{sha}:{fname}")
        if not blob or content_key(blob) != key:
            break
        found = et_date(when)
    return found


def page_lastmod(fname):
    """Date fname's content last changed (see above). Falls back to file_lastmod when there is no git history."""
    global _dates
    path = os.path.join(ROOT, fname)
    if not os.path.exists(path):
        return ""
    if _dates is None:
        try:
            _dates = json.load(open(PAGE_DATES, encoding="utf-8"))
        except (OSError, ValueError):
            _dates = {}
    key = content_key(open(path, encoding="utf-8").read())
    known = _dates.get(fname)
    if known and known.get("key") == key and known.get("date"):
        return known["date"]
    committed = _git("show", f"HEAD:{fname}")
    if committed and content_key(committed) == key:
        date = history_date(fname, key) or file_lastmod(fname)
    else:  # new or changed content that isn't committed yet
        date = dt.datetime.now(ET).date().isoformat()
    _dates[fname] = {"key": key, "date": date}
    return date


def save_page_dates():
    if _dates is not None:
        with open(PAGE_DATES, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(_dates.items())), f, indent=0, sort_keys=True)
            f.write("\n")


# ---------------------------------------------------------------- players
def local_cover(cover):
    m = re.search(r"(images/(?:players/)?[\w-]+\.jpg)", cover or "")
    return m.group(1) if m and os.path.exists(os.path.join(ROOT, m.group(1))) else ""


def picture(p, eager=False, sizes="(max-width: 700px) 80vw, (max-width: 1100px) 45vw, 380px"):
    lc = local_cover(p.get("cover") or p.get("coverImage"))
    name = p.get("name") or "Player"
    ph = f'<span class="photo-frame-ph" aria-hidden="true">{e("".join(w[0] for w in name.split()[:2]).upper())}</span>'
    if not lc:
        return f'<div class="photo-frame">{ph}</div>'
    stem = lc[:-4]
    have = lambda s: os.path.exists(os.path.join(ROOT, s))
    load = 'fetchpriority="high"' if eager else 'loading="lazy"'
    if have(stem + "-480.webp") and have(stem + "-640.webp") and have(stem + "-480.jpg"):
        j640 = f", {stem}-640.jpg 640w" if have(stem + "-640.jpg") else ""
        return (f'<div class="photo-frame"><picture><source type="image/webp" srcset="{stem}-480.webp 480w, {stem}-640.webp 640w" sizes="{sizes}">'
                f'<img class="photo-frame-img" src="{stem}-480.jpg" srcset="{stem}-480.jpg 480w{j640}" sizes="{sizes}" alt="{e(name)} feature cover" decoding="async" {load}></picture>{ph}</div>')
    return f'<div class="photo-frame"><img class="photo-frame-img" src="{lc}" alt="{e(name)} feature cover" decoding="async" {load}>{ph}</div>'


def meta_line(p):
    return " · ".join(x for x in [p.get("position"), f"Class of {p['gradYear']}" if p.get("gradYear") else ""] if x)


def player_card(p, i):
    ms = [m for m in (p.get("measurables") or []) if isinstance(m, dict) and not re.search("position", str(m.get("label")), re.I)][:2]
    stats = "".join(f'<span><b>{e(m.get("value"))}</b><small>{e(m.get("label"))}</small></span>' for m in ms)
    cls = f'<span class="pc-class">{e(p["gradYear"])}</span>' if p.get("gradYear") else ""
    return (f'\n<a class="pc" href="player/{e(p["slug"])}/"><div class="pc-media">{picture(p, eager=i < 4)}{cls}</div>'
            f'<div class="pc-body"><span class="pc-meta">{e(meta_line(p))}</span><h3>{e(p["name"])}</h3>'
            f'<p class="pc-sub">{e(p.get("school") or p.get("team") or p.get("location") or "")}</p>'
            f'<div class="pc-foot"><div class="pc-stats">{stats}</div><span class="pc-go" aria-hidden="true">&rarr;</span></div></div></a>')


IG = re.compile(r"instagram\.com/(?:[\w.]+/)?(p|reel|tv)/([\w-]+)")


def example_card(p, i):
    link = p.get("postUrl") or ""
    when = ""
    if p.get("featureDate"):
        try:
            when = "Posted " + dt.date.fromisoformat(str(p["featureDate"])[:10]).strftime("%b %-d, %Y")
        except ValueError:
            pass
    return (f'\n<article class="ex"><div class="ex-media">{picture(p, eager=i == 0)}</div><div class="ex-body">'
            f'<span class="fc-meta">{e(meta_line(p))}</span><h3>{e(p["name"])}</h3><p class="fc-sub">{e(p.get("school") or p.get("team") or "")}</p>'
            + (f'<p class="ex-result">{e(when)}</p>' if when else "")
            + f'<div class="fc-links"><a class="fc-ig" href="{e(link)}" target="_blank" rel="noopener"><span>Open on Instagram</span></a>'
            f'<a class="fc-go" href="player/{e(p["slug"])}/">Profile &rarr;</a></div></div></article>')


def build_players(players):
    pl = [p for p in players if re.fullmatch(r"[\w-]+", p.get("slug") or "") and p.get("name")]
    cards = "".join(player_card(p, i) for i, p in enumerate(pl)) + "\n"
    write_block("players.html", "players", cards)
    write_block("players.html", "count", f"{len(pl)} players")
    import build_jsonld
    build_jsonld.players(pl, ROOT)
    by = {p["slug"]: p for p in pl}
    ex = [by[s] for s in homepage_example_slugs() if s in by and IG.search(by[s].get("postUrl") or "")]
    if len(ex) < 3:
        seen = {p["slug"] for p in ex}
        with_post = [p for p in pl if IG.search(p.get("postUrl") or "") and p["slug"] not in seen]
        ranked = sorted([p for p in with_post if p.get("featuredRank")], key=lambda p: p["featuredRank"])
        extras = ranked + [p for p in with_post if not p.get("featuredRank")]
        ex = (ex + extras)[:3]
    if len(ex) < 3:
        ex += [p for p in pl if p not in ex][:3 - len(ex)]
    home = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    if "<!--seo:examples-->" in home:  # older homepage layout only
        write_block("index.html", "examples", "".join(example_card(p, i) for i, p in enumerate(ex)) + "\n")
    # Current homepage: "All N profiles" counts.
    n = re.sub(r"(<span data-player-count>)\d+(</span>)", lambda m: f"{m.group(1)}{len(pl)}{m.group(2)}", home)
    if n != home and "<!--seo:examples-->" not in home:
        open(os.path.join(ROOT, "index.html"), "w", encoding="utf-8").write(n)
    return len(pl)


# ---------------------------------------------------------------- sitemap
def build_sitemap(players, lists=()):
    rows = []
    for path in CORE:
        lm = page_lastmod(CORE_FILE.get(path, path))
        rows.append(f"  <url><loc>{SITE}/{path}</loc>{f'<lastmod>{lm}</lastmod>' if lm else ''}</url>")
    for path, lm in lists:  # players/ list pages (tools/build_list_pages.py)
        lm = max(lm or "", page_lastmod(path + "index.html"))
        rows.append(f"  <url><loc>{SITE}/{path}</loc>{f'<lastmod>{lm}</lastmod>' if lm else ''}</url>")
    for p in sorted(players, key=lambda p: p["slug"]):
        # Later of: the player's database update, and the last change to the built page itself
        lm = max(et_date(p.get("updated")), page_lastmod(f"player/{p['slug']}/index.html"))
        rows.append(f"  <url><loc>{SITE}/player/{p['slug']}/</loc>{f'<lastmod>{lm}</lastmod>' if lm else ''}</url>")
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(rows) + "\n</urlset>\n"
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write(xml)
    save_page_dates()
    try:  # the guides' Article JSON-LD carries the same content dates (tools/build_article_ld.py)
        import build_article_ld
        build_article_ld.update()
    except Exception as ex:
        print("article json-ld unchanged:", ex, file=sys.stderr)
    return len(players)


# ---------------------------------------------------------------- camps + colleges
LEVELS = ["NCAA D1", "NCAA D2", "NCAA D3", "NAIA", "JUCO"]


def fmt_day(s):
    try:
        return dt.date.fromisoformat(str(s)[:10]).strftime("%a, %b %-d, %Y")
    except ValueError:
        return str(s or "")


def build_camps(programs_by_id):
    today = dt.datetime.now(ET).date().isoformat()
    camps = rest("camps?select=id,program_id,title,host_name,start_date,end_date,city,state,eligibility_note,registration_url,record_status&order=start_date.asc,id.asc")
    # needs_review camps stay off the public list until the owner confirms them (same rule as the live Camp Finder).
    up = [c for c in camps if c.get("record_status") not in ("hidden", "needs_review") and c.get("start_date") and (c.get("end_date") or c["start_date"]) >= today]
    items = []
    for c in up:
        prog = programs_by_id.get(c.get("program_id")) or {}
        school = prog.get("name") or c.get("host_name") or ""
        when = fmt_day(c["start_date"]) + (f" to {fmt_day(c['end_date'])}" if c.get("end_date") and c["end_date"] != c["start_date"] else "")
        where = ", ".join(x for x in [c.get("city"), c.get("state")] if x)
        bits = " · ".join(x for x in [prog.get("level"), where] if x)
        reg = c.get("registration_url") or ""
        items.append(f'\n<li data-end="{e(c.get("end_date") or c["start_date"])}" data-start="{e(c["start_date"])}"><b>{e(school)}</b>: {e(c.get("title") or "Camp")}<br><span>{e(when)}{" · " + e(bits) if bits else ""}</span>'
                     + (f'<br><span>{e(c["eligibility_note"])}</span>' if c.get("eligibility_note") else "")
                     + (f'<br><a href="{e(reg)}" target="_blank" rel="noopener nofollow">Registration page</a>' if reg else "") + "</li>")
    inner = (f'<div class="seo-static" data-built="{today}"><p><b data-camp-count>{len(up)}</b> upcoming college baseball camp{"s" if len(up) != 1 else ""}. Always confirm details on the registration page.</p>'
             f'<ol class="seo-list">{"".join(items)}\n</ol></div>')
    write_block("camps.html", "camps", inner)
    return len(up)


def build_colleges(programs):
    progs = [p for p in programs if p.get("record_status") != "hidden" and p.get("name")]
    count = {lv: sum(1 for p in progs if p.get("level") == lv) for lv in LEVELS}
    by_state = {}
    for p in progs:
        by_state.setdefault(p.get("state") or "Other", []).append(p)
    blocks = []
    for st in sorted(by_state):
        lst = sorted(by_state[st], key=lambda p: (LEVELS.index(p["level"]) if p.get("level") in LEVELS else 9, p["name"]))
        lis = "".join(
            f'<li>{f"""<a href="{e(p["athletics_url"])}" target="_blank" rel="noopener">{e(p["name"])}</a>""" if p.get("athletics_url") else e(p["name"])}'
            f' <small>{e(p.get("level") or "")}{(" · " + e(p["conference"])) if p.get("conference") else ""}</small></li>' for p in lst)
        blocks.append(f'\n<details class="seo-state"><summary>{e(st)} <small>({len(lst)})</small></summary><ul class="seo-cols">{lis}</ul></details>')
    total = len(progs)
    inner = (f'\n<section class="seo-colleges" aria-labelledby="progIndexTitle"><h2 id="progIndexTitle">Every college baseball program by state</h2>'
             f'<p>{total:,} programs in the College Finder: {", ".join(f"{count[lv]:,} {lv}" for lv in LEVELS)}. Each name links to the program\'s official athletics site where we have it.</p>'
             + "".join(blocks) + "\n</section>\n")
    write_block("colleges.html", "colleges", inner)
    write_block("colleges.html", "levelcounts", "".join(f'<li data-level="{e(lv)}"><b>{count[lv]:,}</b> {e(lv)} programs</li>' for lv in LEVELS))
    return total


def build(players, verbose=True):
    n = build_players(players)
    import build_list_pages
    lists = build_list_pages.build(players, verbose=False)
    try:  # teams/ pages (tools/build_teams.py) go in the sitemap with the list pages
        import build_teams
        lists = list(lists) + build_teams.build(players, verbose=False)
    except Exception as ex:
        print("team pages unchanged:", ex, file=sys.stderr)
    try:  # rosters/ pages, one per school roster breakdown (tools/build_rosters.py), also go in the sitemap
        import build_rosters
        lists = list(lists) + build_rosters.build(verbose=False)
    except Exception as ex:
        print("roster pages unchanged:", ex, file=sys.stderr)
    s = build_sitemap(players, lists)
    msg = [f"seo: {n} player links on players.html, {s} players and {len(lists)} list pages in sitemap"]
    try:
        programs = rest("programs?select=id,slug,name,level,state,conference,athletics_url,record_status&order=name.asc,id.asc")
        msg.append(f"{build_colleges(programs)} programs on colleges.html")
        try:  # build_colleges rewrote the program index: put the roster page links back
            import build_rosters
            build_rosters.link_colleges(build_rosters.schools())
        except Exception as ex:
            print("roster links on colleges.html unchanged:", ex, file=sys.stderr)
        msg.append(f"{build_camps({p['id']: p for p in programs})} camps on camps.html")
    except Exception as ex:  # leave the old blocks as they were
        msg.append(f"camps/colleges unchanged ({ex})")
    import build_jsonld  # camp Event data read back from the camps block on the page
    msg.append(f"json-ld: {build_jsonld.camps(ROOT)} camp events")
    if verbose:
        print(", ".join(msg))


if __name__ == "__main__":
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    os.chdir(ROOT)
    import build_stubs
    build(build_stubs.load_players())
