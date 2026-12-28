# Daily roster carousel, 4 slides at 1080x1350, in the Peach State house style (tools/design/HOUSE-STYLE.md). Pure Pillow, no browser.
# python3 -I carousel.py post.json outdir   ->  outdir/slide-1.png .. slide-4.png and outdir/carousel.json
#   1 Cover (navy; the school's field photo behind it if post.json has "fieldFull" or "field", else its "logo" big on its color):
#     school + one big hook, readable in 2 seconds.
#   2 Who's on the roster (cream): players, from the home state, size, how they got here, by position, home states.
#   3 Do freshmen play? (navy): last season's at-bats and innings by class + class by position (final season highlighted).
#   4 What it means for recruits (cream): plain takeaways + send / DM LEVEL asks.
# Every number comes from post.json (official roster + stats). Optional "hook": {"big": "9", "line": "..."} overrides the cover hook.
import json, os, re, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageOps
here = os.path.dirname(os.path.abspath(__file__))
for p in (os.environ.get('PSR_TOOLS') and os.path.join(os.environ['PSR_TOOLS'], 'design'), os.path.join(here, '..', 'design'), '/home/claude/live/repo/tools/design'):
    if p and os.path.exists(os.path.join(p, 'psr_style.py')): sys.path.insert(0, p); break
from psr_style import *  # noqa

d = json.load(open(sys.argv[1])); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
LOGO = os.environ.get('PSR_LOGO') or os.path.join(TOOLS, '..', 'images', 'logo.png')
SLOGO = d.get('logo') if d.get('logo') and os.path.exists(d.get('logo')) else ''
FIELD = next((f for f in (d.get('fieldFull'), d.get('field')) if f and os.path.exists(f)), '')   # fieldFull: the sharp, full-size copy
SCHOOL_C = hexc((d.get('theme') or {}).get('primary') or '#ff8a4c')

# ---- school colors: the accents (big numbers, kickers, tags, highlights) use the school's own colors, not house peach ----
import colorsys, psr_style as _PS
def _lum(c):
    f = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = [f(x / 255) for x in c[:3]]; return 0.2126 * r + 0.7152 * g + 0.0722 * b
def _con(a, b):
    la, lb = sorted((_lum(a), _lum(b)), reverse=True); return (la + 0.05) / (lb + 0.05)
def _shift(c, toward_light):
    h, l, s = colorsys.rgb_to_hls(*[x / 255 for x in c[:3]])
    l = min(0.92, l + 0.03) if toward_light else max(0.08, l - 0.03)
    return tuple(int(round(x * 255)) for x in colorsys.hls_to_rgb(h, l, s)) + (255,)
def _pick(cands, bg, light, need):
    for c in cands:
        if _con(c, bg) >= need and not (light and min(c[:3]) > 235): return c   # pure white is not an accent
    c = cands[0]
    for _ in range(40):
        if _con(c, bg) >= need: break
        c = _shift(c, light)
    return c
try: _SC = json.load(open(os.path.join(here, 'school_colors.json')))
except Exception: _SC = {}
_slug = d.get('slug') or re.sub(r'.*/out/([^/]+)/.*', r'\1', os.path.abspath(sys.argv[1]))
_cands = [hexc(x) for x in _SC.get(_slug, [])] or [SCHOOL_C]
SCHOOL_C = _cands[0]
PEACH = _pick(_cands, NAVY, True, 5.0)      # accent on the navy slides (dark text sits on it too)
BURNT = _pick(_cands, CREAM, False, 4.5)    # accent on the cream slides
_PS.PEACH, _PS.BURNT = PEACH, BURNT

# ---- numbers (same counting rules as one-page.js, so the slides never disagree with the one-page graphic) ----
def grp(p):
    t = p.split('/')[0].upper()
    return 'P' if re.fullmatch(r'RHP|LHP|P', t) else 'C' if t == 'C' else 'OF' if re.fullmatch(r'OF|LF|CF|RF', t) else 'UT' if re.fullmatch(r'UTL|UT|UTIL|U', t) else 'IF'
def cls(c):
    c = re.sub(r'^R-?', '', c.upper().replace('.', '')); return 'SR' if c in ('GR', '5TH') else c
G = [('P', 'Pitchers', 'pitchers', 'pitcher'), ('C', 'Catchers', 'catchers', 'catcher'), ('IF', 'Infielders', 'infielders', 'infielder'),
     ('OF', 'Outfielders', 'outfielders', 'outfielder'), ('UT', 'Utility', 'utility players', 'utility player')]
