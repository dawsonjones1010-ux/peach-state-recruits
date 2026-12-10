# Older Sidearm (non-Nuxt) pages. Usage:
#   python3 -I sidearm_legacy.py roster page.html  -> JSON players (same shape as sidearm_roster.py)
#   python3 -I sidearm_legacy.py stats page.html   -> JSON {name:{ab,ip}, __record__}
import re,json,sys,html as H
mode,fn=sys.argv[1],sys.argv[2]
h=open(fn,encoding='utf-8',errors='ignore').read()
T=lambda s: re.sub(r'\s+',' ',H.unescape(re.sub(r'<[^>]+>',' ',s or ''))).strip()
def first(cls,b):
    m=re.search(r'class="[^"]*\b'+cls+r'\b[^"]*"[^>]*>(.*?)</(span|div|td|p)>',b,re.S)
    return T(m.group(1)) if m else ''
if mode=='roster':
    m=re.search(r'(20\d\d)(?:-\d\d)?\s+Baseball Roster',h)
    season=m.group(1) if m else None
    parts=re.split(r'<li[^>]*class="sidearm-roster-player"',h)[1:]
    out=[]
    for b in parts:
        nm=re.search(r'aria-label="([^"]+?) - View (?:Full Bio|Profile)"',b)
        name=H.unescape(nm.group(1)) if nm else ''
        pos=first('sidearm-roster-player-position-short',b) or first('sidearm-roster-player-position-long-short hide-on-medium',b)
        if not pos:
            m2=re.search(r'class="sidearm-roster-player-position"[^>]*>\s*<span class="text-bold">\s*([^<]+?)\s*</span>',b)
            if m2: pos=T(m2.group(1))
        if not pos:
            ps=re.findall(r'sidearm-roster-player-position-long-short[^"]*"[^>]*>(.*?)</span>',b,re.S); pos=T(ps[-1]) if ps else ''
        ht=first('sidearm-roster-player-height',b); wt=re.sub(r'\D','',first('sidearm-roster-player-weight',b))
        cls=re.sub(r'\s*\(.*\)','',first('sidearm-roster-player-academic-year',b))
        hm=re.search(r"(\d+)'\s*(\d+)",ht)
        parts2=name.split(' ',1)
        url=(re.search(r'data-player-url="([^"]+)"',b) or re.search(r'href="(/sports/baseball/roster/[^"]+)"',b))
        out.append({"url":url.group(1) if url else '',"name":(parts2[1]+', '+parts2[0]) if len(parts2)==2 else name,"pos":pos,"cls":cls,"ft":int(hm.group(1)) if hm else None,"in":int(hm.group(2)) if hm else None,"wt":int(wt) if wt else None,
          "hometown":first('sidearm-roster-player-hometown',b),"hs":first('sidearm-roster-player-highschool',b),"prev":first('sidearm-roster-player-previous-school',b),"season":season})
    # Second layout on the same page (list cards) often carries weight / previous school: merge by player URL.
    extra={}
    for b in re.split(r'class="sidearm-list-card-details relative"',h)[1:]:
        b=b[:4000]
        m=re.search(r'href="(/sports/baseball/roster/[^"]+)"',b)
        if not m: continue
        wt=re.sub(r'\D','',first('sidearm-roster-player-weight',b))
        extra[m.group(1)]={'wt':int(wt) if wt else None,'prev':first('sidearm-roster-player-previous-school',b),'hs':first('sidearm-roster-player-highschool',b),'hometown':first('sidearm-roster-player-hometown',b)}
    for p in out:
        e=extra.get(p['url'])
        if e:
            for k,v in e.items():
                if v and not p.get(k): p[k]=v
    print(json.dumps([p for p in out if p['pos'] or p['cls']]))
else:
    def table(id_):
        i=h.find('id="'+id_+'"')
        if i<0: return []
        t=h[i:h.find('</table>',i)]
        hdr=[T(x).upper() for x in re.findall(r'<th[^>]*>(.*?)</th>',t.split('</thead>')[0],re.S)]
        rows=[]
        for tr in re.findall(r'<tr[^>]*>(.*?)</tr>',t.split('</thead>')[-1],re.S):
            cells=[T(x) for x in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>',tr,re.S)]
            if len(cells)>=len(hdr)-1: rows.append(dict(zip(hdr,cells)))
        return rows
    def ip(x):
        try: w,_,f=x.partition('.');return int(w)+int(f or 0)/3
        except: return 0
    out={}
    def nm(r):
        for k in ('PLAYER','NAME'):
            if r.get(k): 
                n=re.split(r'\s+\d+(\s+|$)',r[k].strip())[0].strip()
                if ',' not in n and ' ' in n: a,b=n.split(' ',1); n=f"{b}, {a}"
                return n
    for r in table('individual-overall-batting'):
        n=nm(r)
        if not n or re.match(r'(?i)totals?|opponents?',n): continue
        try: out.setdefault(n,{'ab':0,'ip':0})['ab']=int(r.get('AB','0') or 0)
        except: pass
    for r in table('individual-overall-pitching'):
        n=nm(r)
        if not n or re.match(r'(?i)totals?|opponents?',n): continue
        out.setdefault(n,{'ab':0,'ip':0})['ip']=ip(r.get('IP','0') or '0')
    m=re.search(r'Overall\s*</[^>]+>\s*<[^>]+>\s*(\d+)-(\d+)',h) or re.search(r'Record[^0-9]{0,40}(\d+)-(\d+)',h)
    if m: out['__record__']=f"{m.group(1)}-{m.group(2)}"
    print(json.dumps(out))
