# Roster Reel: 1080x1920 MP4 (about 12 s) for Instagram, built from a roster breakdown.
#
#   python3 -I make_reel.py spec.json out.mp4 [cover.png]
#
# spec.json holds only numbers that are already on the school's roster graphic:
#   short, conf, season (roster year), players, freshmen, statsSeason, record,
#   frAB, frIP (freshman % of at-bats / innings), fsAB, fsIP (freshmen + sophomores %),
#   source (e.g. "lsusports.net"), graphic (path to the daily roster PNG, used for the
#   school logo), theme {bg, card, line, primary, accent} (optional).
# Or pass a batch post.json (tools/roster-post batch output) with --post; the numbers are
# then computed exactly as one-page.js computes them for the graphic.
#
# Needs: Python 3 + Pillow, ffmpeg, Inter fonts (/usr/share/fonts/opentype/inter).
import json, os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
FONTS = os.environ.get('PSR_FONTS', '/usr/share/fonts/opentype/inter')
PSR_LOGO = os.environ.get('PSR_LOGO', os.path.join(REPO, 'images', 'logo.png'))


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name + '.otf'), size)


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# ---------- spec ----------
CL = ['FR', 'SO', 'JR', 'SR']


def spec_from_post(d):
    """Same math as one-page.js: share = round(class / total * 100)."""
    pt = d['playtime']

    def share(k, cls):
        t = sum(pt[k].get(c, 0) for c in CL)
        return round(sum(pt[k].get(c, 0) for c in cls) / t * 100)

    rows = d['rows']
    cls = lambda c: re.sub(r'^R-?', '', c.upper().replace('.', ''))
    fr = sum(1 for r in rows if cls(r[1]) == 'FR')
    rec = pt.get('record')
    return {
        'short': d.get('short') or d['name'], 'conf': d.get('conf', ''), 'season': d['season'],
        'players': len(rows), 'freshmen': fr, 'statsSeason': pt.get('season'),
        'record': rec if isinstance(rec, str) else None,
        'frAB': share('ab', ['FR']), 'frIP': share('ip', ['FR']),
        'fsAB': share('ab', ['FR', 'SO']), 'fsIP': share('ip', ['FR', 'SO']),
        'source': d['source'].split('/')[0], 'logo': d.get('logo') or '', 'theme': d.get('theme') or {},
    }


def load_spec(argv):
    if argv[0] == '--post':
        return spec_from_post(json.load(open(argv[1]))), argv[2:]
    s = json.load(open(argv[0]))
    base = os.path.dirname(os.path.abspath(argv[0]))
    for k in ('graphic', 'logo'):
        if s.get(k) and not os.path.isabs(s[k]):
            s[k] = os.path.join(base, s[k])
    for c in s.get('clips') or []:
        if c.get('file') and not os.path.isabs(c['file']):
            c['file'] = os.path.join(base, c['file'])
    return s, argv[1:]


def school_logo(s, bg):
    """School logo: its own file if given, else cut from the roster graphic (96px box at 52,112)."""
    if s.get('logo') and os.path.exists(s['logo']):
        return Image.open(s['logo']).convert('RGBA')
    g = Image.open(s['graphic']).convert('RGBA')
    im = g.crop((50, 110, 150, 210))
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, gg, b, a = px[x, y]
            dist = abs(r - bg[0]) + abs(gg - bg[1]) + abs(b - bg[2])
            px[x, y] = (r, gg, b, min(255, max(0, (dist - 8) * 8)))
    return im


# ---------- drawing helpers ----------
def ease_out(t):
    t = min(1, max(0, t))
    return 1 - (1 - t) ** 3


def ease_back(t):
    t = min(1, max(0, t))
    c = 1.70158
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2


def text_size(f, t):
    b = f.getbbox(t)
    return b[2] - b[0], b[3]


def runs_sprite(lines, f, max_w=None, align='center', gap=1.08):
    """lines: list of lists of (text, rgb). Returns tight RGBA sprite."""
    asc, desc = f.getmetrics()
    lh = int((asc + desc) * gap)
    widths = [sum(f.getlength(t) for t, _ in ln) for ln in lines]
    w = int(max(widths)) + 8
    h = lh * len(lines) + 8
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    for i, ln in enumerate(lines):
        x = 4 + (w - 8 - widths[i]) / 2 if align == 'center' else 4
        for t, c in ln:
            d.text((x, 4 + i * lh), t, font=f, fill=c)
            x += f.getlength(t)
    return im


