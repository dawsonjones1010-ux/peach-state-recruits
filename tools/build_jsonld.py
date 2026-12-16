#!/usr/bin/env python3
"""Structured data (schema.org JSON-LD) for the list pages, built from what each page already shows.

  camps.html     one Event per upcoming camp in the seo:camps list          (<!--seo:ld-camps-->)
  colleges.html  an ItemList of every program in the seo:colleges block      (<!--seo:ld-colleges-->)
  players.html   an ItemList of every player profile (from build_seo_static)  (<!--seo:ld-players-->)

The JSON-LD sits just before </body>. Reading it from the built HTML keeps it identical to the visible list,
and tools/prune_expired.py calls camps() again after dropping ended camps, so no past camp stays in the data.
Run on its own:  python3 tools/build_jsonld.py [ROOT]
"""
import datetime as dt, html, json, os, re, sys

SITE = "https://peachstaterecruits.com"
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def script(data):
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/") + "</script>"


def put(path, name, inner):
    """Write inner between <!--seo:NAME--> markers, adding the markers before </body> the first time."""
    t = open(path, encoding="utf-8").read()
    a, b = f"<!--seo:{name}-->", f"<!--/seo:{name}-->"
    if a not in t:
        i = t.rfind("</body>")
        t2 = t[:i] + a + inner + b + "\n" + t[i:]
    else:
        i, j = t.find(a), t.find(b)
        t2 = t[:i + len(a)] + inner + t[j:]
    if t2 != t:
        open(path, "w", encoding="utf-8").write(t2)


def block(t, name):
    a, b = t.find(f"<!--seo:{name}-->"), t.find(f"<!--/seo:{name}-->")
    return t[a:b] if a >= 0 and b >= 0 else ""


def text(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s)).strip()


def day(s):
    """'Mon, Nov 30, 2026' -> '2026-11-30' ('' if it doesn't parse)."""
    try:
        return dt.datetime.strptime(s.strip(), "%a, %b %d, %Y").date().isoformat()
    except ValueError:
        return ""


# ---------------------------------------------------------------- camps
LI = re.compile(r'<li data-end="(\d{4}-\d{2}-\d{2})"(?: data-start="(\d{4}-\d{2}-\d{2})")?>(.*?)</li>', re.S)


def camp_events(t):
    out = []
    for end, start, body in LI.findall(block(t, "camps")):
        m = re.match(r"<b>(.*?)</b>:\s*(.*?)<br>\s*<span>(.*?)</span>", body, re.S)
        if not m:
            continue
        school, title, line = text(m.group(1)), text(m.group(2)), text(m.group(3))
        parts = [p.strip() for p in line.split(" · ")]
        when = parts[0]
        d1, _, d2 = when.partition(" to ")
        start = start or day(d1) or end
        place = parts[-1] if len(parts) > 1 and "," in parts[-1] else ""
        level = parts[1] if len(parts) > 2 else ""
        reg = re.search(r'<a href="([^"]+)"[^>]*>Registration page</a>', body)
        ev = {"@type": "Event", "name": f"{school}: {title}" if title else school,
              "startDate": start, "endDate": end,
              "eventStatus": "https://schema.org/EventScheduled",
              "eventAttendanceMode": "https://schema.org/OfflineEventAttendanceMode",
              "organizer": {"@type": "CollegeOrUniversity", "name": school},
              "description": ", ".join(x for x in [f"{title} hosted by {school}" if title else f"Baseball camp hosted by {school}", level] if x) + "."}
        if place:
            city, _, region = place.rpartition(",")
            ev["location"] = {"@type": "Place", "name": f"{school}, {place}",
                              "address": {"@type": "PostalAddress", "addressLocality": city.strip(), "addressRegion": region.strip(), "addressCountry": "US"}}
        else:
            ev["location"] = {"@type": "Place", "name": school, "address": {"@type": "PostalAddress", "name": school, "addressCountry": "US"}}
        if reg:
            ev["url"] = html.unescape(reg.group(1))
        out.append(ev)
    return out


def camps(root=ROOT):
    path = os.path.join(root, "camps.html")
    if not os.path.isfile(path):
        return 0
    evs = camp_events(open(path, encoding="utf-8").read())
    data = {"@context": "https://schema.org", "@graph": evs} if evs else None
    put(path, "ld-camps", "\n" + script(data) + "\n" if data else "")
    return len(evs)


# ---------------------------------------------------------------- colleges
def colleges(root=ROOT):
    path = os.path.join(root, "colleges.html")
    if not os.path.isfile(path):
        return 0
    b = block(open(path, encoding="utf-8").read(), "colleges")
    items = []
    for li in re.findall(r"<li>(.*?)</li>", b, re.S):
        a = re.match(r'\s*<a href="([^"]+)"[^>]*>(.*?)</a>', li, re.S)
        name = text(a.group(2)) if a else text(re.sub(r"<small>.*?</small>", "", li, flags=re.S))
        if not name:
            continue
        item = {"@type": "ListItem", "position": len(items) + 1, "name": name}
        if a:
            item["url"] = html.unescape(a.group(1))
        items.append(item)
    if items:
        put(path, "ld-colleges", "\n" + script({"@context": "https://schema.org", "@type": "ItemList",
                                                 "name": "College baseball programs by state", "numberOfItems": len(items),
                                                 "itemListElement": items}) + "\n")
    return len(items)


# ---------------------------------------------------------------- players
def players(pl, root=ROOT):
    """pl: the players shown on players.html, in page order."""
    path = os.path.join(root, "players.html")
    items = [{"@type": "ListItem", "position": i + 1, "url": f"{SITE}/player/{p['slug']}/", "name": p["name"]} for i, p in enumerate(pl)]
    put(path, "ld-players", "\n" + script({"@context": "https://schema.org", "@type": "ItemList",
                                           "name": "Baseball players featured by Peach State Recruits", "numberOfItems": len(items),
                                           "itemListElement": items}) + "\n")
    return len(items)


if __name__ == "__main__":
    root = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else ROOT
    print(f"json-ld: {camps(root)} camp events, {colleges(root)} programs")
