// Daily roster carousel, 4 slides at 1080x1350 (Instagram portrait). Built to be saved and sent.
// node carousel.js post.json post.png outdir  ->  outdir/slide-1.png .. slide-4.png and outdir/carousel.json
//   1 Cover: school + one big hook from the data, readable in 2 seconds.
//   2 The full one-page breakdown (post.png from one-page.js, copied as is).
//   3 Do freshmen play? (last season's at-bats and innings by class) + class by position.
//   4 What it means for Georgia recruits: plain facts + send / DM LEVEL asks.
// Every number comes from post.json (official roster + stats). Optional post.json "hook": {"big":"9","line":"..."} overrides the cover hook.
const fs=require('fs'),path=require('path');const {chromium}=require('playwright');
const d=JSON.parse(fs.readFileSync(process.argv[2]));const postPng=process.argv[3];const outDir=process.argv[4]||'carousel';
fs.mkdirSync(outDir,{recursive:true});
const b64=(f,t='png')=>`data:image/${t};base64,`+fs.readFileSync(f).toString('base64');
const logo=b64(process.env.PSR_LOGO||path.join(__dirname,'..','..','images','logo.png'));
const slogo=d.logo&&fs.existsSync(d.logo)?b64(d.logo):'';
const fld=d.field&&fs.existsSync(d.field)?b64(d.field,'jpeg'):'';
const T=Object.assign({bg:'#070b14',card:'#0f1626',line:'#1c2640',primary:'#ff8a4c',primary2:'#ffb27d',onPrimary:'#070b14',muted:'#a9b3c6'},d.theme||{});
// Same counting rules as one-page.js, so the slides never disagree with slide 2.
const grp=p=>{const t=p.split('/')[0].toUpperCase();return /^(RHP|LHP|P)$/.test(t)?'P':t==='C'?'C':/^(OF|LF|CF|RF)$/.test(t)?'OF':/^(UTL|UT|UTIL|U)$/.test(t)?'UT':'IF'};
const cls=c=>{c=c.toUpperCase().replace(/\./g,'').replace(/^R-?/,'');return c==='GR'||c==='5TH'?'SR':c};
const G=[['P','Pitchers','pitchers','pitcher'],['C','Catchers','catchers','catcher'],['IF','Infielders','infielders','infielder'],['OF','Outfielders','outfielders','outfielder'],['UT','Utility','utility players','utility player']],C=['FR','SO','JR','SR'];
const rows=d.rows.map(([pos,c,h,w,from])=>({g:grp(pos),c:cls(c),from}));const n=rows.length;
const tab={};G.forEach(([g])=>{tab[g]={};C.forEach(c=>tab[g][c]=rows.filter(r=>r.g===g&&r.c===c).length);tab[g].T=rows.filter(r=>r.g===g).length});
const used=G.filter(([g])=>tab[g].T);const srT=used.reduce((a,[g])=>a+tab[g].SR,0);
const topSr=[...used].sort((a,b)=>tab[b[0]].SR-tab[a[0]].SR)[0];const srN=tab[topSr[0]].SR;const srPos=`${srN} ${srN===1?topSr[3]:topSr[2]}`;
const from={HS:0,JUCO:0,'4YR':0};rows.forEach(r=>from[r.from]++);const tr=from['4YR']+from.JUCO;
const ga=(d.states||{}).GA||0;const cl=d.season;
const PT=d.playtime&&d.playtime.ab&&d.playtime.ip?d.playtime:null;
const share=k=>{const t=C.reduce((a,c)=>a+(PT[k][c]||0),0);return C.map(c=>[c,t?Math.round((PT[k][c]||0)/t*100):0])};
const fr=k=>share(k)[0][1];const fr0=k=>PT?fr(k):0;const frso=k=>{const s=share(k);return s[0][1]+s[1][1]};
// Cover hook: the most striking true fact, in a fixed order.
let hook=d.hook;
if(!hook){
  const abH={big:fr0('ab')+'%',line:`of ${d.school}'s at-bats went to freshmen last season.`},ipH={big:fr0('ip')+'%',line:`of ${d.school}'s innings were pitched by freshmen last season.`},hsH={big:`${from.HS}<small> of ${n}</small>`,line:'players came straight from high school. The rest transferred in.'};
  if(d.states&&ga*4>=n)hook={big:`${ga}<small> of ${n}</small>`,line:`players on ${d.school}'s roster are from Georgia.`};
  else if(from.HS*100<n*35)hook=hsH;
  else if(PT&&(fr('ab')<=6||fr('ab')>=25))hook=abH;
  else if(PT&&fr('ip')>=25)hook=ipH;
  else if(from.HS*2<n)hook=hsH;
  else if(PT&&fr('ab')<=10)hook=abH;
  else hook={big:String(srT),line:`players are in their final season, including ${srPos}.`};
}
// Slide 4 facts, all from the data.
const facts=[];
if(d.states)facts.push(ga?`<b>${ga} of ${n}</b> players are from Georgia.`:`<b>No Georgia players</b> are on this roster.`);
facts.push(from.HS*2<n?`Only <b>${from.HS} of ${n}</b> came straight from high school. <b>${tr}</b> transferred in, so most spots went to transfers.`:`<b>${from.HS} of ${n}</b> came straight from high school. High school recruits still fill most spots.`);
if(PT){const a=fr('ab'),i=fr('ip');
  facts.push(`Freshmen got <b>${a}%</b> of at-bats and <b>${i}%</b> of innings last season. ${a<10&&i<10?'Expect to earn time, not walk into it.':i>=a+8?'Young pitchers get a real shot. Young hitters wait longer.':a>=i+8?'Young hitters get a real shot. Young pitchers wait longer.':'Freshmen who are ready do play.'}`);}
