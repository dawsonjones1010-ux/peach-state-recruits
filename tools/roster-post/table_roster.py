# Players from a plain HTML roster table (WordPress athletics sites). python3 -I table_roster.py page.html
import re,json,sys,html as H
h=open(sys.argv[1],encoding='utf-8',errors='ignore').read()
T=lambda s: re.sub(r'\s+',' ',H.unescape(re.sub(r'<[^>]+>',' ',s or ''))).strip()
best=[]
for t in re.findall(r'<table[^>]*>(.*?)</table>',h,re.S):
    hdr=[T(x).lower() for x in re.findall(r'<th[^>]*>(.*?)</th>',t,re.S)]
    if not any('pos' in x for x in hdr) or not any('class' in x or x in('yr','yr.','year','cl.') for x in hdr): continue
    rows=[]
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>',t,re.S):
        c=[T(x) for x in re.findall(r'<td[^>]*>(.*?)</td>',tr,re.S)]
        if len(c)<4: continue
        r=dict(zip(hdr[-len(c):] if len(hdr)>=len(c) else hdr,c))
        g=lambda *ks: next((v for k,v in r.items() for kk in ks if kk in k),'')
        ht=g('height','ht');m=re.search(r"(\d)\D+(\d{1,2})",ht);wt=re.sub(r'\D','',g('weight','wt'))
        rows.append({"name":g('name'),"pos":g('pos'),"cls":g('class','yr','year','cl'),"ft":int(m.group(1)) if m else None,"in":int(m.group(2)) if m else None,"wt":int(wt) if wt else None,"hometown":g('hometown'),"hs":g('high school','high'),"prev":g('previous','last school')})
    if len(rows)>len(best): best=rows
print(json.dumps(best))