CL = ['FR', 'SO', 'JR', 'SR']
rows = [dict(g=grp(r[0]), c=cls(r[1]), h=r[2], w=r[3], frm=r[4]) for r in d['rows']]; n = len(rows)
tb = {g: {c: sum(1 for r in rows if r['g'] == g and r['c'] == c) for c in CL} for g, *_ in G}
for g, *_ in G: tb[g]['T'] = sum(1 for r in rows if r['g'] == g)
used = [x for x in G if tb[x[0]]['T']]; srT = sum(tb[g]['SR'] for g, *_ in used)
topSr = sorted(used, key=lambda x: -tb[x[0]]['SR'])[0]; srN = tb[topSr[0]]['SR']; srPos = f"{srN} {topSr[3] if srN == 1 else topSr[2]}"
frm = {'HS': 0, 'JUCO': 0, '4YR': 0}
for r in rows: frm[r['frm']] = frm.get(r['frm'], 0) + 1
tr = frm['4YR'] + frm['JUCO']
states = sorted((d.get('states') or {}).items(), key=lambda kv: -kv[1])
ST = {'AL': 'Alabama', 'AK': 'Alaska', 'AZ': 'Arizona', 'AR': 'Arkansas', 'CA': 'California', 'CO': 'Colorado', 'CT': 'Connecticut', 'DE': 'Delaware', 'FL': 'Florida', 'GA': 'Georgia', 'HI': 'Hawaii', 'ID': 'Idaho', 'IL': 'Illinois', 'IN': 'Indiana', 'IA': 'Iowa', 'KS': 'Kansas', 'KY': 'Kentucky', 'LA': 'Louisiana', 'ME': 'Maine', 'MD': 'Maryland', 'MA': 'Massachusetts', 'MI': 'Michigan', 'MN': 'Minnesota', 'MS': 'Mississippi', 'MO': 'Missouri', 'MT': 'Montana', 'NE': 'Nebraska', 'NV': 'Nevada', 'NH': 'New Hampshire', 'NJ': 'New Jersey', 'NM': 'New Mexico', 'NY': 'New York', 'NC': 'North Carolina', 'ND': 'North Dakota', 'OH': 'Ohio', 'OK': 'Oklahoma', 'OR': 'Oregon', 'PA': 'Pennsylvania', 'RI': 'Rhode Island', 'SC': 'South Carolina', 'SD': 'South Dakota', 'TN': 'Tennessee', 'TX': 'Texas', 'UT': 'Utah', 'VT': 'Vermont', 'VA': 'Virginia', 'WA': 'Washington', 'WV': 'West Virginia', 'WI': 'Wisconsin', 'WY': 'Wyoming', 'DC': 'D.C.', 'PR': 'Puerto Rico'}
# Home state = the school's own state (post.json homeState, else the state in "place"), never a fixed state: PSR covers recruits from every state.
home = d.get('homeState') or (re.search(r',\s*([A-Z]{2})$', d.get('place') or '') or [None, None])[1] or (states[0][0] if states else '')
homeN = (d.get('states') or {}).get(home, 0); homeName = ST.get(home, home)
cl = d['season']; school = d['school']; SN = school.upper()
PT = d.get('playtime') if d.get('playtime') and d['playtime'].get('ab') and d['playtime'].get('ip') else None
def share(k):
    t = sum(PT[k].get(c, 0) or 0 for c in CL)
    return [(c, round((PT[k].get(c, 0) or 0) / t * 100) if t else 0) for c in CL]
def fr(k): return share(k)[0][1]
def inch(h):
    m = re.search(r'(\d)\D+(\d{1,2})', str(h or '')); return int(m.group(1)) * 12 + int(m.group(2)) if m else None
hs = [x for x in (inch(r['h']) for r in rows) if x]; ws = [int(r['w']) for r in rows if str(r['w']).isdigit() and int(r['w']) > 100]
avgH = round(sum(hs) / len(hs)) if hs else None; avgW = round(sum(ws) / len(ws)) if ws else None

# Cover hook: the most striking true fact, in a fixed order.
if d.get('hook'):
    big = str(d['hook']['big']); m = re.search(r'<small>(.*?)</small>', big)
    hook = dict(num=re.sub(r'<[^>]+>', '', re.sub(r'<small>.*?</small>', '', big)).strip(), of=(m.group(1).strip() if m else ''), line=d['hook']['line'])
