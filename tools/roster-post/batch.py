# Batch roster breakdowns for D1 schools on Sidearm sites.
# python3 -I batch.py d1.json slug1,slug2,...   (or "all")
import json, re, sys, os, subprocess, colorsys, html as H, time
from urllib.parse import urlparse
RP = '/home/claude/rpost'
REPO = '/home/claude/live/repo'
OUT = '/home/claude/batch/out'
os.makedirs(OUT, exist_ok=True)
CONF = {'Southeastern': 'SEC', 'Atlantic Coast': 'ACC', 'Big Ten': 'Big Ten', 'Big 12': 'Big 12', 'Sun Belt': 'Sun Belt', 'Southern': 'SoCon',
        'Conference USA': 'C-USA', 'American': 'American', 'Atlantic 10': 'A-10', 'Coastal Athletic': 'CAA', 'Metro Atlantic': 'MAAC',
        'Missouri Valley': 'MVC', 'Mountain West': 'Mountain West', 'West Coast': 'WCC', 'Big South': 'Big South', 'United Athletic': 'UAC',
        'Mid-American': 'MAC', 'Ohio Valley': 'OVC', 'Horizon League': 'Horizon', 'Summit League': 'Summit', 'Patriot League': 'Patriot',
        'Ivy League': 'Ivy', 'Big East': 'Big East', 'America East': 'America East', 'Northeast': 'NEC', 'Big West': 'Big West', 'Pac-12': 'Pac-12'}
STATE = {'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA', 'Colorado': 'CO', 'Connecticut': 'CT', 'Delaware': 'DE',
         'Florida': 'FL', 'Georgia': 'GA', 'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA', 'Kansas': 'KS', 'Kentucky': 'KY',
         'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD', 'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO',
         'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY',
         'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH', 'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI',
         'South Carolina': 'SC', 'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT', 'Virginia': 'VA', 'Washington': 'WA',
         'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY', 'District of Columbia': 'DC'}
NAMES = {'university-of-georgia': 'Georgia', 'georgia-institute-of-technology': 'Georgia Tech', 'louisiana-state-university': 'LSU',
         'university-of-mississippi': 'Ole Miss', 'mississippi-state-university': 'Mississippi State', 'university-of-south-carolina': 'South Carolina',
         'university-of-north-carolina': 'North Carolina', 'north-carolina-state-university': 'NC State', 'university-of-miami': 'Miami',
         'university-of-southern-california': 'USC', 'university-of-california-los-angeles': 'UCLA', 'texas-am-university': 'Texas A&M',
         'texas-christian-university': 'TCU', 'brigham-young-university': 'BYU', 'university-of-central-florida': 'UCF',
         'virginia-polytechnic-institute-and-state-university': 'Virginia Tech', 'university-of-texas-at-austin': 'Texas',
         'university-of-alabama': 'Alabama', 'university-of-maryland-baltimore-county': 'UMBC', 'university-of-massachusetts-lowell': 'UMass Lowell',
         'new-jersey-institute-of-technology': 'NJIT', 'university-at-albany': 'Albany', 'university-of-nevada-las-vegas': 'UNLV',
         'university-of-north-carolina-at-charlotte': 'Charlotte', 'university-of-north-carolina-wilmington': 'UNC Wilmington',
         'university-of-north-carolina-at-greensboro': 'UNC Greensboro', 'university-of-north-carolina-asheville': 'UNC Asheville',
         'university-of-alabama-at-birmingham': 'UAB', 'university-of-texas-at-san-antonio': 'UTSA', 'university-of-texas-at-arlington': 'UT Arlington',
         'university-of-texas-rio-grande-valley': 'UTRGV', 'virginia-commonwealth-university': 'VCU', 'florida-international-university': 'FIU',
         'florida-atlantic-university': 'FAU', 'florida-gulf-coast-university': 'FGCU', 'university-of-south-florida': 'South Florida',
         'university-of-louisiana-at-lafayette': 'Louisiana', 'university-of-louisiana-at-monroe': 'UL Monroe', 'wofford-college': 'Wofford',
         'mercer-university': 'Mercer'}

