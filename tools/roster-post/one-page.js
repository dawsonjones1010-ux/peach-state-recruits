// One-page roster breakdown v2 (dense), 1080x1350. node one2.js school.json out.png
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const d=JSON.parse(fs.readFileSync(process.argv[2]));const out=process.argv[3]||'post.png';
const b64=f=>'data:image/png;base64,'+fs.readFileSync(f).toString('base64');
const logo=b64(process.env.PSR_LOGO||path.join(__dirname,'..','..','images','logo.png'));
const slogo=d.logo&&fs.existsSync(d.logo)?b64(d.logo):'';
// Optional field photo behind the whole post (made by field_bg.py): dark overlay + see-through cards keep the text readable.
const fld=d.field&&fs.existsSync(d.field)?'data:image/jpeg;base64,'+fs.readFileSync(d.field).toString('base64'):'';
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
const ST={"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming", "DC": "D.C.", "PR": "Puerto Rico", "ON": "Ontario", "BC": "British Columbia", "?": "Unlisted"};
const states=Object.entries(d.states||{}).sort((a,b)=>b[1]-a[1]);const home=d.homeState||(states[0]||[])[0];const homeN=(d.states||{})[home]||0;
const PT=d.playtime;const CL=['FR','SO','JR','SR'];const ptab=k=>{const t=CL.reduce((a,c)=>a+(PT[k][c]||0),0);return CL.map(c=>[c,Math.round((PT[k][c]||0)/t*100)])};const pt2=k=>{const t=CL.reduce((a,c)=>a+(PT[k][c]||0),0);return Math.round(((PT[k].FR||0)+(PT[k].SO||0))/t*100)};
const stack=k=>`<div class="stk">${ptab(k).map(([c,v],i)=>`<i class="c${i}" style="width:${v}%">${v>=9?v+'%':''}</i>`).join('')}</div>`;
const head=from.HS*2<n?`Only ${from.HS} of ${n} came <em>straight from high school.</em>`:`${from.HS} of ${n} came <em>straight from high school.</em>`;
const html=`<!doctype html><style>
:root{--ta:${T.textAccent||T.primary};--bg:${T.bg};--card:${T.card};--line:${T.line};--p:${T.primary};--p2:${T.primary2};--on:${T.onPrimary};--mu:${T.muted}}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:var(--bg);color:#f5f1ea;font-family:Inter,sans-serif;overflow:hidden}
.s{position:relative;width:1080px;height:1350px;padding:40px 52px 0}
.s:before{content:"";position:absolute;inset:0;background:radial-gradient(760px 420px at 100% -8%,color-mix(in srgb,var(--p) 24%,transparent),transparent 60%);pointer-events:none}
.s:after{content:"";position:absolute;left:0;right:0;top:0;height:9px;background:var(--p)}
.row{display:flex;align-items:center;justify-content:space-between}
.b{display:flex;align-items:center;gap:12px}.b img{width:56px;height:56px;border-radius:50%}
.b strong{display:block;font-size:22px;font-weight:800}.b span{display:block;font-size:17px;color:var(--p2);font-weight:700}
.tag{font-size:16px;font-weight:800;letter-spacing:.08em;color:var(--on);background:var(--p);padding:8px 14px;border-radius:999px}
.title{display:flex;align-items:center;gap:20px;margin-top:16px}.title img{width:96px;height:96px;object-fit:contain;flex:none}
h1{font-family:"Inter Display",Inter;font-weight:800;font-size:68px;line-height:.95;letter-spacing:-.03em}
.sub{font-size:21px;color:var(--mu);margin-top:8px;font-weight:600}
.big{font-family:"Inter Display",Inter;font-weight:800;font-size:29px;line-height:1.12;letter-spacing:-.015em;margin-top:12px}.big em{font-style:normal;color:var(--ta)}
.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-top:14px}.tile em{display:block;font-style:normal;font-size:12.5px;color:var(--mu);font-weight:600;margin-top:2px}.st6{display:grid;grid-template-columns:1fr 1fr;column-gap:28px;margin-top:2px}.two2{display:grid;grid-template-columns:1.35fr 1fr;gap:12px}.two2 .card{margin-top:12px}.pt{display:grid;grid-template-columns:92px 1fr;align-items:center;gap:10px;margin-top:10px}.pt b{font-size:17px}.stk{display:flex;height:30px;border-radius:8px;overflow:hidden;background:var(--line)}.stk i{display:flex;align-items:center;justify-content:center;font-style:normal;font-size:14px;font-weight:800;color:var(--on)}.c0{background:var(--p)}.c1{background:color-mix(in srgb,var(--p) 65%,#fff)}.c2{background:#8a8f99}.c3{background:#5a5f69;color:#fff!important}.leg{display:flex;gap:14px;margin-top:8px;font-size:13px;font-weight:700;color:var(--mu)}.leg i{display:inline-block;width:11px;height:11px;border-radius:3px;margin-right:5px;vertical-align:-1px}.ptn{font-size:15px;color:#e6e8ec;margin-top:8px;line-height:1.35}.ptn b{color:var(--ta)}
.tile{background:var(--card);border:1px solid var(--line);border-top:4px solid var(--p);border-radius:16px;padding:12px 16px}
.tile b{display:block;font-family:"Inter Display",Inter;font-size:34px;font-weight:800;letter-spacing:-.02em;line-height:1.05}.tile span{font-size:14px;font-weight:800;letter-spacing:.06em;color:var(--p2)}
.card{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px 20px;margin-top:12px}
.h{font-size:15px;font-weight:800;letter-spacing:.07em;color:var(--p2)}.h small{color:var(--mu);letter-spacing:0;font-weight:600;font-size:14px}
table{width:100%;border-collapse:collapse;margin-top:2px;font-size:18px}
th{font-size:13px;color:var(--mu);font-weight:800;letter-spacing:.05em;text-align:center;padding:4px 0 6px}th:first-child{text-align:left}
td{text-align:center;padding:3px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums;font-weight:600}
td:first-child{text-align:left;font-weight:700}td.t{font-weight:800}td.z{color:rgba(255,255,255,.22)}
th.sr{color:var(--ta)}td.sr{color:var(--ta);font-weight:800;background:color-mix(in srgb,var(--p) 13%,transparent)}
td small{color:var(--mu);font-weight:600;font-size:15px;margin-left:4px}
.two{display:grid;grid-template-columns:1.25fr 1fr;gap:12px}.two .card{margin-top:12px}
.fb{margin-top:7px}.fb b{display:flex;justify-content:space-between;font-size:16px;font-weight:700}.fb b span:last-child{font-family:"Inter Display",Inter;font-size:19px;font-weight:800}
.fb i{display:block;height:9px;border-radius:9px;background:var(--line);margin-top:5px;overflow:hidden}.fb i u{display:block;height:100%;background:var(--p)}
.mean{margin-top:12px}.chips{display:flex;flex-wrap:wrap;gap:8px;margin-left:auto;justify-content:flex-end;max-width:420px}.chips span{background:var(--line);border-radius:999px;padding:6px 12px;font-size:16px;font-weight:700;white-space:nowrap}.chips b{color:var(--ta)}
.m1{background:var(--card);border:1px solid var(--line);border-radius:18px;padding:14px 20px;display:flex;gap:14px;align-items:center}
.m1{padding:10px 20px!important}.m1 .k{font-family:"Inter Display",Inter;font-size:52px;font-weight:800;color:var(--ta);line-height:1}.m1 p{max-width:330px;font-size:17px;line-height:1.35;color:#e6e8ec;font-weight:600}
.ask{background:var(--p);color:var(--on);border-radius:18px;padding:14px 20px}.ask .h{color:var(--on);opacity:.75}.ask p{font-family:"Inter Display",Inter;font-size:25px;font-weight:800;line-height:1.15;margin-top:4px}
.bar{position:absolute;left:0;right:0;bottom:0;height:84px;background:var(--card);border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 52px}
.bar .src{font-size:13.5px;color:var(--mu);line-height:1.45;max-width:560px}.bar .cta{text-align:right}.bar .cta b{display:block;font-size:24px;font-weight:800;color:var(--ta)}.bar .cta span{display:block;font-size:15px;font-weight:700;margin-top:2px}
${fld?`.s{z-index:0}.fld{position:absolute;inset:0;z-index:-1;background:linear-gradient(180deg,color-mix(in srgb,var(--bg) 45%,transparent) 0%,color-mix(in srgb,var(--bg) 60%,transparent) 22%,color-mix(in srgb,var(--bg) 74%,transparent) 48%,color-mix(in srgb,var(--bg) 80%,transparent) 100%),url(${fld}) ${d.fieldPos||'center'}/cover}
.tile,.card,.m1,.bar{background:color-mix(in srgb,var(--card) 76%,transparent);backdrop-filter:blur(10px)}.bar{background:color-mix(in srgb,var(--card) 88%,transparent)}
.b,h1,.sub,.big,.tag{text-shadow:0 2px 14px rgba(0,0,0,.65)}.tag{text-shadow:none}`:''}
.nopt table{font-size:21px}.nopt td{padding:6px 0}.nopt .card{padding:16px 22px;margin-top:16px}.nopt .fb{margin-top:10px}.nopt .tiles{margin-top:20px}</style><div class="s${PT?'':' nopt'}">${fld?'<div class="fld"></div>':''}
<div class="row"><div class="b"><img src="${logo}"><div><strong>Peach State Recruits</strong><span>@peachstaterecruits</span></div></div><div class="tag">${cl} ROSTER BREAKDOWN</div></div>
<div class="title">${slogo?`<img src="${slogo}">`:''}<div><h1>${d.school}</h1><div class="sub">${d.level}${d.conf?' · '+d.conf:''} · ${d.place} · ${d.season} season roster</div></div></div>
<div class="big">${head} ${from['4YR']} transferred in from a four-year school and ${from.JUCO} from junior college.</div>
<div class="tiles"><div class="tile"><b>${n}</b><span>PLAYERS LISTED</span>${d.limit?`<em>D1 roster limit: ${d.limit}*</em>`:''}</div><div class="tile"><b>${ft(avg(rows,'h'))}</b><span>AVG HT${avg(rows,'w')?` · ${Math.round(avg(rows,'w'))} LB`:''}</span></div>${homeN?`<div class="tile"><b>${homeN}<small style="font-size:24px;color:var(--mu)"> of ${n}</small></b><span>FROM ${(ST[home]||home).toUpperCase()}</span></div>`:''}<div class="tile"><b>${P.length-lhp}<small style="font-size:24px;color:var(--mu)"> R</small> · ${lhp}<small style="font-size:24px;color:var(--mu)"> L</small></b><span>PITCHERS (R · L)</span></div></div>
${PT?`<div class="two2"><div class="card"><div class="h">DO FRESHMEN PLAY? <small>· ${PT.season} season${PT.record?' ('+PT.record+')':''}</small></div>
<div class="pt"><b>At-bats</b>${stack('ab')}</div><div class="pt"><b>Innings</b>${stack('ip')}</div>
<div class="leg">${CL.map((c,i)=>`<span><i class="c${i}"></i>${c}</span>`).join('')}</div>
<p class="ptn">Freshmen took <b>${ptab('ab')[0][1]}%</b> of at-bats and pitched <b>${ptab('ip')[0][1]}%</b> of innings.</p><p class="ptn">Freshmen and sophomores together: <b>${pt2('ab')}%</b> of at-bats, <b>${pt2('ip')}%</b> of innings.</p></div>
<div class="card"><div class="h">WHERE THEY'RE FROM</div>${states.slice(0,4).map(([k,v])=>`<div class="fb"><b><span>${ST[k]||k}</span><span>${v}</span></b><i><u style="width:${Math.round(v/n*100)}%"></u></i></div>`).join('')}<p class="ptn">${states.length} states and countries in all.</p></div></div>`:(states.length?`<div class="card"><div class="h">WHERE THEY'RE FROM <small>· ${states.length} states and countries</small></div><div class="st6">${states.slice(0,6).map(([k,v])=>`<div class="fb"><b><span>${ST[k]||k}</span><span>${v}</span></b><i><u style="width:${Math.round(v/n*100)}%"></u></i></div>`).join('')}</div></div>`:'')}
<div class="card"><div class="h">SIZE BY POSITION <small>· first-listed position</small></div>
<table><tr><th>POSITION</th><th>AVG HT</th><th>HT RANGE</th><th>AVG WT</th><th>WT RANGE</th></tr>${used.map(([g,l])=>{const a=rows.filter(r=>r.g===g);return `<tr><td>${l}<small>${a.length}</small></td><td>${ft(avg(a,'h'))}</td><td>${rng(a,'h',ft)}</td><td>${avg(a,'w')?Math.round(avg(a,'w'))+' lb':'–'}</td><td>${rng(a,'w',x=>x)}</td></tr>`}).join('')}</table></div>
<div class="two"><div class="card"><div class="h">CLASS BY POSITION <small>· grads with seniors</small></div>
<table><tr><th></th>${C.map(c=>`<th class="${c==='SR'?'sr':''}">${c}</th>`).join('')}<th>TOT</th></tr>${used.map(([g,l])=>`<tr><td>${g==='UT'?'UT':g}</td>${C.map(c=>`<td class="${c==='SR'?'sr':tab[g][c]?'':'z'}">${tab[g][c]}</td>`).join('')}<td class="t">${tab[g].T}</td></tr>`).join('')}<tr><td>All</td>${C.map(c=>`<td class="${c==='SR'?'sr':''}">${used.reduce((a,[g])=>a+tab[g][c],0)}</td>`).join('')}<td class="t">${n}</td></tr></table></div>
<div class="card"><div class="h">WHERE THEY CAME FROM</div>${[['High school','HS'],['4-year transfer','4YR'],['Junior college','JUCO']].map(([l,k])=>`<div class="fb"><b><span>${l}</span><span>${pct(k)}%</span></b><i><u style="width:${pct(k)}%"></u></i></div>`).join('')}
<p style="font-size:14px;color:var(--mu);margin-top:10px;line-height:1.4">${from.HS} high school · ${from['4YR']} four-year · ${from.JUCO} JUCO</p></div></div>
<div class="mean"><div class="m1"><div class="k">${srT}</div><p><b style="color:var(--p2)">CLASS OF ${cl}:</b> ${srT} seniors and grads are in their final season, ${tab[top[0]].SR} of them ${top[1].toLowerCase()}. Projected.</p><div class="chips">${sr.map(([g,l])=>`<span><b>${tab[g].SR}</b> ${tab[g].SR===1?({P:"Pitcher",C:"Catcher",IF:"Infielder",OF:"Outfielder",UT:"Utility"})[g]:l}</span>`).join('')}</div></div></div>
<div class="bar"><div class="src">Source: official ${d.source.split("/")[0]} roster (checked ${d.checked})${PT?" and "+PT.season+" stats":""}. Redshirts counted in their class.${fld&&d.fieldCredit?" Field photo: "+d.fieldCredit+".":""}${d.limit?" *Limit applies to D1 schools in the House settlement; some carry exempt players.":""}</div><div class="cta"><b>peachstaterecruits.com</b><span>Free roster check · more schools</span></div></div>
</div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});await p.setContent(html);await p.waitForTimeout(200);
await p.evaluate(()=>{const s=document.querySelector('.s.nopt');const g=()=>document.querySelector('.bar').getBoundingClientRect().top-document.querySelector('.mean').getBoundingClientRect().bottom;if(s&&g()<4)s.classList.remove('nopt');});
const over=await p.evaluate(()=>{const m=document.querySelector('.mean').getBoundingClientRect().bottom,bar=document.querySelector('.bar').getBoundingClientRect().top;return Math.round(bar-m)});console.log('gap above footer:',over);
await p.screenshot({path:out});await b.close();})();