def wrap_runs(runs, f, max_w):
    """Word-wrap a list of (text, rgb) runs into lines."""
    words = []
    for t, c in runs:
        for i, wd in enumerate(t.split(' ')):
            if wd:
                words.append((wd, c))
    lines, cur, cur_w = [], [], 0
    sp = f.getlength(' ')
    for wd, c in words:
        wl = f.getlength(wd)
        if cur and cur_w + sp + wl > max_w:
            lines.append(cur)
            cur, cur_w = [], 0
        if cur:
            cur.append((' ', c))
            cur_w += sp
        cur.append((wd, c))
        cur_w += wl
    if cur:
        lines.append(cur)
    return lines


def fit_text(runs, fname, size, max_w, max_lines):
    while size > 20:
        f = font(fname, size)
        ls = wrap_runs(runs, f, max_w)
        if len(ls) <= max_lines and all(sum(f.getlength(t) for t, _ in l) <= max_w for l in ls):
            return runs_sprite(ls, f)
        size -= 4
    return runs_sprite(wrap_runs(runs, font(fname, size), max_w), font(fname, size))


def fit_lines(lines, fname, size, max_w):
    """Fixed line breaks; shrink the font until the widest line fits."""
    while size > 20:
        f = font(fname, size)
        if max(sum(f.getlength(t) for t, _ in l) for l in lines) <= max_w:
            return runs_sprite(lines, f)
        size -= 4
    return runs_sprite(lines, font(fname, size))


def stack(heights, gaps, center=900):
    """Top y of each block so the whole stack is centred on `center`."""
    total = sum(heights) + sum(gaps)
    y, out = center - total / 2, []
    for i, h in enumerate(heights):
        out.append(y)
        y += h + (gaps[i] if i < len(gaps) else 0)
    return out


def put(frame, spr, cx, y, opacity=1.0, scale=1.0, dy=0, anchor='center'):
    """Paste sprite centred on cx (or left at cx) with top at y."""
    if opacity <= 0.003:
        return
    if scale != 1.0:
        nw, nh = max(1, int(spr.width * scale)), max(1, int(spr.height * scale))
        spr2 = spr.resize((nw, nh), Image.LANCZOS)
        y = y + (spr.height - nh) / 2
    else:
        spr2 = spr
    if opacity < 1:
        a = spr2.getchannel('A').point(lambda v: int(v * opacity))
        spr2 = spr2.copy()
        spr2.putalpha(a)
    x = cx - spr2.width / 2 if anchor == 'center' else cx
    frame.alpha_composite(spr2, (int(round(x)), int(round(y + dy))))


def appear(f, t0, dur=10, dist=50):
    t = (f - t0) / dur
    return ease_out(t), (1 - ease_out(t)) * dist


