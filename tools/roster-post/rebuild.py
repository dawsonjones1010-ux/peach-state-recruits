# Re-run data build + render from already-downloaded files. python3 -I rebuild.py [slugs|all]
import json,os,sys,subprocess
OUT='/home/claude/batch/out';RP='/home/claude/rpost'
r={x['slug']:x for x in map(json.loads,open(OUT+'/report.jsonl'))}
sel=[s for s,x in r.items() if x['status'] in('ok','check')] if sys.argv[1]=='all' else sys.argv[1].split(',')
env=dict(os.environ,PSR_LOGO='/home/claude/live/repo/images/logo.png',NODE_PATH='/opt/npm-tools/node_modules')
for s in sel:
    d=f'{OUT}/{s}';m=json.load(open(d+'/meta.json'));ps='playtime' in m
    if not os.path.exists(d+'/empty.json'): open(d+'/empty.json','w').write('{}')
    subprocess.run(['python3','-I',RP+'/build_post_data.py',d+'/meta.json',d+'/now.json',d+'/last.json' if ps else d+'/now.json',d+'/stats.json' if ps else d+'/empty.json',d+'/post.json'],capture_output=True)
    if not ps:
        p=json.load(open(d+'/post.json'));p.pop('playtime',None);json.dump(p,open(d+'/post.json','w'))
    o=subprocess.run(['node',RP+'/one3.js',d+'/post.json',d+'/post.png'],capture_output=True,text=True,env=env).stdout.strip()
    print(s,o,flush=True)