def short(p):
    if p['slug'] in NAMES: return NAMES[p['slug']]
    n = p['name']
    n = re.sub(r'^The ', '', n)
    n = re.sub(r'^University of ', '', n)
    n = re.sub(r' University$| College$', '', n)
    n = n.replace(' State University', ' State')
    return n

def curl(url, path):
    r = subprocess.run(['curl', '-s', '-L', '--max-time', '40', '-o', path, '-w', '%{http_code}', url], capture_output=True, text=True)
    return r.stdout.strip()

def runpy(script, *a):
    r = subprocess.run(['python3', '-I', os.path.join(RP, script), *a], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr[-300:])
    return json.loads(r.stdout)

def roster(path):
    h = open(path, encoding='utf-8', errors='ignore').read()
    t = (re.search(r'<title>(.*?)</title>', h, re.S) or re.search(r'', '')).group(1) if re.search(r'<title>', h) else ''
    m = re.search(r'Fall\s+(20\d\d)|(20\d\d)\s+Fall', t)
    season = int(m.group(1) or m.group(2)) + 1 if m else None
    if not season:
        m = re.search(r'(20\d\d)(?:-\d\d)?\s+Baseball(?: Roster)?', h)
        season = int(m.group(1)) if m else None
    if not season:
        m = re.search(r'Baseball(?: Roster)?\s+(20\d\d)-(\d\d)\b', h) or re.search(r'Baseball(?: Roster)?\s+(20\d\d)\b', h)
        if m: season = int(m.group(1)) + (1 if m.lastindex == 2 else 0)
    if 'class_level' in h and 'player_position' in h:
        w = runpy('wmt_roster.py', path)
        return season or w.get('season'), w['players'], h
    if '__NUXT_DATA__' in h:
        pl = runpy('sidearm_roster.py', path)
    else:
        pl = runpy('sidearm_legacy.py', 'roster', path)
    return season, pl, h

def stats(path):
    h = open(path, encoding='utf-8', errors='ignore').read()
    return runpy('sidearm_stats.py' if '__NUXT_DATA__' in h else 'sidearm_legacy.py', *([] if '__NUXT_DATA__' in h else ['stats']), path)

def coaches(h):
    T = lambda s: re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', s or ''))).strip()
    out = []
    if 'class_level' in h and 'player_position' in h:
        arr = json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', h, re.S).group(1))
        R = lambda i: arr[i] if isinstance(i, int) and i >= 0 else i
        for v in arr:
            if isinstance(v, dict) and 'full_name' in v and 'position' in v and 'staff_member_id' in v:
                n, t = R(v['full_name']), R(v['position'])
                if isinstance(t, str) and (n, t) not in out: out.append((n, t))
    elif '__NUXT_DATA__' in h:
        arr = json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>', h, re.S).group(1))
        g = lambda v, k: arr[v[k]] if isinstance(v.get(k), int) and v[k] >= 0 else (v.get(k) if not isinstance(v.get(k), int) else None)
        for v in arr:
            if isinstance(v, dict) and 'title' in v and 'lastName' in v and 'academicYearShort' not in v:
                n = re.sub(r'\s+', ' ', f"{g(v,'firstName') or ''} {g(v,'lastName') or ''}").strip(); t = g(v, 'title')
                if n and isinstance(t, str) and (n, t) not in out: out.append((n, t))
    else:
        for b in re.split(r'<(?:li|div)[^>]*class="sidearm-roster-coach[ "]', h)[1:]:
            b = b.split('</li>')[0]
            n = re.search(r'class="sidearm-roster-coach-name"[^>]*>(.*?)</(?:div|p|h\d)>', b, re.S)
            t = re.search(r'class="sidearm-roster-coach-title"[^>]*>(.*?)</(?:div|p|span)>', b, re.S)
            if n and t and (T(n.group(1)), T(t.group(1))) not in out: out.append((T(n.group(1)), T(t.group(1))))
    return [(n, t) for n, t in out if re.search(r'coach|coordinator', t, re.I)]

