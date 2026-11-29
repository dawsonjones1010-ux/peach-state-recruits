#!/usr/bin/env python3
"""Build static share pages for every published player.

Writes, for each published player:
  player/<slug>/index.html   a copy of player.html with that player's title, description
                             and Open Graph / Twitter tags baked in (link previews on
                             iMessage, Instagram DMs, X, Facebook, Slack...). It renders the
                             normal profile in the browser, so nothing else changes.
  images/og/<slug>.jpg       a 1200x630 preview card made from the cover (own covers only)
Also writes sitemap.xml.

Run from the repo root after adding or editing players:  python3 tools/build_stubs.py
Players come from Supabase (published only) or players.json if the database is unreachable.
"""
import html, json, os, re, shutil, sys, urllib.request
from io import BytesIO

DEFAULT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.abspath(os.environ.get("PSR_ROOT") or DEFAULT_ROOT)
SITE = "https://peachstaterecruits.com"
FROM_JSON = os.environ.get("PSR_PLAYERS_FROM", "").lower() in {"json", "players.json", "1", "true"}
os.chdir(ROOT)

def cfg(key):
    m = re.search(key + r':\s*"([^"]*)"', open("config.js", encoding="utf-8").read())
    return m.group(1) if m else ""

def from_rows(rows):
    return [{"slug": r["slug"], "name": r["name"], "sport": r.get("sport"), "position": r.get("position"),
             "gradYear": r.get("grad_year"), "school": r.get("school"), "team": r.get("team"),
             "location": r.get("location"), "headline": r.get("headline") or "", "cover": r.get("cover_url") or "",
             "report": r.get("report") or "", "coachReport": r.get("coach_report") or "",
             "height": r.get("height") or "", "weight": r.get("weight") or "",
             "measurables": r.get("measurables") or [], "metrics": [],
             "updated": (r.get("updated_at") or r.get("posted_at") or "")[:10]} for r in rows]

