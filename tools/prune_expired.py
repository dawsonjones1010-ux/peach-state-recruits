#!/usr/bin/env python3
"""Drop expired dated entries from built HTML, using today's date in Eastern time.

camps.html: removes every <li data-end="YYYY-MM-DD"> whose end date is before today (ET) inside the
seo:camps block and rewrites the <b data-camp-count> total. Run by the Pages deploy (on every push and
on a daily schedule just after midnight ET) against _site/, so the static camp list never shows a camp
that has already ended even if nobody rebuilt the page. The browser also hides past camps on load.

Usage: python3 tools/prune_expired.py [ROOT]   (default: repo root)
"""
import datetime as dt, os, re, sys
from zoneinfo import ZoneInfo

def prune_camps(path, today):
    t = open(path, encoding="utf-8").read()
    a, b = t.find("<!--seo:camps-->"), t.find("<!--/seo:camps-->")
    if a < 0 or b < 0:
        return None
    block = t[a:b]
    li = re.compile(r'\n?<li data-end="(\d{4}-\d{2}-\d{2})"[^>]*>.*?</li>', re.S)
    removed = sum(1 for m in li.finditer(block) if m.group(1) < today)
    block = li.sub(lambda m: "" if m.group(1) < today else m.group(0), block)
    left = len(li.findall(block))
    block = re.sub(r'<b data-camp-count>\d+</b> upcoming college baseball camps?',
                   f'<b data-camp-count>{left}</b> upcoming college baseball camp{"" if left == 1 else "s"}', block)
    n = t[:a] + block + t[b:]
    if n != t:
        open(path, "w", encoding="utf-8").write(n)
    return removed, left

if __name__ == "__main__":
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    today = dt.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    r = prune_camps(os.path.join(root, "camps.html"), today)
    try:  # the camp Event JSON-LD follows the pruned list
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import build_jsonld
        build_jsonld.camps(root)
    except Exception as ex:
        print("camp json-ld unchanged:", ex)
    print(f"prune_expired {today} ET: camps " + (f"removed {r[0]}, {r[1]} left" if r else "block not found"))
