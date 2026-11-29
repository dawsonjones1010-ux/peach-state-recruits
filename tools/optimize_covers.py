#!/usr/bin/env python3
"""Resize and recompress player cover photos for fast card loading.

Creates 480px-wide WebP + JPEG card images and optional 640px copies,
and recompresses the full JPEG (max 1400px long side, progressive, quality 80).
Resize/recompress only: no crop, no filters, no AI edits.
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
ROOT_COVERS = ("clark-chase.jpg", "armani-strong.jpg", "luca-bocchini.jpg")
VARIANT_RE = re.compile(r"-(?:480|640)(?:-\d+)*\.(?:jpe?g|webp)$", re.I)


def is_full_cover(path: Path) -> bool:
    name = path.name
    if not name.lower().endswith((".jpg", ".jpeg")):
        return False
    if VARIANT_RE.search(name):
        return False
    rel = path.relative_to(ROOT).as_posix() if path.is_relative_to(ROOT) else path.as_posix()
    if rel.startswith("images/players/"):
        return True
    if rel.startswith("images/") and path.parent == ROOT / "images" and name in ROOT_COVERS:
        return True
    return False


def find_covers(root: Path = ROOT) -> list[Path]:
    found = []
    players = root / "images" / "players"
    if players.is_dir():
        found += [p for p in sorted(players.iterdir()) if p.is_file() and is_full_cover(p)]
    images = root / "images"
    if images.is_dir():
        for name in ROOT_COVERS:
            p = images / name
            if p.is_file():
                found.append(p)
    return found


def _load(path: Path) -> Image.Image:
    im = Image.open(path)
    im = ImageOps.exif_transpose(im) or im
    return im.convert("RGB")


def _resize_to_width(im: Image.Image, width: int) -> Image.Image:
    w, h = im.size
    if w <= width:
        return im
    nh = max(1, int(round(h * (width / w))))
    return im.resize((width, nh), Image.LANCZOS)


def _resize_long_side(im: Image.Image, cap: int) -> Image.Image:
    w, h = im.size
    long = max(w, h)
    if long <= cap:
        return im
    scale = cap / long
    return im.resize((max(1, int(round(w * scale))), max(1, int(round(h * scale)))), Image.LANCZOS)


def _save_jpeg(im: Image.Image, dest: Path, quality: int) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".tmp")
    im.save(tmp, format="JPEG", quality=quality, optimize=True, progressive=True)
    tmp.replace(dest)
    return dest.stat().st_size


def _save_webp(im: Image.Image, dest: Path, quality: int) -> int:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_name(dest.name + ".tmp")
    im.save(tmp, format="WEBP", quality=quality, method=6)
    tmp.replace(dest)
    return dest.stat().st_size


def write_variants(source: Path, *, jpeg480_q: int = 75, webp_q: int = 70, jpeg_q: int = 80) -> dict:
    """Write -480/-640 variants next to source and recompress the full JPEG in place."""
    source = Path(source)
    if VARIANT_RE.search(source.name):
        raise ValueError(f"refusing to treat a card variant as a full cover: {source}")
    im = _load(source)
    notes = {"source": str(source), "orig_px": im.size, "orig_bytes": source.stat().st_size}

    im480 = _resize_to_width(im, 480)
    notes["jpeg480"] = _save_jpeg(im480, source.with_name(source.stem + "-480.jpg"), jpeg480_q)
    notes["webp480"] = _save_webp(im480, source.with_name(source.stem + "-480.webp"), webp_q)

    im640 = _resize_to_width(im, 640)
    notes["jpeg640"] = _save_jpeg(im640, source.with_name(source.stem + "-640.jpg"), jpeg_q)
    notes["webp640"] = _save_webp(im640, source.with_name(source.stem + "-640.webp"), webp_q)

    full = _resize_long_side(im, 1400)
    tmp_full = source.with_name(source.stem + ".fulltmp.jpg")
    _save_jpeg(full, tmp_full, jpeg_q)
    new_size = tmp_full.stat().st_size
    # Keep the smaller file when dimensions did not need to change; always
    # replace when we had to shrink a huge original.
    if full.size != im.size or new_size < source.stat().st_size:
        tmp_full.replace(source)
        notes["full"] = new_size
        notes["full_px"] = full.size
        notes["full_action"] = "resized" if full.size != im.size else "recompressed"
    else:
        tmp_full.unlink(missing_ok=True)
        notes["full"] = source.stat().st_size
        notes["full_px"] = im.size
        notes["full_action"] = "kept-original"
    return notes


def main(argv: list[str] | None = None) -> int:
    os.chdir(ROOT)
    targets = [Path(a) for a in (argv or sys.argv[1:])]
    covers = targets or find_covers()
    if not covers:
        print("no covers found", file=sys.stderr)
        return 1
    total480 = total_full_before = total_full_after = 0
    for src in covers:
        before = src.stat().st_size
        total_full_before += before
        notes = write_variants(src)
        total480 += notes["webp480"]
        total_full_after += notes["full"]
        print(
            f"{src.relative_to(ROOT)}: {notes['orig_px'][0]}x{notes['orig_px'][1]} "
            f"{before // 1024}KB -> full {notes['full_px'][0]}x{notes['full_px'][1]} "
            f"{notes['full'] // 1024}KB ({notes['full_action']}); "
            f"480 webp {notes['webp480'] // 1024}KB / jpeg {notes['jpeg480'] // 1024}KB; "
            f"640 webp {notes['webp640'] // 1024}KB / jpeg {notes['jpeg640'] // 1024}KB"
        )
    print(
        f"done: {len(covers)} covers; full JPEGs {total_full_before // 1024}KB -> {total_full_after // 1024}KB; "
        f"480 webp set {total480 // 1024}KB"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
