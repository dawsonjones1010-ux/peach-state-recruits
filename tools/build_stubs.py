#!/usr/bin/env python3
"""Build static share pages for every published player.

Writes, for each published player:
  player/<slug>/index.html   a copy of player.html with that player's title, description
                             and Open Graph / Twitter tags baked in (link previews on
                             iMessage, Instagram DMs, X, Facebook, Slack...). It renders the
                             normal profile in the browser, so nothing else changes.
  images/og/<slug>.jpg       a 1200x630 preview card made from the cover (own covers only)
Then tools/build_seo_static.py bakes the player links into players.html and the homepage,
refreshes the camp and college lists, and writes sitemap.xml (every player, with lastmod).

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
    rows = [r for r in rows if not r.get("sport") or re.search("baseball", r.get("sport") or "", re.I)]  # baseball only, like the site
    return [{"slug": r["slug"], "name": r["name"], "sport": r.get("sport"), "position": r.get("position"),
             "gradYear": r.get("grad_year"), "school": r.get("school"), "team": r.get("team"),
             "location": r.get("location"), "headline": r.get("headline") or "", "cover": r.get("cover_url") or "",
             "report": r.get("report") or "", "coachReport": r.get("coach_report") or "",
             "height": r.get("height") or "", "weight": r.get("weight") or "", "stats": r.get("stats"),
             "measurables": r.get("measurables") or [x for x in [r.get("height") and {"label": "Height", "value": r["height"]}, r.get("weight") and {"label": "Weight", "value": r["weight"]}] if x],
             "metrics": [], "postUrl": r.get("post_url") or "", "featuredRank": r.get("featured_rank"),
             "featureDate": r.get("feature_date") or "", "postedAt": r.get("posted_at") or "",
             "updated": r.get("updated_at") or r.get("posted_at") or "", "sample": bool(r.get("sample")),
             "playerInstagram": r.get("player_instagram") or [], "links": r.get("links") or []} for r in rows]

SAMPLE_SLUGS = set()  # example profiles (database "sample"): their pages stay, noindex, outside the sitemap and lists
AUTHORITATIVE = False  # True when the player list came from the live database (safe to delete stale pages)

def snapshot():
    """PSR_DB_SNAPSHOT: a saved copy of the published rows and public metrics, {"rows": [...], "metrics": [...]},
    for machines that can't reach Supabase. Rows may leave out the long text fields (players.json has them)."""
    f = os.environ.get("PSR_DB_SNAPSHOT")
    return json.load(open(f, encoding="utf-8")) if f else None