else:
    abH = dict(num=f"{fr('ab') if PT else 0}%", of='', line=f"of {school}'s at-bats went to freshmen last season.")
    ipH = dict(num=f"{fr('ip') if PT else 0}%", of='', line=f"of {school}'s innings were pitched by freshmen last season.")
    hsH = dict(num=str(frm['HS']), of=f'of {n}', line='players came straight from high school. The rest transferred in.')
    if d.get('states') and home in ST and homeN * 2 >= n: hook = dict(num=str(homeN), of=f'of {n}', line=f"players on {school}'s roster are from {homeName}.")
    elif frm['HS'] * 100 < n * 35: hook = hsH
    elif PT and (fr('ab') <= 6 or fr('ab') >= 25): hook = abH
    elif PT and fr('ip') >= 25: hook = ipH
    elif frm['HS'] * 2 < n: hook = hsH
    elif PT and fr('ab') <= 10: hook = abH
    else: hook = dict(num=str(srT), of='', line=f'players are in their final season, including {srPos}.')

facts = []
if d.get('states') and home in ST: facts.append(f'<b>{homeN} of {n}</b> players are from {homeName}.')
facts.append(f"Only <b>{frm['HS']} of {n}</b> came straight from high school. <b>{tr}</b> transferred in, so most spots went to transfers." if frm['HS'] * 2 < n
             else f"<b>{frm['HS']} of {n}</b> came straight from high school and <b>{tr}</b> transferred in. It's an even split." if frm['HS'] * 2 == n
             else f"<b>{frm['HS']} of {n}</b> came straight from high school. High school recruits still fill most spots.")
if PT:
    a, i = fr('ab'), fr('ip')
    tail = 'Expect to earn time, not walk into it.' if a < 10 and i < 10 else 'Young pitchers get a real shot. Young hitters wait longer.' if i >= a + 8 else 'Young hitters get a real shot. Young pitchers wait longer.' if a >= i + 8 else 'Freshmen who are ready do play.'
    facts.append(f'Freshmen got <b>{a}%</b> of at-bats and <b>{i}%</b> of innings last season. {tail}')
facts.append(f'<b>{srT}</b> players are in their final season, including {srPos}.')

TOTAL = 4; RIGHT = f'{cl} roster breakdown'
host = d['source'].split('/')[0]
def top(f, s='H'): return f.getbbox(s, anchor='ls')[1]   # negative: cap top above baseline
gaps = {}

def start(kind, idx):
    im = canvas(kind); return im

def head(im, kind, idx):
    dd = ImageDraw.Draw(im, 'RGBA'); brand(im, kind, LOGO, RIGHT, idx, TOTAL); return dd

def src_line(dd, kind, s):
    f = F('bodym', 22); ls = wrap(s, f, W - 2 * M); y = FOOT_Y - 22 - (len(ls) - 1) * 29
    for k, l in enumerate(ls): text(dd, M, y + k * 29, l, f, MU_NAVY if kind == 'navy' else MU_CREAM)
    return y - 20   # top of the source block

# ---------- 1 cover ----------
im = start('navy', 1)
PH = 0; BANNER = False
if FIELD:   # the school's own field across the top, in color, fading into navy behind the text
    PH = 780; im = photo_panel(im, FIELD, PH, focus=tuple(d.get('fieldFocus') or (0.5, 0.5)), fade=330)
elif SLOGO:   # no field photo: the school's own logo, big, on its color
    PH = 780; BANNER = True; im = banner_panel(im, SLOGO, SCHOOL_C, PH, box=(M, 150, W - M, 400))
    FIELD = 'banner'   # lay the text out the same way as over a field photo
else:
    im = seam(im, 1330, 1210, 640, 160, 262, color=PEACH, opacity=0.12)
