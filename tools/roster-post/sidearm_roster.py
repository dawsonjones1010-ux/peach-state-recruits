# Players from a Sidearm (Nuxt) roster page. Usage: python3 -I sidearm_roster.py roster.html -> JSON list
import re,json,sys
h=open(sys.argv[1],encoding='utf-8',errors='ignore').read()
arr=json.loads(re.search(r'<script[^>]*id="__NUXT_DATA__"[^>]*>(.*?)</script>',h,re.S).group(1))
def R(i,d=0):
    if i<0: return None
    v=arr[i]
    if d>6: return None
    if isinstance(v,list):
        if v and isinstance(v[0],str) and v[0] in('Reactive','ShallowReactive','Ref','ShallowRef'): return R(v[1],d+1)
        return [R(x,d+1) if isinstance(x,int) else x for x in v]
    if isinstance(v,dict): return {k:(R(x,d+1) if isinstance(x,int) else x) for k,x in v.items()}
    return v
out=[];seen=set()
for i,v in enumerate(arr):
    if isinstance(v,dict) and 'academicYearShort' in v and 'positionShort' in v and 'lastName' in v:
        g=lambda k: R(v[k]) if isinstance(v.get(k),int) else v.get(k)
        name=f"{g('lastName')}, {g('firstName')}"
        if name in seen: continue
        seen.add(name)
        out.append({"name":name,"pos":g('positionShort'),"cls":g('academicYearShort'),"ft":g('heightFeet'),"in":g('heightInches'),"wt":g('weight'),"hometown":g('hometown'),"hs":g('highSchool'),"prev":g('previousSchool')})
print(json.dumps(out))