def load_players():
    rows_file = os.environ.get("PSR_ROWS_FILE")  # a saved copy of the players table (same fields as the REST API)
    if rows_file:
        return from_rows(json.load(open(rows_file, encoding="utf-8")))
    url, key = cfg("supabaseUrl"), cfg("supabaseAnonKey")
    if (not FROM_JSON) and url and key:
        try:
            req = urllib.request.Request(f"{url}/rest/v1/players?published=eq.true&select=*&order=posted_at.desc.nullslast",
                                         headers={"apikey": key, "Authorization": f"Bearer {key}"})
            rows = json.load(urllib.request.urlopen(req, timeout=20))
            if rows:
                players = from_rows(rows)
                by_slug = {}
                try:  # public metrics with their verified flag (the same read-only function the profile page uses)
                    mreq = urllib.request.Request(f"{url}/rest/v1/rpc/public_all_metrics", data=b"{}", method="POST",
                                                  headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
                    for m in json.load(urllib.request.urlopen(mreq, timeout=20)) or []:
                        by_slug.setdefault(m["slug"], []).append({"label": m["label"], "value": m["value"], "verified": bool(m.get("verified"))})
                except Exception as e:
                    print("metrics unavailable:", e, file=sys.stderr)
                for pl in players:
                    pl["metrics"] = by_slug.get(pl["slug"], [])
                return players
        except Exception as e:
            print("database unavailable, using players.json:", e, file=sys.stderr)
    out = []
    for p in json.load(open("players.json", encoding="utf-8")):
        if p.get("active") is False or p.get("sample"):
            continue
        out.append({**p, "cover": p.get("coverImage") or "", "updated": "", "report": p.get("report") or "", "coachReport": p.get("coachReport") or ""})
    return out

def clean(t):  # drop emoji for image text
    return re.sub(r"[^\u0000-\u024F\u2018-\u201D ]", "", str(t or "")).strip()

def og_card(p, src_path, dest):
    from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance
    W, H = 1200, 630
    im = Image.open(src_path).convert("RGB")
    bg = im.copy(); bg.thumbnail((W, W))
    s = max(W / bg.width, H / bg.height); bg = bg.resize((int(bg.width * s) + 1, int(bg.height * s) + 1))
    bg = bg.crop(((bg.width - W) // 2, (bg.height - H) // 2, (bg.width - W) // 2 + W, (bg.height - H) // 2 + H))
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(40))).enhance(.38)
    shade = Image.new("RGB", (W, H), (7, 11, 20)); mask = Image.linear_gradient("L").rotate(90).resize((W, H))
    bg = Image.composite(bg, shade, mask.point(lambda v: min(255, int(v * 1.4))))
    ch = H - 80; cw = int(im.width * ch / im.height)
    if cw > 560: cw = 560; ch = int(im.height * cw / im.width)
    cov = im.resize((cw, ch), Image.LANCZOS)
    x0 = W - 60 - cw; y0 = (H - ch) // 2
    bg.paste(cov, (x0, y0))
    d = ImageDraw.Draw(bg)
    d.rectangle([x0 - 1, y0 - 1, x0 + cw, y0 + ch], outline=(255, 255, 255, 40))
    A = lambda n: ImageFont.truetype("tools/fonts/Anton.ttf", n)
    B = lambda n: ImageFont.truetype("tools/fonts/Barlow.ttf", n)
    peach = (255, 138, 76)
    maxw = x0 - 60 - 60
    if os.path.exists("images/logo.png"):
        badge = Image.open("images/logo.png").convert("RGBA").resize((64, 64), Image.LANCZOS)
        bg.paste(badge, (56, 48), badge)
        d.text((134, 80), "PEACH STATE RECRUITS", font=B(26), fill=(255, 255, 255), anchor="lm")
    else:
        d.rounded_rectangle([60, 56, 108, 104], 10, fill=peach)
        d.text((84, 80), "PSR", font=A(19), fill=(7, 11, 20), anchor="mm")
        d.text((124, 80), "PEACH STATE RECRUITS", font=B(26), fill=(255, 255, 255), anchor="lm")
    parts = clean(p["name"]).upper().split()
    lines = [" ".join(parts[:-1]), parts[-1]] if len(parts) > 1 else parts
    y = 170
    for i, ln in enumerate([l for l in lines if l]):
        n = 110
        while A(n).getlength(ln) > maxw and n > 40: n -= 4
        d.text((56, y), ln, font=A(n), fill=peach if i == len(lines) - 1 else (255, 255, 255))
        y += int(n * 1.08)
    meta = " · ".join(str(x) for x in [p.get("position"), p.get("gradYear") and f"CLASS OF {p['gradYear']}"] if x).upper()
    d.text((60, y + 14), meta, font=B(32), fill=(255, 178, 125))
    sub = clean(p.get("school") or p.get("team") or p.get("location"))
    if sub:
        n = 26
        while B(n).getlength(sub) > maxw and n > 16: n -= 1
        d.text((60, y + 58), sub, font=B(n), fill=(255, 255, 255, 190))
    d.rectangle([60, H - 70, 60 + 46, H - 66], fill=peach)
    d.text((60, H - 56), "RECRUITING PROFILE", font=B(22), fill=(255, 255, 255))
    bg.save(dest, quality=84, optimize=True, progressive=True)

def search_description(p):
    """Plain, factual search snippet (no emoji or hype): who, what, where, what's on the page."""
    pos = (p.get("position") or "").replace(" / ", "/")
    cls = f"Class of {p['gradYear']}" if p.get("gradYear") else ""
    who = ", ".join(x for x in [pos, cls] if x)
    where = ", ".join(x for x in [p.get("school") or p.get("team"), p.get("location")] if x)
    d = p["name"] + (f" ({who})" if who else "") + (f" from {where}" if where else "") + "."
    full = d + " Baseball highlights and scouting report."
    if len(full) <= 158:
        return full
    short = p["name"] + (f" ({who})" if who else "") + (f" from {p.get('location')}" if p.get("location") else "") + ". Baseball highlights and scouting report."
    return short if len(short) <= 158 else short[:155].rsplit(" ", 1)[0] + "…"

def person_jsonld(p, url, img):
    """schema.org ProfilePage about the player, so search engines read the profile as a person."""
    person = {"@type": "Person", "name": p["name"], "url": url, "image": img}
    if p.get("school"): person["affiliation"] = {"@type": "EducationalOrganization", "name": p["school"]}
    if p.get("location"): person["homeLocation"] = {"@type": "Place", "name": p["location"]}
    desc = ", ".join(x for x in ["Baseball", p.get("position"), f"Class of {p['gradYear']}" if p.get("gradYear") else ""] if x)
    person["description"] = desc
    data = {"@context": "https://schema.org", "@type": "ProfilePage", "url": url, "mainEntity": person}
    if p.get("updated"): data["dateModified"] = p["updated"]
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"

EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u200d]+")