def rounded_bar(w, h, frac, track, fill):
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=h // 2, fill=track)
    fw = int(w * max(0, min(1, frac)))
    if fw >= h:
        d.rounded_rectangle((0, 0, fw - 1, h - 1), radius=h // 2, fill=fill)
    elif fw > 0:
        d.ellipse((0, 0, h - 1, h - 1), fill=fill)
    return im


# ---------- the reel ----------
def build(s, out, cover=None):
    th = s.get('theme') or {}
    BG = hexrgb(th.get('bg', '#0f0d12'))
    CARD = hexrgb(th.get('card', '#1b181f'))
    LINE = hexrgb(th.get('line', '#2e2737'))
    P = hexrgb(th.get('primary', '#451c7d'))
    A = hexrgb(th.get('accent', th.get('textAccent', '#8f77b1')))
    WHITE, MUTED = (245, 241, 234), (168, 164, 176)
    school = s['short']

    # background: dark with a soft glow of the school colour at the top right, plus a top bar
    bg = Image.new('RGBA', (W, H), BG + (255,))
    glow = Image.new('RGBA', (W, H))
    ImageDraw.Draw(glow).ellipse((380, -520, 1500, 560), fill=P + (120,))
    bg.alpha_composite(glow.filter(ImageFilter.GaussianBlur(160)))
    ImageDraw.Draw(bg).rectangle((0, 0, W, 12), fill=P)

    # brand row (stays the whole time), below Instagram's top bar
    psr = Image.open(PSR_LOGO).convert('RGBA').resize((84, 84), Image.LANCZOS)
    mask = Image.new('L', (84, 84))
    ImageDraw.Draw(mask).ellipse((0, 0, 83, 83), fill=255)
    psr.putalpha(Image.composite(psr.getchannel('A'), Image.new('L', (84, 84)), mask))
    brand = Image.new('RGBA', (600, 92))
    brand.alpha_composite(psr, (0, 3))
    bd = ImageDraw.Draw(brand)
    bd.text((102, 6), 'Peach State Recruits', font=font('Inter-ExtraBold', 36), fill=WHITE)
    bd.text((102, 48), '@peachstaterecruits', font=font('Inter-Bold', 30), fill=A)
    bg.alpha_composite(brand, (70, 200))
    pill_f = font('Inter-ExtraBold', 30)
    pill_t = f"{s['season']} ROSTER BREAKDOWN"
    pw = int(pill_f.getlength(pill_t)) + 44
    pill = Image.new('RGBA', (pw, 62))
    ImageDraw.Draw(pill).rounded_rectangle((0, 0, pw - 1, 61), radius=31, fill=P)
    ImageDraw.Draw(pill).text((22, 13), pill_t, font=pill_f, fill=(255, 255, 255))

    # sprites
    logo = school_logo(s, BG)
    logo = logo.resize((260, int(260 * logo.height / logo.width)), Image.LANCZOS)
    hook = fit_lines([[('Do freshmen', WHITE)], [('actually play', WHITE)], [('at ', WHITE), (school + '?', A)]],
                     'InterDisplay-Black', 170, 920)
    name = fit_text([(school, WHITE)], 'InterDisplay-Black', 170, 900, 1)
    sub = runs_sprite([[(f"NCAA D1 · {s['conf']}", MUTED)]], font('Inter-SemiBold', 40))
    players = fit_lines([[(str(s['players']), A), (' players', WHITE)], [(f"on the {s['season']} roster", WHITE)]],
                        'InterDisplay-ExtraBold', 80, 920)
    fresh = fit_text([(str(s['freshmen']), A), (' of them are freshmen', WHITE)], 'InterDisplay-ExtraBold', 70, 920, 2)
    rec = f" ({s['record']})" if s.get('record') else ''
    last = runs_sprite([[(f"LAST SEASON · {s['statsSeason']}{rec}", A)]], font('Inter-ExtraBold', 42))
    lab_ab = runs_sprite([[('of at-bats went to freshmen', WHITE)]], font('Inter-Bold', 54))
    lab_ip = runs_sprite([[('of innings pitched by freshmen', WHITE)]], font('Inter-Bold', 54))
    take1 = fit_text([('Yes, but most at-bats and innings go to ', WHITE), ('older players.', A)], 'InterDisplay-Black', 116, 920, 4)
    take2 = fit_text([('Add sophomores and it jumps to ', WHITE), (f"{s['fsAB']}%", A), (' of at-bats and ', WHITE), (f"{s['fsIP']}%", A), (' of innings.', WHITE)], 'Inter-Bold', 58, 880, 3)
    cta1 = fit_text([('Follow for ', WHITE), ('your school', A), (' next', WHITE)], 'InterDisplay-Black', 120, 900, 3)
    cta2 = runs_sprite([[('@peachstaterecruits', A)]], font('InterDisplay-ExtraBold', 64))
    cta3 = fit_text([('Free roster check at ', MUTED), ('peachstaterecruits.com', WHITE)], 'Inter-Bold', 46, 900, 2)
    src = fit_text([(f"Source: official {s['source']} roster and {s['statsSeason']} stats", MUTED)], 'Inter-Medium', 28, 900, 2)
    big_f = font('InterDisplay-Black', 250)
    big_h = runs_sprite([[('100%', A)]], big_f).height

    # timeline (frames)
    A0, A1 = 0, 66        # hook
    B0, B1 = 66, 126      # school + roster size
    C0, C1 = 126, 201     # freshman share of at-bats
    C2 = 276              # freshman share of innings: C1..C2
    D0, D1 = 276, 348     # takeaway
    E0, E1 = 348, 414     # follow
    SLOTS = [(A0, B1), (C0, C1), (C1, C2)]   # clip 1, 2, 3 (frames)
    OUT = 8

    def scene_alpha(f, s0, s1, first=False, last_=False):
        a_in = 1 if first else ease_out((f - s0) / 6)
        a_out = 1 if last_ else 1 - ease_out((f - (s1 - OUT)) / OUT)
        return max(0, min(a_in, a_out))

    def stat_block(layer, f, t0, pct, label, y):
        o, dy = appear(f, t0, 8, 40)
        k = ease_out((f - t0) / 16)
        num = runs_sprite([[(f'{round(pct * k)}%', A)]], big_f)
        put(layer, num, W / 2, y, o, ease_back((f - t0) / 10) * 0.25 + 0.75 if f - t0 < 10 else 1, dy)
        put(layer, label, W / 2, y + big_h - 10, o, 1, dy)
        put(layer, rounded_bar(880, 36, pct / 100 * k, LINE + (255,), A + (255,)), W / 2, y + big_h + label.height + 14, o, 1, dy)

    blk = big_h - 10 + lab_ab.height + 14 + 36
    yA = stack([pill.height, hook.height], [40])
    yB = stack([logo.height, name.height, sub.height, players.height, fresh.height], [10, 0, 50, 10], center=910)
    yC = stack([last.height, blk], [50])
    yD = stack([take1.height, take2.height], [60])
    yE = stack([cta1.height, cta2.height, cta3.height], [70, 16])
    SRC_Y = 1475

    clips = s.get('clips') if s.get('useClips') else None
    readers = [None] * len(SLOTS)
    last_px = [None] * len(SLOTS)
    tag_f = font('Inter-ExtraBold', 34)

    def clip_bg(i, f):
        c = clips[i] if i < len(clips) else {}
        n0, n1 = SLOTS[i]
        if c.get('file') and os.path.exists(c['file']):
            if readers[i] is None:
                readers[i] = subprocess.Popen(
                    ['ffmpeg', '-loglevel', 'error', '-ss', str(c.get('start', 0)), '-i', c['file'],
                     '-t', str((n1 - n0) / FPS + 0.5), '-an', '-vf',
                     f'fps={FPS},scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}',
                     '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
            buf = readers[i].stdout.read(W * H * 3)
            if len(buf) == W * H * 3:
                last_px[i] = Image.frombytes('RGB', (W, H), buf).convert('RGBA')
            im = last_px[i].copy() if last_px[i] is not None else Image.new('RGBA', (W, H), BG + (255,))
        else:
            im = placeholder[i].copy()
        im.alpha_composite(shade)
        if c.get('label'):
            tw = int(tag_f.getlength(c['label'])) + 60
            tag = Image.new('RGBA', (tw, 64))
            ImageDraw.Draw(tag).rounded_rectangle((0, 0, tw - 1, 63), radius=32, fill=(0, 0, 0, 150))
            ImageDraw.Draw(tag).polygon([(24, 20), (24, 44), (42, 32)], fill=A)
            ImageDraw.Draw(tag).text((52, 13), c['label'], font=tag_f, fill=WHITE)
            o = min(1, (f - n0) / 6)
            put(im, tag, W / 2, 304, o)
        return im

    if clips is not None:
        # dark layer so the stats stay readable over any footage
        shade = Image.new('RGBA', (W, H), BG + (185,))
        grad = Image.new('L', (1, H))
        for y in range(H):
            t = abs(y - H / 2) / (H / 2)
            grad.putpixel((0, y), int(70 * t ** 2))
        shade.alpha_composite(Image.merge('RGBA', [Image.new('L', (W, H), v) for v in BG] + [grad.resize((W, H))]))
        placeholder = []
        for i, (n0, n1) in enumerate(SLOTS):
            ph = Image.new('RGBA', (W, H), CARD + (255,))
            d = ImageDraw.Draw(ph)
            for x in range(-H, W, 90):
                d.line((x, 0, x + H, H), fill=LINE, width=30)
            d.rounded_rectangle((60, 1520, W - 60, 1800), radius=30, outline=A, width=6)
            d.text((W / 2, 1600), f'CLIP {i + 1}', font=font('InterDisplay-Black', 96), fill=A, anchor='mm')
            d.text((W / 2, 1710), f'{(n1 - n0) / FPS:.1f} seconds · drop clip_{i + 1}.mp4 here',
                   font=font('Inter-Bold', 38), fill=WHITE, anchor='mm')
            placeholder.append(ph)

    def frame(f):
        im = bg.copy()
        if clips is not None:
            for i, (n0, n1) in enumerate(SLOTS):
                if n0 <= f < n1:
                    im = clip_bg(i, f)
                    ImageDraw.Draw(im).rectangle((0, 0, W, 12), fill=P)
                    im.alpha_composite(brand, (70, 200))
        lay = Image.new('RGBA', (W, H))
        if f < A1:
            o, dy = 1, 0
            sc = 1 + 0.05 * (1 - ease_out(f / 12))
            put(lay, pill, W / 2, yA[0], 1)
            put(lay, hook, W / 2, yA[1], 1, sc)
            a = scene_alpha(f, A0, A1, first=True)
        elif f < B1:
            t = f - B0
            o, dy = appear(f, B0, 10, 40)
            put(lay, logo, W / 2, yB[0], o, 0.6 + 0.4 * ease_back(t / 12))
            put(lay, name, W / 2, yB[1], o, 1, dy)
            put(lay, sub, W / 2, yB[2], o, 1, dy)
            o2, dy2 = appear(f, B0 + 12, 10, 40)
            put(lay, players, W / 2, yB[3], o2, 1, dy2)
            o3, dy3 = appear(f, B0 + 26, 10, 40)
            put(lay, fresh, W / 2, yB[4], o3, 1, dy3)
            put(lay, src, W / 2, SRC_Y, o, 1)
            a = scene_alpha(f, B0, B1)
        elif f < C1:
            o, dy = appear(f, C0, 8, 30)
            put(lay, last, W / 2, yC[0], o, 1, dy)
            stat_block(lay, f, C0 + 4, s['frAB'], lab_ab, yC[1])
            put(lay, src, W / 2, SRC_Y, o, 1)
            a = scene_alpha(f, C0, C1)
        elif f < C2:
            o, dy = appear(f, C1, 8, 30)
            put(lay, last, W / 2, yC[0], o, 1, dy)
            stat_block(lay, f, C1 + 4, s['frIP'], lab_ip, yC[1])
            put(lay, src, W / 2, SRC_Y, o, 1)
            a = scene_alpha(f, C1, C2)
        elif f < D1:
            o, dy = appear(f, D0, 10, 50)
            put(lay, take1, W / 2, yD[0], o, 1, dy)
            o2, dy2 = appear(f, D0 + 22, 10, 40)
            put(lay, take2, W / 2, yD[1], o2, 1, dy2)
            put(lay, src, W / 2, SRC_Y, o, 1)
            a = scene_alpha(f, D0, D1)
        else:
            t = f - E0
            o, dy = appear(f, E0, 10, 50)
            put(lay, cta1, W / 2, yE[0], o, 0.85 + 0.15 * ease_back(t / 12))
            o2, dy2 = appear(f, E0 + 12, 10, 40)
            put(lay, cta2, W / 2, yE[1], o2, 1, dy2)
            o3, dy3 = appear(f, E0 + 20, 10, 40)
            put(lay, cta3, W / 2, yE[2], o3, 1, dy3)
            a = scene_alpha(f, E0, E1, last_=True)
        if a < 1:
            lay.putalpha(lay.getchannel('A').point(lambda v: int(v * a)))
        im.alpha_composite(lay)
        return im.convert('RGB')

    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}',
           '-r', str(FPS), '-i', '-',
           '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
           '-shortest', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high',
           '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in range(E1):
        p.stdin.write(frame(f).tobytes())
    p.stdin.close()
    if p.wait():
        sys.exit('ffmpeg failed')
    for r in readers:
        if r:
            r.kill()
    if cover:
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '0.7', '-i', out, '-frames:v', '1', cover], check=True)
    return frame


if __name__ == '__main__':
    args = sys.argv[1:]
    use_clips = '--clips' in args
    args = [a for a in args if a != '--clips']
    if len(args) < 2:
        sys.exit('usage: make_reel.py [--clips] spec.json out.mp4 [cover.png]')
    spec, rest = load_spec(args)
    spec['useClips'] = use_clips
    build(spec, rest[0], rest[1] if len(rest) > 1 else None)
    print('wrote', rest[0])