def db_metrics():
    snap = snapshot()
    if snap is not None:
        rows = snap.get("metrics") or []
    else:
        url, key = cfg("supabaseUrl"), cfg("supabaseAnonKey")
        mreq = urllib.request.Request(f"{url}/rest/v1/rpc/public_all_metrics", data=b"{}", method="POST",
                                      headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"})
        rows = json.load(urllib.request.urlopen(mreq, timeout=20)) or []
    by_slug = {}
    for m in rows:
        by_slug.setdefault(m["slug"], []).append({"label": m["label"], "value": m["value"], "verified": bool(m.get("verified"))})
    return by_slug

def db_rows():
    snap = snapshot()
    if snap is not None:
        return snap["rows"]
    url, key = cfg("supabaseUrl"), cfg("supabaseAnonKey")
    req = urllib.request.Request(f"{url}/rest/v1/players?published=eq.true&select=id,slug,name,sport,position,grad_year,school,team,location,height,weight,measurables,stats,academics,links,report,cover_url,video_url,video_poster,post_url,ig_media_id,ig_account,views,views_as_of,published,show_on_home,posted_at,created_at,updated_at,sample,sample_note,headline,player_instagram,coach_report,featured_rank,feature_date&order=posted_at.desc.nullslast",
                                 headers={"apikey": key, "Authorization": f"Bearer {key}"})
    return json.load(urllib.request.urlopen(req, timeout=20))

def _load_players():
    global AUTHORITATIVE
    rows_file = os.environ.get("PSR_ROWS_FILE")  # a saved copy of the players table (same fields as the REST API)
    if rows_file:
        return from_rows(json.load(open(rows_file, encoding="utf-8")))
    url, key = cfg("supabaseUrl"), cfg("supabaseAnonKey")
    if (not FROM_JSON) and url and key and not snapshot():
        try:
            rows = db_rows()
            if rows:
                AUTHORITATIVE = True
                players = from_rows(rows)
                by_slug = {}
                try:  # public metrics with their verified flag (the same read-only function the profile page uses)
                    by_slug = db_metrics()
                except Exception as e:
                    print("metrics unavailable:", e, file=sys.stderr)
                for pl in players:
                    pl["metrics"] = by_slug.get(pl["slug"], [])
                return with_json_extras(players)
        except Exception as e:
            print("database unavailable, using players.json:", e, file=sys.stderr)
    out = []
    for p in json.load(open("players.json", encoding="utf-8")):
        if p.get("active") is False or p.get("sample"):
            continue
        out.append({**p, "cover": p.get("coverImage") or "", "updated": "", "report": p.get("report") or "", "coachReport": p.get("coachReport") or ""})
    # players.json can lag the database. Fill in each player's real updated time (for lastmod) and add
    # published players that players.json doesn't have yet, so the sitemap and lists never drop anyone.
    if url and key:
        try:
            db = {p["slug"]: p for p in from_rows(db_rows())}
            have = {p["slug"] for p in out}
            for p in out:
                if p["slug"] in db:
                    p["updated"] = db[p["slug"]]["updated"]; p["postedAt"] = db[p["slug"]]["postedAt"]
                    for k in ("postUrl", "featuredRank", "featureDate", "playerInstagram", "links"):
                        p[k] = p.get(k) or db[p["slug"]].get(k)
            try:
                by_slug = db_metrics()
                for p in out:
                    p["metrics"] = by_slug.get(p["slug"], [])
            except Exception as e:
                print("metrics unavailable:", e, file=sys.stderr)
            # Example (sample) profiles in the database are not in players.json; their pages are kept as they are
            # (noindex, outside the sitemap and lists) rather than rebuilt from a partial row.
            SAMPLE_SLUGS.update(s for s in db if db[s].get("sample"))
            extra = [db[s] for s in db if s not in have and not db[s].get("sample")]
            if extra:
                print("adding published players missing from players.json:", ", ".join(x["slug"] for x in extra), file=sys.stderr)
            out += extra
            out.sort(key=lambda p: p.get("postedAt") or "", reverse=True)
            AUTHORITATIVE = True
        except Exception as e:
            print("database unavailable for dates; keeping existing pages:", e, file=sys.stderr)
    return out

def with_json_extras(players):
    """Fields only players.json carries (hosted clips), added to database rows by slug."""
    try:
        js = {p.get("slug"): p for p in json.load(open("players.json", encoding="utf-8"))}
    except Exception:
        return players
    for p in players:
        j = js.get(p["slug"]) or {}
        for k in ("videos",):
            if j.get(k) and not p.get(k):
                p[k] = j[k]
    return players

NICKNAMES_FILE = "data/player-nicknames.json"

def nicknames():
    """slug -> nickname. This file is the one place nicknames live: no database export or players.json rewrite
    touches it, so a nickname survives every rebuild. tools/publish_player.py adds to it from the intake."""
    try:
        d = json.load(open(NICKNAMES_FILE, encoding="utf-8"))
        return {str(k): str(v).strip().strip('"') for k, v in d.items() if str(v or "").strip()}
    except FileNotFoundError:
        return {}

def load_players():
    """Every build path (live database, saved snapshot, players.json) ends here, so the nickname is applied to
    all of them. An older nickname left in players.json is still used when the file has none for that slug."""
    nick = nicknames()
    players = _load_players()
    for p in players:
        if p["slug"] in nick:
            p["nickname"] = nick[p["slug"]]
    return players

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

def clean_school(p):
    s = str(p.get("school") or "").strip()
    return "" if s.lower() in {"none", "n/a", "na", "tbd", "-"} else s

def short_school(s):
    return re.sub(r"\bHigh School\b", "HS", s)

def _num(v):
    m = re.search(r"\d+(?:\.\d+)?", str(v or ""))
    return m.group(0) if m else ""

def title_pos(p, n=2):
    return "/".join(pos_tokens(p)[:n])

def size_text(p):
    """'6'4", 195 lb' from the profile's own height and weight (bare weights get 'lb')."""
    meas = {str(m.get("label") or "").strip().lower(): str(m.get("value") or "").strip()
            for m in (p.get("measurables") or []) if isinstance(m, dict)}
    h = str(p.get("height") or meas.get("height") or "").strip()
    w = str(p.get("weight") or meas.get("weight") or "").strip()
    if w and re.fullmatch(r"\d+(?:\.\d+)?", w):
        w += " lb"
    return ", ".join(x for x in [h, w] if x)

# Hand-set search titles that replace the generated one. The page keeps them after JS loads via
# <meta name="psr-fixed-title">. Empty now: every title follows search_title (school or team included).
TITLE_OVERRIDES = {}

def display_name(p):
    """'Cavanaugh "Cav" Bell' when players.json gives a nickname, else the name."""
    nick = str(p.get("nickname") or "").strip().strip('"')
    if not nick:
        return p["name"]
    first, _, rest = p["name"].partition(" ")
    return f'{first} "{nick}" {rest}' if rest else f'{p["name"]} "{nick}"'

def school_or_team(p):
    return clean_school(p) or str(p.get("team") or "").strip()

def search_title(p):
    """'[Name] | [Year] [POS] Baseball Highlights | Peach State Recruits': the name leads, then the class year and
    position from the profile (never invented; a missing one is left out). Example:
    'Romeo Briones | 2028 1B/OF Baseball Highlights | Peach State Recruits'. To stay near 70 characters it keeps
    one position instead of two, then drops the nickname. The brand always stays. The limit is 75, three more
    than when the word was "Profile", so every title keeps the parts it had before."""
    limit = 75
    yr = str(p.get("gradYear") or "")
    cands = []
    for name in (display_name(p), p["name"]):
        for pos in (title_pos(p), title_pos(p, 1)):
            mid = " ".join(x for x in [yr, pos] if x)
            cands.append(f"{name} | {(mid + ' ') if mid else ''}Baseball Highlights | Peach State Recruits")
    for t in cands:
        if len(t) <= limit:
            return t
    return min(cands, key=len)

STAT_WORDS = {"ERA": "ERA", "AVG": "AVG", "BA": "AVG", "OBP": "OBP", "OPS": "OPS", "SLG": "SLG", "K": "strikeouts",
              "SO": "strikeouts", "HR": "home runs", "RBI": "RBI", "SB": "stolen bases", "W": "wins", "SV": "saves"}

def page_numbers(p, n=2):
    """The player's best n numbers that the profile page itself shows, best first, never invented.
    Performance figures lead (the metrics saved for the player, else the figure in their own write-up):
    pitchers start with fastball velocity, everyone else with exit velocity, then 60 time, pop time and arm
    velocity. Season stats come next, then height and weight. Example: ['74 mph fastball', '5'8"']."""
    toks = pos_tokens(p)
    pitcher_first = bool(toks) and toks[0] in {"P", "RHP", "LHP"}
    found = {}
    ms = [m for m in (p.get("metrics") or []) if isinstance(m, dict) and _num(m.get("value"))]
    for m in sorted(ms, key=lambda m: not m.get("verified")):  # verified first
        lab = str(m.get("label") or "").lower()
        v = _num(m["value"])
        if re.search(r"\b(fb|fastball)\b", lab): found.setdefault("fb", f"{v} mph fastball")
        elif re.search(r"exit", lab): found.setdefault("ev", f"{v} mph exit velo")
        elif re.search(r"60", lab): found.setdefault("sixty", f"{v} sec 60-yard dash")
        elif re.search(r"pop", lab): found.setdefault("pop", f"{v} sec pop time")
        elif re.search(r"\b(of|if|inf)\b.*velo", lab): found.setdefault("arm", f"{v} mph {lab.split()[0].upper()} velo")
    text = EMOJI.sub("", " ".join([p.get("coachReport") or "", p.get("report") or "", p.get("headline") or ""]))
    gap = r"(?:(?!\band\b|\bwith\b)[^.\n\d]){0,%d}?"  # a few words, no other number or clause in between
    m = re.search(r"(\d{2,3}(?:\.\d)?)\s*mph\s+(?:(?:top|max|peak)\s+)?exit\s+velo", text, re.I) or re.search(r"exit\s+velo(?:city)?" + gap % 15 + r"(\d{2,3}(?:\.\d)?)\s*mph", text, re.I)
    if m: found.setdefault("ev", f"{m.group(1)} mph exit velo")
    m = re.search(r"fastball" + gap % 30 + r"(\d{2,3}(?:\.\d)?)\s*mph", text, re.I)
    if m: found.setdefault("fb", f"{m.group(1)} mph fastball")
    m = re.search(r"\b(\d\.\d{1,2})\s*(?:sec(?:ond)?s?\s+)?pop\s+time", text, re.I)
    if m: found.setdefault("pop", f"{m.group(1)} sec pop time")
    order = ["fb", "ev", "sixty", "pop", "arm"] if pitcher_first else ["ev", "fb", "sixty", "pop", "arm"]
    out = [found[k] for k in order if k in found]
    st = p.get("stats") if isinstance(p.get("stats"), dict) else None
    if st and st.get("columns") and st.get("rows"):
        row = st["rows"][0]
        for word in ("ERA", "AVG", "BA", "OBP", "OPS", "SLG", "K", "SO", "HR", "RBI", "SB", "W", "SV"):
            cols = [str(c).strip().upper() for c in st["columns"]]
            if word in cols and cols.index(word) < len(row) and _num(row[cols.index(word)]):
                out.append(f"{str(row[cols.index(word)]).strip()} {STAT_WORDS[word]}")
    out += [x for x in size_text(p).split(", ") if x]
    return out[:n]

def search_description(p):
    """Search snippet, 158 characters at most, in this shape:
    'Watch [Name]'s baseball highlight film. Class of [Year] [POS], [school or team], [location]. [2 numbers].
    Coach summary and scouting report.' Example: 'Watch Romeo Briones's baseball highlight film. Class of 2028
    1B/OF, Helix High School, El Cajon, CA. 82 mph fastball, 6'1". Coach summary and scouting report.'
    Only what the profile has: a missing part is left out, and "Coach summary and" only when there is one.
    To fit it drops, in order: the location, "Coach summary and", the second number; then the nickname and
    the second position."""
    yr = str(p.get("gradYear") or "")
    team = school_or_team(p)
    loc = str(p.get("location") or "").strip()
    nums_all = page_numbers(p)
    tails = (["Coach summary and scouting report."] if p.get("coachReport") else []) + ["Scouting report."]
    def build(name, pos, with_loc, tail, n):
        who = ", ".join(x for x in [" ".join(x for x in [f"Class of {yr}" if yr else "", pos] if x),
                                    team, loc if with_loc and loc != team else ""] if x)
        nums = ", ".join(nums_all[:n])
        return " ".join(x for x in [f"Watch {name}'s baseball highlight film.", f"{who}." if who else "",
                                    f"{nums}." if nums else "", tail] if x)
    steps = [(True, tails[0], 2), (False, tails[0], 2), (False, tails[-1], 2), (False, tails[-1], 1)]
    cand = ""
    for name in (display_name(p), p["name"]):
        for pos in (title_pos(p), title_pos(p, 1)):
            for with_loc, tail, n in steps:
                cand = build(name, pos, with_loc, tail, n)
                if len(cand) <= 158:
                    return cand
    return cand[:157].rstrip() + "…"

def person_jsonld(p, url, img):
    """schema.org ProfilePage about the player, so search engines read the profile as a person."""
    person = {"@type": "Person", "name": p["name"], "url": url, "image": img}
    if str(p.get("nickname") or "").strip():
        person["alternateName"] = display_name(p)
    if clean_school(p): person["affiliation"] = {"@type": "EducationalOrganization", "name": clean_school(p)}
    elif p.get("team"): person["memberOf"] = {"@type": "SportsTeam", "name": p["team"], "sport": "Baseball"}
    same = same_as(p)
    if same: person["sameAs"] = same
    if p.get("location"): person["homeLocation"] = {"@type": "Place", "name": p["location"]}
    desc = ", ".join(x for x in ["Baseball", p.get("position"), f"Class of {p['gradYear']}" if p.get("gradYear") else ""] if x)
    person["description"] = desc
    data = {"@context": "https://schema.org", "@type": "ProfilePage", "url": url, "mainEntity": person}
    if p.get("updated"):
        from build_seo_static import et_datetime
        data["dateModified"] = et_datetime(p["updated"]) or p["updated"]
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"

def same_as(p):
    """The player's own Instagram accounts, the feature post and any saved links (only real URLs)."""
    out = []
    ig = p.get("playerInstagram") or []
    for h in ([ig] if isinstance(ig, str) else ig):
        h = re.sub(r"^https?://(www\.)?instagram\.com/", "", str(h or "").strip().lstrip("@")).strip("/")
        if re.fullmatch(r"[A-Za-z0-9._]{1,30}", h):
            out.append(f"https://www.instagram.com/{h}/")
    if str(p.get("postUrl") or "").startswith("http"):
        out.append(p["postUrl"])
    for l in p.get("links") or []:
        u = l.get("url") if isinstance(l, dict) else l
        if isinstance(u, str) and u.startswith("http"):
            out.append(u)
    seen = set()
    return [u for u in out if not (u in seen or seen.add(u))]

def first_clip(p):
    """The first hosted clip (an .mp4 on the site), or None."""
    for v in p.get("videos") or []:
        if isinstance(v, dict) and v.get("kind") == "file" and str(v.get("url") or "").startswith("http"):
            return v
    v = p.get("video") or {}
    if isinstance(v, dict) and str(v.get("file") or "").startswith("http"):
        return {"kind": "file", "url": v["file"], "title": "Highlight clip"}
    return None

def video_jsonld(p, img):
    clip = first_clip(p)
    if not clip:
        return ""
    when = str(p.get("featureDate") or "")[:10] or str(p.get("postedAt") or "")[:10]
    pos = re.sub(r"\s*/\s*", "/", (p.get("position") or "").strip())
    who = ", ".join(x for x in [pos, f"Class of {p['gradYear']}" if p.get("gradYear") else "", school_or_team(p)] if x)
    data = {"@context": "https://schema.org", "@type": "VideoObject",
            "name": f"{p['name']} baseball highlights" + (f": {clip['title']}" if clip.get("title") else ""),
            "description": f"Highlight film of {display_name(p)}" + (f", {who}" if who else "") + ", featured by Peach State Recruits.",
            "thumbnailUrl": [img], "contentUrl": clip["url"]}
    if when:
        data["uploadDate"] = when
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"

EMOJI = re.compile("[\U0001F000-\U0001FAFF\u2600-\u27BF\uFE0F\u200d]+")

def static_video(p, poster):
    """The first hosted clip as a plain <video> (cover as poster, nothing loads until play), so the film is in the
    HTML before any script runs. The page script swaps in the full player on load."""
    clip = first_clip(p)
    if not clip:
        return ""
    e = lambda t: html.escape(str(t or ""), quote=True)
    return (f'<h2>Highlight film</h2><video src="{e(clip["url"])}"' + (f' poster="{e(poster)}"' if poster else "")
            + f' controls playsinline preload="none" width="360" height="640" style="display:block;width:min(100%,360px);height:auto;aspect-ratio:9/16;background:#000;border-radius:16px"'
            + f' aria-label="{e(p["name"])} highlight clip"></video>')

def static_profile(p, img, class_page=""):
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
        metrics_html += f'<h2>Metrics (Verified)</h2><dl class="pf-static-metrics">{metric_rows(ver)}</dl>'
    if unv:
        metrics_html += f'<h2>Metrics (Unverified)</h2><dl class="pf-static-metrics">{metric_rows(unv)}</dl>'
    dims = ""
    if img and os.path.exists(img):
        try:
            from PIL import Image
            with Image.open(img) as im:
                dims = f' width="{im.size[0]}" height="{im.size[1]}"'
        except Exception:
            dims = ""
    # The top sits on the same blurred-cover backdrop the full profile draws, filling the first screen, so the
    # page's largest paint happens on first render instead of after the profile script has loaded its data.
    top = (f'<div class="pf-hero" style="padding:0;min-height:100svh"><div class="pf-bg" style="background-image:url(\'{e(img)}\')"></div>' if img else "<div>")
    return (top + f'<div class="wrap pf-static" style="padding-bottom:32px"><nav class="pf-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / '
            f'<a href="players.html">Players</a> / <span>{e(p["name"])}</span></nav>'
            + (f'<img src="{e(img)}" alt="{e(p["name"])} feature cover"{dims} loading="eager" fetchpriority="high">' if img else "")
            + f'<h1>{e(p["name"])}</h1><p class="pf-static-facts">{e(" · ".join(["Baseball"] + facts))}</p>'
            + (f'<p class="pf-static-size">{e(size)}</p>' if size else "")
            + (f'<p class="pf-static-hl">{e(hl)}</p>' if hl else "")
            + '</div></div><div class="wrap pf-static" style="padding-top:8px">'
            + static_video(p, img)
            + metrics_html
            + (f'<h2>Coach summary</h2><dl>{"".join(coach_row(l) for l in coach)}</dl>' if coach else "")
            + (f'<h2>Feature write-up</h2>{"".join(f"<p>{e(x)}</p>" for x in paras)}' if paras else "")
            + '<p>' + (f'<a href="{e(class_page)}">More Class of {e(p["gradYear"])} players</a> · ' if class_page else "")
            + '<a href="players.html">See all featured players</a> · <a href="/#packages">Get featured</a></p></div>')

POS_NAMES = {"C": "Catcher", "SS": "Shortstop", "1B": "First Baseman", "2B": "Second Baseman", "3B": "Third Baseman",
             "OF": "Outfielder", "CF": "Center Fielder", "LF": "Left Fielder", "RF": "Right Fielder", "MIF": "Middle Infielder",
             "INF": "Infielder", "IF": "Infielder", "UTL": "Utility", "UTIL": "Utility", "UT": "Utility", "P": "Pitcher",
             "RHP": "Right-Handed Pitcher", "LHP": "Left-Handed Pitcher"}

def pos_tokens(p):
    return [t.strip().upper() for t in re.split(r"[/,|]+", str(p.get("position") or "")) if t.strip()]

def page_title(p):
    """'[Name] | [Primary position], Class of [Year] | Peach State Recruits', shortened if long."""
    toks = pos_tokens(p)
    cls = f"Class of {p['gradYear']}" if p.get("gradYear") else ""
    for brand in ("Peach State Recruits", "PSR"):
        for pos in ([POS_NAMES.get(toks[0])] if toks else []) + [toks[0] if toks else ""]:
            mid = ", ".join(x for x in [pos, cls] if x) or "Baseball"
            t = f"{p['name']} | {mid} | {brand}"
            if len(t) <= 65:
                return t
    return f"{p['name']} | {', '.join(x for x in [toks[0] if toks else '', cls] if x) or 'Baseball'} | PSR"

def related(p, players, n=3):
    """Up to n other players: same class and position first, then same class, then same position."""
    mine, first = set(pos_tokens(p)), (pos_tokens(p) or [""])[0]
    def score(q):
        t = pos_tokens(q)
        return (2 if q.get("gradYear") and q.get("gradYear") == p.get("gradYear") else 0) + (2 if t and t[0] == first else 1 if mine & set(t) else 0)
    others = [q for q in players if q["slug"] != p["slug"] and re.fullmatch(r"[\w-]+", q.get("slug") or "")]
    ranked = sorted(enumerate(others), key=lambda iq: (-score(iq[1]), iq[0]))
    return [q for _, q in ranked[:n]]

def related_html(p, players, class_page=""):
    e = lambda t: html.escape(str(t or ""), quote=True)
    rel = related(p, players)
    cls_link = f'<a href="{e(class_page)}">All Class of {e(p["gradYear"])} players</a> · ' if class_page else ""
    if not rel:
        return (f'<section class="pf-related"><div class="wrap"><p>{cls_link}<a href="players.html">See all featured players</a></p></div></section>'
                if cls_link else "")
    def li(q):
        meta = ", ".join(x for x in [q.get("position"), f"Class of {q['gradYear']}" if q.get("gradYear") else ""] if x)
        return f'<li><a href="player/{e(q["slug"])}/"><b>{e(q["name"])}</b><span>{e(meta)}</span></a></li>'
    return (f'<section class="pf-related" aria-labelledby="relTitle"><div class="wrap"><h2 id="relTitle">More featured players</h2>'
            f'<ul>{"".join(li(q) for q in rel)}</ul><p>{cls_link}<a href="players.html">See all featured players</a></p></div></section>')

def breadcrumb_jsonld(p, url):
    data = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": SITE + "/"},
        {"@type": "ListItem", "position": 2, "name": "Players", "item": SITE + "/players.html"},
        {"@type": "ListItem", "position": 3, "name": p["name"], "item": url}]}
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + "</script>"

