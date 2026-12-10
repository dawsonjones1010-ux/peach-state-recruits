// One-page roster breakdown v2 (dense), 1080x1350. node one2.js school.json out.png
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const d=JSON.parse(fs.readFileSync(process.argv[2]));const out=process.argv[3]||'post.png';
const b64=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
const logo=b64(process.env.PSR_LOGO||path.join(__dirname,'..','..','images','logo.png'));
const slogo=d.logo&&fs.existsSync(d.logo)?b64(d.logo):'';
const T=Object.assign({bg:'#070b14',card:'#0f1626',line:'#1c2640',primary:'#ff8a4c',primary2:'#ffb27d',onPrimary:'#070b14',muted:'#a9b3c6'},d.theme||{});
const grp=p=>{const t=p.split('/')[0].toUpperCase();return /^(RHP|LHP|P)$/.test(t)?'P':t==='C'?'C':/^(OF|LF|CF|RF)$/.test(t)?'OF':/^(UTL|UT|UTIL|U)$/.test(t)?'UT':'IF'};
const cls=c=>{c=c.toUpperCase().replace(/\./g,'').replace(/^R-?/,'');return c==='GR'||c==='5TH'?'SR':c};
const inch=h=>{const m=/(\d+)\D+(\d+)/.exec(h);return m?+m[1]*12+ +m[2]:null};
const ft=i=>i==null?'–':`${Math.floor(Math.round(i)/12)}'${Math.round(i)%12}"`;
const G=[['P','Pitchers'],['C','Catchers'],['IF','Infielders'],['OF','Outfielders'],['UT','Utility']],C=['FR','SO','JR','SR'];
const rows=d.rows.map(([pos,c,h,w,from])=>({pos:pos.toUpperCase(),g:grp(pos),c:cls(c),h:inch(h),w:+w||null,from}));const n=rows.length;
const tab={};G.forEach(([g])=>{tab[g]={};C.forEach(c=>tab[g][c]=rows.filter(r=>r.g===g&&r.c===c).length);tab[g].T=rows.filter(r=>r.g===g).length});
const from={HS:0,JUCO:0,'4YR':0};rows.forEach(r=>from[r.from]++);const pct=k=>Math.round(from[k]/n*100);
const avg=(a,k)=>{const v=a.map(r=>r[k]).filter(x=>x!=null);return v.length?v.reduce((x,y)=>x+y,0)/v.length:null};
const rng=(a,k,f)=>{const v=a.map(r=>r[k]).filter(x=>x!=null);return v.length?`${f(Math.min(...v))}–${f(Math.max(...v))}`:'–'};
const used=G.filter(([g])=>tab[g].T);const sr=used.filter(([g])=>tab[g].SR);const srT=sr.reduce((a,[g])=>a+tab[g].SR,0);
const top=[...sr].sort((a,b)=>tab[b[0]].SR-tab[a[0]].SR)[0];const cl=d.season;
const P=rows.filter(r=>r.g==='P');const lhp=P.filter(r=>/^LHP/.test(r.pos)).length;
const head=from.HS*2<n?`Only ${from.HS} of ${n} came <em>straight from high school.</em>`:`${from.HS} of ${n} came <em>straight from high school.</em>`;
const html=`<!doctype html><style>
:root{--bg:${T.bg};--card:${T.card};--line:${T.line};--p:${T.primary};--p2:${T.primary2};--on:${T.onPrimary};--mu:${T.muted}}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:var(--bg);color:#f5f1ea;font-family:Inter,sans-serif;overflow:hidden}
.s{position:relative;width:1080px;height:1350px;padding:40px 52px 0}
.s:before{content:"";position:absolute;inset:0;background:radial-gradient(760px 420px at 100% -8%,color-mix(in srgb,var(--p) 24%,transparent),transparent 60%);pointer-events:none}
.s:after{content:"";position:absolute;left:0;right:0;top:0;height:9px;background:var(--p)}
.row{display:flex;align-items:center;justify-content:space-between}
.b{display:flex;align-items:center;gap:12px}.b img{width:56px;height:56px;border-radius:50%}
.b strong{display:block;font-size:22px;font-weight:800}.b span{display:block;font-size:17px;color:var(--p2);font-weight:700}
.tag{font-size:16px;font-weight:800;letter-spacing:.08em;color:var(--on);background:var(--p);padding:8px 14px;border-radius:999px}
.title{display:flex;align-items:center;gap:22px;margin-top:22px}.title img{width:112px;height:112px;object-fit:contain;flex:none}
h1{font-family:"Inter Display",Inter;font-weight:800;font-size:80px;line-height:.95;letter-spacing:-.03em}
.sub{font-size:21px;color:var(--mu);margin-top:8px;font-weight:600}
.big{font-family:"Inter Display",Inter;font-weight:800;font-size:34px;line-height:1.12;letter-spacing:-.015em;margin-top:18px}.big em{font-style:normal;color:var(--p)}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:16px}
.tile{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--p);border-radius:16px;padding:12px 16px}
.tile b{display:block;font-family:"Inter Display",Inter;font-size:40px;font-weight:800;letter-spacing:-.02em;line-height:1.05}.tile span{font-size:14px;font-weight:800;letter-spacing:.06em;color:var(--p2)}
.card{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:16px 22px;margin-top:14px}
.h{font-size:15px;font-weight:800;letter-spacing:.07em;color:var(--p2)}.h small{color:var(--mu);letter-spacing:0;font-weight:600;font-size:14px}
table{width:100%;border-collapse:collapse;margin-top:4px;font-size:22px}
th{font-size:13px;color:var(--mu);font-weight:800;letter-spacing:.05em;text-align:center;padding:4px 0 6px}th:first-child{text-align:left}
td{text-align:center;padding:7px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums;font-weight:600}
td:first-child{text-align:left;font-weight:700}td.t{font-weight:800}td.z{color:rgba(255,255,255,.22)}
th.sr{color:var(--p)}td.sr{color:var(--p);font-weight:800;background:color-mix(in srgb,var(--p) 13%,transparent)}
td small{color:var(--mu);font-weight:600;font-size:15px;margin-left:4px}
.two{display:grid;grid-template-columns:1.25fr 1fr;gap:12px}.two .card{margin-top:12px}
.fb{margin-top:16px}.fb b{display:flex;justify-content:space-between;font-size:18px;font-weight:700}.fb b span:last-child{font-family:"Inter Display",Inter;font-size:24px;font-weight:800}
.fb i{display:block;height:9px;border-radius:9px;background:var(--line);margin-top:5px;overflow:hidden}.fb i u{display:block;height:100%;background:var(--p)}
.mean{margin-top:14px}.chips{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto;justify-content:flex-end;max-width:420px}.chips span{background:var(--line);border-radius:999px;padding:6px 12px;font-size:16px;font-weight:700;white-space:nowrap}.chips b{color:var(--p)}
.m1{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px 20px;display:flex;gap:14px;align-items:center}
.m1 .k{font-family:"Inter Display",Inter;font-size:62px;font-weight:800;color:var(--p);line-height:1}.m1 p{max-width:330px;font-size:17px;line-height:1.35;color:#e6e8ec;font-weight:600}
.ask{background:var(--p);color:var(--on);border-radius:18px;padding:14px 20px}.ask .h{color:var(--on);opacity:.75}.ask p{font-family:"Inter Display",Inter;font-size:25px;font-weight:800;line-height:1.15;margin-top:4px}
.bar{position:absolute;left:0;right:0;bottom:0;height:84px;background:var(--card);border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 52px}
.bar .src{font-size:13.5px;color:var(--mu);line-height:1.45;max-width:560px}.bar .cta{text-align:right}.bar .cta b{display:block;font-size:24px;font-weight:800;color:var(--p)}.bar .cta span{display:block;font-size:15px;font-weight:700;margin-top:2px}
</style><div class="s">
<div class="row"><div class="b"><img src="${logo}"><div><strong>Peach State Recruits</strong><span>@peachstaterecruits</span></div></div><div class="tag">${cl} ROSTER BREAKDOWN</div></div>
<div class="title">${slogo?`<img src="${slogo}">`:''}<div><h1>${d.school}</h1><div class="sub">${d.level}${d.conf?' · '+d.conf:''} · ${d.place} · ${d.season} season roster</div></div></div>
<div class="big">${head} ${from['4YR']} transferred in from a four-year school and ${from.JUCO} from junior college.</div>
<div class="tiles"><div class="tile"><b>${n}</b><span>PLAYERS LISTED</span></div><div class="tile"><b>${ft(avg(rows,'h'))}</b><span>AVG HEIGHT</span></div><div class="tile"><b>${Math.round(avg(rows,'w'))} lb</b><span>AVG WEIGHT</span></div><div class="tile"><b>${P.length-lhp}<small style="font-size:24px;color:var(--mu)"> R</small> · ${lhp}<small style="font-size:24px;color:var(--mu)"> L</small></b><span>PITCHING STAFF</span></div></div>
<div class="card"><div class="h">SIZE BY POSITION <small>· first-listed position</small></div>
<table><tr><th>POSITION</th><th>AVG HT</th><th>HT RANGE</th><th>AVG WT</th><th>WT RANGE</th></tr>${used.map(([g,l])=>{const a=rows.filter(r=>r.g===g);return `<tr><td>${l}<small>${a.length}</small></td><td>${ft(avg(a,'h'))}</td><td>${rng(a,'h',ft)}</td><td>${Math.round(avg(a,'w'))} lb</td><td>${rng(a,'w',x=>x)}</td></tr>`}).join('')}</table></div>
<div class="two"><div class="card"><div class="h">CLASS BY POSITION <small>· grads with seniors</small></div>
<table><tr><th></th>${C.map(c=>`<th class="${c==='SR'?'sr':''}">${c}</th>`).join('')}<th>TOT</th></tr>${used.map(([g,l])=>`<tr><td>${g==='UT'?'UT':g}</td>${C.map(c=>`<td class="${c==='SR'?'sr':tab[g][c]?'':'z'}">${tab[g][c]}</td>`).join('')}<td class="t">${tab[g].T}</td></tr>`).join('')}<tr><td>All</td>${C.map(c=>`<td class="${c==='SR'?'sr':''}">${used.reduce((a,[g])=>a+tab[g][c],0)}</td>`).join('')}<td class="t">${n}</td></tr></table></div>
<div class="card"><div class="h">WHERE THEY CAME FROM</div>${[['High school','HS'],['4-year transfer','4YR'],['Junior college','JUCO']].map(([l,k])=>`<div class="fb"><b><span>${l}</span><span>${pct(k)}%</span></b><i><u style="width:${pct(k)}%"></u></i></div>`).join('')}
<p style="font-size:14px;color:var(--mu);margin-top:10px;line-height:1.4">${from.HS} high school · ${from['4YR']} four-year · ${from.JUCO} JUCO</p></div></div>
<div class="mean"><div class="m1"><div class="k">${srT}</div><p><b style="color:var(--p2)">CLASS OF ${cl}:</b> ${srT} seniors and grads are in their final season, ${tab[top[0]].SR} of them ${top[1].toLowerCase()}. Projected.</p><div class="chips">${sr.map(([g,l])=>`<span><b>${tab[g].SR}</b> ${tab[g].SR===1?({P:"Pitcher",C:"Catcher",IF:"Infielder",OF:"Outfielder",UT:"Utility"})[g]:l}</span>`).join('')}</div></div></div>
<div class="bar"><div class="src">Source: official roster, ${d.source} · checked ${d.checked}. Redshirts counted in their class. Transfers, the portal and the draft change these numbers.</div><div class="cta"><b>peachstaterecruits.com</b><span>Free roster check · more schools</span></div></div>
</div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});await p.setContent(html);await p.waitForTimeout(200);
const over=await p.evaluate(()=>{const m=document.querySelector('.mean').getBoundingClientRect().bottom,bar=document.querySelector('.bar').getBoundingClientRect().top;return Math.round(bar-m)});console.log('gap above footer:',over);
await p.screenshot({path:out});await b.close();})();
