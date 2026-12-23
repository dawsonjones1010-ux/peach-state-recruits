#!/usr/bin/env python3
"""Tell IndexNow (Bing, Yandex, Seznam...; Google does not use it) which URLs changed.
Run AFTER the site is deployed, so the key file is live:  python3 tools/indexnow_ping.py [url ...]
With no arguments it sends every URL in sitemap.xml. The key is the public <key>.txt file in the repo root.
On deploys, .github/workflows/pages.yml runs tools/indexnow_changed.py, which sends only the pages that push changed.
"""
import glob, json, os, re, sys, urllib.error, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = "peachstaterecruits.com"


def key():
    keys = [os.path.basename(p)[:-4] for p in glob.glob(os.path.join(ROOT, "*.txt")) if re.fullmatch(r"[0-9a-f]{32}", os.path.basename(p)[:-4])]
    return keys[0] if keys else None


def ping(urls):
    """POST the URLs (at most 10,000) and print what was sent and the answer. Returns True on a 2xx answer."""
    k = key()
    if not k:
        print("IndexNow: no key file (<32 hex>.txt) in the repo root, nothing sent")
        return False
    urls = list(dict.fromkeys(urls))[:10000]
    if not urls:
        print("IndexNow: no URLs to send")
        return True
    print(f"IndexNow: sending {len(urls)} URL{'s' if len(urls) != 1 else ''}:")
    for u in urls:
        print("  " + u)
    body = json.dumps({"host": HOST, "key": k, "keyLocation": f"https://{HOST}/{k}.txt", "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body, method="POST",
                                 headers={"Content-Type": "application/json; charset=utf-8"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print("IndexNow answered:", r.status, "(200 = received, 202 = received, key check pending)")
            return 200 <= r.status < 300
    except urllib.error.HTTPError as e:
        print("IndexNow error:", e.code, e.read()[:200].decode("utf-8", "replace"))
    except (urllib.error.URLError, OSError) as e:
        print("IndexNow not reached:", e)
    return False


if __name__ == "__main__":
    urls = sys.argv[1:] or re.findall(r"<loc>([^<]+)</loc>", open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read())
    sys.exit(0 if ping(urls) else 1)
