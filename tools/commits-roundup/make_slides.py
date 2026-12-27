# Georgia commits roundup carousel, 1080x1350, in the Peach State house style (tools/design/HOUSE-STYLE.md). Pure Pillow.
# python3 -I make_slides.py commits.json logo.png outdir  ->  01-cover.png, 02-<slug>.png ..., NN-follow.png
# commits.json: tag, checked, range, range_note, optional sources_line, commits[{name, slug, college, grad, pos, hs, date_long, source}]
import json, os, sys
from PIL import ImageDraw
here = os.path.dirname(os.path.abspath(__file__))
for p in (os.environ.get('PSR_TOOLS') and os.path.join(os.environ['PSR_TOOLS'], 'design'), os.path.join(here, '..', 'design'), '/home/claude/live/repo/tools/design'):
    if p and os.path.exists(os.path.join(p, 'psr_style.py')): sys.path.insert(0, p); break
from psr_style import *  # noqa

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
    nf = fit(c['name'].upper(), 'hd', 50, W - M - cw_ - 40 - (M + 92))
    text(d, M + 92, mid + 17, c['name'].upper(), nf, INK)
    y += rh
footer(im, 'cream'); gaps['01-cover.png'] = int(FOOT_Y - y)
save(finish(im, 'cream'), os.path.join(OUT, '01-cover.png'))

# ---------- one card per commit ----------
def card_body(d, c, x0, fx1, y0):
    # name, college and the stat strip; returns the bottom y
    parts = c['name'].split(' ', 1); first, last = (parts[0], parts[1]) if len(parts) > 1 else ('', parts[0])
    x = x0; y = y0
    if first: ff = F('hdx', 84); text(d, x, y, first.upper(), ff, CREAM); y += 18
    lf, ll = fit_lines(last.upper(), 'hd', 210, fx1 - 40 - x, 1, minsize=130)
    if len(ll) > 1 or tw(ll[0], lf) > fx1 - 40 - x: lf, ll = fit_lines(last.upper(), 'hd', 180, fx1 - 40 - x, 2, minsize=80)
    y += -top(lf)
    for k, l in enumerate(ll): text(d, x, y + k * lf.size * 0.88, l, lf, CREAM)
    y += (len(ll) - 1) * lf.size * 0.88 + 70
    label(d, x, y, 'Committed to', PEACH, size=28); y += 16
    colf, coll = fit_lines(c['college'].upper(), 'hd', 150, fx1 - 40 - x, 1, minsize=110)
    if len(coll) > 1 or tw(coll[0], colf) > fx1 - 40 - x: colf, coll = fit_lines(c['college'].upper(), 'hd', 130, fx1 - 40 - x, 2, minsize=70)
    y += -top(colf)
    for k, l in enumerate(coll): text(d, x, y + k * colf.size * 0.88, l, colf, PEACH)
    y += (len(coll) - 1) * colf.size * 0.88 + 56
    # stat strip
    cells = [('Class', c['grad']), ('Position', c['pos']), ('High school', c['hs'])]
    widths = [0.24, 0.30, 0.46]; sx = x; sw = fx1 - 40 - x; sy = y
    d.rectangle((x, sy, x + sw, sy + 3), fill=NAVY3)
    for k, ((lab_, val), wfrac) in enumerate(zip(cells, widths)):
        cx = sx + sum(widths[:k]) * sw
        if k: d.rectangle((cx, sy + 26, cx + 2, sy + 136), fill=NAVY3)
        px = cx + (24 if k else 0)
        label(d, px, sy + 56, lab_, MU_NAVY, size=22)
        vf = fit(str(val).upper(), 'num', 60, wfrac * sw - (34 if k else 10))
        text(d, px, sy + 128, str(val).upper(), vf, CREAM)
    y = sy + 150
    return y

for i, c in enumerate(cs):
    name = f"{i + 2:02d}-{c['slug']}.png"
    im = canvas('navy'); im = seam(im, -160, 1480, 600, 268, 350, opacity=0.10)
    d = ImageDraw.Draw(im); stripe(d, PEACH); brand(im, 'navy', LOGO, RIGHT, i + 2, TOTAL)
    # card frame
    fx0, fy0, fx1, fy1 = M - 20, 152, W - M + 20, FOOT_Y - 30
    d.rectangle((fx0, fy0, fx1, fy1), outline=CREAM, width=4); d.rectangle((fx0 + 14, fy0 + 14, fx1 - 14, fy1 - 14), outline=NAVY3, width=2)
    # position watermark
    wf = fit(c['pos'], 'num', 330, fx1 - fx0 - 80)
    text(d, fx1 - 40, fy0 + 40 - top(wf), c['pos'], wf, NAVY3, anchor='rs')
    # corner tag
    tg = f'COMMIT {i + 1} OF {n}'; tf = F('hdx', 30); tww = tw(tg, tf, 0.06)
    skew_rect(d, fx0 + 40, fy0 - 26, fx0 + 40 + tww + 60, fy0 + 26, PEACH, k=0.22)
    text(d, fx0 + 70 + 6, fy0 + 11, tg, tf, INK, track=0.06)
    x = M + 20; by = fy1 - 50
    from PIL import Image as _I
    end = card_body(ImageDraw.Draw(_I.new('RGBA', (W, H))), c, x, fx1, 330)
    off = max(0, int((by - 46 - 40 - end) * 0.45))
    y = card_body(d, c, x, fx1, 330 + off)
    # bottom of the card
    text(d, x, by, f"Committed {c['date_long']} · per {c['source']}", F('bodym', 24), MU_NAVY)
    text(d, x, by - 46, 'KNOW THIS PLAYER? TAG THEM BELOW.', F('hdx', 40), CREAM)
    footer(im, 'navy'); gaps[name] = int(by - 46 - 40 - y)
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
print(json.dumps({'slides': sorted(gaps), 'gapAboveFooter': gaps}))
if any(g < 0 for g in gaps.values()): print('OVERFLOW: a slide runs into its footer')
