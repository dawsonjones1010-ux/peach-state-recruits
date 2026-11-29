#!/usr/bin/env python3
"""Builds images/share.jpg, the site-wide 1200x630 link preview.

All important content (logo, headline, 11K+ followers) sits in a centered
630x630 safe zone so Instagram's square center-crop keeps it intact. The
left and right wings are decorative only: dimmed, blurred feature covers.
The image is meant to read well both as a 1.91:1 card (Facebook, X, iMessage)
and cropped square (Instagram DMs).

Run from the repo root: python3 tools/build_share.py [slug slug ...]
With no slugs, uses the newest players that have a local cover.
"""
import json
import os
import sys

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

W, H = 1200, 630
SAFE = 630
SAFE_X = (W - SAFE) // 2  # 285; content must stay in x=285..915
CX = W // 2
PEACH = (255, 138, 76)
INK = (7, 11, 20)
WHITE = (255, 255, 255)
PEACH_SOFT = (255, 178, 125)
MUTED = (235, 238, 245)


def _cover_path(slug):
    default = f"images/players/{slug}.jpg"
    if os.path.exists(default):
        return default
    try:
        for pl in json.load(open("players.json", encoding="utf-8")):
            if pl.get("slug") == slug and pl.get("coverImage"):
                c = str(pl["coverImage"]).split("?")[0]
                if os.path.exists(c):
                    return c
    except Exception:
        pass
    return ""


def _newest_slugs(n=3):
    try:
        players = json.load(open("players.json", encoding="utf-8"))
    except Exception:
        return []
    out = []
    for pl in players:
        slug = pl.get("slug") or ""
        if slug and _cover_path(slug) and slug not in out:
            out.append(slug)
        if len(out) >= n:
            break
    return out


def _font(path, size):
    return ImageFont.truetype(path, size)


A = lambda n: _font("tools/fonts/Anton.ttf", n)
B = lambda n: _font("tools/fonts/Barlow.ttf", n)


