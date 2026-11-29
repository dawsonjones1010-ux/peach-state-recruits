#!/usr/bin/env python3
"""Tell IndexNow (Bing, Yandex, Seznam...; Google does not use it) which URLs changed.
Run AFTER the site is deployed, so the key file is live:  python3 tools/indexnow_ping.py [url ...]
With no arguments it sends every URL in sitemap.xml. The key is the public <key>.txt file in the repo root.
"""
import glob, json, os, re, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = "peachstaterecruits.com"
keys = [os.path.basename(p)[:-4] for p in glob.glob(os.path.join(ROOT, "*.txt")) if re.fullmatch(r"[0-9a-f]{32}", os.path.basename(p)[:-4])]
if not keys:
    sys.exit("no IndexNow key file (<32 hex>.txt) in the repo root")
key = keys[0]
urls = sys.argv[1:] or re.findall(r"<loc>([^<]+)</loc>", open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read())
body = json.dumps({"host": HOST, "key": key, "keyLocation": f"https://{HOST}/{key}.txt", "urlList": urls[:10000]}).encode()
req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, method="POST",
                             headers={"Content-Type": "application/json; charset=utf-8"})
try:
    with urllib.request.urlopen(req, timeout=30) as r:
        print("IndexNow:", r.status, f"({len(urls)} URLs)")
except urllib.error.HTTPError as e:
    print("IndexNow error:", e.code, e.read()[:200].decode("utf-8", "replace"))
    sys.exit(1)
