// One-page roster breakdown, 1080x1350. node one.js school.json out.png
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const d=JSON.parse(fs.readFileSync(process.argv[2]));const out=process.argv[3]||'post.png';
const logo='data:image/png;base64,'+fs.readFileSync(process.env.PSR_LOGO||path.join(__dirname,'..','..','images','logo.png')).toString('base64');
const grp=p=>{const t=p.split('/')[0].toUpperCase();return /^(RHP|LHP|P)$/.test(t)?'P':t==='C'?'C':/^(OF|LF|CF|RF)$/.test(t)?'OF':/^(UTL|UT|UTIL|U)$/.test(t)?'UT':'IF'};
const cls=c=>{c=c.toUpperCase().replace(/\./g,'').replace(/^R-?/,'');return c==='GR'||c==='5TH'?'SR':c};
const G=[['P','Pitchers'],['C','Catchers'],['IF','Infielders'],['OF','Outfielders'],['UT','Utility']],C=['FR','SO','JR','SR'];
const rows=d.rows.map(([pos,c,h,w,from])=>({g:grp(pos),c:cls(c),from}));const n=rows.length;
const tab={};G.forEach(([g])=>{tab[g]={};C.forEach(c=>tab[g][c]=rows.filter(r=>r.g===g&&r.c===c).length);tab[g].T=rows.filter(r=>r.g===g).length});
const from={HS:0,JUCO:0,'4YR':0};rows.forEach(r=>from[r.from]++);const pct=k=>Math.round(from[k]/n*100);
const used=G.filter(([g])=>tab[g].T);const sr=used.filter(([g])=>tab[g].SR);const srT=sr.reduce((a,[g])=>a+tab[g].SR,0);
const top=[...sr].sort((a,b)=>tab[b[0]].SR-tab[a[0]].SR)[0];const cl=d.season;
const html=`<!doctype html><style>
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:#070b14;color:#f5f1ea;font-family:Inter,sans-serif;overflow:hidden}
.s{position:relative;width:1080px;height:1350px;padding:52px 60px 0}
.s:before{content:"";position:absolute;inset:0;background:radial-gradient(820px 480px at 100% -8%,rgba(255,138,76,.22),transparent 60%);pointer-events:none}
.s:after{content:"";position:absolute;left:0;right:0;top:0;height:10px;background:linear-gradient(90deg,#ffb27d,#ff8a4c 45%,#f2652a)}
.brandrow{display:flex;align-items:center;justify-content:space-between}
.b{display:flex;align-items:center;gap:16px}.b img{width:74px;height:74px;border-radius:50%}
.b strong{display:block;font-size:27px;font-weight:800;letter-spacing:-.01em}.b span{display:block;font-size:20px;color:#ffb27d;font-weight:700;margin-top:2px}
.tag{font-size:19px;font-weight:800;letter-spacing:.08em;color:#070b14;background:#ff8a4c;padding:9px 16px;border-radius:999px}
h1{font-family:"Inter Display",Inter;font-weight:800;font-size:86px;line-height:.95;letter-spacing:-.03em;margin-top:26px}
.sub{font-size:26px;color:#a9b3c6;margin-top:12px;font-weight:600}
.big{font-family:"Inter Display",Inter;font-weight:800;font-size:40px;line-height:1.1;letter-spacing:-.02em;margin-top:18px}.big em{font-style:normal;color:#ff8a4c}
.card{background:#0f1626;border:1px solid #1c2640;border-radius:26px;padding:18px 30px;margin-top:16px}
.h{font-size:19px;font-weight:800;letter-spacing:.07em;color:#ffb27d}.h small{color:#8b95aa;letter-spacing:0;font-weight:600;font-size:18px}
.from3{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:8px}
.stat{font-family:"Inter Display",Inter;font-size:54px;font-weight:800;letter-spacing:-.02em}.lab{font-size:20px;color:#a9b3c6;font-weight:600}
.mini{display:block;height:9px;border-radius:9px;background:#1c2640;margin-top:10px;overflow:hidden}.mini u{display:block;height:100%;background:linear-gradient(90deg,#ffb27d,#f2652a)}
table{width:100%;border-collapse:collapse;margin-top:6px;font-size:27px}
th{font-size:18px;color:#8b95aa;font-weight:700;text-align:center;padding:4px 0 8px}th:first-child{text-align:left}th.sr{color:#ff8a4c}
td{text-align:center;padding:5px 0;border-top:1px solid #1c2640;font-variant-numeric:tabular-nums;font-weight:600}
td:first-child{text-align:left;font-weight:700}td.t{font-weight:800}td.z{color:#4a5470}td.sr{color:#ff8a4c;font-weight:800;background:rgba(255,138,76,.08)}
.mean{display:grid;grid-template-columns:1fr 1.15fr;gap:20px;margin-top:16px}
.mean .card{margin-top:0}
.k{font-family:"Inter Display",Inter;font-size:64px;font-weight:800;color:#ff8a4c;line-height:1;margin-top:6px}.kt{font-size:21px;color:#d6dbe5;font-weight:600;margin-top:6px;line-height:1.35}
.ask{background:#ff8a4c;color:#070b14;border:0}.ask .h{color:#070b14;opacity:.7}.ask p{font-family:"Inter Display",Inter;font-size:33px;font-weight:800;line-height:1.15;margin-top:8px}
.bar{position:absolute;left:0;right:0;bottom:0;height:118px;background:#0f1626;border-top:1px solid #1c2640;display:flex;align-items:center;justify-content:space-between;padding:0 60px}
.bar .src{font-size:16px;color:#8b95aa;line-height:1.45;max-width:520px}
.bar .cta{text-align:right}.bar .cta b{display:block;font-size:26px;font-weight:800;color:#ff8a4c}.bar .cta span{display:block;font-size:19px;font-weight:700;color:#f5f1ea;margin-top:3px}
</style><div class="s">
<div class="brandrow"><div class="b"><img src="${logo}"><div><strong>Peach State Recruits</strong><span>@peachstaterecruits</span></div></div><div class="tag">ROSTER BREAKDOWN</div></div>
<h1>${d.school}</h1><div class="sub">${d.level} · ${d.place} · ${d.season} roster · ${n} players</div>
<div class="big">${from.HS} of ${n} came <em>straight from high school.</em> ${n-from.HS} came from another college.</div>
<div class="card"><div class="h">WHERE THEY CAME FROM</div><div class="from3">${[['High school','HS'],['4-year transfer','4YR'],['Junior college','JUCO']].map(([l,k])=>`<div><div class="stat">${pct(k)}%</div><div class="lab">${l} · ${from[k]}</div><i class="mini"><u style="width:${pct(k)}%"></u></i></div>`).join('')}</div></div>
<div class="card"><div class="h">CLASS BY POSITION <small>· first-listed position · seniors include grad students</small></div>
<table><tr><th></th>${C.map(c=>`<th class="${c==='SR'?'sr':''}">${c}</th>`).join('')}<th>TOTAL</th></tr>${used.map(([g,l])=>`<tr><td>${l}</td>${C.map(c=>`<td class="${c==='SR'?'sr':tab[g][c]?'':'z'}">${tab[g][c]}</td>`).join('')}<td class="t">${tab[g].T}</td></tr>`).join('')}</table></div>
<div class="mean"><div class="card"><div class="h">CLASS OF ${cl}</div><div class="k">${srT}</div><div class="kt">in their final season, ${tab[top[0]].SR} of them ${top[1].toLowerCase()}. Projected; the portal and draft move this.</div></div>
<div class="card ask"><div class="h">ASK THE COACH</div><p>"How many ${top[1].toLowerCase()} are you adding in the ${cl} class?"</p></div></div>
<div class="bar"><div class="src">Source: official roster, ${d.source}. Checked ${d.checked}. Redshirts counted in their class.</div><div class="cta"><b>peachstaterecruits.com</b><span>Free roster check at 23 schools</span></div></div>
</div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});await p.setContent(html);await p.waitForTimeout(200);await p.screenshot({path:out});await b.close();})();