dd = head(im, 'navy', 1)
lx = M; maxw = W - 2 * M
nf, nl = fit_lines(SN, 'hd', 300 if not FIELD else 250, maxw, 1, minsize=170 if not FIELD else 150)
if tw(nl[0], nf) > maxw or len(nl) > 1: nf, nl = fit_lines(SN, 'hd', 230 if not FIELD else 190, maxw, 2, minsize=90)
NY = 290 if not FIELD else (PH - 300 - (len(nl) - 1) * nf.size * 0.88 * 0.5)
kick = f"{d.get('level', '')}{' · ' + d['conf'] if d.get('conf') else ''}"
if FIELD: text_shadow(im, M + 60, NY - 40, kick.upper(), F('labb', 28), radius=10, track=0.18)
kicker(dd, M, NY - 40, kick, CREAM if BANNER else PEACH)
if SLOGO and not BANNER:
    sl = Image.open(SLOGO).convert('RGBA'); sl.thumbnail((150, 150), Image.LANCZOS); im.alpha_composite(sl, (M, int(NY))); lx = M + 176; maxw = W - M - lx
    n0 = len(nl); nf1, nl1 = fit_lines(SN, 'hd', nf.size, maxw, 1, minsize=110)   # beside the logo: stay on one line when it fits
    if (len(nl1) == 1 and tw(nl1[0], nf1) <= maxw) or n0 > 1: nf, nl = nf1, nl1
    if len(nl) > n0 or tw(nl[0], nf) > maxw: nf, nl = fit_lines(SN, 'hd', nf.size, maxw, 2, minsize=90)
y = NY - top(nf)
for k, l in enumerate(nl):
    if FIELD: text_shadow(im, lx, y + k * nf.size * 0.88, l, nf, radius=22, alpha=200)
    text(dd, lx, y + k * nf.size * 0.88, l, nf, CREAM)
y += (len(nl) - 1) * nf.size * 0.88 + 58
plc = ' · '.join([x for x in (d.get('place'), f'{cl} roster') if x])
if FIELD: text_shadow(im, M, y, plc.upper(), F('labb', 28), radius=10, track=0.14)
label(dd, M, y, plc, CREAM if FIELD else MU_NAVY, size=28)
name_bottom = y + 10
# bottom block, built upward from the footer
th = int(36 * 1.75); tab_y = FOOT_Y - 52 - th; tab(im, W - M, tab_y, 'Swipe for the breakdown')
lf = F('bodyb', 46); ll = wrap(hook['line'], lf, 880); lh = 54
yl = tab_y - 58 - (len(ll) - 1) * lh
for k, l in enumerate(ll): text(dd, M, yl + k * lh, l, lf, CREAM)
yn = yl - lh - 26; room = yn - (name_bottom + 46)
nsz = 380 if len(hook['num']) <= 3 else 300
while nsz > 140 and -top(F('num', nsz)) > room: nsz -= 10
numf = F('num', nsz)
text(dd, M, yn, hook['num'], numf, PEACH)
if hook['of']:
    of = F('num', int(nsz * 0.4)); x = M + tw(hook['num'], numf) + 26
    outline_text(im, x, yn, hook['of'].upper(), of, CREAM, 4)
if FIELD and not BANNER and d.get('fieldCredit'):
    text(dd, M, tab_y + th / 2 + 8, f"Field photo: {d['fieldCredit']}", F('bodym', 20), MU_NAVY)
footer(im, 'navy'); gaps[1] = int(yn + top(numf) - name_bottom)
save(finish(im, 'navy'), os.path.join(OUT, 'slide-1.png'))

# ---------- 2 who's on the roster ----------
im = start('cream', 2); dd = head(im, 'cream', 2)
kicker(dd, M, 236, f'{SN} · {cl}', BURNT)
hf = fit("WHO'S ON THE ROSTER", 'hd', 132, W - 2 * M); y = 270 - top(hf); text(dd, M, y, "WHO'S ON THE ROSTER", hf, INK)
trio = [(str(n), 'Players listed', f"D1 roster limit: {d['limit']}" if d.get('limit') else '')]
if d.get('states') and home in ST: trio.append((str(homeN), f'From {home}', f'{len(states)} states in all'))
if avgH: trio.append((f"{avgH // 12}'{avgH % 12}\"", 'Average height', f'Average weight {avgW} lb' if avgW else ''))
cw = (W - 2 * M) / len(trio); f150 = F('num', 150); y = y + 56 - top(f150)
for k, (v, l, s) in enumerate(trio):
    x = M + k * cw + (32 if k else 0)
    if k: dd.rectangle((M + k * cw, y + top(f150), M + k * cw + 2, y + 92), fill=CREAM2)
    text(dd, x, y, v, f150, INK); label(dd, x, y + 50, l, INK)
    if s: label(dd, x, y + 84, s, MU_CREAM, size=20, key='lab')
y += 84 + 62
label(dd, M, y, 'How they got here', INK); y += 22
segs = [(k, l, frm[k], c, fc) for k, l, c, fc in (('HS', 'High school', PEACH, INK), ('4YR', '4-year transfer', NAVY, CREAM), ('JUCO', 'Junior college', TAN, INK)) if frm[k]]
x = M; bw = W - 2 * M - 18; f52 = F('num', 52)
for k, l, v, c, fc in segs:
    w = bw * v / n; skew_rect(dd, x, y, x + w, y + 96, c)
    if w > 60: text(dd, x + w / 2 + 8, y + 48 + 19, str(v), f52, fc, anchor='ms')
    x += w