facts.push(`<b>${srT}</b> players are in their final season, including ${srPos}.`);
const css=`:root{--ta:${T.textAccent||T.primary};--bg:${T.bg};--card:${T.card};--line:${T.line};--p:${T.primary};--p2:${T.primary2};--on:${T.onPrimary};--mu:${T.muted}}
*{box-sizing:border-box;margin:0}body{width:1080px;height:1350px;background:var(--bg);color:#f5f1ea;font-family:Inter,sans-serif;overflow:hidden}
.s{position:relative;z-index:0;width:1080px;height:1350px;padding:48px 64px 0;display:flex;flex-direction:column}
.s:before{content:"";position:absolute;inset:0;z-index:-1;background:radial-gradient(820px 480px at 100% -8%,color-mix(in srgb,var(--p) 26%,transparent),transparent 60%)}
.s:after{content:"";position:absolute;left:0;right:0;top:0;height:10px;background:var(--p)}
.fld{position:absolute;inset:0;z-index:-2;background:linear-gradient(180deg,color-mix(in srgb,var(--bg) 40%,transparent) 0%,color-mix(in srgb,var(--bg) 62%,transparent) 40%,color-mix(in srgb,var(--bg) 86%,transparent) 100%),url(${fld}) ${d.fieldPos||'center'}/cover}
.row{display:flex;align-items:center;justify-content:space-between}
.b{display:flex;align-items:center;gap:14px}.b img{width:62px;height:62px;border-radius:50%}.b strong{display:block;font-size:24px;font-weight:800}.b span{display:block;font-size:19px;color:var(--p2);font-weight:700}
.tag{font-size:18px;font-weight:800;letter-spacing:.08em;color:var(--on);background:var(--p);padding:10px 16px;border-radius:999px}
.k{font-size:20px;font-weight:800;letter-spacing:.08em;color:var(--p2)}
h1{font-family:"Inter Display",Inter;font-weight:800;letter-spacing:-.035em;line-height:.92}
.card{background:color-mix(in srgb,var(--card) ${fld?80:100}%,transparent);border:1px solid var(--line);border-radius:22px;padding:26px 30px}
.sh{text-shadow:0 2px 16px rgba(0,0,0,.6)}
.foot{margin-top:auto;height:96px;margin-left:-64px;margin-right:-64px;padding:0 64px;display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);background:color-mix(in srgb,var(--card) 88%,transparent)}
.foot span{font-size:18px;color:var(--mu);font-weight:600}.foot b{font-size:26px;font-weight:800;color:var(--ta)}
.stk{display:flex;height:64px;border-radius:12px;overflow:hidden;background:var(--line)}.stk i{display:flex;align-items:center;justify-content:center;font-style:normal;font-size:22px;font-weight:800;color:var(--on)}
.c0{background:var(--p)}.c1{background:color-mix(in srgb,var(--p) 62%,#fff)}.c2{background:#8a8f99}.c3{background:#5a5f69;color:#fff!important}
.leg{display:flex;gap:22px;font-size:19px;font-weight:700;color:var(--mu)}.leg i{display:inline-block;width:16px;height:16px;border-radius:4px;margin-right:7px;vertical-align:-2px}
table{width:100%;border-collapse:collapse;font-size:30px;margin-top:8px}th{font-size:19px;color:var(--mu);font-weight:800;letter-spacing:.05em;padding:6px 0 10px;text-align:center}th:first-child{text-align:left}
td{text-align:center;padding:9px 0;border-top:1px solid var(--line);font-variant-numeric:tabular-nums;font-weight:700}td:first-child{text-align:left}td.z{color:rgba(255,255,255,.22)}td.t{font-weight:800}
th.sr{color:var(--ta)}td.sr{color:var(--ta);font-weight:800;background:color-mix(in srgb,var(--p) 14%,transparent)}`;
const top=`${fld?'<div class="fld"></div>':''}<div class="row"><div class="b"><img src="${logo}"><div><strong>Peach State Recruits</strong><span>@peachstaterecruits</span></div></div><div class="tag">${cl} ROSTER BREAKDOWN</div></div>`;
const foot=(l,r)=>`<div class="foot"><span>${l}</span><b>${r}</b></div>`;
const src=`Official ${d.source.split('/')[0]} roster${PT?' and '+PT.season+' stats':''}`;
// 1 Cover
const s1=`<div class="s">${top}
<div style="margin-top:86px;display:flex;align-items:center;gap:26px">${slogo?`<img src="${slogo}" style="width:150px;height:150px;object-fit:contain">`:''}<h1 class="sh" style="font-size:${d.school.length>14?96:124}px">${d.school}</h1></div>
<div class="k sh" style="margin-top:18px;font-size:24px">${d.level}${d.conf?' · '+d.conf:''} · ${cl} ROSTER</div>
<div style="margin-top:auto;margin-bottom:56px"><h1 class="sh" style="font-size:250px;color:var(--ta);line-height:.85">${hook.big.replace('<small>','<small style="font-size:110px;color:#f5f1ea">')}</h1>
<p class="sh" style="font-family:'Inter Display',Inter;font-size:56px;font-weight:800;line-height:1.08;letter-spacing:-.02em;margin-top:22px;max-width:930px">${hook.line}</p></div>
${foot(src,'Swipe for the breakdown &rarr;')}</div>`;
// 3 Do freshmen play + class by position
const ptBlock=PT?`<div class="card" style="margin-top:28px"><div class="k">PLAYING TIME BY CLASS <span style="color:var(--mu);letter-spacing:0;font-weight:600">· ${PT.season} season${PT.record?' ('+PT.record+')':''}</span></div>
${[['ab','At-bats'],['ip','Innings']].map(([k,l])=>`<div style="display:grid;grid-template-columns:150px 1fr;align-items:center;gap:16px;margin-top:20px"><b style="font-size:26px">${l}</b><div class="stk">${share(k).map(([c,v],i)=>`<i class="c${i}" style="width:${v}%">${v>=7?v+'%':''}</i>`).join('')}</div></div>`).join('')}
<div class="leg" style="margin:16px 0 0 166px">${C.map((c,i)=>`<span><i class="c${i}"></i>${c}</span>`).join('')}</div>
<p style="font-size:27px;line-height:1.35;margin-top:20px;font-weight:600">Freshmen: <b style="color:var(--ta)">${fr('ab')}%</b> of at-bats, <b style="color:var(--ta)">${fr('ip')}%</b> of innings.<br>Freshmen and sophomores together: <b style="color:var(--ta)">${frso('ab')}%</b> of at-bats, <b style="color:var(--ta)">${frso('ip')}%</b> of innings.</p></div>`
:`<div class="card" style="margin-top:28px"><div class="k">WHERE THEY CAME FROM</div>${[['High school','HS'],['4-year transfer','4YR'],['Junior college','JUCO']].map(([l,k])=>`<div style="display:flex;justify-content:space-between;font-size:30px;font-weight:800;margin-top:18px"><span>${l}</span><span>${from[k]}</span></div>`).join('')}</div>`;
const s3=`<div class="s">${top}
<h1 class="sh" style="font-size:84px;margin-top:40px">${PT?'Do freshmen<br>actually play?':'Who fills<br>the roster?'}</h1>
${ptBlock}
<div class="card" style="margin-top:22px"><div class="k">CLASS BY POSITION <span style="color:var(--mu);letter-spacing:0;font-weight:600">· ${cl} roster, grads with seniors</span></div>
<table><tr><th></th>${C.map(c=>`<th class="${c==='SR'?'sr':''}">${c}</th>`).join('')}<th>TOT</th></tr>${used.map(([g,l])=>`<tr><td>${l}</td>${C.map(c=>`<td class="${c==='SR'?'sr':tab[g][c]?'':'z'}">${tab[g][c]}</td>`).join('')}<td class="t">${tab[g].T}</td></tr>`).join('')}<tr><td>All</td>${C.map(c=>`<td class="${c==='SR'?'sr':''}">${used.reduce((a,[g])=>a+tab[g][c],0)}</td>`).join('')}<td class="t">${n}</td></tr></table></div>
${foot(src,'peachstaterecruits.com')}</div>`;
// 4 What it means for Georgia recruits
const s4=`<div class="s">${top}
<div class="k sh" style="margin-top:44px;font-size:24px">${d.school.toUpperCase()} · ${cl}</div>
<h1 class="sh" style="font-size:84px;margin-top:10px">What it means for<br>Georgia recruits</h1>
<div style="margin-top:34px;display:flex;flex-direction:column;gap:18px">${facts.map(f=>`<div class="card" style="padding:22px 28px;font-size:31px;line-height:1.3;font-weight:600;border-left:8px solid var(--p)">${f.replace(/<b>/g,'<b style="color:var(--ta)">')}</div>`).join('')}</div>
<div style="margin-top:auto;margin-bottom:34px;background:var(--p);color:var(--on);border-radius:22px;padding:26px 30px">
<p style="font-family:'Inter Display',Inter;font-size:44px;font-weight:800;line-height:1.08;letter-spacing:-.015em">Send this to your travel team's group chat.</p>
<p style="font-size:26px;font-weight:700;margin-top:10px;opacity:.9">Want to know your level? DM us LEVEL for a free level check.</p></div>
${foot('Follow @peachstaterecruits for a new school every morning','peachstaterecruits.com')}</div>`;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});
const shots=[[1,s1],[3,s3],[4,s4]];const fit={};
for(const [i,h] of shots){await p.setContent(`<!doctype html><style>${css}</style>${h}`);await p.waitForTimeout(200);
  fit[i]=await p.evaluate(()=>{const s=document.querySelector('.s');const f=document.querySelector('.foot');const kids=[...s.children].filter(e=>e!==f&&!e.classList.contains('fld'));const low=Math.max(...kids.map(e=>e.getBoundingClientRect().bottom));return Math.round(f.getBoundingClientRect().top-low)});
  await p.screenshot({path:path.join(outDir,`slide-${i}.png`)});}
await b.close();
if(postPng)fs.copyFileSync(postPng,path.join(outDir,'slide-2.png'));
const info={school:d.school,hook:hook.big.replace(/<[^>]+>/g,'')+' '+hook.line,georgia:d.states?ga:null,players:n,hs:from.HS,transfers:tr,finalSeason:srT,freshmenAB:PT?fr('ab'):null,freshmenIP:PT?fr('ip'):null,gapAboveFooter:fit};
fs.writeFileSync(path.join(outDir,'carousel.json'),JSON.stringify(info,null,1));console.log(JSON.stringify(info));
if(Object.values(fit).some(g=>g<0))console.log('OVERFLOW: a slide runs into its footer');})();
