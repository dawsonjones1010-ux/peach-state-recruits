# Georgia commits roundup carousel, 1080x1350, in the Peach State house style (tools/design/HOUSE-STYLE.md). Pure Pillow.
# python3 -I make_slides.py commits.json logo.png outdir  ->  01-cover.png, 02-<slug>.png ..., NN-follow.png
# commits.json: tag, checked, range, range_note, optional sources_line,
#   commits[{name, slug, college, grad, pos, hs, date_long, source, optional college_color, field, field_credit, field_focus,
#            headshot, headshot_credit, headshot_focus, college_logo}]
# Round photo at the top right of each commit card: commits[].headshot, else <photos_dir>/<slug>.jpg|.jpeg|.png|.webp
#   (photos_dir in commits.json, relative to it; default ./photos next to commits.json). Drop a family-sent photo there and re-run.
#   No photo: the college logo (commits[].college_logo) goes in the circle. Photo credits are NOT drawn on the cards:
#   they are printed and saved to <outdir>/photo-credits.txt for the caption.
import json, os, sys
from PIL import Image, ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
for p in (os.environ.get('PSR_TOOLS') and os.path.join(os.environ['PSR_TOOLS'], 'design'), os.path.join(here, '..', 'design'), '/home/claude/live/repo/tools/design'):
    if p and os.path.exists(os.path.join(p, 'psr_style.py')): sys.path.insert(0, p); break
from psr_style import *  # noqa

JDIR = os.path.dirname(os.path.abspath(sys.argv[1]))
data = json.load(open(sys.argv[1])); LOGO = sys.argv[2]; OUT = sys.argv[3]; os.makedirs(OUT, exist_ok=True)
cs = data['commits']; n = len(cs); TOTAL = n + 2; RIGHT = data.get('tag', 'GA commits roundup')
def top(f, s='H'): return f.getbbox(s, anchor='ls')[1]
gaps = {}

# ---------- cover ----------
im = canvas('cream'); im = seam(im, 1330, -140, 520, 96, 172, color=BURNT, opacity=0.10)
d = ImageDraw.Draw(im); stripe(d, PEACH); brand(im, 'cream', LOGO, RIGHT, 1, TOTAL)
kicker(d, M, 236, 'Georgia baseball', BURNT)
f1 = F('hd', 300); y = 268 - top(f1); text(d, M, y, 'COMMITS', fit('COMMITS', 'hd', 300, W - 2 * M), INK)
y += 40
# count strip
sh = 92; d2 = ImageDraw.Draw(im)
skew_rect(d2, M, y, W - M - 16, y + sh, NAVY)
fn = F('num', 76); text(d2, M + 40, y + sh / 2 + 28, str(n), fn, PEACH)
x = M + 40 + tw(str(n), fn) + 22
x += label(d2, x, y + sh / 2 + 10, 'New commits', CREAM, size=30) + 30
label(d2, x, y + sh / 2 + 10, data['range'], PEACH, size=30)
y += sh + 44
if data.get('range_note'): text(d, M, y, data['range_note'], F('bodym', 26), MU_CREAM); y += 30
# the list, like a lineup card
y += 18; rh = min(96, int((FOOT_Y - 70 - y) / max(n, 1)))
for i, c in enumerate(cs):
    if i: d.rectangle((M, y, W - M, y + 2), fill=CREAM2)
    mid = y + rh / 2
    skew_rect(d, M, mid - 30, M + 60, mid + 30, PEACH)
    text(d, M + 34, mid + 19, str(i + 1), F('num', 46), INK, anchor='ms')
    cf = fit(c['college'].upper(), 'labb', 30, 330, track=0.1)
    cw_ = text(d, W - M, mid + 11, c['college'].upper(), cf, BURNT, track=0.1, anchor='rs')
    if c.get('college_color'): skew_rect(d, W - M - cw_ - 34, mid - 10, W - M - cw_ - 16, mid + 10, hexc(c['college_color'])); cw_ += 34
    nf = fit(c['name'].upper(), 'hd', 50, W - M - cw_ - 40 - (M + 92))
    text(d, M + 92, mid + 17, c['name'].upper(), nf, INK)
    y += rh
footer(im, 'cream'); gaps['01-cover.png'] = int(FOOT_Y - y)
save(finish(im, 'cream'), os.path.join(OUT, '01-cover.png'))

