#!/usr/bin/env python3
"""Ping IndexNow with only the pages one push changed. Run by .github/workflows/pages.yml after deploy-pages,
on pushes only (never on the daily rebuild):  python3 tools/indexnow_changed.py <before-sha> <after-sha> [--dry-run]

Changed pages: .html files added or modified between the two commits (git diff, trees only, so a blob-less
checkout is enough). Each maps to its <link rel="canonical"> URL, and only URLs listed in sitemap.xml are sent,
so noindex, preview, upload and account pages never are. Deleted pages are not sent. Prints what it sent.
Always exits 0: a failed ping never fails the deploy.
"""
import os, re, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import indexnow_ping

ROOT = indexnow_ping.ROOT
SITE = f"https://{indexnow_ping.HOST}"


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)


def changed_html(before, after):
    r = git("diff", "--no-renames", "--name-only", "--diff-filter=AM", before, after, "--", "*.html")
    return [f for f in r.stdout.split("\n") if f.strip()] if r.returncode == 0 else None


def url_for(fname):
    try:
        page = open(os.path.join(ROOT, fname), encoding="utf-8").read()
    except OSError:
        return None
    m = re.search(r'<link rel="canonical" href="([^"]+)"', page)
    if m:
        return m.group(1)
    if fname == "index.html":
        return SITE + "/"
    return f"{SITE}/{fname[:-len('index.html')]}" if fname.endswith("/index.html") else f"{SITE}/{fname}"


def main(argv):
    dry = "--dry-run" in argv
    args = [a for a in argv if a != "--dry-run"]
    if len(args) != 2:
        print("usage: indexnow_changed.py <before-sha> <after-sha> [--dry-run]")
        return 0
    before, after = args
    if not re.fullmatch(r"[0-9a-f]{7,40}", before or "") or set(before) == {"0"}:
        print(f"IndexNow: no earlier commit to compare with ({before or 'none'}), nothing sent")
        return 0
    if git("cat-file", "-e", before + "^{commit}").returncode != 0:
        git("fetch", "--no-tags", "--quiet", "origin", before)
    files = changed_html(before, after)
    if files is None:
        print(f"IndexNow: can't compare {before[:7]}..{after[:7]} here, nothing sent")
        return 0
    try:
        listed = set(re.findall(r"<loc>([^<]+)</loc>", open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8").read()))
    except OSError:
        listed = set()
    urls, skipped = [], []
    for f in files:
        u = url_for(f)
        (urls if u and u in listed else skipped).append(u or f)
    print(f"IndexNow: {len(files)} changed .html file{'s' if len(files) != 1 else ''} in {before[:7]}..{after[:7]}, "
          f"{len(urls)} in the sitemap, {len(skipped)} not listed there (not sent)")
    if not urls:
        return 0
    if dry:
        print("IndexNow (dry run, nothing sent):")
        for u in dict.fromkeys(urls):
            print("  " + u)
        return 0
    indexnow_ping.ping(urls)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main(sys.argv[1:]))
    except Exception as ex:  # never fail the deploy
        print("IndexNow: skipped after an error:", ex)
        sys.exit(0)