y += 96 + 46; x = M
for k, l, v, c, fc in segs:
    skew_rect(dd, x, y - 19, x + 20, y + 1, c); x += 32
    x += label(dd, x, y, l, INK) + 12; x += label(dd, x, y, f'{round(v / n * 100)}%', MU_CREAM) + 40
y += 66; label(dd, M, y, 'By position', INK); y += 22
gap = 14; tw_ = (W - 2 * M - gap * (len(used) - 1)) / len(used); f78 = F('num', 78)
for k, (g, l, *_) in enumerate(used):
    x0 = M + k * (tw_ + gap); dd.rectangle((x0, y, x0 + tw_, y + 140), fill=NAVY)
    text(dd, x0 + tw_ / 2, y + 86, str(tb[g]['T']), f78, CREAM, anchor='ms'); label(dd, x0 + tw_ / 2, y + 120, l, MU_NAVY, size=20, anchor='ms', key='lab')
y += 140
if states:
    y += 60; x = M + label(dd, M, y, 'Most players from', INK) + 22; fb = F('num', 34)
    for k, (s, v) in enumerate(states[:4]):
        if k: x += text(dd, x, y, '·', fb, MU_CREAM) + 16
        x += text(dd, x, y, f'{s} {v}', fb, BURNT if s == home else INK) + 16
srct = src_line(dd, 'cream', f"Source: official {host} roster (checked {d.get('checked', '')})" + (f" and {PT['season']} stats" if PT else '') + '. Redshirts counted in their class.' + (' The roster limit applies to D1 schools in the House settlement; some carry exempt players.' if d.get('limit') else ''))
footer(im, 'cream'); gaps[2] = int(srct - y - 10)
save(finish(im, 'cream'), os.path.join(OUT, 'slide-2.png'))

# ---------- 3 do freshmen play? ----------
im = start('navy', 3); im = seam(im, -180, 1500, 620, 268, 352, color=PEACH, opacity=0.10); dd = head(im, 'navy', 3)
kicker(dd, M, 236, f"{PT['season']} season" + (f" · {PT['record']}" if PT.get('record') else '') if PT else f'{SN} · {cl}', PEACH)
h3 = 'DO FRESHMEN PLAY?' if PT else "WHO'S IN THEIR FINAL SEASON?"
hf = fit(h3, 'hd', 150 if PT else 120, W - 2 * M); y = 270 - top(hf); text(dd, M, y, h3, hf, CREAM)
shade = {'FR': PEACH, 'SO': TAN if sum((a - b) ** 2 for a, b in zip(PEACH[:3], TAN[:3])) ** 0.5 > 90 else CREAM2, 'JR': SLATE, 'SR': NAVY3}; ink3 = {'FR': INK, 'SO': INK, 'JR': INK, 'SR': CREAM}
if PT:
    f200 = F('num', 170); y = y + 46 - top(f200); cw = (W - 2 * M) / 2
    for k, (key, l) in enumerate((('ab', 'of at-bats went to freshmen'), ('ip', 'of innings went to freshmen'))):
        x = M + k * cw; text(dd, x, y, f'{fr(key)}%', f200, PEACH); label(dd, x, y + 46, l, CREAM, size=25)
    y += 46 + 40
    f36 = F('num', 36)
    for key, l in (('ab', 'At-bats'), ('ip', 'Innings')):
        label(dd, M, y + 40, l, CREAM); x = M + 170; bw = W - M - x - 12
        for c, v in share(key):
            if v <= 0: continue
            w = max(6, bw * v / 100); skew_rect(dd, x, y, x + w, y + 60, shade[c])
            if v >= 8: text(dd, x + w / 2 + 5, y + 30 + 13, f'{v}%', f36, ink3[c], anchor='ms')
            x += w
        y += 74
    x = M + 170; y += 16
    for c in CL:
        skew_rect(dd, x, y - 18, x + 18, y, shade[c]); x += 30; x += label(dd, x, y, c, MU_NAVY, size=22) + 34
    y += 56
else:
    y += 70