def lum(rgb):
    def c(x):
        x /= 255
        return x / 12.92 if x <= .03928 else ((x + .055) / 1.055) ** 2.4
    r, g, b = rgb; return .2126 * c(r) + .7152 * c(g) + .0722 * c(b)
def contrast(a, b):
    la, lb = sorted([lum(a), lum(b)], reverse=True); return (la + .05) / (lb + .05)
hexs = lambda c: '#%02x%02x%02x' % tuple(int(round(x)) for x in c)
mix = lambda a, b, t: tuple(a[i] * (1 - t) + b[i] * t for i in range(3))

def palette(logo):
    from PIL import Image
    im = Image.open(logo).convert('RGBA').resize((80, 80))
    cnt = {}
    for r, g, b, a in (im.get_flattened_data() if hasattr(im,'get_flattened_data') else im.getdata()):
        if a < 200: continue
        h_, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
        if s < .35 or v < .18 or v > .98: continue
        k = (r // 24, g // 24, b // 24); cnt[k] = cnt.get(k, [0, 0, 0, 0]); cnt[k][0] += 1; cnt[k][1] += r; cnt[k][2] += g; cnt[k][3] += b
    if not cnt: return None
    k = max(cnt, key=lambda k: cnt[k][0]); n, r, g, b = cnt[k]
    if n < 60: return None
    return (r / n, g / n, b / n)

def theme(primary):
    if not primary: primary = (255, 138, 76)
    bg = mix((12, 12, 12), primary, .05); card = mix((24, 24, 24), primary, .07); line = mix((44, 44, 44), primary, .08)
    ta = primary
    while contrast(ta, bg) < 5 and lum(ta) < .95: ta = mix(ta, (255, 255, 255), .12)
    on = (255, 255, 255) if contrast((255, 255, 255), primary) >= contrast((17, 17, 17), primary) else (17, 17, 17)
    p2 = ta if ta != primary else mix(primary, (255, 255, 255), .25)
    return {'bg': hexs(bg), 'card': hexs(card), 'line': hexs(line), 'primary': hexs(primary), 'primary2': hexs(p2), 'textAccent': hexs(ta), 'onPrimary': hexs(on), 'muted': '#a8a8a8'}

YR = {'1ST': 'Fr.', '2ND': 'So.', '3RD': 'Jr.', '4TH': 'Sr.', '5TH': 'Gr.', '6TH': 'Gr.', 'FRESHMAN': 'Fr.', 'SOPHOMORE': 'So.', 'JUNIOR': 'Jr.', 'SENIOR': 'Sr.', 'GRADUATE': 'Gr.', 'GRAD': 'Gr.', 'GRADUATE STUDENT': 'Gr.'}
def ncls(c):
    c = (c or '').strip(); u = c.upper().replace('.', '')
    if 'FIFTH' in u or 'SIXTH' in u: return 'Gr.'
    if 'FIRST-YEAR' in u or 'FIRST YEAR' in u: return 'Fr.'
    for k, v in (('SENIOR', 'Sr.'), ('JUNIOR', 'Jr.'), ('SOPHOMORE', 'So.'), ('FRESHMAN', 'Fr.')):
        if k in u and '-' in u: return v
    rs = u.startswith(('R-', 'RS', 'R ', 'REDSHIRT')) and not u.startswith('RS ') is False
    u2 = re.sub(r'^(REDSHIRT|R-|RS-?|R)\s*', '', u).strip()
    m = re.match(r'(1ST|2ND|3RD|4TH|5TH|6TH)', u2)
    if m: return YR[m.group(1)]
    return YR.get(u2, c)
def npos1(t):
    u = t.strip().upper()
    if 'PITCH' in u: return 'LHP' if 'LEFT' in u else 'RHP' if 'RIGHT' in u else 'P'
    for k, v in (('CATCH', 'C'), ('OUTFIELD', 'OF'), ('INFIELD', 'INF'), ('UTILITY', 'UTL'), ('FIRST BASE', '1B'), ('SECOND BASE', '2B'), ('THIRD BASE', '3B'), ('SHORTSTOP', 'SS'), ('DESIGNATED', 'DH')):
        if k in u: return v
    return t.strip()
def npos(p):
    return '/'.join(npos1(t) for t in re.split(r'\s*/\s*|\s*,\s*', p or '') if t.strip())
def fixcls(pl):
    for x in pl: x['cls'] = ncls(x.get('cls')); x['pos'] = npos(x.get('pos'))
    return pl

def one(p):
    slug = p['slug']; d = os.path.join(OUT, slug); os.makedirs(d, exist_ok=True)
    u = urlparse(p['url']); host = f"{u.scheme or 'https'}://{u.netloc}"
    rep = {'slug': slug, 'name': p['name'], 'conf': p['conf'], 'status': 'fail', 'notes': []}
    code = curl(host + '/sports/baseball/roster', d + '/rnow.html')
    if code != '200': rep['notes'].append('roster http ' + code); return rep
    season, now, hnow = roster(d + '/rnow.html')
    if not season: rep['notes'].append('no season on roster page'); return rep
    now = fixcls([x for x in now if x.get('pos') or x.get('cls')])
    if len(now) < 20:
        curl(f'{host}/sports/baseball/roster/{season - 1}', d + '/rnow.html')
        s2, now, hnow2 = roster(d + '/rnow.html'); now = fixcls([x for x in now if x.get('pos') or x.get('cls')])
        if len(now) >= 20: season = s2 or season - 1; hnow = hnow2; rep['notes'].append(f'{season + 1} roster not posted; used {season}')
    if len(now) < 20: rep['notes'].append(f'only {len(now)} players parsed'); return rep
    if season < 2027: rep['status'] = 'waiting'; rep['notes'].append(f'2027 roster not posted yet (latest {season})'); return rep
    prev = season - 1
    wmt = 'class_level' in hnow and 'player_position' in hnow
    if wmt:
        curl(f'{host}/sports/baseball/roster/season/{prev - 1}-{str(prev)[2:]}', d + '/rprev.html'); open(d + '/stats.html', 'w').write('')
    else:
        curl(f'{host}/sports/baseball/roster/{prev}', d + '/rprev.html'); curl(f'{host}/sports/baseball/stats/{prev}', d + '/stats.html')
    try: _, last, _ = roster(d + '/rprev.html'); last = fixcls(last)
    except Exception as e: last = []; rep['notes'].append('prev roster parse: ' + str(e)[:80])
    try: st = {} if wmt else stats(d + '/stats.html')
    except Exception as e: st = {}; rep['notes'].append('stats parse: ' + str(e)[:80])
    logo = d + '/logo.png'
    if curl(host + '/images/logos/site/site.png', d + '/logo.img') == '200':
        try:
            from PIL import Image
            Image.open(d + '/logo.img').convert('RGBA').save(logo)
        except Exception: logo = ''
    else: logo = ''
    if not logo:
        m = re.search(r'<link rel="apple-touch-icon"[^>]*href="([^"]+)"', hnow)
        if m and curl(H.unescape(m.group(1)) if m.group(1).startswith('http') else host + m.group(1), d + '/logo.img') == '200':
            try:
                from PIL import Image
                Image.open(d + '/logo.img').convert('RGBA').save(d + '/logo.png'); logo = d + '/logo.png'
            except Exception: logo = ''
    th = theme(palette(logo) if logo else None)
    co = coaches(hnow)
    json.dump(now, open(d + '/now.json', 'w')); json.dump(last, open(d + '/last.json', 'w')); json.dump(st, open(d + '/stats.json', 'w'))
    st_ = st.get('__record__'); tot_ab = sum(v['ab'] for k, v in st.items() if k != '__record__'); tot_ip = sum(v['ip'] for k, v in st.items() if k != '__record__')
    pst = STATE.get(p['state'], '')
    meta = {'school': short(p), 'level': 'NCAA D1', 'conf': CONF.get(p['conf'], p['conf']), 'place': p['state'], 'season': season,
            'source': host.split('//')[1] + '/sports/baseball/roster', 'checked': time.strftime('%b %-d, %Y'), 'logo': logo, 'homeState': pst,
            'limit': 34, 'theme': th}
    use_stats = tot_ab > 800 and tot_ip > 250 and len(last) >= 20
    if use_stats: meta['playtime'] = {'season': prev, 'source': host.split('//')[1] + f'/sports/baseball/stats/{prev}'}
    else: rep['notes'].append(f'no playing time (AB {tot_ab}, IP {round(tot_ip)}, prev roster {len(last)})')
    json.dump(meta, open(d + '/meta.json', 'w')); open(d + '/empty.json', 'w').write('{}')
    r = subprocess.run(['python3', '-I', os.path.join(RP, 'build_post_data.py'), d + '/meta.json', d + '/now.json', d + '/last.json' if use_stats else d + '/now.json',
                        d + '/stats.json' if use_stats else d + '/empty.json', d + '/post.json'], capture_output=True, text=True)
    if r.returncode: rep['notes'].append('build: ' + r.stderr[-200:]); return rep
    post = json.load(open(d + '/post.json'))
    if not use_stats: post.pop('playtime', None); json.dump(post, open(d + '/post.json', 'w'))
    miss = re.search(r"missing class \[(.*)\]", r.stdout)
    if use_stats and miss and miss.group(1).strip():
        k = len(miss.group(1).split("', '"))
        if k > 6: rep['notes'].append(f'{k} stat names unmatched')
    unk = sum(1 for x in post['rows'] if not re.sub(r'^R-?', '', (x[1] or '').upper().replace('.', '')) in ('FR', 'SO', 'JR', 'SR', 'GR', '5TH'))
    if unk > 3: rep['notes'].append(f'{unk} unknown classes'); return rep
    env = dict(os.environ, PSR_LOGO=REPO + '/images/logo.png', NODE_PATH='/opt/npm-tools/node_modules')
    r = subprocess.run(['node', os.path.join(RP, 'one3.js'), d + '/post.json', d + '/post.png'], capture_output=True, text=True, env=env)
    gap = re.search(r'gap above footer: (-?\d+)', r.stdout)
    if not gap: rep['notes'].append('render failed ' + r.stderr[-200:]); return rep
    if int(gap.group(1)) < 4: rep['notes'].append('layout overflow ' + gap.group(1))
    open(d + '/evidence.txt', 'w').write('\n'.join([f'#season {season}', '#checked ' + time.strftime('%Y-%m-%d'), f'#url {host}/sports/baseball/roster',
        '#coaches ' + ';'.join(f'{n}|{t}' for n, t in co)] + [f"{x['pos']} {(x['cls'] or '').replace(' ', '')}" for x in now]) + '\n')
    rep.update(status='ok' if not any(n.startswith(('layout', 'only')) for n in rep['notes']) else 'check', season=season, players=len(now),
               coaches=len(co), stats=use_stats, record=st_, logo=bool(logo), color=th['primary'])
    return rep

if __name__ == '__main__':
    progs = json.load(open(sys.argv[1]))
    want = sys.argv[2]
    sel = progs if want == 'all' else [p for s in want.split(',') for p in progs if p['slug'] == s]
    log = open(os.path.join(OUT, 'report.jsonl'), 'a')
    for p in sel:
        try: rep = one(p)
        except Exception as e: rep = {'slug': p['slug'], 'status': 'fail', 'notes': ['error ' + str(e)[:200]]}
        log.write(json.dumps(rep) + '\n'); log.flush()
        print(rep['slug'], rep['status'], '; '.join(rep.get('notes', [])), flush=True)
