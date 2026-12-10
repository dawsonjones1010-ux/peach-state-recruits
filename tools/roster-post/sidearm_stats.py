# Per-player season AB and IP from a Sidearm (Nuxt) stats page. Usage: python3 -I sidearm_stats.py stats.html
import re,json,sys
h=open(sys.argv[1],encoding='utf-8',errors='ignore').read()
arr=json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>',h,re.S).group(1))
def R(i,d=0):
    v=arr[i]
    if d>30:return None
    if isinstance(v,list):
        if v and isinstance(v[0],str) and v[0] in('Reactive','ShallowReactive','Ref','ShallowRef'): return R(v[1],d+1)
        return [(R(x,d+1) if x>=0 else None) if isinstance(x,int) else x for x in v]
    if isinstance(v,dict): return {k:(R(x,d+1) if isinstance(x,int) and x>=0 else None) if isinstance(x,int) else x for k,x in v.items()}
    return v
def ip(x):
    try:
        w,_,f=str(x).partition('.');return int(w)+int(f or 0)/3
    except: return 0
def num(x):
    try: return int(x)
    except: return 0
out={}
rec=None
for i,v in enumerate(arr):
    if isinstance(v,dict) and 'appearances' in v and 'atBats' in v:
        r=R(i)
        if r.get('isAFooterStat'): continue
        n=r.get('playerName') or r.get('nameFromStats')
        if not n: continue
        o=out.setdefault(n,{'ab':0,'ip':0})
        o['ab']=max(o['ab'],num(r.get('atBats')));o['ip']=max(o['ip'],ip(r.get('inningsPitched')))
for i,v in enumerate(arr):
    if isinstance(v,dict) and 'opponent' in v and 'wins' in v and 'losses' in v:
        r=R(i)
        if r.get('opponent')=='Total' and r.get('wins'): rec=f"{r['wins']}-{r['losses']}";break
if rec: out['__record__']=rec
print(json.dumps(out))