def local_cover(cover):
    m = re.search(r"(images/(?:players/)?[\w-]+\.jpg)", cover or "")
    return m.group(1) if m and os.path.exists(m.group(1)) else ""

def ensure_small_covers():
    """Every cover gets 480/640 WebP+JPEG card variants and a recompressed full JPEG."""
    import sys
    from pathlib import Path
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from optimize_covers import find_covers, write_variants
    for src in find_covers():
        # Only covers without card variants yet. Re-running on every build recompressed every cover
        # again (and touched every image in git); set PSR_FORCE_COVERS=1 to redo them all.
        if not os.environ.get("PSR_FORCE_COVERS") and all(src.with_name(src.stem + s).exists() for s in ("-480.webp", "-480.jpg", "-640.webp", "-640.jpg")):
            continue
        notes = write_variants(src)
        print("optimized", src, "480 webp", notes["webp480"], "bytes")

def main():
    ensure_small_covers()
    tpl = open("player.html", encoding="utf-8").read()
    players = load_players()
    SAMPLE_SLUGS.update(p["slug"] for p in players if p.get("sample"))
    listed = [p for p in players if p["slug"] not in SAMPLE_SLUGS]  # what the lists, sitemap and llms.txt show
    import build_list_pages
    class_pages = {str(y): path for (path, kind, y, g, _) in build_list_pages.plan(listed)[1] if kind == "class"}
    keep = set()
    updated = {p["slug"]: p.get("updated") for p in players}
    for p in players:
        slug = p["slug"]
        if not re.fullmatch(r"[\w-]+", slug or ""):
            continue
        keep.add(slug)
        cls = f"Class of {p['gradYear']}" if p.get("gradYear") else ""
        bits = [x for x in ["Baseball", p.get("position"), cls] if x]
        title = TITLE_OVERRIDES.get(slug) or search_title(p)
        sdesc = search_description(p)
        where = p.get("school") or p.get("team") or p.get("location") or ""
        hl = (p.get("headline") or "").strip()
        if hl and hl[-1].isalnum():
            hl += "."
        desc = (hl + " " if hl else f"{p['name']}. ") + ", ".join([b for b in bits + [where] if b]) + \
               ". Highlights, metrics and scouting report."
        lc = local_cover(p.get("cover"))
        if lc:
            # Only new players get a card drawn; set PSR_FORCE_OG=1 after a cover or card-design change.
            if os.environ.get("PSR_FORCE_OG") or not os.path.exists(f"images/og/{slug}.jpg"):
                og_card(p, lc, f"images/og/{slug}.jpg")
            img = f"{SITE}/images/og/{slug}.jpg"; iw, ih = 1200, 630
        else:
            c = p.get("cover") or ""
            img = c if c.startswith("http") else (f"{SITE}/{c}" if c else f"{SITE}/images/share.jpg?v=12"); iw = ih = None
        url = f"{SITE}/player/{slug}/"
        e = lambda t: html.escape(str(t), quote=True)
        fixed = f'\n<meta name="psr-fixed-title" content="{e(title)}">' if slug in TITLE_OVERRIDES else ""
        preload = "<!--preload-cover-->"
        noindex = '\n<meta name="robots" content="noindex, follow"><!-- example profile -->' if slug in SAMPLE_SLUGS else ""
        class_page = "" if slug in SAMPLE_SLUGS else class_pages.get(str(p.get("gradYear") or ""), "")
        meta = f'''<title>{e(title)}</title>{fixed}
<meta name="description" content="{e(sdesc)}">
<link rel="canonical" href="{e(url)}">
<meta property="og:title" content="{e(title)}">
<meta property="og:description" content="{e(sdesc)}">
<meta property="og:url" content="{e(url)}">
<meta property="og:site_name" content="Peach State Recruits">
<meta property="og:image" content="{e(img)}">
{f'<meta property="og:image:width" content="{iw}"><meta property="og:image:height" content="{ih}">' if iw else ''}
<meta property="og:image:alt" content="{e(p['name'] + ' feature cover')}">
<meta property="og:type" content="profile">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{e(title)}">
<meta name="twitter:description" content="{e(sdesc)}">
<meta name="twitter:image" content="{e(img)}">
{person_jsonld(p, url, img)}
{breadcrumb_jsonld(p, url)}{video_jsonld(p, img)}{noindex}{preload}'''
        out = re.sub(r"<title>.*?</title>\s*<meta name=\"description\"[^>]*>", lambda m: "<!--og-->", tpl, count=1, flags=re.S)
        out = re.sub(r'<meta property="og:image"[^>]*>\s*<meta property="og:type"[^>]*>\s*<meta name="twitter:card"[^>]*>\s*<meta name="twitter:image"[^>]*>', "", out, count=1)
        out = out.replace("<!--og-->", meta, 1)
        out = re.sub(r'<meta name="robots" content="noindex[^"]*">(<!--.*?-->)?\n?', "", out, count=1)  # the template is noindex; player pages are not
        # Static base (the page lives at player/<slug>/), so every asset resolves on first fetch
        out = re.sub(r"<script>\(function\(\)\{var m=location\.pathname.*?</script>", '<base href="../../">', out, count=1)
        assert '<base href="../../">' in out, slug
        cover_src = (
            (lc[:-4] + "-480.jpg" if lc and os.path.exists(lc[:-4] + "-480.jpg") else None)
            or (lc[:-4] + "-640.jpg" if lc and os.path.exists(lc[:-4] + "-640.jpg") else None)
            or lc
            or (p.get("cover") or "")
        )
        assert '<main id="app" tabindex="-1"></main>' in out, slug
        if cover_src and not cover_src.startswith("http"):
            out = out.replace("<!--preload-cover-->", f'\n<link rel="preload" as="image" href="{e(cover_src)}" fetchpriority="high">', 1)
        out = out.replace("<!--preload-cover-->", "", 1)
        out = out.replace('<main id="app" tabindex="-1"></main>', f'<main id="app" tabindex="-1">{static_profile(p, cover_src, class_page)}</main>\n{related_html(p, listed, class_page)}', 1)
        out = out.replace('data-track-detail=""', f'data-track-detail="{slug[:40]}"', 1)  # profile_fml_click carries the player's slug
        assert "og:title" in out and out.count('property="og:image"') == 1, slug
        os.makedirs(f"player/{slug}", exist_ok=True)
        open(f"player/{slug}/index.html", "w", encoding="utf-8").write(out)
    if AUTHORITATIVE and os.path.isdir("player"):  # drop pages for players no longer published
        for d in os.listdir("player"):
            if d not in keep and d not in SAMPLE_SLUGS and os.path.isdir(f"player/{d}"):
                shutil.rmtree(f"player/{d}")
    for f in os.listdir("images/og"):
        if AUTHORITATIVE and f.endswith(".jpg") and f[:-4] not in keep and f[:-4] not in SAMPLE_SLUGS:
            os.remove(os.path.join("images/og", f))
    orphans = []  # pages kept for players this build didn't load (players.json can lag the database)
    for d in sorted(os.listdir("player")) if os.path.isdir("player") else []:
        f = f"player/{d}/index.html"
        if d in keep or not os.path.isfile(f):
            continue
        page = open(f, encoding="utf-8").read()
        if d in SAMPLE_SLUGS and 'name="robots"' not in page:  # example profile: keep the page, keep it out of search
            page = page.replace("<title>", '<meta name="robots" content="noindex, follow"><!-- example profile -->\n<title>', 1)
            open(f, "w", encoding="utf-8").write(page)
        if d not in SAMPLE_SLUGS and "noindex" not in page and not AUTHORITATIVE:
            orphans.append({"slug": d})
    shown = [p for p in listed if p["slug"] in keep]
    import build_seo_static
    build_seo_static.build(shown + orphans)
    import build_llms  # llms.txt lists the same players, so it is rebuilt with them
    build_llms.build(shown)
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
