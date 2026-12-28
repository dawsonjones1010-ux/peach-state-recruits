# Peach State Recruits house style for Instagram slides (1080x1350). Rules: tools/design/HOUSE-STYLE.md.
# Pure Pillow (no browser), so slides render the same on any machine. Fonts (SIL OFL) are in tools/fonts.
# Used by tools/roster-post/carousel.py and tools/commits-roundup/make_slides.py.
import math, os, re
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops, ImageOps

W, H = 1080, 1350
M = 72                      # side margin
FOOT_H = 92                 # footer height
FOOT_Y = H - FOOT_H         # top of footer

def _hex(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

NAVY, NAVY2, NAVY3 = _hex('141b29'), _hex('1f2939'), _hex('2c3850')
INK, CREAM, CREAM2 = _hex('121722'), _hex('f2e9d8'), _hex('ddcfb3')
PEACH, BURNT, TAN, SLATE = _hex('ff8a4c'), _hex('b84a14'), _hex('d6a46b'), _hex('7d879a')
MU_NAVY, MU_CREAM = _hex('a3acbd'), _hex('6a6050')
hexc = _hex

def tools_dir():
    here = os.path.dirname(os.path.abspath(__file__))
    for d in (os.environ.get('PSR_TOOLS'), os.path.join(here, '..'), '/home/claude/live/repo/tools'):
        if d and os.path.exists(os.path.join(d, 'fonts', 'BarlowCondensed-BlackItalic.ttf')):
            return os.path.abspath(d)
    raise SystemExit('PSR fonts not found: set PSR_TOOLS to the repo tools folder')
TOOLS = tools_dir()
_FILES = {'hd': 'BarlowCondensed-BlackItalic.ttf', 'hdx': 'BarlowCondensed-ExtraBoldItalic.ttf', 'num': 'Anton.ttf',
          'lab': 'BarlowCondensed-SemiBold.ttf', 'labb': 'Barlow.ttf', 'labm': 'BarlowCondensed-Medium.ttf',
          'body': 'Barlow-SemiBold.ttf', 'bodyb': 'Barlow-Bold.ttf', 'bodym': 'Barlow-Medium.ttf'}
_cache = {}
def F(key, size):
    k = (key, int(size))
    if k not in _cache: _cache[k] = ImageFont.truetype(os.path.join(TOOLS, 'fonts', _FILES[key]), int(size))
    return _cache[k]

# ---------- text ----------
def tw(s, font, track=0.0):
    """Width of s in px. track = letter spacing in em."""
    if not s: return 0
    if not track: return font.getlength(s)
    return sum(font.getlength(ch) for ch in s) + track * font.size * (len(s) - 1)

def text(d, x, y, s, font, fill, track=0.0, anchor='ls', stroke=0, stroke_fill=None):
    """Draw s with its baseline at y (anchor 'ls'), or right-aligned at x ('rs'), or centered ('ms')."""
    w = tw(s, font, track)
    if anchor[0] == 'r': x -= w
    elif anchor[0] == 'm': x -= w / 2
    if not track:
        d.text((x, y), s, font=font, fill=fill, anchor='l' + anchor[1], stroke_width=stroke, stroke_fill=stroke_fill); return w
    for ch in s:
        d.text((x, y), ch, font=font, fill=fill, anchor='l' + anchor[1], stroke_width=stroke, stroke_fill=stroke_fill)
        x += font.getlength(ch) + track * font.size
    return w

def outline_text(im, x, y, s, font, color, width=4):
    """Hollow letters (outline only), baseline at y."""
    m = Image.new('L', im.size, 0); md = ImageDraw.Draw(m)
    md.text((x, y), s, font=font, fill=255, anchor='ls', stroke_width=width, stroke_fill=255)
    md.text((x, y), s, font=font, fill=0, anchor='ls')
    im.paste(Image.new('RGBA', im.size, color), (0, 0), m)

def fit(s, key, size, maxw, track=0.0, minsize=20):
    while size > minsize and tw(s, F(key, size), track) > maxw: size -= 2
    return F(key, size)

def wrap(s, font, maxw, track=0.0):
    out, cur = [], ''
    for w in s.split():
        t = (cur + ' ' + w).strip()
        if cur and tw(t, font, track) > maxw: out.append(cur); cur = w
        else: cur = t
    if cur: out.append(cur)
    return out

def fit_lines(s, key, size, maxw, maxlines, track=0.0, minsize=24):
    """Largest font size (<= size) at which s wraps into at most maxlines lines of width maxw."""
    while size > minsize:
        f = F(key, size); ls = wrap(s, f, maxw, track)
        if len(ls) <= maxlines and all(tw(l, f, track) <= maxw for l in ls): return f, ls
        size -= 2
    f = F(key, minsize); return f, wrap(s, f, maxw, track)

def rich(d, x, y, s, size, maxw, fill, bold_fill, lh=1.28, regular='body', bold='bodyb', draw=True):
    """Draw text with <b>..</b> spans, wrapped to maxw. y = first baseline. Returns the baseline of the last line."""
    toks = []
    for i, part in enumerate(re.split(r'</?b>', s)):
        for w in part.split(' '):
            if w: toks.append((w, i % 2 == 1))
    fr, fb = F(regular, size), F(bold, size); sp = fr.getlength(' ')
    lines, cur, cw = [], [], 0
    for w, b in toks:
        ww = (fb if b else fr).getlength(w)
        if cur and cw + sp + ww > maxw: lines.append(cur); cur, cw = [], 0
        cw += (sp if cur else 0) + ww; cur.append((w, b, ww))
    if cur: lines.append(cur)
    for li, line in enumerate(lines):
        xx = x; yy = y + li * size * lh
        if draw:
            for w, b, ww in line:
                d.text((xx, yy), w, font=fb if b else fr, fill=bold_fill if b else fill, anchor='ls'); xx += ww + sp
    return y + (len(lines) - 1) * size * lh

# ---------- shapes ----------
SK = math.tan(math.radians(10))
def skew_rect(d, x0, y0, x1, y1, fill, k=SK):
    """Parallelogram leaning right like italic type."""
    h = y1 - y0
    d.polygon([(x0 + h * k, y0), (x1 + h * k, y0), (x1, y1), (x0, y1)], fill=fill)

def kicker(d, x, y, s, color, size=28):
    skew_rect(d, x, y - 17, x + 44, y - 11, color, k=0.6)
    text(d, x + 60, y, s.upper(), F('labb', size), color, track=0.18)

def label(d, x, y, s, color, size=24, key='labb', anchor='ls', track=0.14):
    return text(d, x, y, s.upper(), F(key, size), color, track=track, anchor=anchor)

# ---------- canvas ----------
_PROT = None

def protect(mask, box=(0, 0)):
    """Mark an area (L mask, 255 = photo) so finish() leaves it without grain."""
    global _PROT
    if _PROT is None: _PROT = Image.new('L', (W, H), 0)
    lay = Image.new('L', (W, H), 0); lay.paste(mask, box)
    _PROT = ImageChops.lighter(_PROT, lay)

def _grain(strength):
    n = Image.effect_noise((540, 675), 64).resize((W, H), Image.BILINEAR)
    return n.point(lambda v: 128 + int((v - 128) * strength))

def canvas(kind):
    """kind 'navy' or 'cream'. Base color + soft vignette + film grain."""
    global _PROT
    _PROT = Image.new('L', (W, H), 0)   # where photos sit: finish() keeps the grain off them so faces and fields stay sharp
    base = NAVY if kind == 'navy' else CREAM
    im = Image.new('RGBA', (W, H), base)
    g = Image.new('L', (W, H), 0); gd = ImageDraw.Draw(g)
    if kind == 'navy':
        gd.ellipse((-500, -500, 1100, 900), fill=70); g = g.filter(ImageFilter.GaussianBlur(220))
        im = Image.composite(Image.new('RGBA', (W, H), NAVY3), im, g)
    else:
        gd.rectangle((0, 0, W, H), fill=60); gd.ellipse((-260, -200, W + 260, H + 200), fill=0)
        g = g.filter(ImageFilter.GaussianBlur(200))
        im = Image.composite(Image.new('RGBA', (W, H), _hex('c9b48f')), im, g)
    return im

def finish(im, kind):
    """Add grain last so it sits over everything, like printed paper or film."""
    rgb = im.convert('RGB'); gr = _grain(0.30 if kind == 'cream' else 0.32).convert('RGB')
    out = ImageChops.overlay(rgb, gr) if kind == 'navy' else ImageChops.soft_light(rgb, gr)
    out = Image.blend(rgb, out, 0.45 if kind == 'cream' else 0.45)
    if _PROT is not None and _PROT.getbbox(): out = Image.composite(rgb, out, _PROT)   # no grain over photos
    return out

def seam(im, cx, cy, r, a0, a1, color=PEACH, opacity=0.15, stroke=7):
    """A baseball seam (arc with V stitches) as a faint decoration."""
    lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(lay)
    c = color[:3] + (255,)
    d.arc((cx - r, cy - r, cx + r, cy + r), a0, a1, fill=c, width=stroke)
    a = a0 + 3
    while a < a1 - 2:
        p = lambda ang, rr: (cx + rr * math.cos(math.radians(ang)), cy + rr * math.sin(math.radians(ang)))
        i = p(a, r - 4); d.line([i, p(a - 1.7, r + 36)], fill=c, width=stroke - 1); d.line([i, p(a - 1.7, r - 44)], fill=c, width=stroke - 1)
        a += 5.2
    lay.putalpha(lay.getchannel('A').point(lambda v: int(v * opacity)))
    return Image.alpha_composite(im, lay)

def glass(im, box, color, alpha):
    """Translucent rectangle (Pillow replaces alpha when drawing on RGBA, so composite a layer instead)."""
    lay = Image.new('RGBA', im.size, (0, 0, 0, 0)); ImageDraw.Draw(lay).rectangle(box, fill=color[:3] + (alpha,))
    im.alpha_composite(lay)

def arrow(d, x, y, size, color):
    """Right arrow, x,y = left end on the vertical middle."""
    t = max(4, size // 7); d.rectangle((x, y - t / 2, x + size * 0.7, y + t / 2), fill=color)
    d.polygon([(x + size * 0.5, y - size * 0.36), (x + size, y), (x + size * 0.5, y + size * 0.36)], fill=color)

def stripe(d, color):
    d.rectangle((0, 0, W, 13), fill=color)

def logo_disc(path, size, ring):
    lg = Image.open(path).convert('RGBA').resize((size, size), Image.LANCZOS)
    m = Image.new('L', (size, size), 0); ImageDraw.Draw(m).ellipse((0, 0, size - 1, size - 1), fill=255)
    out = Image.new('RGBA', (size + 6, size + 6), (0, 0, 0, 0)); od = ImageDraw.Draw(out)
    od.ellipse((0, 0, size + 5, size + 5), fill=ring); out.paste(lg, (3, 3), m)
    return out

def brand(im, kind, logo, right, idx=None, total=None):
    d = ImageDraw.Draw(im)
    fg = CREAM if kind == 'navy' else INK; mu = MU_NAVY if kind == 'navy' else MU_CREAM; acc = PEACH if kind == 'navy' else BURNT
    disc = logo_disc(logo, 58, CREAM if kind == 'navy' else NAVY); im.alpha_composite(disc, (M - 3, 46))
    text(d, M + 76, 86, 'PEACH STATE RECRUITS', F('labb', 26), fg, track=0.16)
    x = W - M
    if idx:
        pg = f'{idx:02d}/{total:02d}'; x -= text(d, x, 88, pg, F('num', 30), acc, anchor='rs') + 20
    if right: text(d, x, 86, right.upper(), F('labb', 22), mu, track=0.16, anchor='rs')

def footer(im, kind):
    d = ImageDraw.Draw(im)
    line = NAVY3 if kind == 'navy' else CREAM2; mu = MU_NAVY if kind == 'navy' else MU_CREAM; acc = PEACH if kind == 'navy' else BURNT
    d.rectangle((M, FOOT_Y, W - M, FOOT_Y + 2), fill=line)
    text(d, M, FOOT_Y + 56, '@PEACHSTATERECRUITS', F('lab', 24), mu, track=0.14)
    text(d, W - M, FOOT_Y + 56, 'PEACHSTATERECRUITS.COM', F('labb', 24), acc, track=0.14, anchor='rs')

def tab(im, x_right, y, s, size=36):
    """Peach parallelogram tag with dark italic text, right-aligned at x_right. y = top."""
    d = ImageDraw.Draw(im); f = F('hdx', size); w = tw(s.upper(), f, 0.04)
    h = int(size * 1.75); aw = size * 0.9; x0 = x_right - w - 72 - aw - 18
    skew_rect(d, x0, y, x_right, y + h, PEACH, k=0.22)
    text(d, x0 + 36 + h * 0.11, y + h * 0.5 + size * 0.36, s.upper(), f, INK, track=0.04)
    arrow(d, x0 + 36 + h * 0.11 + w + 18, y + h * 0.5 + 1, aw, INK)
    return h

def save(im, path):
    """Full-color PNG. (A 256-color palette made faces and fields look blotchy, so it's gone.)"""
    im.convert('RGB').save(path, optimize=True, compress_level=9)

def photo_panel(im, path, h, focus=(0.5, 0.5), fade=300, top_shade=230):
    """Color photo across the top h px, lightly graded to sit in the house palette, fading into navy at its bottom
    and darkened at the top so the brand bar stays readable. Returns the new image."""
    from PIL import ImageEnhance, ImageOps
    ph = Image.open(path).convert('RGB')
    ph = ImageOps.fit(ph, (W, h), Image.LANCZOS, centering=focus)   # shrinks a big original; never blurred
    ph = ph.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
    ph = ImageEnhance.Color(ph).enhance(0.93)
    ph = ImageEnhance.Contrast(ph).enhance(1.05)
    ph = Image.blend(ph, Image.new('RGB', (W, h), NAVY[:3]), 0.08).convert('RGBA')
    top_a = Image.new('L', (1, h), 0); keep = Image.new('L', (1, h), 255)
    for y in range(h):
        if y < top_shade: top_a.putpixel((0, y), int(215 * (1 - y / top_shade) ** 1.4))
        if y > h - fade: keep.putpixel((0, y), max(0, 255 - min(255, int(255 * ((y - (h - fade)) / (fade - 40)) ** 1.1))))
    shade = Image.new('RGBA', (W, h), NAVY); shade.putalpha(top_a.resize((W, h)))
    ph = Image.alpha_composite(ph, shade); ph.putalpha(keep.resize((W, h)))
    protect(keep.resize((W, h)).point(lambda v: int(v * 0.9)))
    out = im.copy(); out.alpha_composite(ph, (0, 0)); return out

def lum(c):
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]

def on_color(c):
    """Readable text color on background c."""
    return INK if lum(c) > 150 else CREAM

def text_shadow(im, x, y, s, font, radius=16, alpha=170, track=0.0):
    """Soft dark glow behind text drawn later at the same spot, so it reads over a photo."""
    lay = Image.new('L', im.size, 0); text(ImageDraw.Draw(lay), x, y, s, font, 255, track=track)
    lay = lay.filter(ImageFilter.GaussianBlur(radius)).point(lambda v: min(255, int(v * alpha / 255 * 1.6)))
    im.paste(Image.new('RGBA', im.size, NAVY), (0, 0), lay)

def headshot_circle(im, path, cx, cy, d, ring=CREAM, ring_w=10, mode='photo', focus=(0.5, 0.38), accent=None):
    """Round player photo (or college logo) with a light ring and soft shadow, centered at (cx, cy), diameter d.
    mode 'photo' fills the circle with the photo; mode 'logo' centers the logo on its own background color."""
    src = Image.open(path).convert('RGB')
    if mode == 'photo':
        face = ImageOps.fit(src, (d, d), Image.LANCZOS, centering=focus)
        if src.width > d * 1.3: face = face.filter(ImageFilter.UnsharpMask(radius=1.0, percent=45, threshold=2))
    else:
        bg = src.getpixel((2, 2)); face = Image.new('RGB', (d, d), bg)
        s = min(d * 0.74 / src.width, d * 0.74 / src.height)
        lg = src.resize((max(1, int(src.width * s)), max(1, int(src.height * s))), Image.LANCZOS)
        face.paste(lg, ((d - lg.width) // 2, (d - lg.height) // 2))
    D = d + 2 * ring_w; pad = 40
    sh = Image.new('L', (D + 2 * pad, D + 2 * pad), 0); ImageDraw.Draw(sh).ellipse((pad, pad + 10, pad + D, pad + D + 10), fill=170)
    sh = sh.filter(ImageFilter.GaussianBlur(18))
    im.paste(Image.new('RGBA', sh.size, NAVY), (cx - D // 2 - pad, cy - D // 2 - pad), sh)
    lay = Image.new('RGBA', (D, D), (0, 0, 0, 0)); ld = ImageDraw.Draw(lay)
    if accent: ld.ellipse((0, 0, D - 1, D - 1), fill=accent[:3] + (255,)); ld.ellipse((4, 4, D - 5, D - 5), fill=ring[:3] + (255,))
    else: ld.ellipse((0, 0, D - 1, D - 1), fill=ring[:3] + (255,))
    m = Image.new('L', (d * 4, d * 4), 0); ImageDraw.Draw(m).ellipse((0, 0, d * 4 - 1, d * 4 - 1), fill=255)
    lay.paste(face, (ring_w, ring_w), m.resize((d, d), Image.LANCZOS))
    im.alpha_composite(lay, (cx - D // 2, cy - D // 2))
    pm = Image.new('L', (D, D), 0); ImageDraw.Draw(pm).ellipse((0, 0, D - 1, D - 1), fill=255)
    protect(pm, (cx - D // 2, cy - D // 2))

def logo_cutout(path):
    """School logo with its plain background removed (only the background touching the edges, so dark parts inside stay)."""
    src = Image.open(path).convert('RGBA')
    if src.getextrema()[3][0] < 250: return src.crop(src.getbbox())   # already has transparency
    rgb = src.convert('RGB'); w, h = rgb.size
    big = Image.new('RGB', (w + 2, h + 2), rgb.getpixel((1, 1))); big.paste(rgb, (1, 1))
    ImageDraw.floodfill(big, (0, 0), (255, 0, 255), thresh=60)
    key = big.crop((1, 1, w + 1, h + 1))
    a = Image.eval(ImageChops.difference(key, Image.new('RGB', (w, h), (255, 0, 255))).convert('L'), lambda v: 255 if v > 8 else 0)
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))   # trim the dark fringe, soft edge
    src.putalpha(a); return src.crop(a.getbbox())

def banner_panel(im, logo_path, col, h=640, box=None):
    """When there's no field photo: the school's own logo, big, on its color with slanted pinstripes, fading into navy.
    box = (x0, y0, x1, y1) where the logo may sit (default: the top area under the brand bar)."""
    lay = Image.new('RGBA', (W, h), col[:3] + (255,)); ld = ImageDraw.Draw(lay)
    dark = tuple(int(v * 0.84) for v in col[:3]) + (255,)
    for x in range(-h, W + h, 46): ld.polygon([(x, h), (x + 12, h), (x + 12 + h * 0.36, 0), (x + h * 0.36, 0)], fill=dark)
    lg = logo_cutout(logo_path)
    x0, y0, x1, y1 = box or (M, 140, W - M, h - 230)
    s = min((x1 - x0) / lg.width, (y1 - y0) / lg.height, 1.6)   # never blow a small logo up past 1.6x
    lg = lg.resize((max(1, round(lg.width * s)), max(1, round(lg.height * s))), Image.LANCZOS)
    if s > 1: lg = lg.filter(ImageFilter.UnsharpMask(radius=1.2, percent=60, threshold=2))
    px, py = x0 + (x1 - x0 - lg.width) // 2, y0 + (y1 - y0 - lg.height) // 2
    shadow = Image.new('RGBA', lg.size, NAVY[:3] + (0,)); shadow.putalpha(lg.getchannel('A').point(lambda v: v * 0.45))
    shadow = shadow.filter(ImageFilter.GaussianBlur(14)); lay.alpha_composite(shadow, (px, py + 12)); lay.alpha_composite(lg, (px, py))
    keep = Image.new('L', (1, h), 255)
    for y in range(h):
        if y > h - 300: keep.putpixel((0, y), max(0, 255 - int(255 * ((y - (h - 300)) / 260) ** 1.1)))
    sh = Image.new('L', (1, h), 0)
    for y in range(min(170, h)): sh.putpixel((0, y), int(140 * (1 - y / 170) ** 1.6))
    shade = Image.new('RGBA', (W, h), NAVY); shade.putalpha(sh.resize((W, h)))
    lay = Image.alpha_composite(lay, shade); lay.putalpha(keep.resize((W, h)))
    lm = Image.new('L', (W, h), 0); lm.paste(lg.getchannel('A'), (px, py)); protect(lm)
    out = im.copy(); out.alpha_composite(lay, (0, 0)); return out