# ---------- one card per commit ----------
# Personal touches: the college's own field photo across the top (official athletics site, "field" + "field_credit"),
# the college's color ("college_color") on the top stripe and the college band. No usable photo: the college's logo or athletics
# banner ("college_banner", else "college_logo") big on its color; with neither, a college-color panel.
def college_panel(im, col, h=640):
    """Fallback when there is no official field photo: the college color, with slanted pinstripes, fading into navy."""
    lay = Image.new('RGBA', (W, h), col[:3] + (255,)); ld = ImageDraw.Draw(lay)
    dark = tuple(int(v * 0.78) for v in col[:3]) + (255,)
    for x in range(-h, W + h, 46): ld.polygon([(x, h), (x + 14, h), (x + 14 + h * 0.36, 0), (x + h * 0.36, 0)], fill=dark)
    keep = Image.new('L', (1, h), 255)
    for y in range(h):
        if y > h - 320: keep.putpixel((0, y), max(0, 255 - int(255 * ((y - (h - 320)) / 280) ** 1.1)))
    sh = Image.new('L', (1, h), 0)
    for y in range(min(190, h)): sh.putpixel((0, y), int(150 * (1 - y / 190) ** 1.6))
    shade = Image.new('RGBA', (W, h), NAVY); shade.putalpha(sh.resize((W, h)))
    lay = Image.alpha_composite(lay, shade); lay.putalpha(keep.resize((W, h)))
    out = im.copy(); out.alpha_composite(lay, (0, 0)); return out

PHOTOS = os.path.join(JDIR, data.get('photos_dir') or 'photos')
def find_headshot(c):
    if c.get('headshot') and os.path.exists(c['headshot']): return c['headshot']
    for ext in ('jpg', 'jpeg', 'png', 'webp'):
        p = os.path.join(PHOTOS, f"{c['slug']}.{ext}")
        if os.path.exists(p): return p
    return ''
no_photo = []; no_head = []; head_credits = []; field_credits = []
for i, c in enumerate(cs):
    name = f"{i + 2:02d}-{c['slug']}.png"
    col = hexc(c.get('college_color') or '#ff8a4c')
    im = canvas('navy'); PH = 640
    photo = c.get('field') if c.get('field') and os.path.exists(c.get('field')) else ''
    banner = next((b for b in (c.get('college_banner'), c.get('college_logo')) if b and os.path.exists(b)), '')
    if photo: im = photo_panel(im, photo, PH, focus=tuple(c.get('field_focus') or (0.5, 0.5)), fade=300)
    elif banner: im = banner_panel(im, banner, col, PH, box=(M, 135, W - M - 350, 345))   # no field: the college's own logo, big
    else: im = college_panel(im, col, PH)
    if not photo: no_photo.append(c['name'])
    d = ImageDraw.Draw(im); stripe(d, col); brand(im, 'navy', LOGO, RIGHT, i + 2, TOTAL)
    x = M; mw = W - 2 * M
    # name over the bottom of the photo
    parts = c['name'].split(' ', 1); first, last = (parts[0], parts[1]) if len(parts) > 1 else ('', parts[0])
    lf, ll = fit_lines(last.upper(), 'hd', 200, mw, 1, minsize=130)
    if len(ll) > 1 or tw(ll[0], lf) > mw: lf, ll = fit_lines(last.upper(), 'hd', 170, mw, 2, minsize=80)
    ff = F('hdx', 80)
    yl = PH + 30 - (len(ll) - 1) * lf.size * 0.88          # baseline of the first last-name line
    yf = yl + top(lf) - 22                                  # first name baseline, just above
    # corner tag above the name
    tg = f'COMMIT {i + 1} OF {n}'; tf = F('hdx', 30); tww = tw(tg, tf, 0.06); ty = yf + top(ff) - 78
    skew_rect(d, M, ty, M + tww + 60, ty + 52, PEACH, k=0.22); text(d, M + 34, ty + 37, tg, tf, INK, track=0.06)
    if first:
        text_shadow(im, x, yf, first.upper(), ff, radius=16, alpha=190); text(d, x, yf, first.upper(), ff, CREAM)
    for k, l in enumerate(ll):
        text_shadow(im, x, yl + k * lf.size * 0.88, l, lf, radius=22, alpha=200); text(d, x, yl + k * lf.size * 0.88, l, lf, CREAM)
    y = yl + (len(ll) - 1) * lf.size * 0.88 + 62
    # college band in the college's color
    label(d, x, y, 'Committed to', PEACH, size=28); y += 20
    colf, coll = fit_lines(c['college'].upper(), 'hd', 130, mw - 90, 1, minsize=96)
    if len(coll) > 1 or tw(coll[0], colf) > mw - 90: colf, coll = fit_lines(c['college'].upper(), 'hd', 110, mw - 90, 2, minsize=64)
    bh = int(-top(colf) + (len(coll) - 1) * colf.size * 0.88 + 64)
    skew_rect(d, x, y, W - M - 16, y + bh, col, k=0.12)
    tc = on_color(col)
    for k, l in enumerate(coll): text(d, x + 40, y + 32 - top(colf) + k * colf.size * 0.88, l, colf, tc)
    y += bh + 40
    # stat strip
    cells = [('Class', c['grad']), ('Position', c['pos']), ('High school', c['hs'])]
    widths = [0.24, 0.30, 0.46]; sw = mw; sy = y
    d.rectangle((x, sy, x + sw, sy + 3), fill=NAVY3)
    for k, ((lab_, val), wfrac) in enumerate(zip(cells, widths)):
        cx = x + sum(widths[:k]) * sw
        if k: d.rectangle((cx, sy + 24, cx + 2, sy + 124), fill=NAVY3)
        px = cx + (24 if k else 0)
        label(d, px, sy + 52, lab_, MU_NAVY, size=22)
        vf = fit(str(val).upper(), 'num', 56, wfrac * sw - (34 if k else 10))
        text(d, px, sy + 118, str(val).upper(), vf, CREAM)
    y = sy + 136
    # round player photo (or college logo) at the top right, kept clear of the name
    name_top = min(yf + top(ff), yl + top(lf)) if first else yl + top(lf)
    hd = 300; hcy = 150 + hd // 2
    if hcy + hd // 2 + 10 > name_top - 24: hd = max(200, int(name_top - 24 - 10 - 150)); hcy = 150 + hd // 2
    hs_path = find_headshot(c)
    if hs_path:
        headshot_circle(im, hs_path, W - M - 150, hcy, hd, ring=CREAM, accent=col, focus=tuple(c.get('headshot_focus') or (0.5, 0.38)))
        if c.get('headshot_credit') and c['headshot_credit'] not in head_credits: head_credits.append(c['headshot_credit'])
    else:
        no_head.append(c['name'])
        if c.get('college_logo') and os.path.exists(c['college_logo']):
            headshot_circle(im, c['college_logo'], W - M - 150, hcy, hd, ring=CREAM, accent=col, mode='logo')
    if photo and c.get('field_credit') and c['field_credit'] not in field_credits: field_credits.append(c['field_credit'])
    d = ImageDraw.Draw(im)
    # bottom lines
    by = FOOT_Y - 26
    text(d, x, by, f"Committed {c['date_long']} · per {c['source']}", fit(f"Committed {c['date_long']} · per {c['source']}", 'bodym', 22, mw), MU_NAVY)
    text(d, x, by - 44, 'KNOW THIS PLAYER? TAG THEM BELOW.', F('hdx', 40), CREAM)
    footer(im, 'navy'); gaps[name] = int(by - 44 - 36 - y)
    save(finish(im, 'navy'), os.path.join(OUT, name))

