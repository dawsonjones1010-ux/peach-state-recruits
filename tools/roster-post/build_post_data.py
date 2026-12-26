# Build a roster-post JSON from parsed Sidearm rosters + stats.
# python3 -I build_post_data.py meta.json roster_now.json roster_last.json stats_last.json out.json
import json,sys,re
meta,rn,rl,st,outp=sys.argv[1:6]
meta=json.load(open(meta));now=json.load(open(rn));last=json.load(open(rl));stats=json.load(open(st))
AP={'ala':'AL','ariz':'AZ','ark':'AR','calif':'CA','colo':'CO','conn':'CT','del':'DE','fla':'FL','ga':'GA','ill':'IL','ind':'IN','kan':'KS','kans':'KS','ky':'KY','la':'LA','md':'MD','mass':'MA','mich':'MI','minn':'MN','miss':'MS','mo':'MO','mont':'MT','neb':'NE','nev':'NV','n.h':'NH','n.j':'NJ','n.m':'NM','n.y':'NY','n.c':'NC','n.d':'ND','okla':'OK','ore':'OR','pa':'PA','r.i':'RI','s.c':'SC','s.d':'SD','tenn':'TN','tex':'TX','vt':'VT','va':'VA','wash':'WA','w.va':'WV','wis':'WI','wisc':'WI','wyo':'WY','texas':'TX','ohio':'OH','iowa':'IA','utah':'UT','idaho':'ID','maine':'ME','alaska':'AK','hawaii':'HI','d.c':'DC'}
POST=set(AP.values())
def state(ht):
    if not ht: return '?'
    t=ht.strip().rstrip('.').split(',')[-1].strip().rstrip('.')
    if t.upper() in POST: return t.upper()
    k=t.lower().replace(' ','')
    return AP.get(k, AP.get(k.rstrip('.'), t))
HSRE=re.compile(r'\b(HS|H\.S\.|High School|Academy|School|Prep|Christian|Catholic|Episcopal|Day)\b',re.I)
JNAMES=[l.strip() for l in open(__import__('os').path.join(__import__('os').path.dirname(__file__),'juco_names.txt')) if l.strip()]
JRE=re.compile(r'\b('+'|'.join(re.escape(n) if not n in ('CC','JC') else n for n in JNAMES)+r')\b',re.I)
def origin(p):
    pv=(p.get('prev') or '').strip(); hs=(p.get('hs') or '').strip()
    cands=[]
    for t in (pv,hs):
        if not t: continue
        pr=re.findall(r'\(([^()]+)\)',t)
        if pr: cands.append(pr[-1].strip())
        if '/' in t: cands.append(t.split('/')[-1].strip())
    if pv and not HSRE.search(pv) and not re.search(r'\(|/',pv): cands.append(pv)
    cands=[c for c in cands if c and not HSRE.search(c) and not re.fullmatch(r'[A-Z]{2}|[A-Z][a-z]{1,4}\.',c)]
    if not cands: return 'HS'
    c=cands[-1]
    return 'JUCO' if JRE.search(c) else '4YR'
rows=[];review=[]
for p in now:
    o=origin(p);rows.append([p['pos'] or '',p['cls'] or '',f"{p['ft']}-{p['in']}" if p['ft'] else '',str(p['wt'] or ''),o])
    review.append(f"{o:5}{(p.get('prev') or '-'):40}{p['cls']}")
from collections import Counter
states=Counter(state(p.get('hometown')) for p in now)
cl={p['name'].lower():re.sub(r'^R-?','',(p['cls'] or '').upper().replace('.','')) for p in last}
CL=['FR','SO','JR','SR']
rec=stats.pop('__record__',None)
ab={c:0 for c in CL};ip={c:0.0 for c in CL};miss=[]
for n,v in stats.items():
    c=cl.get(n.lower())
    if c in('GR','5TH'):c='SR'
    if c not in CL: miss.append(n);continue
    ab[c]+=v['ab'];ip[c]+=v['ip']
d=dict(meta);d['rows']=rows;d['states']=dict(states)
d['playtime']=dict(meta.get('playtime',{}),record=rec,ab=ab,ip={k:round(v,1) for k,v in ip.items()})
json.dump(d,open(outp,'w'))
print('\n'.join(review));print('states',states.most_common());print('missing class',miss);print('AB',ab,'IP',{k:round(v,1) for k,v in ip.items()})