def static_profile(p, img):
    """The profile as plain HTML inside <main>, so crawlers that don't run JavaScript (Bing, AI search)
    read the player's name, details, write-up and coach summary. The page script replaces it on load."""
    e = lambda t: html.escape(str(t or ""), quote=True)
    cls = f"Class of {p['gradYear']}" if p.get("gradYear") else ""
    facts = [x for x in [p.get("position"), cls, p.get("school"), p.get("team"), p.get("location")] if x]
    size = ", ".join(x for x in [p.get("height"), p.get("weight")] if x)
    paras = [EMOJI.sub("", x).strip() for x in re.split(r"\n\s*\n|\n", p.get("report") or "") if x.strip()]
    if paras and "|" in paras[0]:
        paras = paras[1:]
    coach = [l.strip() for l in (p.get("coachReport") or "").split("\n") if l.strip()]
    def coach_row(l):
        k, _, v = l.partition(":")
        return f"<dt>{e(k)}</dt><dd>{e(v.strip())}</dd>" if v else f"<dd>{e(l)}</dd>"
    hl = EMOJI.sub("", p.get("headline") or "").strip()
    def metric_ok(m):
        return isinstance(m, dict) and str(m.get("label") or "").strip() and str(m.get("value") or "").strip()
    metrics = [m for m in (p.get("metrics") or []) if metric_ok(m)]
    def metric_rows(items):
        return "".join(f'<div><dt>{e(m["label"])}</dt><dd>{e(str(m["value"]).strip())}</dd></div>' for m in items)
    metrics_html = ""
    ver = [m for m in metrics if m.get("verified")]
    unv = [m for m in metrics if not m.get("verified")]
    if ver:
        metrics_html += f'<h2>Verified metrics</h2><dl class="pf-static-metrics">{metric_rows(ver)}</dl>'
    if unv:
        metrics_html += f'<h2>Unverified metrics</h2><p>Self-reported, not yet verified.</p><dl class="pf-static-metrics">{metric_rows(unv)}</dl>'
    return (f'<div class="wrap pf-static"><nav class="pf-crumbs" aria-label="Breadcrumb"><a href="index.html">Home</a> / '
            f'<a href="players.html">Players</a> / <span>{e(p["name"])}</span></nav>'
            + (f'<img src="{e(img)}" alt="{e(p["name"])} feature cover" width="540" height="716" loading="eager">' if img else "")
            + f'<h1>{e(p["name"])}</h1><p class="pf-static-facts">{e(" · ".join(["Baseball"] + facts))}</p>'
            + (f'<p class="pf-static-size">{e(size)}</p>' if size else "")
            + (f'<p class="pf-static-hl">{e(hl)}</p>' if hl else "")
            + metrics_html
            + (f'<h2>Coach summary</h2><dl>{"".join(coach_row(l) for l in coach)}</dl>' if coach else "")
            + (f'<h2>Feature write-up</h2>{"".join(f"<p>{e(x)}</p>" for x in paras)}' if paras else "")
            + '<p><a href="players.html">See all featured players</a> · <a href="index.html#packages">Get featured</a></p></div>')

def breadcrumb_jsonld(p, url):
    data = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Players", "item": SITE + "/players.html"},
        {"@type": "ListItem", "position": 3, "name": p["name"], "item": url}]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"

def local_cover(cover):
    m = re.search(r"(images/players/[\w-]+\.jpg)", cover or "")
    return m.group(1) if m and os.path.exists(m.group(1)) else ""