# ---------- follow / send ----------
name = f'{n + 2:02d}-follow.png'
im = canvas('navy'); im = seam(im, 1380, 1420, 620, 175, 258, opacity=0.08)
d = ImageDraw.Draw(im); stripe(d, PEACH); brand(im, 'navy', LOGO, RIGHT, n + 2, TOTAL)
kicker(d, M, 236, 'Every week', PEACH)
hf = fit('EVERY GEORGIA', 'hd', 170, W - 2 * M); y = 268 - top(hf)
text(d, M, y, 'EVERY GEORGIA', hf, CREAM); y += hf.size * 0.88; text(d, M, y, 'COMMIT.', hf, PEACH)
y += 76; last = rich(d, M, y, 'Follow <b>@peachstaterecruits</b> so you see next week\u2019s roundup first.', 38, W - 2 * M, CREAM, PEACH, lh=1.25)
y = last + 56
# send block
bh = 180; skew_rect(d, M, y, W - M - 20, y + bh, PEACH, k=0.06)
sf = fit("SEND THIS TO YOUR TEAM'S GROUP CHAT", 'hd', 80, W - 2 * M - 100)
text(d, M + 44, y + 40 - top(sf), "SEND THIS TO YOUR TEAM'S GROUP CHAT", sf, INK)
text(d, M + 44, y + bh - 40, 'and tag a player who just committed.', F('bodyb', 32), INK)
y += bh + 34
# missed one?
mh = 200; d.rectangle((M, y, W - M, y + mh), outline=CREAM, width=3)
text(d, M + 40, y + 70, 'DID WE MISS A GEORGIA COMMIT?', fit('DID WE MISS A GEORGIA COMMIT?', 'hd', 60, W - 2 * M - 80), CREAM)
rich(d, M + 40, y + 122, 'DM us the player, school and college, and we\u2019ll check it for next week\u2019s post.', 30, W - 2 * M - 80, MU_NAVY, CREAM, regular='bodym')
y += mh
srcs = data.get('sources_line') or ('Sources: ' + ', '.join(sorted({c['source'] for c in cs})) + f". Checked {data['checked']}.")
f = F('bodym', 22); ls = wrap(srcs, f, W - 2 * M); sy = FOOT_Y - 22 - (len(ls) - 1) * 29
for k, l in enumerate(ls): text(d, M, sy + k * 29, l, f, MU_NAVY)
footer(im, 'navy'); gaps[name] = int(sy - 40 - y)
save(finish(im, 'navy'), os.path.join(OUT, name))
parts = []
if head_credits: parts.append('Photos: ' + ', '.join(head_credits) + '.')
if field_credits: parts.append('Field photos: ' + ', '.join(field_credits) + '.')
credit_line = ' '.join(parts)
open(os.path.join(OUT, 'photo-credits.txt'), 'w').write(credit_line + '\n')
print(json.dumps({'slides': sorted(gaps), 'gapAboveFooter': gaps, 'noFieldPhoto': no_photo, 'noHeadshot': no_head, 'captionCredit': credit_line}))
if any(g < 0 for g in gaps.values()): print('OVERFLOW: a slide runs into its footer')
