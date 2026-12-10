# Players from a WMT (e.g. ramblinwreck.com) roster page. python3 -I wmt_roster.py page.html
import re,json,sys
h=open(sys.argv[1],encoding='utf-8',errors='ignore').read()
arr=json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>',h,re.S).group(1))
R=lambda i: arr[i] if isinstance(i,int) and i>=0 else (None if isinstance(i,int) else i)
CL={'FRESHMAN':'Fr.','SOPHOMORE':'So.','JUNIOR':'Jr.','SENIOR':'Sr.','GRADUATE':'Gr.','GRADUATE STUDENT':'Gr.','FIFTH YEAR':'Gr.','REDSHIRT FRESHMAN':'R-Fr.','REDSHIRT SOPHOMORE':'R-So.','REDSHIRT JUNIOR':'R-Jr.','REDSHIRT SENIOR':'R-Sr.'}
out=[];coaches=[]
for v in arr:
    if isinstance(v,dict) and 'player' in v and 'class_level' in v:
        p=R(v['player']); pos=R(v['player_position']) or R(p.get('player_position')); cl=R(v['class_level'])
        g=lambda o,k: R(o.get(k)) if isinstance(o,dict) else None
        out.append({"name":f"{g(p,'last_name')}, {g(p,'first_name')}","pos":g(pos,'abbreviation') or g(pos,'name') or '','cls':CL.get((g(cl,'name') or '').upper(),g(cl,'name') or ''),
          "ft":R(v.get('height_feet')) or g(p,'height_feet'),"in":R(v.get('height_inches')) if R(v.get('height_inches')) is not None else g(p,'height_inches'),"wt":R(v.get('weight')) or g(p,'weight'),
          "hometown":g(p,'hometown'),"hs":g(p,'high_school'),"prev":g(p,'previous_school')})
    if isinstance(v,dict) and v.get('type')==arr.index('coach') if 'coach' in arr else False: pass
for v in arr:
    if isinstance(v,dict) and 'full_name' in v and 'position' in v and 'staff_member_id' in v:
        n=R(v['full_name']);t=R(v['position'])
        if isinstance(t,str) and (n,t) not in coaches: coaches.append((n,t))
m=re.search(r'Baseball (\d{4})-(\d{2})',h) or re.search(r'Baseball (\d{4})',h)
season=int(m.group(1))+1 if m and m.lastindex==2 else (int(m.group(1)) if m else None)
print(json.dumps({"season":season,"players":out,"coaches":coaches}))