def ensure_small_covers():
    """Every images/players/<slug>.jpg gets a 640px copy for cards and phones."""
    from PIL import Image
    for f in os.listdir("images/players"):
        if not f.endswith(".jpg") or f.endswith("-640.jpg"):
            continue
        src = os.path.join("images/players", f); dst = src[:-4] + "-640.jpg"
        if os.path.exists(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
            continue
        im = Image.open(src).convert("RGB"); im.thumbnail((640, 640), Image.LANCZOS)
        im.save(dst, quality=80, optimize=True, progressive=True)
        print("made", dst)

def main():
    ensure_small_covers()
    tpl = open("player.html", encoding="utf-8").read()
    players = load_players()
    keep = set()
    updated = {p["slug"]: p.get("updated") for p in players}
    if os.path.isdir("player"):
        shutil.rmtree("player")
    for p in players:
        slug = p["slug"]
        if not re.fullmatch(r"[\w-]+", slug or ""):
            continue
        keep.add(slug)
        cls = f"Class of {p['gradYear']}" if p.get("gradYear") else ""
        bits = [x for x in ["Baseball", p.get("position"), cls] if x]
        title = f"{p['name']} | {' · '.join(bits[1:]) or 'Baseball'} | Peach State Recruits"
        where = p.get("school") or p.get("team") or p.get("location") or ""
        hl = (p.get("headline") or "").strip()
        if hl and hl[-1].isalnum():
            hl += "."
        desc = (hl + " " if hl else f"{p['name']}. ") + ", ".join([b for b in bits + [where] if b]) + \
               ". Highlights, measurables and scouting report."
        lc = local_cover(p.get("cover"))
        if lc:
            og_card(p, lc, f"images/og/{slug}.jpg")
            img = f"{SITE}/images/og/{slug}.jpg"; iw, ih = 1200, 630
        else:
            c = p.get("cover") or ""
            img = c if c.startswith("http") else (f"{SITE}/{c}" if c else f"{SITE}/images/share.jpg"); iw = ih = None
        url = f"{SITE}/player/{slug}/"
        e = lambda t: html.escape(str(t), quote=True)
        meta = f'''<title>{e(title)}</title>
<meta name="description" content="{e(search_description(p))}">
<link rel="canonical" href="{e(url)}">
<meta property="og:title" content="{e(p['name'] + ' | Peach State Recruits')}">
<meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:site_name" content="Peach State Recruits">
<meta property="og:image" content="{e(img)}">
{f'<meta property="og:image:width" content="{iw}"><meta property="og:image:height" content="{ih}">' if iw else ''}
<meta property="og:image:alt" content="{e(p['name'] + ' feature cover')}">
<meta property="og:type" content="profile">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(p['name'] + ' | Peach State Recruits')}">
<meta name="twitter:description" content="{e(desc)}">
<meta name="twitter:image" content="{e(img)}">
{person_jsonld(p, url, img)}
{breadcrumb_jsonld(p, url)}'''
        out = re.sub(r"<title>.*?</title>\s*<meta name=\"description\"[^>]*>", lambda m: "<!--og-->", tpl, count=1, flags=re.S)
        out = re.sub(r'<meta property="og:image"[^>]*>\s*<meta property="og:type"[^>]*>\s*<meta name="twitter:card"[^>]*>\s*<meta name="twitter:image"[^>]*>', "", out, count=1)
        out = out.replace("<!--og-->", meta, 1)
        out = re.sub(r'<meta name="robots" content="noindex[^"]*">(<!--.*?-->)?\n?', "", out, count=1)  # the template is noindex; player pages are not
        # Static base (the page lives at player/<slug>/), so every asset resolves on first fetch
        out = re.sub(r"<script>\(function\(\)\{var m=location\.pathname.*?</script>", '<base href="../../">', out, count=1)
        assert '<base href="../../">' in out, slug
        cover_src = (lc[:-4] + "-640.jpg" if lc and os.path.exists(lc[:-4] + "-640.jpg") else lc) or (p.get("cover") or "")
        assert '<main id="app" tabindex="-1"></main>' in out, slug
        out = out.replace('<main id="app" tabindex="-1"></main>', f'<main id="app" tabindex="-1">{static_profile(p, cover_src)}</main>', 1)
        assert "og:title" in out and out.count('property="og:image"') == 1, slug
        os.makedirs(f"player/{slug}", exist_ok=True)
        open(f"player/{slug}/index.html", "w", encoding="utf-8").write(out)
    for f in os.listdir("images/og"):
        if f.endswith(".jpg") and f[:-4] not in keep:
            os.remove(os.path.join("images/og", f))
    urls = [f"  <url><loc>{SITE}/</loc></url>", f"  <url><loc>{SITE}/players.html</loc></url>", f"  <url><loc>{SITE}/find-my-level.html</loc></url>", f"  <url><loc>{SITE}/recruiting-roadmap.html</loc></url>", f"  <url><loc>{SITE}/colleges.html</loc></url>", f"  <url><loc>{SITE}/camps.html</loc></url>", f"  <url><loc>{SITE}/email-coach.html</loc></url>", f"  <url><loc>{SITE}/baseball-player-features.html</loc></url>"] + [f"  <url><loc>{SITE}/player/{s}/</loc>{f'<lastmod>{updated[s]}</lastmod>' if updated.get(s) else ''}</url>" for s in sorted(keep)]
    open("sitemap.xml", "w").write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(urls) + "\n</urlset>\n")
    print(f"built {len(keep)} player pages:", ", ".join(sorted(keep)))

def _configure_from_argv(argv=None):
    """Optional --root and --from-json; defaults keep the previous behavior."""
    import argparse
    global ROOT, FROM_JSON
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("--root", default=None, help="Site root (default: repo root, or $PSR_ROOT)")
    ap.add_argument("--from-json", action="store_true", help="Build from players.json even if Supabase is configured")
    args = ap.parse_args(argv)
    if args.root:
        ROOT = os.path.abspath(args.root)
        os.chdir(ROOT)
    if args.from_json:
        FROM_JSON = True
    return args

if __name__ == "__main__":
    _configure_from_argv()
    main()