def _scale_cover(im, box_w, box_h, bias="center"):
    """Cover-scale and crop. bias: left, right, or center of the source.

    Wings prefer a slight inward bias so we get more of the photographic
    half of a typical feature graphic, not a chopped line of cover type.
    """
    s = max(box_w / im.width, box_h / im.height)
    c = im.resize((int(im.width * s) + 1, int(im.height * s) + 1), Image.LANCZOS)
    if bias == "left":
        # not the far left (often typography on commit graphics)
        x0 = max(0, int((c.width - box_w) * 0.35))
    elif bias == "right":
        x0 = min(c.width - box_w, int((c.width - box_w) * 0.75))
    else:
        x0 = (c.width - box_w) // 2
    y0 = max(0, (c.height - box_h) // 2)
    return c.crop((x0, y0, x0 + box_w, y0 + box_h))


def _hfade(width, height, side, fade_start, fade_end):
    """Horizontal opacity mask. side='left' is opaque on the left."""
    mask = Image.new("L", (width, height), 0)
    px = mask.load()
    span = max(1, fade_end - fade_start)
    for x in range(width):
        if side == "left":
            if x <= fade_start:
                a = 255
            elif x >= fade_end:
                a = 0
            else:
                a = int(255 * (1 - (x - fade_start) / span))
        else:
            # Opaque on the right: fade_start..fade_end goes 0 -> 255, then solid.
            if x >= fade_end:
                a = 255
            elif x <= fade_start:
                a = 0
            else:
                a = int(255 * (x - fade_start) / span)
        for y in range(height):
            px[x, y] = a
    return mask


def _wing(cover, side):
    """Dimmed, slightly blurred cover slice for one side of the banner."""
    box_w, box_h = 440, H
    bias = "left" if side == "left" else "right"
    c = _scale_cover(cover, box_w, box_h, bias=bias)
    # Downscale-blur-upscale dissolves cover typography so a chopped wing
    # never looks like a broken headline, but the 1.91:1 banner still
    # reads as baseball imagery.
    sm = c.resize((max(1, c.width // 3), max(1, c.height // 3)), Image.BILINEAR)
    sm = sm.filter(ImageFilter.GaussianBlur(3))
    c = sm.resize((c.width, c.height), Image.BILINEAR)
    c = ImageEnhance.Color(c).enhance(0.85)
    c = ImageEnhance.Contrast(c).enhance(1.08)
    c = ImageEnhance.Brightness(c).enhance(0.55)
    # Solid graphic in the outer ~240px, fading before the typography.
    if side == "left":
        mask = _hfade(box_w, box_h, "left", fade_start=240, fade_end=400)
    else:
        mask = _hfade(box_w, box_h, "right", fade_start=40, fade_end=200)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    c_rgba = c.convert("RGBA")
    c_rgba.putalpha(mask)
    x = 0 if side == "left" else (W - box_w)
    layer.paste(c_rgba, (x, 0), c_rgba)
    return layer


def _center_shade():
    """Soft navy band over the safe zone so type stays readable."""
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    # Horizontal alpha: 0 at the far sides, 216 through the safe zone
    mask = Image.new("L", (W, H), 0)
    px = mask.load()
    pad = 16  # keep the navy band mostly inside the safe zone
    left, right = SAFE_X - pad, SAFE_X + SAFE + pad
    for x in range(W):
        if SAFE_X <= x <= SAFE_X + SAFE - 1:
            a = 216
        elif x < left or x > right:
            a = 0
        elif x < SAFE_X:
            a = int(216 * (x - left) / pad)
        else:
            a = int(216 * (right - x) / pad)
        for y in range(H):
            px[x, y] = a
    shade = Image.new("RGBA", (W, H), INK + (255,))
    shade.putalpha(mask)
    layer.alpha_composite(shade)
    return layer


def _rounded_rect(draw, xy, radius, fill):
    draw.rounded_rectangle(xy, radius, fill=fill)


def build(slugs):
    covers = [Image.open(p).convert("RGB") for s in slugs if (p := _cover_path(s))]
    bg = Image.new("RGBA", (W, H), INK + (255,))

    if covers:
        # Very soft full-bleed texture from the lead cover, then the side wings.
        tex = _scale_cover(covers[0], W, H, bias="center")
        tex = ImageEnhance.Brightness(tex.filter(ImageFilter.GaussianBlur(48))).enhance(0.22)
        bg.paste(tex.convert("RGBA"), (0, 0))
        bg.alpha_composite(_wing(covers[0], "left"))
        if len(covers) > 1:
            bg.alpha_composite(_wing(covers[1], "right"))
        else:
            bg.alpha_composite(_wing(covers[0], "right"))

    bg.alpha_composite(_center_shade())
    d = ImageDraw.Draw(bg)

    # --- typography, all centered in the 630x630 safe zone (pad ~50px) ---
    # Vertical stack, optically balanced in the square.
    logo_size = 120
    y = 54
    if os.path.exists("images/logo.png"):
        badge = Image.open("images/logo.png").convert("RGBA").resize((logo_size, logo_size), Image.LANCZOS)
        bg.alpha_composite(badge, (CX - logo_size // 2, y))
    y += logo_size + 14

    # Wordmark: PEACH STATE (white) + RECRUITS (peach), one centered line
    wf, gap = B(30), 10
    left, right = "PEACH STATE", "RECRUITS"
    total = wf.getlength(left) + gap + wf.getlength(right)
    x = CX - total / 2
    d.text((x, y), left, font=wf, fill=WHITE, anchor="lt")
    d.text((x + wf.getlength(left) + gap, y), right, font=wf, fill=PEACH_SOFT, anchor="lt")
    y += 30 + 36

    # Brand headline, stacked so it stays inside the square
    hf = A(92)
    d.text((CX, y), "YOUR FILM.", font=hf, fill=WHITE, anchor="mt")
    # Anton 92 is ~81px tall; tight leading
    y += 86
    d.text((CX, y), "FEATURED.", font=hf, fill=PEACH, anchor="mt")
    y += 86 + 18

    sub = B(30)
    d.text((CX, y), "Baseball Recruiting Features & Tools", font=sub, fill=MUTED, anchor="mt")
    y += 30 + 28

    # Stats pill — only established figures already used on the site
    pill_text = "4M+ VIEWS  |  11K+ FOLLOWERS"
    pf = B(26)
    tw = pf.getlength(pill_text)
    pad_x, pad_y = 28, 14
    pw, ph = tw + pad_x * 2, 26 + pad_y * 2
    _rounded_rect(d, [CX - pw / 2, y, CX + pw / 2, y + ph], 12, PEACH)
    d.text((CX, y + ph / 2), pill_text, font=pf, fill=INK, anchor="mm")

    # Keep typography inside the square safe zone with a comfortable margin.
    margin = 50
    max_w = SAFE - 2 * margin
    assert hf.getlength("YOUR FILM.") <= max_w
    assert (wf.getlength(left) + gap + wf.getlength(right)) <= max_w
    assert sub.getlength("Baseball Recruiting Features & Tools") <= max_w
    assert pw <= max_w

    out = "images/share.jpg"
    rgb = bg.convert("RGB")
    rgb.save(out, quality=86, optimize=True, progressive=True)
    size = os.path.getsize(out)
    if size > 300_000:
        rgb.save(out, quality=80, optimize=True, progressive=True)
        size = os.path.getsize(out)
    print(f"wrote {out} ({size} bytes) from {slugs}; safe zone x={SAFE_X}..{SAFE_X+SAFE}")
    return out


def main():
    argv = sys.argv[1:]
    if argv and argv[0] == "--root" and len(argv) >= 2:
        os.chdir(os.path.abspath(argv[1]))
        argv = argv[2:]
    elif os.environ.get("PSR_ROOT"):
        os.chdir(os.path.abspath(os.environ["PSR_ROOT"]))
    slugs = argv or _newest_slugs(3) or ["eduardo-vazquez", "chase-doyle", "cole-corey"]
    build(slugs)


if __name__ == "__main__":
    main()
