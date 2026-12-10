// Instagram roster breakdown (2 slides, 1080x1350). Data: tools/roster-post/<school>.json, rows = [position, class, height, weight, HS|JUCO|4YR] from the official roster.
// Run: NODE_PATH=/opt/npm-tools/node_modules node tools/roster-post/make.js tools/roster-post/north-georgia.json out/north-georgia
// Usage: node make.js school.json outprefix  -> outprefix-1.png, outprefix-2.png (1080x1350)
const fs=require('fs');const {chromium}=require('playwright');
const d=JSON.parse(fs.readFileSync(process.argv[2]));const out=process.argv[3]||'post';
const grp=p=>{const t=p.split('/')[0].toUpperCase();return /^(RHP|LHP|P)$/.test(t)?'P':t==='C'?'C':/^(OF|LF|CF|RF)$/.test(t)?'OF':/^(UTL|UT|UTIL|U)$/.test(t)?'UT':'IF'};
const cls=c=>{c=c.toUpperCase().replace(/\./g,'').replace(/^R-?/,'');return c==='GR'||c==='5TH'?'SR':c};
const inch=h=>{const m=/(\d+)-(\d+)/.exec(h);return m?+m[1]*12+ +m[2]:null};
const fmtH=i=>`${Math.floor(i/12)}'${Math.round(i%12)}"`;
const G=[['P','Pitchers'],['C','Catchers'],['IF','Infielders'],['OF','Outfielders'],['UT','Utility']];
const C=['FR','SO','JR','SR'];
const rows=d.rows.map(([pos,c,h,w,from])=>({g:grp(pos),c:cls(c),h:inch(h),w:+w||null,from}));
const n=rows.length;
const tab={};G.forEach(([g])=>{tab[g]={};C.forEach(c=>tab[g][c]=rows.filter(r=>r.g===g&&r.c===c).length);tab[g].T=rows.filter(r=>r.g===g).length});
const from={HS:rows.filter(r=>r.from==='HS').length,JUCO:rows.filter(r=>r.from==='JUCO').length,'4YR':rows.filter(r=>r.from==='4YR').length};
const pct=k=>Math.round(from[k]/n*100);
const avg=(a,k)=>{const v=a.map(r=>r[k]).filter(Boolean);return v.length?v.reduce((x,y)=>x+y,0)/v.length:null};
const P=rows.filter(r=>r.g==='P');
const seniors=G.map(([g,l])=>[l,tab[g].SR]).filter(x=>x[1]);
const srTotal=seniors.reduce((a,b)=>a+b[1],0);
const topSr=[...seniors].sort((a,b)=>b[1]-a[1])[0];
const nextClass=d.season;   // HS class that arrives the fall after this roster's spring
const css=`*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:#070b14;color:#f5f1ea;font-family:Inter,sans-serif;overflow:hidden}
.s{position:relative;width:1080px;height:1350px;padding:64px 64px 0}
.s:before{content:"";position:absolute;inset:0;background:radial-gradient(900px 520px at 100% -10%,rgba(255,138,76,.22),transparent 60%);pointer-events:none}
.top{display:flex;justify-content:space-between;font-size:22px;font-weight:700;letter-spacing:.02em;color:#ffb27d}
.top span:last-child{color:#a9b3c6}
h1{font-family:"Inter Display",Inter;font-weight:800;font-size:100px;line-height:.95;letter-spacing:-.03em;margin-top:28px}
.sub{font-size:30px;color:#a9b3c6;margin-top:14px;font-weight:500}
.big{font-family:"Inter Display",Inter;font-weight:800;font-size:52px;line-height:1.08;letter-spacing:-.02em;margin-top:30px}
.big em{font-style:normal;color:#ff8a4c}
.card{background:#0f1626;border:1px solid #1c2640;border-radius:28px;padding:26px 34px;margin-top:26px}
.h{font-size:22px;font-weight:800;letter-spacing:.06em;color:#ffb27d}
table{width:100%;border-collapse:collapse;margin-top:14px;font-size:30px}
th{font-size:20px;color:#8b95aa;font-weight:700;text-align:center;padding:6px 0 10px}th:first-child{text-align:left}
td{text-align:center;padding:8px 0;border-top:1px solid #1c2640;font-variant-numeric:tabular-nums;font-weight:600}
td:first-child{text-align:left;font-weight:700}td.t{color:#ff8a4c;font-weight:800}td.z{color:#4a5470}
.two{display:grid;grid-template-columns:1fr 1fr;gap:24px}
.bar{margin-top:18px}.bar b{display:flex;justify-content:space-between;font-size:26px;font-weight:700}.bar i{display:block;height:14px;border-radius:9px;background:#1c2640;margin-top:8px;overflow:hidden}.bar i u{display:block;height:100%;background:linear-gradient(90deg,#ffb27d,#f2652a)}
.stat{font-family:"Inter Display",Inter;font-size:64px;font-weight:800;letter-spacing:-.02em}.lab{font-size:22px;color:#a9b3c6;font-weight:600;margin-top:2px}
.foot{position:absolute;left:64px;right:64px;bottom:48px;display:flex;justify-content:space-between;align-items:flex-end;font-size:19px;color:#8b95aa;line-height:1.4}
.brand{font-weight:800;color:#f5f1ea;font-size:24px;text-align:right}.brand span{display:block;color:#ff8a4c;font-size:20px;font-weight:700}
.list{margin-top:10px}.list div{display:flex;justify-content:space-between;font-size:32px;font-weight:700;padding:11px 0;border-top:1px solid #1c2640}.list div:first-child{border-top:0}.list b{color:#ff8a4c;font-family:"Inter Display",Inter;font-weight:800}
.ask{background:#ff8a4c;color:#070b14;border-radius:28px;padding:26px 34px;margin-top:24px}.ask .h{color:#070b14;opacity:.75}.ask p{font-family:"Inter Display",Inter;font-size:44px;font-weight:800;line-height:1.12;margin-top:10px;letter-spacing:-.01em}
.from3{display:grid;grid-template-columns:repeat(3,1fr);gap:28px;margin-top:12px}.mini{display:block;height:10px;border-radius:9px;background:#1c2640;margin-top:12px;overflow:hidden}.mini u{display:block;height:100%;background:linear-gradient(90deg,#ffb27d,#f2652a)}.note{font-size:24px;color:#a9b3c6;line-height:1.45;margin-top:18px}`;
const foot=`<div class="foot"><div>Source: official roster, ${d.source}<br>Checked ${d.checked}. Class counts R- players in their class; grad students with seniors.</div><div class="brand">Peach State Recruits<span>peachstaterecruits.com</span></div></div>`;
const used=G.filter(([g])=>tab[g].T);
const s1=`<div class="s"><div class="top"><span>ROSTER BREAKDOWN</span><span>${d.level} · ${d.place}</span></div>
<h1>${d.school}</h1><div class="sub">${d.season} roster · ${n} players</div>
<div class="big">${from.HS} of ${n} came <em>straight from high school.</em> ${from.JUCO+from['4YR']} came from another college.</div>
<div class="card"><div class="h">WHERE THEY CAME FROM</div><div class="from3">${[['High school','HS'],['Four-year transfer','4YR'],['Junior college','JUCO']].map(([l,k])=>`<div><div class="stat">${pct(k)}%</div><div class="lab">${l} · ${from[k]}</div><i class="mini"><u style="width:${pct(k)}%"></u></i></div>`).join('')}</div></div>
<div class="card"><div class="h">CLASS BY POSITION <span style="color:#8b95aa;letter-spacing:0;font-weight:600">· first-listed position</span></div>
<table><tr><th></th>${C.map(c=>`<th>${c}</th>`).join('')}<th>TOTAL</th></tr>${used.map(([g,l])=>`<tr><td>${l}</td>${C.map(c=>`<td class="${tab[g][c]?'':'z'}">${tab[g][c]}</td>`).join('')}<td class="t">${tab[g].T}</td></tr>`).join('')}</table></div>${foot}</div>`;
const s2=`<div class="s"><div class="top"><span>WHAT IT MEANS · CLASS OF ${nextClass}</span><span>${d.school}</span></div>
<div class="big" style="margin-top:40px;font-size:60px">${srTotal} players are in their <em>final season</em> on the ${d.season} roster. ${topSr[1]} of them are ${topSr[0].toLowerCase()}.</div>
<div class="card"><div class="h">SENIORS AND GRAD STUDENTS BY POSITION</div><div class="list">${seniors.map(([l,v])=>`<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
<div class="note">On paper, these spots open after the ${d.season} season, right when the Class of ${nextClass} arrives. Transfers, redshirts, the portal and the draft all move these numbers.</div></div>
<div class="ask"><div class="h">ASK THE COACH</div><p>"How many ${topSr[0].toLowerCase()} are you adding in the ${nextClass} class?"</p></div>
<div class="note" style="margin-top:26px;font-size:28px;color:#f5f1ea;font-weight:600">Check your position at 23 schools, free:<br><span style="color:#ff8a4c">peachstaterecruits.com/colleges</span></div>${foot}</div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
for(const [i,h] of [[1,s1],[2,s2]]){await p.setContent(`<!doctype html><style>${css}</style>${h}`);await p.screenshot({path:`${out}-${i}.png`});}
await b.close();console.log(JSON.stringify({n,from,tab,seniors}))})();
