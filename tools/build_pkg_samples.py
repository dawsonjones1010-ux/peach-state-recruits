#!/usr/bin/env python3
"""Render the Pro and Elite package-card pictures from tools/pkg_samples/samples.html.

Every picture is a labeled design sample for a made-up player ("Sample Player"):
no real player's face, photo or stats. To show a real piece later, replace the
files at the same paths in images/samples/ (same names, same sizes).

Usage:  python3 tools/build_pkg_samples.py
Needs:  node with playwright (NODE_PATH pointing at it) and Pillow.
Writes: images/samples/{pro-coach-video-960,pro-stat-card-480,elite-recruiting-pdf-480,elite-schedule-480}.{jpg,webp}
"""
import json, os, subprocess, sys, tempfile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "pkg_samples", "samples.html")
OUT = os.path.join(ROOT, "images", "samples")
# element id -> (file stem, output width, output height)
PIECES = {
    "video": ("pro-coach-video-960", 960, 540),
    "stat": ("pro-stat-card-480", 480, 600),
    "pdf": ("elite-recruiting-pdf-480", 480, 600),
    "sched": ("elite-schedule-480", 480, 600),
}

RENDER = r"""
const { chromium } = require("playwright");
const [src, dir, ids] = [process.argv[1], process.argv[2], JSON.parse(process.argv[3])];
(async () => {
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const p = await b.newPage({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2 });
  await p.goto("file://" + src, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  for (const id of ids) await (await p.$("#" + id)).screenshot({ path: dir + "/" + id + ".png" });
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
"""


def main():
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(["node", "-e", RENDER, SRC, tmp, json.dumps(list(PIECES))], check=True)
        for pid, (stem, w, h) in PIECES.items():
            im = Image.open(os.path.join(tmp, pid + ".png")).convert("RGB").resize((w, h), Image.LANCZOS)
            im.save(os.path.join(OUT, stem + ".jpg"), "JPEG", quality=84, optimize=True, progressive=True)
            im.save(os.path.join(OUT, stem + ".webp"), "WEBP", quality=82, method=6)
            print(stem, w, h, os.path.getsize(os.path.join(OUT, stem + ".webp")) // 1024, "KB webp")


if __name__ == "__main__":
    sys.exit(main())
