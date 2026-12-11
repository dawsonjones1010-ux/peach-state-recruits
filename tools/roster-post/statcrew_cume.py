# StatCrew teamcume.htm -> stats.json keyed by previous-season roster names ("Last, First"). python3 -I statcrew_cume.py teamcume.htm last.json stats.json RECORD
import re,html,json,sys
h=open(sys.argv[1],encoding='latin-1').read()
t=html.unescape(re.sub(r'<[^>]+>','\n',h))
L=[x.strip() for x in t.split('\n') if x.strip() and x.strip()!='----------']
last=json.load(open(sys.argv[2]))
def key(s): return re.sub(r'[^a-z]','',s.lower())
idx={}
for p in last:
    ln,_,fn=p['name'].partition(', ');idx[key(fn+ln)]=p['name']
def table(start,ncol,col):
    out={};i=L.index(start)+ncol+1
    while L[i]!='Totals':
        n=L[i];v=L[i+1+col];out[n]=v;i+=1+ncol
    return out,L[i+1+col]
hit_i=L.index('Player');ab,abt=table('Player',23,2)  # avg,gp-gs,ab
pit_start=[i for i,x in enumerate(L) if x=='Player'][1]
L2=L[pit_start:];L=L2;ip,ipt=table('Player',22,6)  # era,w-l,app-gs,cg,sho,sv,ip
def ipf(s): a,_,b=s.partition('.');return int(a)+int(b or 0)/3
out={};miss=[]
for n in set(ab)|set(ip):
    k=idx.get(key(n)) or idx.get(key(n.replace(' Jr.','').replace(' IV','')))
    if not k:
        # try roster names with suffixes
        k=next((v for kk,v in idx.items() if kk.startswith(key(n.split()[0])) and key(n.split()[-1]) in kk),None)
    if not k: miss.append(n);k=n
    out[k]={'ab':int(ab.get(n,0)),'ip':round(ipf(ip.get(n,'0.0')),4)}
out['__record__']=sys.argv[4] if len(sys.argv)>4 else None
json.dump(out,open(sys.argv[3],'w'))
print('players',len(out)-1,'AB',sum(v['ab'] for k,v in out.items() if k!='__record__'),'team',abt,'IP',round(sum(v['ip'] for k,v in out.items() if k!='__record__'),2),'team',ipt,'unmatched',miss)