x = M + label(dd, M, y, 'Class by position', CREAM); label(dd, x + 16, y, '· SR = final season (grads included)', PEACH, key='lab')
RH = 46 if PT else 84
y += 18; cols = CL + ['Total']; c0 = M + 260; cwid = (W - M - c0) / len(cols); fn = F('num', 36 if PT else 58)
glass(im, (c0 + 3 * cwid + 6, y, c0 + 4 * cwid - 6, y + 40 + RH * (len(used) + 1) + 6), PEACH, 40)
for k, c in enumerate(cols): label(dd, c0 + (k + 0.5) * cwid, y + 30, c, PEACH if c == 'SR' else MU_NAVY, size=22 if PT else 28, anchor='ms')
y += 40
for g, l, *_ in used + [('ALL', 'All')]:
    dd.rectangle((M, y, W - M, y + (3 if g == 'ALL' else 1)), fill=MU_NAVY if g == 'ALL' else NAVY3)
    label(dd, M, y + RH * 0.5 + (10 if PT else 13), l, CREAM, size=25 if PT else 34)
    vals = [tb[g][c] for c in CL] + [tb[g]['T']] if g != 'ALL' else [sum(tb[x[0]][c] for x in used) for c in CL] + [n]
    for k, v in enumerate(vals):
        col = PEACH if k == 3 else (CREAM if v or k == 4 else hexc('4a556b'))
        text(dd, c0 + (k + 0.5) * cwid, y + RH * 0.5 + fn.size * 0.36, str(v), fn, col, anchor='ms')
    y += RH
srct = src_line(dd, 'navy', (f"At-bats and innings: official {PT['source'].split('/')[0]} {PT['season']} stats. " if PT else '') + f'Class: official {cl} roster.')
footer(im, 'navy'); gaps[3] = int(srct - y)
# the SR highlight was drawn with alpha on an RGBA image; composite is fine since canvas is RGBA
save(finish(im, 'navy'), os.path.join(OUT, 'slide-3.png'))

# ---------- 4 what it means ----------
im = start('cream', 4); im = seam(im, 1240, -120, 560, 92, 178, color=BURNT, opacity=0.12); dd = head(im, 'cream', 4)
kicker(dd, M, 236, f'{SN} · {cl}', BURNT)
hf = fit('WHAT IT MEANS', 'hd', 120, W - 2 * M); y = 270 - top(hf)
text(dd, M, y, 'WHAT IT MEANS', hf, INK); y += hf.size * 0.9; text(dd, M, y, 'FOR RECRUITS', hf, BURNT)
y += 40; f64 = F('num', 64)
for k, f in enumerate(facts):
    if k: dd.rectangle((M, y, W - M, y + 2), fill=CREAM2)
    yb = y + 30 + 34; text(dd, M, yb + 8, f'{k + 1:02d}', f64, BURNT)
    last = rich(dd, M + 104, yb, f, 33, W - M - (M + 104), INK, BURNT, lh=1.27)
    y = last + 26
# CTA block anchored above the footer
cf, cl_ = fit_lines("SEND THIS TO YOUR TRAVEL TEAM'S GROUP CHAT", 'hd', 72, W - 2 * M - 90, 2)
bh = 38 + len(cl_) * cf.size * 0.9 + 66; by = FOOT_Y - 30 - bh
dd.rectangle((M, by, W - M, by + bh), fill=NAVY); dd.rectangle((M, by, M + 14, by + bh), fill=PEACH)
yy = by + 40 - top(cf)
for k, l in enumerate(cl_): text(dd, M + 54, yy + k * cf.size * 0.9, l, cf, CREAM)
lt = 'Want to know your level? DM us “LEVEL” for a free level check'.upper()
text(dd, M + 54, by + bh - 34, lt, fit(lt, 'labb', 27, W - M - (M + 54) - 30, track=0.12), PEACH, track=0.12)
footer(im, 'cream'); gaps[4] = int(by - y)
save(finish(im, 'cream'), os.path.join(OUT, 'slide-4.png'))

info = dict(school=school, hook=re.sub(r'\s+', ' ', f"{hook['num']} {hook['of']} {hook['line']}"), homeState=home or None, homeStatePlayers=homeN if d.get('states') else None, players=n, hs=frm['HS'],
            transfers=tr, finalSeason=srT, freshmenAB=fr('ab') if PT else None, freshmenIP=fr('ip') if PT else None, gapAboveFooter=gaps)
json.dump(info, open(os.path.join(OUT, 'carousel.json'), 'w'), indent=1); print(json.dumps(info))
if any(g < 0 for g in gaps.values()): print('OVERFLOW: a slide runs into its footer')
