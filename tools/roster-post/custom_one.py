# Build a post from an already-parsed roster. python3 -I custom_one.py slug players.json source_url page.html [coaches.json]
import sys,json,os,re,subprocess,time,importlib.util,html as H
spec=importlib.util.spec_from_file_location('b','/home/claude/batch/batch.py');b=importlib.util.module_from_spec(spec);sys.argv,args=['x'],sys.argv[1:];spec.loader.exec_module(b)
slug,pj,src,page=args[:4]
P={'RIGHT HANDED PITCHER':'RHP','LEFT HANDED PITCHER':'LHP','INFIELDER':'INF','OUTFIELDER':'OF','CATCHER':'C','UTILITY':'UTL','PITCHER':'P','FIRST BASE':'1B','SHORTSTOP':'SS','THIRD BASE':'3B','SECOND BASE':'2B'}
pl=json.load(open(pj))
for x in pl: x['pos']='/'.join(P.get(t.strip().upper(),t.strip()) for t in (x.get('pos') or '').split('/'))
pl=b.fixcls([x for x in pl if x.get('pos')])
p={q['slug']:q for q in json.load(open('/home/claude/batch/d1.json'))}[slug]
d=f'/home/claude/batch/out/{slug}';os.makedirs(d,exist_ok=True)
h=open(page,encoding='utf-8',errors='ignore').read()
host=re.match(r'https?://[^/]+',src).group(0)
m=re.search(r'<link rel="apple-touch-icon"[^>]*href="([^"]+)"',h) or re.search(r'<link[^>]*rel="icon"[^>]*href="([^"]+)"',h)
logo=''
if m:
    u=H.unescape(m.group(1));u=u if u.startswith('http') else host+u
    if b.curl(u,d+'/logo.img')=='200':
        from PIL import Image
        try: Image.open(d+'/logo.img').convert('RGBA').save(d+'/logo.png');logo=d+'/logo.png'
        except Exception: pass
th=b.theme(b.palette(logo) if logo else None)
json.dump(pl,open(d+'/now.json','w'));open(d+'/empty.json','w').write('{}')
meta={'school':b.short(p),'level':'NCAA D1','conf':b.CONF.get(p['conf'],p['conf']),'place':p['state'],'season':2027,'source':src.split('//')[1].rstrip('/'),'checked':time.strftime('%b %-d, %Y'),'logo':logo,'homeState':b.STATE.get(p['state'],''),'limit':34,'theme':th}
json.dump(meta,open(d+'/meta.json','w'))
subprocess.run(['python3','-I','/home/claude/rpost/build_post_data.py',d+'/meta.json',d+'/now.json',d+'/now.json',d+'/empty.json',d+'/post.json'],capture_output=True)
po=json.load(open(d+'/post.json'));po.pop('playtime',None);json.dump(po,open(d+'/post.json','w'))
co=json.load(open(args[4])) if len(args)>4 else b.coaches(h)
open(d+'/evidence.txt','w').write('\n'.join(['#season 2027','#checked '+time.strftime('%Y-%m-%d'),'#url '+src,'#coaches '+';'.join(f'{n}|{t}' for n,t in co)]+[re.sub(r'\s+','',x['pos'])+' '+x['cls'].replace(' ','') for x in pl])+'\n')
env=dict(os.environ,PSR_LOGO='/home/claude/live/repo/images/logo.png',NODE_PATH='/opt/npm-tools/node_modules')
print(slug,len(pl),bool(logo),th['primary'],subprocess.run(['node','/home/claude/rpost/one3.js',d+'/post.json',d+'/post.png'],capture_output=True,text=True,env=env).stdout.strip())
